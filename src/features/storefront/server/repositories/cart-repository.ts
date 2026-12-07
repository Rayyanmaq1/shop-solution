import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

/**
 * What the cart shows for an item, read from the catalog when the cart is
 * loaded, so a cart restored on another device or after signing in again
 * can be displayed without the browser's snapshot. Display only: checkout
 * re-reads prices when the order is placed.
 */
export interface StoredCartItemDisplay {
  productName: string;
  sellerName: string;
  categorySlug: string;
  /** Current unit price in minor units, VAT included */
  priceMinor: number;
  currency: string;
  /** `ProductVariant.code`; `default` for a product without variations */
  variantCode: string;
  variantLabel: string;
  /** The variant's options, e.g. { Size: "M", Color: "Blue" } */
  options: Record<string, string>;
  /** The item's own first image, else the offer's first image (`OfferImage.url`, else Marketplace's image route) */
  imageUrl: string | null;
}

export interface StoredCartItem {
  offerItemId: string;
  productId: string;
  quantity: number;
  display: StoredCartItemDisplay;
}

export interface StoredCart {
  id: string;
  customerId: string;
  currency: string;
  items: StoredCartItem[];
}

/**
 * Offer items a cart may hold: active, with offer, shop and product active
 * too (Marketplace's public-offer rule, contract 3.0.0). Items of a blocked or
 * removed offer, a suspended shop or an archived product are not saved.
 */
export const cartableOfferItem = {
  active: true,
  offer: {
    status: "ACTIVE",
    seller: { status: "ACTIVE" },
    product: { status: "ACTIVE" },
  },
} as const satisfies Prisma.OfferItemWhereInput;

/** Marketplace's public image route (contract 3.0.0, `GET /images/{imageKey}`). */
const marketplaceImageUrl = (imageKey: string) =>
  `/api/v1/marketplace/images/${imageKey}`;

const offerItemDisplaySelect = {
  productId: true,
  priceMinor: true,
  currency: true,
  productVariant: { select: { code: true, label: true, attributes: true } },
  images: {
    orderBy: { position: "asc" },
    take: 1,
    select: { storageKey: true, url: true },
  },
  offer: {
    select: {
      seller: { select: { displayName: true } },
      product: {
        select: { name: true, category: { select: { slug: true } } },
      },
      images: {
        where: { offerItemId: null },
        orderBy: { position: "asc" },
        take: 1,
        select: { storageKey: true, url: true },
      },
    },
  },
} as const satisfies Prisma.OfferItemSelect;

const cartInclude = {
  items: {
    orderBy: { offerItemId: "asc" },
    include: { offerItem: { select: offerItemDisplaySelect } },
  },
} as const satisfies Prisma.CartInclude;

type OfferItemDisplayRow = Prisma.OfferItemGetPayload<{
  select: typeof offerItemDisplaySelect;
}>;

/** The rows toCartItemDisplay reads; `attributes` is checked, so any JSON is accepted. */
type CartItemCatalogRow = Omit<OfferItemDisplayRow, "productVariant"> & {
  productVariant: { code: string; label: string; attributes: unknown };
};

/** `ProductVariant.attributes` as option name → value (non-strings dropped). */
function optionsOf(attributes: unknown): Record<string, string> {
  if (
    !attributes ||
    typeof attributes !== "object" ||
    Array.isArray(attributes)
  ) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(attributes).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

/** Display data of one cart item from its catalog rows. */
export function toCartItemDisplay(
  offerItem: CartItemCatalogRow,
): StoredCartItemDisplay {
  const image = offerItem.images[0] ?? offerItem.offer.images[0] ?? null;
  return {
    productName: offerItem.offer.product.name,
    sellerName: offerItem.offer.seller.displayName,
    categorySlug: offerItem.offer.product.category.slug,
    priceMinor: offerItem.priceMinor,
    currency: offerItem.currency,
    variantCode: offerItem.productVariant.code,
    variantLabel: offerItem.productVariant.label,
    options: optionsOf(offerItem.productVariant.attributes),
    // UploadThing images have a URL; older ones only a storage key (docs/uploads.md).
    imageUrl: image
      ? (image.url ?? marketplaceImageUrl(image.storageKey))
      : null,
  };
}

function mapCart(row: {
  id: string;
  customerId: string;
  currency: string;
  items: Array<{
    offerItemId: string;
    quantity: number;
    offerItem: OfferItemDisplayRow;
  }>;
}): StoredCart {
  return {
    id: row.id,
    customerId: row.customerId,
    currency: row.currency,
    items: row.items.map((item) => ({
      offerItemId: item.offerItemId,
      productId: item.offerItem.productId,
      quantity: item.quantity,
      display: toCartItemDisplay(item.offerItem),
    })),
  };
}

export async function findActiveCartByCustomerId(
  customerId: string,
): Promise<StoredCart | null> {
  const cart = await db.cart.findFirst({
    where: {
      customerId,
      order: { is: null },
    },
    orderBy: { updatedAt: "desc" },
    include: cartInclude,
  });

  return cart ? mapCart(cart) : null;
}

export async function createActiveCart(
  customerId: string,
  currency = "EUR",
): Promise<StoredCart> {
  const cart = await db.cart.create({
    data: {
      customerId,
      currency,
    },
    include: cartInclude,
  });

  return mapCart(cart);
}

export async function findOrCreateActiveCart(
  customerId: string,
  currency = "EUR",
): Promise<StoredCart> {
  return db.$transaction(async (tx) => {
    // Serialize concurrent first-use cart creation per customer on the Customer row
    await tx.customer.update({
      where: { id: customerId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });

    const existing = await tx.cart.findFirst({
      where: {
        customerId,
        order: { is: null },
      },
      orderBy: { updatedAt: "desc" },
      include: cartInclude,
    });

    if (existing) {
      return mapCart(existing);
    }

    const created = await tx.cart.create({
      data: {
        customerId,
        currency,
      },
      include: cartInclude,
    });

    return mapCart(created);
  });
}

export async function replaceCartItems(
  cartId: string,
  items: Array<{ offerItemId: string; quantity: number }>,
): Promise<StoredCart> {
  return db.$transaction(async (tx) => {
    await tx.cart.update({
      where: { id: cartId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });

    const requestedIds = items.map((item) => item.offerItemId);
    const validOfferItems =
      requestedIds.length > 0
        ? await tx.offerItem.findMany({
            where: {
              id: { in: requestedIds },
              ...cartableOfferItem,
            },
            select: { id: true },
          })
        : [];
    const validIdSet = new Set(validOfferItems.map((offer) => offer.id));

    await tx.cartItem.deleteMany({ where: { cartId } });

    const validRows = items
      .filter((item) => validIdSet.has(item.offerItemId))
      .map((item) => ({
        cartId,
        offerItemId: item.offerItemId,
        quantity: item.quantity,
      }));

    if (validRows.length > 0) {
      await tx.cartItem.createMany({ data: validRows });
    }

    const updated = await tx.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: cartInclude,
    });

    return mapCart(updated);
  });
}
