import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  offerItem: { findMany: vi.fn() },
  shippingMethod: { upsert: vi.fn() },
  $transaction: vi.fn(),
}));

const validateDiscount = vi.hoisted(() => vi.fn());
const ensureShippingMethod = vi.hoisted(() => vi.fn());

vi.mock("@/server/db", () => ({ db }));
vi.mock("@/features/marketing/server", () => ({ validateDiscount }));
vi.mock("@/features/logistics/server", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/logistics/server")>();
  return {
    ...actual,
    ensureShippingMethod,
  };
});

import { createPersistedCustomerOrder } from "../server/repositories/order-repository";
import { fetchShippingMethods } from "../utils/mock-api";
import type { PlaceOrderInput } from "../schemas/order.schema";

const ORDER_INPUT: PlaceOrderInput = {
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
  items: [{ productId: "prod-1", offerItemId: "item-1", quantity: 1 }],
};

describe("fetchShippingMethods", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls /api/v1/logistics/shipping-methods without query params and maps Logistics options", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            code: "STANDARD",
            carrierCode: "DHL",
            name: "Standard delivery",
            description: "Delivered by DHL in 2 to 4 working days.",
            estimatedDeliveryDays: { min: 2, max: 4 },
            price: { amountMinor: 499, currency: "EUR" },
          },
          {
            code: "EXPRESS",
            carrierCode: "UPS",
            name: "Express delivery",
            description: "Delivered by UPS in 1 to 1 working days.",
            estimatedDeliveryDays: { min: 1, max: 1 },
            price: { amountMinor: 1299, currency: "EUR" },
          },
        ],
      }),
    } as Response);

    const methods = await fetchShippingMethods({
      country: "Germany",
      postcode: "10115",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/logistics/shipping-methods",
      { cache: "no-store" },
    );
    expect(methods).toEqual([
      {
        id: "STANDARD",
        code: "STANDARD",
        carrier: "DHL",
        label: "Standard delivery",
        description: "Delivered by DHL in 2 to 4 working days.",
        price: 4.99,
        estimatedDelivery: "2–4 business days",
      },
      {
        id: "EXPRESS",
        code: "EXPRESS",
        carrier: "UPS",
        label: "Express delivery",
        description: "Delivered by UPS in 1 to 1 working days.",
        price: 12.99,
        estimatedDelivery: "1 business day",
      },
    ]);
  });

  it("throws when Logistics endpoint returns an error status", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 503,
    } as Response);

    await expect(fetchShippingMethods()).rejects.toThrow(
      "Shipping options unavailable from Logistics service",
    );
  });
});

describe("createPersistedCustomerOrder Logistics ensureShippingMethod", () => {
  beforeEach(() => {
    db.offerItem.findMany.mockReset();
    db.shippingMethod.upsert.mockReset();
    db.$transaction.mockReset();
    validateDiscount.mockReset();
    ensureShippingMethod.mockReset();

    db.offerItem.findMany.mockResolvedValue([
      {
        id: "item-1",
        priceMinor: 2500,
        productVariant: { label: "Default" },
        offer: {
          id: "offer-1",
          sellerId: "seller-1",
          seller: { displayName: "Campus Shop" },
          product: {
            id: "prod-1",
            name: "Notebook",
            categoryId: "cat-1",
            category: { slug: "stationery" },
          },
        },
      },
    ]);
    validateDiscount.mockResolvedValue({ valid: false, discountTotal: 0 });
  });

  it("delegates ShippingMethod to Logistics ensureShippingMethod inside the transaction", async () => {
    ensureShippingMethod.mockResolvedValue({
      id: "STANDARD",
      carrierCode: "DHL",
      name: "Standard delivery",
      minDeliveryDays: 2,
      maxDeliveryDays: 4,
      priceMinor: 499,
      currency: "EUR",
      active: true,
    });

    const tx = {
      cart: {
        findFirst: vi.fn().mockResolvedValue({ id: "cart-1" }),
        create: vi.fn(),
      },
      cartItem: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      order: {
        create: vi.fn().mockResolvedValue({
          id: "O-123456",
          customerId: "cust-1",
          cartId: "cart-1",
          currency: "EUR",
          itemsSubtotalMinor: 2500,
          shippingMinor: 499,
          discountTotalMinor: 0,
          taxTotalMinor: 479,
          grandTotalMinor: 2999,
          placedAt: new Date("2026-12-05T12:00:00.000Z"),
        }),
      },
      orderEvent: {
        create: vi.fn().mockResolvedValue({}),
      },
    };
    db.$transaction.mockImplementation(async (fn) => fn(tx));

    const result = await createPersistedCustomerOrder("cust-1", ORDER_INPUT);

    expect(db.shippingMethod.upsert).not.toHaveBeenCalled();
    expect(ensureShippingMethod).toHaveBeenCalledWith(tx, "STANDARD");
    expect(result).toMatchObject({
      persisted: true,
      shippingMinor: 499,
      grandTotalMinor: 2999,
      currency: "EUR",
    });
  });
});
