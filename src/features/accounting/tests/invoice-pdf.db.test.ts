// The customer's invoice PDF and refunds against a disposable PostgreSQL (story step o).
// Orders are saved the way Storefront saves them; Accounting approves the payment, then
// Storefront asks for the PDF with the customer it verified. Skipped unless
// ACCOUNTING_TEST_DATABASE_URL is set (see story-fixtures.ts).
// Expected cents from .claude/skills/accounting-tests/scripts/expected.py
// (share 5990 19 119 -> 956).
import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createCatalog,
  createCustomer,
  createOrder,
  mouse,
  pointAtTestDatabase,
  testDatabaseUrl,
  type Catalog,
} from "./story-fixtures";

pointAtTestDatabase();

const ascii = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe.skipIf(!testDatabaseUrl)(
  "invoice PDF and refunds against PostgreSQL",
  async () => {
    const { db } = await import("@/server/db");
    const payments = await import("../server/services/payments");
    const invoices = await import("../server/services/invoices");
    const pdf = await import("../server/services/invoice-pdf");
    let catalog: Catalog;

    beforeAll(async () => {
      catalog = await createCatalog(db);
    });
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    async function refund(orderId: string, amountMinor: number) {
      const payment = await db.payment.findFirstOrThrow({
        where: { orderId, status: "CONFIRMED" },
        select: { id: true },
      });
      await db.refund.create({
        data: {
          paymentId: payment.id,
          operationKey: randomUUID(),
          amountMinor,
          reason: "Returned by the customer",
        },
      });
    }

    it("o: Storefront gets the approved order's invoice as a PDF for its customer only", async () => {
      // Logistics unreachable: the approval and its invoice stand.
      vi.stubEnv("LOGISTICS_API_URL", "http://127.0.0.1:9");
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
        withAddress: true,
      });
      expect(await payments.approvePayment(orderId)).toMatchObject({
        ok: true,
        data: { approved: true },
      });

      const result = await pdf.getInvoicePdfForOrder({ orderId, customerId });
      expect(result).toMatchObject({
        ok: true,
        data: { fileName: `${orderId.replace(/^O-/, "INV-")}.pdf` },
      });
      if (!result.ok) return;
      const file = ascii(result.data.bytes);
      expect(file.startsWith("%PDF-1.4")).toBe(true);
      for (const shown of [
        `(${orderId.replace(/^O-/, "INV-")}) Tj`,
        "(Lea Hoffmann) Tj",
        "(94469 Deggendorf) Tj",
        "(Wireless mouse M1) Tj",
        "(\\20059.90) Tj",
        "(\\2009.56) Tj",
      ])
        expect(file).toContain(shown);

      const otherCustomer = await createCustomer(db);
      expect(
        await pdf.getInvoicePdfForOrder({ orderId, customerId: otherCustomer }),
      ).toMatchObject({ ok: false, status: 404 });
    });

    it("an order without invoice (payment still pending) has no PDF", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
      });
      expect(
        await pdf.getInvoicePdfForOrder({ orderId, customerId }),
      ).toMatchObject({ ok: false, status: 404, code: "NOT_FOUND" });
    });

    it("a refund after invoicing leaves the invoice as issued and is listed on it", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
      });
      await invoices.invoiceOrder(orderId);
      await refund(orderId, 1_000);

      const invoice = await invoices.getInvoiceForOrder(orderId);
      expect(invoice).toMatchObject({
        ok: true,
        data: {
          grossTotalMinor: 5_990,
          vatTotalMinor: 956,
          paymentStatus: "partially_refunded",
        },
      });
      const result = await pdf.getInvoicePdfForOrder({ orderId, customerId });
      expect(result.ok && ascii(result.data.bytes)).toContain("(Refunds) Tj");
    });

    it("an order refunded before it was invoiced still gets its invoice", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
      });
      await refund(orderId, 5_990);

      expect(await invoices.invoiceOrder(orderId)).toMatchObject({
        ok: true,
        data: {
          created: true,
          invoice: { grossTotalMinor: 5_990, paymentStatus: "refunded" },
        },
      });
    });
  },
);
