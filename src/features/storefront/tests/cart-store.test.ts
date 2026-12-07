import { describe, expect, it } from "vitest";
import { mockProducts } from "../data/products";
import { summariseCart, type CartState } from "../utils/cart-store";

const mock = mockProducts[0];

function cart(lines: CartState["lines"]): CartState {
  return { lines, discountCode: null, appliedDiscount: null };
}

describe("summariseCart", () => {
  it("shows a catalog product from its snapshot and keeps its offer item", () => {
    const summary = summariseCart(
      cart([
        {
          lineId: "prod-1::Size: M",
          productId: "prod-1",
          offerItemId: "item-m",
          variation: "Size: M",
          quantity: 2,
          snapshot: {
            name: "Stoneware mug",
            sellerName: "Anna's Ceramics",
            category: "home-kitchen",
            price: 19.99,
            image: "/api/v1/marketplace/images/mug",
          },
        },
      ]),
    );
    expect(summary.items).toEqual([
      expect.objectContaining({
        productId: "prod-1",
        offerItemId: "item-m",
        productName: "Stoneware mug",
        sellerName: "Anna's Ceramics",
        categoryId: "home-kitchen",
        thumbnailUrl: "/api/v1/marketplace/images/mug",
        unitPrice: 19.99,
        lineTotal: 39.98,
      }),
    ]);
    expect(summary.subtotal).toBe(39.98);
    expect(summary.itemCount).toBe(2);
  });

  it("still reads mock products from the mock catalogue", () => {
    const summary = summariseCart(
      cart([
        {
          lineId: `${mock.productId}::`,
          productId: mock.productId,
          variation: null,
          quantity: 1,
        },
      ]),
    );
    expect(summary.items[0]).toMatchObject({
      productName: mock.name,
      unitPrice: mock.price,
    });
  });

  it("leaves out a line it cannot show", () => {
    const summary = summariseCart(
      cart([
        {
          lineId: "unknown::",
          productId: "unknown",
          offerItemId: "item-x",
          variation: null,
          quantity: 1,
        },
      ]),
    );
    expect(summary.items).toEqual([]);
  });
});
