import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../server/services/order-service", () => ({
  placeCustomerOrder: vi.fn(),
}));

import { placeOrderHandler } from "../server/actions/order-api";
import { placeCustomerOrder } from "../server/services/order-service";
import { OrderError, submitCheckoutOrder } from "../utils/mock-api";
import type { CheckoutData } from "../types/checkout";

const ADDRESS = {
  fullName: "Alex Example",
  street: "Example Street",
  houseNumber: "1",
  postcode: "10115",
  city: "Berlin",
  country: "Germany",
};

const CHECKOUT: CheckoutData = {
  customerId: null,
  guestEmail: null,
  shippingAddress: ADDRESS,
  billingAddress: ADDRESS,
  shippingMethod: "Standard Parcel Delivery",
  shippingMethodCode: "STANDARD",
  paymentMethod: "Visa ending in •••• 4242",
  cartItems: [
    {
      itemId: "prod-1::",
      productId: "prod-1",
      offerItemId: "item-1",
      productName: "Stoneware mug",
      sellerName: "Anna's Ceramics",
      thumbnailUrl: "",
      unitPrice: 19.99,
      quantity: 1,
      lineTotal: 19.99,
    },
  ],
  subtotal: 19.99,
  discountAmount: 0,
  totalAmount: 23.98,
  currency: "EUR",
};

const VALID_BODY = {
  shippingAddress: {
    recipientName: "Alex Example",
    street: "Example Street 1",
    postalCode: "10115",
    city: "Berlin",
    country: "DE",
  },
  shippingMethodCode: "STANDARD",
  paymentMethod: "Visa",
  items: [{ productId: "prod-1", offerItemId: "item-1", quantity: 1 }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(placeCustomerOrder).mockReset();
});

describe("POST /api/v1/storefront/orders", () => {
  it("answers 409 ITEMS_UNAVAILABLE when cart items are no longer sold", async () => {
    vi.mocked(placeCustomerOrder).mockResolvedValue({
      kind: "ok",
      order: {
        persisted: false,
        reason: "items_unavailable",
        unavailableOfferItemIds: ["item-1"],
        unavailableProductIds: [],
      },
    });
    const response = await placeOrderHandler(
      new Request("http://shop.test/api/v1/storefront/orders", {
        method: "POST",
        body: JSON.stringify(VALID_BODY),
      }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: {
        code: "ITEMS_UNAVAILABLE",
        unavailableOfferItemIds: ["item-1"],
      },
    });
  });
});

describe("submitCheckoutOrder", () => {
  const answer = (status: number, body: unknown = {}) =>
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })),
    );

  it("does not confirm an order when cart items are no longer sold", async () => {
    answer(409, { error: { code: "ITEMS_UNAVAILABLE" } });
    await expect(submitCheckoutOrder(CHECKOUT, true)).rejects.toMatchObject({
      kind: "items_unavailable",
    });
  });

  it("does not confirm an order when the session has expired", async () => {
    answer(401, { error: { code: "UNAUTHENTICATED" } });
    const error = await submitCheckoutOrder(CHECKOUT, true).catch((e) => e);
    expect(error).toBeInstanceOf(OrderError);
    expect(error.kind).toBe("failed");
  });

  it("reports a server failure as unavailable", async () => {
    answer(500, {});
    await expect(submitCheckoutOrder(CHECKOUT, true)).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("returns the saved order", async () => {
    answer(201, {
      data: {
        persisted: true,
        orderId: "O-123456",
        customerId: "cust-1",
        paymentReference: "PAY-123456-abcdef",
        placedAt: "2026-12-03T10:00:00.000Z",
        grandTotalMinor: 2398,
      },
    });
    expect(await submitCheckoutOrder(CHECKOUT, true)).toMatchObject({
      orderId: "O-123456",
      paymentStatus: "pending",
      totalAmount: 23.98,
    });
  });
});
