import { describe, expect, it, vi } from "vitest";
import { createOrderService } from "../server/services/order-service";
import type { PlaceOrderInput } from "../schemas/order.schema";

const SAMPLE_ORDER_INPUT: PlaceOrderInput = {
  shippingAddress: {
    recipientName: "Alex Example",
    street: "Example Street 1",
    postalCode: "10115",
    city: "Berlin",
    country: "DE",
  },
  shippingMethodCode: "STANDARD",
  paymentMethod: "Visa ending in •••• 4242",
  discountMinor: 500,
  items: [
    {
      productId: "prod-1",
      offerItemId: "offer-item-1",
      quantity: 2,
    },
  ],
};

describe("storefront order service", () => {
  it("returns unauthenticated for anonymous callers", async () => {
    const service = createOrderService({
      readActor: vi.fn().mockResolvedValue({ kind: "anonymous" }),
      provisionCustomer: vi.fn(),
      createOrder: vi.fn(),
    });

    const result = await service.placeCustomerOrder(
      new Headers(),
      SAMPLE_ORDER_INPUT,
    );
    expect(result).toEqual({ kind: "unauthenticated" });
  });

  it("provisions customer and persists order for authenticated callers", async () => {
    const provisionCustomer = vi
      .fn()
      .mockResolvedValue({ customerId: "cust-1", userId: "user-1" });
    const persisted = {
      persisted: true as const,
      orderId: "O-123456",
      customerId: "cust-1",
      cartId: "cart-1",
      currency: "EUR",
      itemsSubtotalMinor: 4000,
      shippingMinor: 0,
      discountTotalMinor: 500,
      taxTotalMinor: 559,
      grandTotalMinor: 3500,
      paymentReference: "PAY-123456-abcdef",
      placedAt: "2026-12-01T17:00:00.000Z",
    };
    const createOrder = vi.fn().mockResolvedValue(persisted);

    const service = createOrderService({
      readActor: vi.fn().mockResolvedValue({
        kind: "authenticated",
        actor: { userId: "user-1", emailVerified: true },
      }),
      provisionCustomer,
      createOrder,
    });

    const result = await service.placeCustomerOrder(
      new Headers(),
      SAMPLE_ORDER_INPUT,
    );

    expect(provisionCustomer).toHaveBeenCalledWith("user-1");
    expect(createOrder).toHaveBeenCalledWith("cust-1", SAMPLE_ORDER_INPUT);
    expect(result).toEqual({ kind: "ok", order: persisted });
  });

  it("returns unavailable when order creation throws", async () => {
    const service = createOrderService({
      readActor: vi.fn().mockResolvedValue({
        kind: "authenticated",
        actor: { userId: "user-1", emailVerified: true },
      }),
      provisionCustomer: vi
        .fn()
        .mockResolvedValue({ customerId: "cust-1", userId: "user-1" }),
      createOrder: vi.fn().mockRejectedValue(new Error("db connection lost")),
    });

    const result = await service.placeCustomerOrder(
      new Headers(),
      SAMPLE_ORDER_INPUT,
    );
    expect(result).toEqual({ kind: "unavailable" });
  });
});
