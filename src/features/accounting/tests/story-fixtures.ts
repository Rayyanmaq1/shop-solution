// Rows for the story tests against a DISPOSABLE local PostgreSQL: what Storefront saves at
// checkout (Order, OrderLine, OrderDiscount(Allocation), Payment), plus the catalog and
// customer rows those need. Set ACCOUNTING_TEST_DATABASE_URL to run the tests, e.g.
//   docker run -d --name shop-db -e POSTGRES_USER=shop -e POSTGRES_PASSWORD=shop \
//     -e POSTGRES_DB=shop -p 127.0.0.1:5433:5432 postgres:17-alpine
//   DATABASE_URL=postgresql://shop:shop@127.0.0.1:5433/shop pnpm db:deploy
//   ACCOUNTING_TEST_DATABASE_URL=postgresql://shop:shop@127.0.0.1:5433/shop pnpm test accounting
import { randomUUID } from "node:crypto";

export const testDatabaseUrl = process.env.ACCOUNTING_TEST_DATABASE_URL;

if (
  testDatabaseUrl &&
  !/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)[:/]/.test(testDatabaseUrl)
) {
  throw new Error("ACCOUNTING_TEST_DATABASE_URL must be a local database");
}

/** db.ts reads DATABASE_URL on import, so call this before importing it. */
export function pointAtTestDatabase() {
  if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;
}

// Story data (prices include VAT, int cents). M1 59.90 and 10 % = 5.99 come from the
// shared fixture; the battery pack price is Accounting's proposal.
export const M1_GROSS = 5_990;
export const PACK4_GROSS = 500;
export const M1_PROMOTION_DISCOUNT = 599;

type Db = typeof import("@/server/db").db;

export type Catalog = {
  mouseItemId: string;
  batteryPackItemId: string;
  promotionId: string;
};

const unique = () => randomUUID().slice(0, 8);

export async function createCatalog(db: Db): Promise<Catalog> {
  const id = unique();
  const category = await db.category.create({
    data: { slug: `acc-test-${id}`, name: "Accessories" },
  });
  const seller = await db.seller.create({
    data: {
      displayName: "Shop",
      legalName: "Shop GmbH",
      contactEmail: `shop-${id}@test.local`,
      street: "Hauptstr. 1",
      postalCode: "94469",
      city: "Deggendorf",
      country: "DE",
      status: "ACTIVE",
    },
  });

  async function product(
    name: string,
    variants: { code: string; label: string; priceMinor: number }[],
  ) {
    const created = await db.product.create({
      data: {
        categoryId: category.id,
        name,
        description: name,
        status: "ACTIVE",
      },
    });
    const offer = await db.offer.create({
      data: { productId: created.id, sellerId: seller.id, status: "ACTIVE" },
    });
    const items: string[] = [];
    for (const v of variants) {
      const variant = await db.productVariant.create({
        data: { productId: created.id, code: v.code, label: v.label },
      });
      const item = await db.offerItem.create({
        data: {
          offerId: offer.id,
          productId: created.id,
          productVariantId: variant.id,
          priceMinor: v.priceMinor,
          currency: "EUR",
        },
      });
      items.push(item.id);
    }
    return items;
  }

  const [mouseItemId] = await product("Wireless mouse M1", [
    { code: "m1", label: "", priceMinor: M1_GROSS },
  ]);
  const [batteryPackItemId] = await product("AA battery", [
    { code: "pack-4", label: "Pack of 4", priceMinor: PACK4_GROSS },
  ]);
  const promotion = await db.promotion.create({
    data: {
      name: "10 % off M1",
      type: "PERCENT",
      percentBasisPoints: 1_000,
      automatic: true,
      startsAt: new Date("2026-11-01T00:00:00Z"),
    },
  });
  await db.shippingMethod.upsert({
    where: { id: "acc-test-free" },
    update: {},
    create: {
      id: "acc-test-free",
      carrierCode: "DHL",
      name: "Standard",
      minDeliveryDays: 2,
      maxDeliveryDays: 4,
      priceMinor: 0,
      currency: "EUR",
    },
  });
  await db.shippingMethod.upsert({
    where: { id: "acc-test-standard" },
    update: {},
    create: {
      id: "acc-test-standard",
      carrierCode: "DHL",
      name: "Standard",
      minDeliveryDays: 2,
      maxDeliveryDays: 4,
      priceMinor: 499,
      currency: "EUR",
    },
  });
  return { mouseItemId, batteryPackItemId, promotionId: promotion.id };
}

export async function createCustomer(db: Db): Promise<string> {
  const id = unique();
  const user = await db.user.create({
    data: {
      id: `acc-user-${id}`,
      name: "Story customer",
      email: `customer-${id}@test.local`,
      emailVerified: true,
    },
  });
  const customer = await db.customer.create({ data: { userId: user.id } });
  return customer.id;
}

export type StoryLine = {
  offerItemId: string;
  productName: string;
  variantLabel: string;
  unitPriceMinor: number;
  quantity?: number;
  /** Storefront's own line VAT (stored as is; Accounting does not trust it). */
  taxMinor?: number;
  discountMinor?: number;
};

/**
 * Saves an order the way Storefront does: Order with lines, a promotion's
 * OrderDiscount + OrderDiscountAllocation for discounted lines, and a Payment.
 * Storefront saves the payment PENDING for Accounting's approval (`paymentStatus`
 * "PENDING"); "CONFIRMED" is an already approved payment. `paid: false` stores no
 * payment (the failed purchase of step l). `withAddress` adds a delivery address.
 */
export async function createOrder(
  db: Db,
  catalog: Catalog,
  customerId: string,
  options: {
    lines: StoryLine[];
    shippingMethodId?: "acc-test-free" | "acc-test-standard";
    paid?: boolean;
    paymentStatus?: "PENDING" | "CONFIRMED";
    withAddress?: boolean;
    checkoutTaxTotalMinor?: number;
    unallocatedDiscountMinor?: number;
  },
): Promise<string> {
  const orderId = `O-${Math.floor(100_000 + Math.random() * 900_000)}${unique().slice(0, 3)}`;
  const shippingMethodId = options.shippingMethodId ?? "acc-test-free";
  const shippingMinor = shippingMethodId === "acc-test-standard" ? 499 : 0;
  const cart = await db.cart.create({ data: { customerId, currency: "EUR" } });
  const itemsSubtotal = options.lines.reduce(
    (sum, l) => sum + l.unitPriceMinor * (l.quantity ?? 1),
    0,
  );
  const allocated = options.lines.reduce(
    (sum, l) => sum + (l.discountMinor ?? 0),
    0,
  );
  const discountTotal = allocated + (options.unallocatedDiscountMinor ?? 0);
  const grandTotal = itemsSubtotal - discountTotal + shippingMinor;

  const order = await db.order.create({
    data: {
      id: orderId,
      cartId: cart.id,
      customerId,
      currency: "EUR",
      itemsSubtotalMinor: itemsSubtotal,
      shippingMinor,
      discountTotalMinor: discountTotal,
      taxTotalMinor: options.checkoutTaxTotalMinor ?? 0,
      grandTotalMinor: grandTotal,
      shippingMethodId,
      lines: {
        create: options.lines.map((l) => ({
          offerItemId: l.offerItemId,
          productName: l.productName,
          variantLabel: l.variantLabel,
          categorySlug: "accessories",
          sellerDisplayName: "Shop",
          quantity: l.quantity ?? 1,
          unitPriceMinor: l.unitPriceMinor,
          taxRateBasisPoints: 1_900,
          taxMinor: l.taxMinor ?? 0,
          totalMinor: l.unitPriceMinor * (l.quantity ?? 1),
        })),
      },
      ...(options.paid !== false && {
        payments: {
          create: {
            operationKey: randomUUID(),
            provider: "card-test",
            providerReference: `PAY-${orderId}`,
            status: options.paymentStatus ?? "CONFIRMED",
            amountMinor: grandTotal,
            confirmedAt:
              options.paymentStatus === "PENDING" ? null : new Date(),
          },
        },
      }),
      ...(options.withAddress && {
        deliveryAddress: {
          create: {
            recipientName: "Lea Hoffmann",
            street: "Hauptstr. 5",
            postalCode: "94469",
            city: "Deggendorf",
            country: "DE",
          },
        },
      }),
    },
    select: { id: true, lines: { select: { id: true, offerItemId: true } } },
  });

  if (discountTotal > 0) {
    const discount = await db.orderDiscount.create({
      data: {
        orderId,
        promotionId: catalog.promotionId,
        label: "10 % off M1",
        appliedMinor: discountTotal,
      },
    });
    const lineIdByOfferItem = new Map(
      order.lines.map((line) => [line.offerItemId, line.id]),
    );
    const allocations = options.lines
      .filter((l) => (l.discountMinor ?? 0) > 0)
      .map((l) => ({
        discountId: discount.id,
        orderId,
        orderLineId: lineIdByOfferItem.get(l.offerItemId)!,
        amountMinor: l.discountMinor!,
      }));
    if (allocations.length)
      await db.orderDiscountAllocation.createMany({ data: allocations });
  }
  return orderId;
}

export function mouse(
  catalog: Catalog,
  overrides: Partial<StoryLine> = {},
): StoryLine {
  return {
    offerItemId: catalog.mouseItemId,
    productName: "Wireless mouse M1",
    variantLabel: "",
    unitPriceMinor: M1_GROSS,
    ...overrides,
  };
}

export function batteryPack(catalog: Catalog): StoryLine {
  return {
    offerItemId: catalog.batteryPackItemId,
    productName: "AA battery",
    variantLabel: "Pack of 4",
    unitPriceMinor: PACK4_GROSS,
  };
}
