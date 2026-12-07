import { describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  cart: { update: vi.fn(), findUniqueOrThrow: vi.fn() },
  offerItem: { findMany: vi.fn() },
  cartItem: { deleteMany: vi.fn(), createMany: vi.fn() },
}));

vi.mock("@/server/db", () => ({
  db: { $transaction: (run: (t: typeof tx) => unknown) => run(tx) },
}));

import {
  cartableOfferItem,
  replaceCartItems,
  toCartItemDisplay,
} from "../server/repositories/cart-repository";

function row(overrides: {
  ownImage?: string;
  ownUrl?: string;
  offerImage?: string;
  attributes?: unknown;
}) {
  return {
    productId: "prod-1",
    priceMinor: 2499,
    currency: "EUR",
    productVariant: {
      code: "v_abc123",
      label: "M / Blue",
      attributes:
        "attributes" in overrides
          ? overrides.attributes
          : { Size: "M", Color: "Blue" },
    },
    images: overrides.ownImage
      ? [{ storageKey: overrides.ownImage, url: overrides.ownUrl ?? null }]
      : [],
    offer: {
      seller: { displayName: "Anna's Ceramics" },
      product: { name: "Stoneware mug", category: { slug: "home-kitchen" } },
      images: overrides.offerImage
        ? [{ storageKey: overrides.offerImage, url: null }]
        : [],
    },
  };
}

describe("toCartItemDisplay", () => {
  it("maps the catalog rows a cart item shows", () => {
    expect(toCartItemDisplay(row({ ownImage: "mkt_own" }))).toEqual({
      productName: "Stoneware mug",
      sellerName: "Anna's Ceramics",
      categorySlug: "home-kitchen",
      priceMinor: 2499,
      currency: "EUR",
      variantCode: "v_abc123",
      variantLabel: "M / Blue",
      options: { Size: "M", Color: "Blue" },
      imageUrl: "/api/v1/marketplace/images/mkt_own",
    });
  });

  it("uses the UploadThing URL when the image has one", () => {
    expect(
      toCartItemDisplay(
        row({ ownImage: "mkt_own", ownUrl: "https://utfs.io/f/abc.jpg" }),
      ).imageUrl,
    ).toBe("https://utfs.io/f/abc.jpg");
  });

  it("uses the offer's image when the item has none, else no image", () => {
    expect(toCartItemDisplay(row({ offerImage: "mkt_offer" })).imageUrl).toBe(
      "/api/v1/marketplace/images/mkt_offer",
    );
    expect(toCartItemDisplay(row({})).imageUrl).toBeNull();
  });

  it("keeps only text options", () => {
    expect(
      toCartItemDisplay(row({ attributes: { Size: "M", Weight: 3 } })).options,
    ).toEqual({ Size: "M" });
    expect(toCartItemDisplay(row({ attributes: null })).options).toEqual({});
  });
});

describe("replaceCartItems", () => {
  it("saves only items Marketplace would show (active item, offer, shop and product)", async () => {
    tx.offerItem.findMany.mockResolvedValue([{ id: "item-ok" }]);
    tx.cart.findUniqueOrThrow.mockResolvedValue({
      id: "cart-1",
      customerId: "cust-1",
      currency: "EUR",
      items: [],
    });
    await replaceCartItems("cart-1", [
      { offerItemId: "item-ok", quantity: 2 },
      { offerItemId: "item-blocked-offer", quantity: 1 },
    ]);
    expect(tx.offerItem.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["item-ok", "item-blocked-offer"] },
        ...cartableOfferItem,
      },
      select: { id: true },
    });
    expect(tx.cartItem.createMany).toHaveBeenCalledWith({
      data: [{ cartId: "cart-1", offerItemId: "item-ok", quantity: 2 }],
    });
  });

  it("uses Marketplace's public-offer rule", () => {
    expect(cartableOfferItem).toEqual({
      active: true,
      offer: {
        status: "ACTIVE",
        seller: { status: "ACTIVE" },
        product: { status: "ACTIVE" },
      },
    });
  });
});
