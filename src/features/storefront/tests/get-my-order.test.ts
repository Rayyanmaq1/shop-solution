import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolveShopCustomer: vi.fn(),
  findFirst: vi.fn(),
  getInvoiceForOrder: vi.fn(),
  getOrderThumbnails: vi.fn(),
  getOrderDelivery: vi.fn(),
}));

vi.mock("@/features/admin-identity/server", () => ({
  resolveShopCustomer: mocks.resolveShopCustomer,
}));
vi.mock("@/features/accounting/server", () => ({
  getInvoiceForOrder: mocks.getInvoiceForOrder,
}));
vi.mock("@/server/db", () => ({
  db: { order: { findFirst: mocks.findFirst } },
}));
vi.mock("../server/actions/get-order-thumbnails", () => ({
  getOrderThumbnails: mocks.getOrderThumbnails,
}));
vi.mock("../server/actions/get-order-delivery", () => ({
  getOrderDelivery: mocks.getOrderDelivery,
}));

import { getMyOrder } from "../server/actions/get-my-order";

const ACTOR = { userId: "user-1", emailVerified: true };

const ROW = {
  id: "O-123456",
  status: "PLACED",
  currency: "EUR",
  itemsSubtotalMinor: 5000,
  shippingMinor: 399,
  discountTotalMinor: 500,
  taxTotalMinor: 782,
  grandTotalMinor: 4899,
  placedAt: new Date("2026-12-01T17:00:00.000Z"),
  shippingMethod: {
    name: "Standard Parcel Delivery",
    minDeliveryDays: 3,
    maxDeliveryDays: 5,
  },
  deliveryAddress: null,
  lines: [
    {
      id: "line-1",
      productName: "Desk lamp",
      variantLabel: "Matte black",
      sellerDisplayName: "Campus Goods",
      quantity: 2,
      unitPriceMinor: 2500,
      totalMinor: 5000,
      offerItemId: "item-lamp",
      offerItem: { offerId: "offer-lamp" },
      discounts: [{ amountMinor: 300 }, { amountMinor: 200 }],
    },
  ],
  discounts: [
    {
      label: "Winter 10",
      appliedMinor: 500,
      reversedAt: new Date("2026-12-02T10:00:00.000Z"),
    },
  ],
  payments: [
    {
      provider: "PayPal",
      status: "CONFIRMED",
      amountMinor: 4899,
      createdAt: new Date("2026-12-01T17:00:00.000Z"),
      confirmedAt: new Date("2026-12-01T17:02:00.000Z"),
      refunds: [
        { amountMinor: 1000, recordedAt: new Date("2026-12-02T09:00:00.000Z") },
      ],
    },
  ],
};

const INVOICE = {
  invoiceId: "INV-123456",
  orderId: "O-123456",
  customerId: "cust-1",
  issuedAt: "2026-12-02T09:00:00.000Z",
};

function signedIn(customerId: string | null = "cust-1") {
  mocks.resolveShopCustomer.mockResolvedValue({
    kind: "authenticated",
    actor: ACTOR,
    customerId,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  signedIn();
  mocks.findFirst.mockResolvedValue(ROW);
  mocks.getInvoiceForOrder.mockResolvedValue({ ok: true, data: INVOICE });
  mocks.getOrderThumbnails.mockResolvedValue(
    new Map([["item-lamp", "/img/lamp.jpg"]]),
  );
  mocks.getOrderDelivery.mockResolvedValue({ state: "preparing" });
});

describe("getMyOrder", () => {
  it("rejects anonymous callers without reading the order", async () => {
    mocks.resolveShopCustomer.mockResolvedValue({ kind: "anonymous" });

    expect(await getMyOrder(new Headers(), "O-123456")).toEqual({
      kind: "unauthenticated",
    });
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.getInvoiceForOrder).not.toHaveBeenCalled();
  });

  it("reads the order scoped to the session customer, as stored", async () => {
    const result = await getMyOrder(new Headers(), " O-123456 ");

    expect(mocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "O-123456", customerId: "cust-1" },
      }),
    );
    expect(mocks.getInvoiceForOrder).toHaveBeenCalledWith("O-123456");
    expect(result).toEqual({
      kind: "ok",
      order: {
        id: "O-123456",
        status: "PLACED",
        currency: "EUR",
        itemsSubtotalMinor: 5000,
        shippingMinor: 399,
        discountTotalMinor: 500,
        taxTotalMinor: 782,
        grandTotalMinor: 4899,
        placedAt: "2026-12-01T17:00:00.000Z",
        shippingMethod: ROW.shippingMethod,
        deliveryAddress: null,
        lines: [
          {
            id: "line-1",
            productName: "Desk lamp",
            variantLabel: "Matte black",
            sellerDisplayName: "Campus Goods",
            quantity: 2,
            unitPriceMinor: 2500,
            totalMinor: 5000,
            discountMinor: 500,
            thumbnailUrl: "/img/lamp.jpg",
          },
        ],
        discounts: [
          {
            label: "Winter 10",
            appliedMinor: 500,
            reversedAt: "2026-12-02T10:00:00.000Z",
          },
        ],
        payments: [
          {
            method: "PayPal",
            status: "CONFIRMED",
            amountMinor: 4899,
            refundedMinor: 1000,
            createdAt: "2026-12-01T17:00:00.000Z",
            confirmedAt: "2026-12-01T17:02:00.000Z",
            refunds: [
              { amountMinor: 1000, recordedAt: "2026-12-02T09:00:00.000Z" },
            ],
          },
        ],
      },
      invoice: {
        kind: "issued",
        invoiceNumber: "INV-123456",
        issuedAt: "2026-12-02T09:00:00.000Z",
        pdfAvailable: false,
      },
      delivery: { state: "preparing" },
    });
    expect(mocks.getOrderDelivery).toHaveBeenCalledWith("O-123456");
  });

  it("does not ask Logistics before Accounting confirmed the payment", async () => {
    mocks.findFirst.mockResolvedValue({
      ...ROW,
      payments: [{ ...ROW.payments[0], status: "PENDING", confirmedAt: null }],
    });

    const result = await getMyOrder(new Headers(), "O-123456");

    expect(result).toMatchObject({
      kind: "ok",
      delivery: { state: "not_requested" },
    });
    expect(mocks.getOrderDelivery).not.toHaveBeenCalled();
  });

  it("returns not_found for another customer's order without asking other teams", async () => {
    // The customer-scoped query finds nothing for someone else's order.
    mocks.findFirst.mockResolvedValue(null);

    expect(await getMyOrder(new Headers(), "O-999999")).toEqual({
      kind: "not_found",
    });
    expect(mocks.getInvoiceForOrder).not.toHaveBeenCalled();
    expect(mocks.getOrderThumbnails).not.toHaveBeenCalled();
    expect(mocks.getOrderDelivery).not.toHaveBeenCalled();
  });

  it.each([
    [{ ok: false, status: 404, code: "NOT_FOUND" }, { kind: "not_issued" }],
    [
      { ok: false, status: 503, code: "ACCOUNTING_UNAVAILABLE" },
      { kind: "unavailable" },
    ],
    [
      { ok: true, data: { ...INVOICE, customerId: "cust-2" } },
      { kind: "unavailable" },
    ],
    [
      { ok: true, data: { ...INVOICE, orderId: "O-654321" } },
      { kind: "unavailable" },
    ],
  ])("maps Accounting's answer %j to %j", async (answer, invoice) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getInvoiceForOrder.mockResolvedValue(answer);

    expect(await getMyOrder(new Headers(), "O-123456")).toMatchObject({
      kind: "ok",
      invoice,
    });
  });

  it("keeps the order page when the invoice lookup throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getInvoiceForOrder.mockRejectedValue(new Error("db down"));

    expect(await getMyOrder(new Headers(), "O-123456")).toMatchObject({
      kind: "ok",
      invoice: { kind: "unavailable" },
    });
  });

  it("returns not_found for a user without a customer record", async () => {
    signedIn(null);

    expect(await getMyOrder(new Headers(), "O-123456")).toEqual({
      kind: "not_found",
    });
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it.each(["", "   ", "../O-1", "O-1;DROP", "x".repeat(129), 42])(
    "treats malformed order id %j as not found without querying",
    async (orderId) => {
      expect(await getMyOrder(new Headers(), orderId)).toEqual({
        kind: "not_found",
      });
      expect(mocks.findFirst).not.toHaveBeenCalled();
    },
  );

  it("maps a database failure to unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findFirst.mockRejectedValue(new Error("connection lost"));

    expect(await getMyOrder(new Headers(), "O-123456")).toEqual({
      kind: "unavailable",
    });
  });
});
