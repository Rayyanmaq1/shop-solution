// The invoice PDF service: Storefront's call for the customer's order page, with
// Accounting's own ownership check, and the staff call by invoice number.
import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = {
  findInvoiceDocument: vi.fn(),
  loadOrderToInvoice: vi.fn(),
  findPaidOrderIdsWithoutInvoice: vi.fn(),
  insertInvoice: vi.fn(),
  findInvoiceByNumber: vi.fn(),
  findInvoiceByOrderId: vi.fn(),
  findInvoices: vi.fn(),
  deleteAllInvoices: vi.fn(),
};
vi.mock("../server/repositories/invoice-repository", () => repo);

const { getInvoicePdf, getInvoicePdfForOrder } =
  await import("../server/services/invoice-pdf");
const { toInvoiceDocument } = await import("../server/services/invoices");

// Story step k as stored: M1 59.90 with 5.99 off, VAT 861 (expected.py share 5391 19 119).
function storedInvoice(overrides: { customerId?: string } = {}) {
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
          sellerDisplayName: "Tech Seller",
          discounts: [{ amountMinor: 599, discount: { reversedAt: null } }],
        },
      },
    ],
    order: {
      customerId: overrides.customerId ?? "cus-1",
      taxTotalMinor: 861,
      placedAt: new Date("2026-12-02T09:58:00Z"),
      deliveryAddress: {
        recipientName: "Lea Hoffmann",
        street: "Hauptstr. 5",
        postalCode: "94469",
        city: "Deggendorf",
        country: "DE",
      },
      payments: [
        {
          id: "pay-1",
          amountMinor: 5_391,
          provider: "card",
          providerReference: "PAY-200002-a1",
          confirmedAt: new Date("2026-12-02T09:59:00Z"),
          refunds: [
            {
              amountMinor: 1_000,
              recordedAt: new Date("2026-12-05T08:00:00Z"),
              reason: null,
            },
          ],
        },
      ],
      shipment: null,
    },
  };
}

const ascii = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

beforeEach(() => {
  for (const fn of Object.values(repo)) fn.mockReset();
});

describe("getInvoicePdfForOrder (Storefront's order page)", () => {
  it("returns the customer's invoice as a PDF file", async () => {
    repo.findInvoiceDocument.mockResolvedValue(storedInvoice());
    const result = await getInvoicePdfForOrder({
      orderId: "O-200002",
      customerId: "cus-1",
    });
    expect(repo.findInvoiceDocument).toHaveBeenCalledWith({
      orderId: "O-200002",
    });
    expect(result).toMatchObject({
      ok: true,
      data: {
        invoiceId: "INV-200002",
        fileName: "INV-200002.pdf",
        contentType: "application/pdf",
      },
    });
    if (!result.ok) return;
    const file = ascii(result.data.bytes);
    expect(file.startsWith("%PDF-1.4")).toBe(true);
    expect(file).toContain("(Lea Hoffmann) Tj");
    expect(file).toContain("(Refunds) Tj");
  });

  it("answers 404 for another customer's invoice, like for a missing one", async () => {
    repo.findInvoiceDocument.mockResolvedValue(
      storedInvoice({ customerId: "cus-2" }),
    );
    const other = await getInvoicePdfForOrder({
      orderId: "O-200002",
      customerId: "cus-1",
    });
    repo.findInvoiceDocument.mockResolvedValue(null);
    const missing = await getInvoicePdfForOrder({
      orderId: "O-200003",
      customerId: "cus-1",
    });
    for (const result of [other, missing])
      expect(result).toMatchObject({
        ok: false,
        status: 404,
        code: "NOT_FOUND",
      });
  });

  it.each([
    [{ orderId: "O-1" }],
    [{ orderId: "", customerId: "cus-1" }],
    [{ orderId: "O-1", customerId: "cus-1", extra: true }],
    ["O-1"],
    [null],
  ])("rejects %j without reading the database", async (input) => {
    expect(await getInvoicePdfForOrder(input)).toMatchObject({
      ok: false,
      status: 422,
      code: "VALIDATION_ERROR",
    });
    expect(repo.findInvoiceDocument).not.toHaveBeenCalled();
  });

  it("answers 503 when the database fails", async () => {
    repo.findInvoiceDocument.mockRejectedValue(new Error("connection refused"));
    expect(
      await getInvoicePdfForOrder({ orderId: "O-1", customerId: "cus-1" }),
    ).toMatchObject({ ok: false, status: 503, code: "ACCOUNTING_UNAVAILABLE" });
  });
});

describe("getInvoicePdf (Accounting staff)", () => {
  it("finds the invoice by number", async () => {
    repo.findInvoiceDocument.mockResolvedValue(storedInvoice());
    expect(await getInvoicePdf("INV-200002")).toMatchObject({
      ok: true,
      data: { fileName: "INV-200002.pdf" },
    });
    expect(repo.findInvoiceDocument).toHaveBeenCalledWith({
      number: "INV-200002",
    });
  });

  it("answers 422 for a number without INV- and 404 for an unknown one", async () => {
    expect(await getInvoicePdf("O-200002")).toMatchObject({ status: 422 });
    repo.findInvoiceDocument.mockResolvedValue(null);
    expect(await getInvoicePdf("INV-404")).toMatchObject({ status: 404 });
  });
});

describe("toInvoiceDocument", () => {
  it("adds the stored address, order date, sellers and refunds to the invoice", () => {
    const document = toInvoiceDocument(storedInvoice() as never);
    expect(document).toMatchObject({
      orderPlacedAt: "2026-12-02T09:58:00.000Z",
      invoiceAddress: { recipientName: "Lea Hoffmann", country: "DE" },
      sellerByLineNumber: { 1: "Tech Seller" },
      refunds: [
        {
          amountMinor: 1_000,
          recordedAt: "2026-12-05T08:00:00.000Z",
          reason: null,
        },
      ],
      invoice: {
        invoiceId: "INV-200002",
        grossTotalMinor: 5_391,
        paymentStatus: "partially_refunded",
      },
    });
  });
});
