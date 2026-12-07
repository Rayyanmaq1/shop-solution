import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  offerItem: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("@/server/db", () => ({ db }));
vi.mock("@/features/marketing/server", () => ({ validateDiscount: vi.fn() }));

import {
  createPersistedCustomerOrder,
  sellableOfferItem,
} from "../server/repositories/order-repository";
import type { PlaceOrderInput } from "../schemas/order.schema";

const INPUT: PlaceOrderInput = {
  shippingAddress: {
    recipientName: "Alex Example",
    street: "Example Street 1",
    postalCode: "10115",
    city: "Berlin",
    country: "DE",
  },
  shippingMethodCode: "STANDARD",
  paymentMethod: "Visa",
  discountMinor: 0,
  items: [
    { productId: "prod-1", offerItemId: "item-1", quantity: 1 },
    { productId: "prod-2", offerItemId: "item-2", quantity: 2 },
  ],
};

beforeEach(() => {
  db.offerItem.findMany.mockReset();
  db.$transaction.mockReset();
});

describe("createPersistedCustomerOrder", () => {
  it("only accepts items Marketplace would show: active item, offer, shop and product", async () => {
    db.offerItem.findMany.mockResolvedValue([]);
    await createPersistedCustomerOrder("cust-1", INPUT);
    expect(db.offerItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["item-1", "item-2"] }, ...sellableOfferItem },
      }),
    );
    expect(sellableOfferItem).toEqual({
      active: true,
      offer: {
        status: "ACTIVE",
        seller: { status: "ACTIVE" },
        product: { status: "ACTIVE" },
      },
    });
  });

  it("refuses the order when an item is no longer sold, and writes nothing", async () => {
    db.offerItem.findMany.mockResolvedValue([{ id: "item-1" }]);
    expect(await createPersistedCustomerOrder("cust-1", INPUT)).toEqual({
      persisted: false,
      reason: "items_unavailable",
      unavailableOfferItemIds: ["item-2"],
      unavailableProductIds: [],
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a cart mixing sample products with catalog items", async () => {
    db.offerItem.findMany.mockResolvedValue([
      { id: "item-1" },
      { id: "item-2" },
    ]);
    const mixed = {
      ...INPUT,
      items: [...INPUT.items, { productId: "P-1", quantity: 1 }],
    };
    expect(await createPersistedCustomerOrder("cust-1", mixed)).toEqual({
      persisted: false,
      reason: "items_unavailable",
      unavailableOfferItemIds: [],
      unavailableProductIds: ["P-1"],
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("leaves a cart of only sample products to the checkout preview", async () => {
    expect(
      await createPersistedCustomerOrder("cust-1", {
        ...INPUT,
        items: [{ productId: "P-1", quantity: 1 }],
      }),
    ).toEqual({ persisted: false, reason: "no_catalog_items" });
    expect(db.offerItem.findMany).not.toHaveBeenCalled();
  });
});
