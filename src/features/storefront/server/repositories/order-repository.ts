import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import {
  SHIPPING_METHODS,
  ensureShippingMethod,
} from "@/features/logistics/server";
import { validateDiscount } from "@/features/marketing/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import type { PlaceOrderInput } from "../../schemas/order.schema";

export interface PersistedOrderResult {
  persisted: true;
  orderId: string;
  customerId: string;
  cartId: string;
  currency: string;
  itemsSubtotalMinor: number;
  shippingMinor: number;
  discountTotalMinor: number;
  taxTotalMinor: number;
  grandTotalMinor: number;
  paymentReference: string;
  placedAt: string;
}

export type UnpersistedOrderResult =
  | {
      persisted: false;
      /** No catalog items at all (only mock products): checkout shows its preview. */
      reason: "no_catalog_items";
    }
  | {
      persisted: false;
      /**
       * Catalog items the cart refers to are no longer sold (unknown or
       * deactivated offer items). Nothing is written: saving the order without
       * them would charge for a different order than the customer reviewed.
       */
      reason: "items_unavailable";
      unavailableOfferItemIds: string[];
      /**
       * Products in the cart that are not catalog items at all (sample/mock
       * products next to catalog items): they cannot be saved with the order.
       */
      unavailableProductIds: string[];
    };

const VAT_BASIS_POINTS = 1900;

/**
 * An offer item customers can buy: active, and its offer, shop and product
 * active too: Marketplace's public-offer rule (contract 3.0.0), so a blocked
 * or removed offer, a suspended shop or an archived product cannot be ordered.
 */
export const sellableOfferItem = {
  active: true,
  offer: {
    status: "ACTIVE",
    seller: { status: "ACTIVE" },
    product: { status: "ACTIVE" },
  },
} as const satisfies Prisma.OfferItemWhereInput;

/** Integer half-up VAT contained in a VAT-inclusive amount (matches Accounting). */
function includedVatMinor(
  grossMinor: number,
  taxRateBasisPoints = VAT_BASIS_POINTS,
): number {
  if (grossMinor <= 0) return 0;
  return Math.floor(
    (2 * grossMinor * taxRateBasisPoints + (10_000 + taxRateBasisPoints)) /
      (2 * (10_000 + taxRateBasisPoints)),
  );
}

/**
 * Distributes `discountTotalMinor` across lines so the sum of allocations equals
 * `discountTotalMinor` exactly, even with duplicate productIds or 1-cent rounding.
 */
function allocateDiscountAcrossLines<
  T extends { productId: string; totalMinor: number },
>(
  lines: readonly T[],
  discountTotalMinor: number,
  discountItems: ReadonlyArray<{ productId: string; discount: number }>,
): number[] {
  const allocations = lines.map(() => 0);
  if (discountTotalMinor <= 0 || lines.length === 0) return allocations;

  const productTotals = new Map<string, number>();
  for (const line of lines) {
    productTotals.set(
      line.productId,
      (productTotals.get(line.productId) ?? 0) + line.totalMinor,
    );
  }

  const productDiscountMinor = new Map<string, number>();
  for (const item of discountItems) {
    const prev = productDiscountMinor.get(item.productId) ?? 0;
    productDiscountMinor.set(
      item.productId,
      prev + Math.max(0, Math.round(item.discount * 100)),
    );
  }

  const weights = lines.map((line) => {
    const pd = productDiscountMinor.get(line.productId) ?? 0;
    const pt = productTotals.get(line.productId) ?? 0;
    if (pd > 0 && pt > 0) {
      return (pd * line.totalMinor) / pt;
    }
    return 0;
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const useSubtotalWeights = totalWeight <= 0;
  const fallbackWeightSum = lines.reduce((sum, l) => sum + l.totalMinor, 0);

  let allocatedSum = 0;
  for (let i = 0; i < lines.length; i++) {
    const w = useSubtotalWeights ? lines[i].totalMinor : weights[i];
    const denom = useSubtotalWeights ? fallbackWeightSum : totalWeight;
    const raw = denom > 0 ? Math.floor((discountTotalMinor * w) / denom) : 0;
    const capped = Math.min(lines[i].totalMinor, Math.max(0, raw));
    allocations[i] = capped;
    allocatedSum += capped;
  }

  // Reconcile any remaining cents so sum(allocations) === discountTotalMinor.
  let remaining = discountTotalMinor - allocatedSum;
  while (remaining > 0) {
    let progressed = false;
    for (let i = 0; i < lines.length && remaining > 0; i++) {
      if (allocations[i] < lines[i].totalMinor) {
        allocations[i] += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  while (remaining < 0) {
    let progressed = false;
    for (let i = lines.length - 1; i >= 0 && remaining < 0; i--) {
      if (allocations[i] > 0) {
        allocations[i] -= 1;
        remaining += 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return allocations;
}

function generateOrderNumber(): string {
  return String(randomInt(100000, 1000000));
}

export async function createPersistedCustomerOrder(
  customerId: string,
  input: PlaceOrderInput,
): Promise<PersistedOrderResult | UnpersistedOrderResult> {
  const requestedOfferItemIds = Array.from(
    new Set(
      input.items
        .map((item) => item.offerItemId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  if (requestedOfferItemIds.length === 0) {
    return { persisted: false, reason: "no_catalog_items" };
  }

  // Sample products next to catalog items cannot be part of a saved order;
  // dropping them silently would confirm a different order than the customer saw.
  const unavailableProductIds = Array.from(
    new Set(
      input.items
        .filter((item) => !item.offerItemId)
        .map((item) => item.productId),
    ),
  );

  const offerItems = await db.offerItem.findMany({
    where: {
      id: { in: requestedOfferItemIds },
      ...sellableOfferItem,
    },
    include: {
      productVariant: {
        select: { label: true },
      },
      offer: {
        select: {
          id: true,
          sellerId: true,
          seller: { select: { displayName: true } },
          product: {
            select: {
              id: true,
              name: true,
              categoryId: true,
              category: { select: { slug: true } },
            },
          },
        },
      },
    },
  });

  const offerItemMap = new Map(offerItems.map((item) => [item.id, item]));
  const unavailableOfferItemIds = requestedOfferItemIds.filter(
    (id) => !offerItemMap.has(id),
  );
  if (unavailableOfferItemIds.length > 0 || unavailableProductIds.length > 0) {
    return {
      persisted: false,
      reason: "items_unavailable",
      unavailableOfferItemIds,
      unavailableProductIds,
    };
  }
  const quantityByOfferItem = new Map<string, number>();

  for (const item of input.items) {
    if (!item.offerItemId || !offerItemMap.has(item.offerItemId)) {
      continue;
    }
    const prev = quantityByOfferItem.get(item.offerItemId) ?? 0;
    quantityByOfferItem.set(
      item.offerItemId,
      Math.min(99, prev + item.quantity),
    );
  }

  if (quantityByOfferItem.size === 0) {
    return { persisted: false, reason: "no_catalog_items" };
  }

  const shippingOption = SHIPPING_METHODS.find(
    (option) => option.code === input.shippingMethodCode,
  );
  if (!shippingOption) {
    throw new Error(
      `Shipping method ${input.shippingMethodCode} is not available`,
    );
  }

  const lineInputs = Array.from(quantityByOfferItem.entries()).map(
    ([offerItemId, quantity]) => {
      const offerItem = offerItemMap.get(offerItemId)!;
      const totalMinor = offerItem.priceMinor * quantity;
      return {
        offerItemId,
        productId: offerItem.offer.product.id,
        categoryId: offerItem.offer.product.categoryId,
        offerId: offerItem.offer.id,
        sellerId: offerItem.offer.sellerId,
        productName: offerItem.offer.product.name,
        variantLabel: offerItem.productVariant.label,
        categorySlug: offerItem.offer.product.category.slug,
        sellerDisplayName: offerItem.offer.seller.displayName,
        quantity,
        unitPriceMinor: offerItem.priceMinor,
        taxRateBasisPoints: VAT_BASIS_POINTS,
        taxMinor: includedVatMinor(totalMinor),
        totalMinor,
      };
    },
  );

  const itemsSubtotalMinor = lineInputs.reduce(
    (sum, line) => sum + line.totalMinor,
    0,
  );

  // Re-validate discount directly via Marketing's server service before writing the order
  const normalizedCode = input.discountCode?.trim();
  const discountValidation = await validateDiscount({
    ...(normalizedCode ? { code: normalizedCode } : {}),
    customerId,
    currency: shippingOption.price.currency,
    items: lineInputs.map((line) => ({
      productId: line.productId,
      categoryId: line.categoryId,
      offerId: line.offerId,
      sellerId: line.sellerId,
      unitPrice: Number((line.unitPriceMinor / 100).toFixed(2)),
      quantity: line.quantity,
    })),
  });

  const rawDiscountMinor = discountValidation.valid
    ? Math.round(discountValidation.discountTotal * 100)
    : 0;
  const discountTotalMinor = Math.min(
    Math.max(0, rawDiscountMinor),
    itemsSubtotalMinor,
  );

  const lineDiscountAllocations = allocateDiscountAcrossLines(
    lineInputs,
    discountTotalMinor,
    discountValidation.items,
  );
  const allocatedDiscountByOfferItemId = new Map<string, number>();
  lineInputs.forEach((line, idx) => {
    const alloc = lineDiscountAllocations[idx] ?? 0;
    allocatedDiscountByOfferItemId.set(line.offerItemId, alloc);
    line.taxMinor = includedVatMinor(
      line.totalMinor - alloc,
      line.taxRateBasisPoints,
    );
  });

  return db.$transaction(async (tx) => {
    const shippingMethod = await ensureShippingMethod(
      tx,
      input.shippingMethodCode,
    );

    const existingCart = await tx.cart.findFirst({
      where: {
        customerId,
        order: { is: null },
      },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });

    const cart =
      existingCart ??
      (await tx.cart.create({
        data: {
          customerId,
          currency: shippingMethod.currency,
        },
        select: { id: true },
      }));

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cartItem.createMany({
      data: Array.from(quantityByOfferItem.entries()).map(
        ([offerItemId, quantity]) => ({
          cartId: cart.id,
          offerItemId,
          quantity,
        }),
      ),
    });

    const shippingMinor = shippingMethod.priceMinor;
    const grandTotalMinor = Math.max(
      0,
      itemsSubtotalMinor - discountTotalMinor + shippingMinor,
    );
    const taxTotalMinor =
      lineInputs.reduce((sum, line) => sum + line.taxMinor, 0) +
      includedVatMinor(shippingMinor);

    const orderNum = generateOrderNumber();
    const orderId = `O-${orderNum}`;
    const paymentReference = `PAY-${orderNum}-${randomUUID().slice(0, 6)}`;
    const now = new Date();

    const createdOrder = await tx.order.create({
      data: {
        id: orderId,
        cartId: cart.id,
        customerId,
        status: "PLACED",
        currency: shippingMethod.currency,
        itemsSubtotalMinor,
        shippingMinor,
        discountTotalMinor,
        taxTotalMinor,
        grandTotalMinor,
        shippingMethodId: shippingMethod.id,
        placedAt: now,
        deliveryAddress: {
          create: {
            recipientName: input.shippingAddress.recipientName,
            street: input.shippingAddress.street,
            postalCode: input.shippingAddress.postalCode,
            city: input.shippingAddress.city,
            country: input.shippingAddress.country,
          },
        },
        lines: {
          create: lineInputs.map((line) => ({
            offerItemId: line.offerItemId,
            productName: line.productName,
            variantLabel: line.variantLabel,
            categorySlug: line.categorySlug,
            sellerDisplayName: line.sellerDisplayName,
            quantity: line.quantity,
            unitPriceMinor: line.unitPriceMinor,
            taxRateBasisPoints: line.taxRateBasisPoints,
            taxMinor: line.taxMinor,
            totalMinor: line.totalMinor,
          })),
        },
        payments: {
          create: {
            operationKey: randomUUID(),
            provider: input.paymentMethod.slice(0, 64),
            providerReference: paymentReference,
            status: "PENDING",
            amountMinor: grandTotalMinor,
          },
        },
      },
      select: {
        id: true,
        customerId: true,
        cartId: true,
        currency: true,
        itemsSubtotalMinor: true,
        shippingMinor: true,
        discountTotalMinor: true,
        taxTotalMinor: true,
        grandTotalMinor: true,
        placedAt: true,
        lines: {
          select: {
            id: true,
            offerItemId: true,
          },
        },
      },
    });

    if (discountTotalMinor > 0) {
      let promotionId = discountValidation.promotionId ?? null;
      let codeId: string | null = null;
      let label = normalizedCode || "Promotion";

      if (discountValidation.appliedBy === "code" && normalizedCode) {
        const codeRow = await tx.discountCode.findUnique({
          where: { code: normalizedCode.toUpperCase() },
          select: {
            id: true,
            promotionId: true,
            promotion: { select: { name: true } },
          },
        });
        if (codeRow) {
          codeId = codeRow.id;
          promotionId = codeRow.promotionId;
          label = codeRow.promotion.name;
        }
      } else if (promotionId) {
        const promoRow = await tx.promotion.findUnique({
          where: { id: promotionId },
          select: { name: true },
        });
        if (promoRow) {
          label = promoRow.name;
        }
      }

      if (promotionId) {
        const orderDiscount = await tx.orderDiscount.create({
          data: {
            orderId: createdOrder.id,
            promotionId,
            codeId,
            label,
            appliedMinor: discountTotalMinor,
            shippingMinor: 0,
            appliedAt: now,
          },
          select: { id: true },
        });

        const allocations = createdOrder.lines
          .map((line) => ({
            discountId: orderDiscount.id,
            orderId: createdOrder.id,
            orderLineId: line.id,
            amountMinor:
              allocatedDiscountByOfferItemId.get(line.offerItemId) ?? 0,
          }))
          .filter((alloc) => alloc.amountMinor > 0);

        if (allocations.length > 0) {
          await tx.orderDiscountAllocation.createMany({ data: allocations });
        }
      }
    }

    return {
      persisted: true,
      orderId: createdOrder.id,
      customerId: createdOrder.customerId,
      cartId: createdOrder.cartId,
      currency: createdOrder.currency,
      itemsSubtotalMinor: createdOrder.itemsSubtotalMinor,
      shippingMinor: createdOrder.shippingMinor,
      discountTotalMinor: createdOrder.discountTotalMinor,
      taxTotalMinor: createdOrder.taxTotalMinor,
      grandTotalMinor: createdOrder.grandTotalMinor,
      paymentReference,
      placedAt: createdOrder.placedAt.toISOString(),
    };
  });
}
