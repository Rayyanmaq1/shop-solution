import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderToInvoice } from "../server/repositories/invoice-repository";

const invoiceRepo = {
  loadOrderToInvoice: vi.fn(),
  findInvoiceByOrderId: vi.fn(),
  findPaidOrderIdsWithoutInvoice: vi.fn(),
  insertInvoice: vi.fn(),
  findInvoiceByNumber: vi.fn(),
  findInvoices: vi.fn(),
  deleteAllInvoices: vi.fn(),
};
vi.mock("../server/repositories/invoice-repository", () => invoiceRepo);

const paymentRepo = {
  findPaymentsToApprove: vi.fn(),
  approvePaymentWithInvoice: vi.fn(),
  rejectPendingPayment: vi.fn(),
  loadShipmentRequest: vi.fn(),
};
vi.mock("../server/repositories/payment-repository", () => paymentRepo);

const requestShipment = vi.fn();
vi.mock("../server/repositories/logistics-client", () => ({ requestShipment }));

const { approvePayment, rejectPayment, listPaymentsToApprove } =
  await import("../server/services/payments");

// Story step k: M1 59.90 with Marketing's stored 5.99 off -> 5391, VAT 861
// (expected.py share 5391 19 119). Storefront saved the payment as PENDING.
function pendingOrder(overrides: Partial<OrderToInvoice> = {}): OrderToInvoice {
  return {
    customerId: "cus-1",
    paidMinor: 0,
    pendingPayment: { paymentId: "pay-1", amountMinor: 5_391 },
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
    },
    ...overrides,
  };
}

const invoiceRow = {
  number: "INV-200002",
  orderId: "O-200002",
  currency: "EUR",
  issuedAt: new Date("2026-12-02T10:00:00Z"),
  netMinor: 4_530,
  taxMinor: 861,
  grossMinor: 5_391,
  lines: [],
  order: {
    customerId: "cus-1",
    taxTotalMinor: 861,
    payments: [
      {
        id: "pay-1",
        amountMinor: 5_391,
        provider: "card",
        providerReference: "PAY-1",
        confirmedAt: new Date(),
        refunds: [],
      },
    ],
    shipment: null,
  },
};

const shipmentData = {
  orderId: "O-200002",
  customerId: "cus-1",
  shippingMethodId: "STANDARD",
  paymentReference: "PAY-1",
  address: {
    recipientName: "Lea",
    street: "Hauptstr. 5",
    postalCode: "94469",
    city: "Deggendorf",
    country: "DE",
  },
  hasShipment: false,
};

beforeEach(() => {
  for (const fn of [
    ...Object.values(invoiceRepo),
    ...Object.values(paymentRepo),
    requestShipment,
  ])
    fn.mockReset();
  invoiceRepo.findInvoiceByOrderId.mockResolvedValue(invoiceRow);
  paymentRepo.loadShipmentRequest.mockResolvedValue(shipmentData);
  requestShipment.mockResolvedValue({ kind: "created", shipmentId: "S-1001" });
});

describe("approvePayment (story steps f, g, k)", () => {
  it("confirms the payment, writes the invoice in the same step, then releases the order to Logistics", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(pendingOrder());
    paymentRepo.approvePaymentWithInvoice.mockResolvedValue("approved");

    const result = await approvePayment("O-200002");

    expect(paymentRepo.approvePaymentWithInvoice).toHaveBeenCalledWith(
      "O-200002",
      "pay-1",
      expect.objectContaining({
        number: "INV-200002",
        grossMinor: 5_391,
        taxMinor: 861,
      }),
    );
    expect(requestShipment).toHaveBeenCalledWith(shipmentData);
    expect(result).toMatchObject({
      ok: true,
      data: {
        approved: true,
        invoice: { invoiceId: "INV-200002" },
        shipment: { kind: "created", shipmentId: "S-1001" },
      },
    });
  });

  it("is safe to repeat: an approved order returns its invoice and only retries the shipment", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(
      pendingOrder({
        pendingPayment: null,
        paidMinor: 5_391,
        existingInvoiceNumber: "INV-200002",
      }),
    );
    const result = await approvePayment("O-200002");
    expect(paymentRepo.approvePaymentWithInvoice).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, data: { approved: false } });
  });

  it("keeps the approval when Logistics cannot be reached", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(pendingOrder());
    paymentRepo.approvePaymentWithInvoice.mockResolvedValue("approved");
    requestShipment.mockResolvedValue({ kind: "unavailable", message: "down" });
    expect(await approvePayment("O-200002")).toMatchObject({
      ok: true,
      data: { approved: true, shipment: { kind: "unavailable" } },
    });
  });

  it("refuses an order without a pending payment", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(
      pendingOrder({ pendingPayment: null }),
    );
    expect(await approvePayment("O-200002")).toMatchObject({
      ok: false,
      status: 409,
      code: "NO_PENDING_PAYMENT",
    });
    expect(paymentRepo.approvePaymentWithInvoice).not.toHaveBeenCalled();
  });

  it("refuses a payment that does not equal the order total", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(
      pendingOrder({
        pendingPayment: { paymentId: "pay-1", amountMinor: 5_390 },
      }),
    );
    expect(await approvePayment("O-200002")).toMatchObject({
      ok: false,
      status: 422,
      code: "AMOUNT_MISMATCH",
    });
    expect(paymentRepo.approvePaymentWithInvoice).not.toHaveBeenCalled();
  });

  it("refuses an order whose amounts do not add up, so the payment stays pending", async () => {
    const order = pendingOrder();
    order.order.lines[0].discountMinor = 0;
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(order);
    expect(await approvePayment("O-200002")).toMatchObject({
      ok: false,
      status: 422,
      code: "DISCOUNT_NOT_ALLOCATED",
    });
    expect(paymentRepo.approvePaymentWithInvoice).not.toHaveBeenCalled();
    expect(requestShipment).not.toHaveBeenCalled();
  });

  it("answers 409 when someone else decided the payment meanwhile", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(pendingOrder());
    paymentRepo.approvePaymentWithInvoice.mockResolvedValue("not_pending");
    expect(await approvePayment("O-200002")).toMatchObject({
      ok: false,
      status: 409,
    });
    expect(requestShipment).not.toHaveBeenCalled();
  });

  it("answers 404, 422 and 503 for unknown orders, bad IDs and a broken database", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(null);
    expect(await approvePayment("O-404")).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(await approvePayment("")).toMatchObject({ ok: false, status: 422 });
    invoiceRepo.loadOrderToInvoice.mockRejectedValue(new Error("down"));
    expect(await approvePayment("O-1")).toMatchObject({
      ok: false,
      status: 503,
    });
  });
});

describe("rejectPayment", () => {
  it("marks the pending payment FAILED: no invoice, no shipment", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(pendingOrder());
    paymentRepo.rejectPendingPayment.mockResolvedValue(true);
    expect(await rejectPayment("O-200002")).toEqual({
      ok: true,
      data: { orderId: "O-200002" },
    });
    expect(paymentRepo.rejectPendingPayment).toHaveBeenCalledWith(
      "O-200002",
      "pay-1",
    );
    expect(requestShipment).not.toHaveBeenCalled();
  });

  it("refuses when nothing is pending, or the order is already invoiced", async () => {
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(
      pendingOrder({ pendingPayment: null }),
    );
    expect(await rejectPayment("O-200002")).toMatchObject({
      ok: false,
      status: 409,
    });
    invoiceRepo.loadOrderToInvoice.mockResolvedValue(
      pendingOrder({ existingInvoiceNumber: "INV-200002" }),
    );
    expect(await rejectPayment("O-200002")).toMatchObject({
      ok: false,
      status: 409,
    });
    expect(paymentRepo.rejectPendingPayment).not.toHaveBeenCalled();
  });
});

describe("listPaymentsToApprove", () => {
  it("lists the waiting payments, or 503 when the database fails", async () => {
    paymentRepo.findPaymentsToApprove.mockResolvedValue([{ orderId: "O-1" }]);
    expect(await listPaymentsToApprove()).toEqual({
      ok: true,
      data: [{ orderId: "O-1" }],
    });
    paymentRepo.findPaymentsToApprove.mockRejectedValue(new Error("down"));
    expect(await listPaymentsToApprove()).toMatchObject({
      ok: false,
      status: 503,
    });
  });
});
