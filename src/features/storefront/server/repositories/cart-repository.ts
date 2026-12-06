import "server-only";
import { db } from "@/server/db";

export interface StoredCartItem {
  offerItemId: string;
  productId: string;
  quantity: number;
}

export interface StoredCart {
  id: string;
  customerId: string;
  currency: string;
  items: StoredCartItem[];
}

function mapCart(row: {
  id: string;
  customerId: string;
  currency: string;
  items: Array<{
    offerItemId: string;
    quantity: number;
    offerItem: { productId: string };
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
    include: {
      items: {
        include: {
          offerItem: {
            select: { productId: true },
          },
        },
      },
    },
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
    include: {
      items: {
        include: {
          offerItem: {
            select: { productId: true },
          },
        },
      },
    },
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
      include: {
        items: {
          include: {
            offerItem: {
              select: { productId: true },
            },
          },
        },
      },
    });

    if (existing) {
      return mapCart(existing);
    }

    const created = await tx.cart.create({
      data: {
        customerId,
        currency,
      },
      include: {
        items: {
          include: {
            offerItem: {
              select: { productId: true },
            },
          },
        },
      },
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
              active: true,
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
      include: {
        items: {
          include: {
            offerItem: {
              select: { productId: true },
            },
          },
        },
      },
    });

    return mapCart(updated);
  });
}
