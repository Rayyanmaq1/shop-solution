import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderToInvoice } from "../server/repositories/invoice-repository";

const repo = {
  loadOrderToInvoice: vi.fn(),
  findPaidOrderIdsWithoutInvoice: vi.fn(),
  insertInvoice: vi.fn(),
  findInvoiceByNumber: vi.fn(),
  findInvoiceByOrderId: vi.fn(),
  findInvoices: vi.fn(),
  deleteAllInvoices: vi.fn(),
};
vi.mock("../server/repositories/invoice-repository", () => repo);

const {
  invoiceOrder,
  invoicePaidOrders,
  listInvoices,
  getInvoice,
  getInvoiceForOrder,
  resetAccounting,
  toInvoice,
} = await import("../server/services/invoices");

// Story step k: M1 59.90 with Marketing's stored 5.99 off, shipping free. VAT 861
// (expected.py share 5391 19 119).
function paidOrder(
  overrides: Partial<OrderToInvoice["order"]> = {},
  paidMinor = 5_391,
): OrderToInvoice {
  return {
    customerId: "cus-1",
    paidMinor,
    pendingPayment: null,
    existingInvoiceNumber: null,
    order: {
      orderId: "O-200002",
      currency: "EUR",
      shippingMinor: 0,
      shippingLabel: "Standard",
      shippingDiscountMinor: 0,
      discountTotalMinor: 599,
      grandTotalMinor: 5_391,
      lines: [
        {
          orderLineId: "line-1",
          productName: "Wireless mouse M1",
          variantLabel: "",
          quantity: 1,
          unitPriceMinor: 5_990,
          taxRateBasisPoints: 1_900,
          discountMinor: 599,
        },
      ],
      ...overrides,
    },
  };
}

function invoiceRow(overrides: Record<string, unknown> = {}) {
  return {
    number: "INV-200002",
    orderId: "O-200002",
    currency: "EUR",
    issuedAt: new Date("2026-12-02T10:00:00Z"),
    netMinor: 4_530,
    taxMinor: 861,
    grossMinor: 5_391,
    lines: [
      {
        lineNumber: 1,
        orderLineId: "line-1",
        description: "Wireless mouse M1",
        quantity: 1,
        taxRateBasisPoints: 1_900,
        netMinor: 4_530,
        taxMinor: 861,
        grossMinor: 5_391,
        orderLine: {
          unitPriceMinor: 5_990,
          discounts: [
            { amountMinor: 599, discount: { reversedAt: null } },
            { amountMinor: 100, discount: { reversedAt: new Date() } },
          ],
        },
      },
    ],
    order: {
      customerId: "cus-1",
      taxTotalMinor: 860,
      payments: [
        {
          id: "pay-1",
          amountMinor: 5_391,
          provider: "card",
          providerReference: "PAY-200002-a1",
          confirmedAt: new Date("2026-12-02T09:59:00Z"),
          refunds: [],
        },
      ],
      shipment: null,
    },
    ...overrides,
  };
}

beforeEach(() => {
  for (const fn of Object.values(repo)) fn.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("invoiceOrder (story steps f, k)", () => {
  it("writes the computed invoice for a paid order and returns it", async () => {
    repo.loadOrderToInvoice.mockResolvedValue(paidOrder());
    repo.insertInvoice.mockResolvedValue("created");
    repo.findInvoiceByOrderId.mockResolvedValue(invoiceRow());

    const result = await invoiceOrder("O-200002");

    expect(repo.insertInvoice).toHaveBeenCalledWith("O-200002", {
      number: "INV-200002",
      currency: "EUR",
      netMinor: 4_530,
      taxMinor: 861,
      grossMinor: 5_391,
      lines: [
        {
          lineNumber: 1,
          orderLineId: "line-1",
          description: "Wireless mouse M1",
          quantity: 1,
          taxRateBasisPoints: 1_900,
          netMinor: 4_530,
          taxMinor: 861,
          grossMinor: 5_391,
        },
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      data: { created: true, invoice: { invoiceId: "INV-200002" } },
    });
  });

  it("returns the existing invoice without writing again (safe to call twice)", async () => {
    repo.loadOrderToInvoice.mockResolvedValue({
      ...paidOrder(),
      existingInvoiceNumber: "INV-200002",
    });
    repo.findInvoiceByOrderId.mockResolvedValue(invoiceRow());
    const result = await invoiceOrder("O-200002");
    expect(repo.insertInvoice).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, data: { created: false } });
  });

  it("treats a lost race (invoice written meanwhile) as not created", async () => {
    repo.loadOrderToInvoice.mockResolvedValue(paidOrder());
    repo.insertInvoice.mockResolvedValue("exists");
    repo.findInvoiceByOrderId.mockResolvedValue(invoiceRow());
    expect(await invoiceOrder("O-200002")).toMatchObject({
      ok: true,
      data: { created: false },
    });
  });

  it("answers 404 for an unknown order", async () => {
    repo.loadOrderToInvoice.mockResolvedValue(null);
    expect(await invoiceOrder("O-404")).toMatchObject({
      ok: false,
      status: 404,
      code: "NOT_FOUND",
    });
  });

  it("gives an order without a full confirmed payment no invoice (step l)", async () => {
    repo.loadOrderToInvoice.mockResolvedValue(paidOrder({}, 0));
    expect(await invoiceOrder("O-200003")).toMatchObject({
      ok: false,
      status: 409,
      code: "NOT_PAID",
    });
    repo.loadOrderToInvoice.mockResolvedValue(paidOrder({}, 5_390));
    expect(await invoiceOrder("O-200003")).toMatchObject({
      ok: false,
      code: "NOT_PAID",
    });
    expect(repo.insertInvoice).not.toHaveBeenCalled();
  });

  it("writes nothing when the stored discount is not allocated to lines", async () => {
    const order = paidOrder();
    order.order.lines[0].discountMinor = 0;
    repo.loadOrderToInvoice.mockResolvedValue(order);
    expect(await invoiceOrder("O-200002")).toMatchObject({
      ok: false,
      status: 422,
      code: "DISCOUNT_NOT_ALLOCATED",
    });
    expect(repo.insertInvoice).not.toHaveBeenCalled();
  });

  it.each(["", " ", "x".repeat(65), 42, null])(
    "rejects the order ID %j without touching the database",
    async (id) => {
      expect(await invoiceOrder(id)).toMatchObject({
        ok: false,
        status: 422,
        code: "VALIDATION_ERROR",
      });
      expect(repo.loadOrderToInvoice).not.toHaveBeenCalled();
    },
  );

  it("answers 503 when the database fails", async () => {
    repo.loadOrderToInvoice.mockRejectedValue(new Error("connection refused"));
    expect(await invoiceOrder("O-1")).toMatchObject({
      ok: false,
      status: 503,
      code: "ACCOUNTING_UNAVAILABLE",
    });
  });
});

describe("invoicePaidOrders (safety net)", () => {
  it("invoices every paid order without invoice and lists the ones it cannot", async () => {
    repo.findPaidOrderIdsWithoutInvoice.mockResolvedValue([
      "O-1",
      "O-2",
      "O-3",
    ]);
    const broken = paidOrder({ orderId: "O-2" });
    broken.order.lines[0].discountMinor = 0;
    repo.loadOrderToInvoice.mockImplementation(async (id: string) =>
      id === "O-2"
        ? broken
        : id === "O-3"
          ? paidOrder({ orderId: "O-3" }, 0)
          : paidOrder({ orderId: id }),
    );
    repo.insertInvoice.mockResolvedValue("created");
    repo.findInvoiceByOrderId.mockResolvedValue(
      invoiceRow({ number: "INV-1", orderId: "O-1" }),
    );

    const result = await invoicePaidOrders();
    expect(result).toMatchObject({
      ok: true,
      data: {
        created: ["INV-1"],
        problems: [{ orderId: "O-2", code: "DISCOUNT_NOT_ALLOCATED" }],
      },
    });
  });
});

describe("reading invoices (step o)", () => {
  it("maps the stored invoice: discount, payment, checkout VAT, no shipment yet", () => {
    expect(toInvoice(invoiceRow() as never)).toEqual({
      invoiceId: "INV-200002",
      orderId: "O-200002",
      customerId: "cus-1",
      currency: "EUR",
      issuedAt: "2026-12-02T10:00:00.000Z",
      netTotalMinor: 4_530,
      vatTotalMinor: 861,
      grossTotalMinor: 5_391,
      discountTotalMinor: 599,
      checkoutVatMinor: 860,
      paymentStatus: "paid",
      shipmentStatus: null,
      shipmentId: null,
      lines: [
        {
          lineNumber: 1,
          orderLineId: "line-1",
          description: "Wireless mouse M1",
          quantity: 1,
          unitPriceMinor: 5_990,
          discountMinor: 599,
          netMinor: 4_530,
          vatRatePercent: 19,
          vatMinor: 861,
          grossMinor: 5_391,
        },
      ],
      payments: [
        {
          paymentId: "pay-1",
          amountMinor: 5_391,
          provider: "card",
          providerReference: "PAY-200002-a1",
          confirmedAt: "2026-12-02T09:59:00.000Z",
        },
      ],
    });
  });

  it("shows a fully refunded invoice as refunded", () => {
    const row = invoiceRow();
    row.order.payments[0].refunds = [{ amountMinor: 5_391 }] as never;
    expect(toInvoice(row as never).paymentStatus).toBe("refunded");
  });

  it("shows a partly refunded invoice as partially refunded, its amounts unchanged", () => {
    const row = invoiceRow();
    row.order.payments[0].refunds = [{ amountMinor: 1_000 }] as never;
    expect(toInvoice(row as never)).toMatchObject({
      paymentStatus: "partially_refunded",
      grossTotalMinor: 5_391,
      vatTotalMinor: 861,
    });
  });

  it("lists invoices filtered by customer and payment status", async () => {
    repo.findInvoices.mockResolvedValue([invoiceRow()]);
    const paid = await listInvoices({
      customerId: "cus-1",
      paymentStatus: "paid",
    });
    expect(repo.findInvoices).toHaveBeenCalledWith({
      customerId: "cus-1",
      paymentStatus: "paid",
    });
    expect(paid).toMatchObject({
      ok: true,
      data: [{ invoiceId: "INV-200002", grossTotalMinor: 5_391 }],
    });
    expect(await listInvoices({ paymentStatus: "open" })).toEqual({
      ok: true,
      data: [],
    });
  });

  it("rejects unknown filters and invoice numbers without INV-", async () => {
    expect(await listInvoices({ evil: 1 })).toMatchObject({
      ok: false,
      status: 422,
    });
    expect(await getInvoice("O-1")).toMatchObject({ ok: false, status: 422 });
    expect(repo.findInvoiceByNumber).not.toHaveBeenCalled();
  });

  it("answers 404 for an order without invoice", async () => {
    repo.findInvoiceByOrderId.mockResolvedValue(null);
    expect(await getInvoiceForOrder("O-200003")).toMatchObject({
      ok: false,
      status: 404,
    });
  });
});

describe("resetAccounting", () => {
  it("exists only with ENABLE_TEST_RESET=true and never in production", async () => {
    repo.deleteAllInvoices.mockResolvedValue(3);
    vi.stubEnv("ENABLE_TEST_RESET", "false");
    expect(await resetAccounting()).toMatchObject({ ok: false, status: 404 });
    vi.stubEnv("ENABLE_TEST_RESET", "true");
    vi.stubEnv("NODE_ENV", "production");
    expect(await resetAccounting()).toMatchObject({ ok: false, status: 404 });
    expect(repo.deleteAllInvoices).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "test");
    expect(await resetAccounting()).toEqual({
      ok: true,
      data: { deletedInvoices: 3 },
    });
  });
});
