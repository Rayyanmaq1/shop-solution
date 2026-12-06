// Payment approval against a disposable PostgreSQL (agreed with Storefront on PR #65):
// Storefront saves the order with a PENDING payment; Accounting approves it (payment
// CONFIRMED + invoice in one step, then the shipment request to Logistics) or rejects it
// (FAILED, no invoice). Skipped unless ACCOUNTING_TEST_DATABASE_URL is set.
// Expected cents from .claude/skills/accounting-tests/scripts/expected.py
// (share 5990 19 119 -> 956, 500 -> 80, 5391 -> 861).
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  batteryPack,
  createCatalog,
  createCustomer,
  createOrder,
  mouse,
  pointAtTestDatabase,
  testDatabaseUrl,
  type Catalog,
} from "./story-fixtures";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "payment approval against PostgreSQL",
  async () => {
    const { db } = await import("@/server/db");
    const payments = await import("../server/services/payments");
    const invoices = await import("../server/services/invoices");
    let catalog: Catalog;

    beforeAll(async () => {
      catalog = await createCatalog(db);
    });
    beforeEach(() => {
      // Nothing listens here: the shipment request must fail softly.
      vi.stubEnv("LOGISTICS_API_URL", "http://127.0.0.1:9");
    });
    afterEach(() => vi.unstubAllEnvs());

    const paymentStatus = async (orderId: string) =>
      await db.payment.findFirstOrThrow({
        where: { orderId },
        select: { status: true, confirmedAt: true },
      });

    it("a pending payment gets no invoice until Accounting approves it", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
        paymentStatus: "PENDING",
      });
      expect(await invoices.invoiceOrder(orderId)).toMatchObject({
        ok: false,
        code: "NOT_PAID",
      });
      const listed = await payments.listPaymentsToApprove();
      expect(listed.ok && listed.data.map((p) => p.orderId)).toContain(orderId);
    });

    it("f: approving confirms the payment and writes the invoice in the same step", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
        paymentStatus: "PENDING",
      });

      const result = await payments.approvePayment(orderId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          approved: true,
          invoice: {
            grossTotalMinor: 6_490,
            vatTotalMinor: 1_036,
            paymentStatus: "paid",
          },
          shipment: { kind: "no_address" },
        },
      });
      expect(await paymentStatus(orderId)).toMatchObject({
        status: "CONFIRMED",
        confirmedAt: expect.any(Date),
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(1);
      const listed = await payments.listPaymentsToApprove();
      expect(listed.ok && listed.data.map((p) => p.orderId)).not.toContain(
        orderId,
      );
    });

    it("k: the discounted order is approved with VAT after the discount", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: 599 })],
        paymentStatus: "PENDING",
      });
      expect(await payments.approvePayment(orderId)).toMatchObject({
        ok: true,
        data: { invoice: { grossTotalMinor: 5_391, vatTotalMinor: 861 } },
      });
    });

    it("g: after approval the order is released to Logistics; an unreachable Logistics keeps the approval", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
        withAddress: true,
      });
      const result = await payments.approvePayment(orderId);
      expect(result).toMatchObject({
        ok: true,
        data: { approved: true, shipment: { kind: "unavailable" } },
      });
      expect(await paymentStatus(orderId)).toMatchObject({
        status: "CONFIRMED",
      });
      // Approving again only retries the shipment.
      expect(await payments.approvePayment(orderId)).toMatchObject({
        ok: true,
        data: { approved: false },
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(1);
    });

    it("rejecting marks the payment FAILED: no invoice, cannot be approved afterwards", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
      });
      expect(await payments.rejectPayment(orderId)).toEqual({
        ok: true,
        data: { orderId },
      });
      expect(await paymentStatus(orderId)).toMatchObject({ status: "FAILED" });
      expect(await payments.approvePayment(orderId)).toMatchObject({
        ok: false,
        status: 409,
        code: "NO_PENDING_PAYMENT",
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(0);
    });

    it("refuses a payment that does not equal the order total, and leaves it pending", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
      });
      await db.payment.updateMany({
        where: { orderId },
        data: { amountMinor: 5_989 },
      });
      expect(await payments.approvePayment(orderId)).toMatchObject({
        ok: false,
        status: 422,
        code: "AMOUNT_MISMATCH",
      });
      expect(await paymentStatus(orderId)).toMatchObject({ status: "PENDING" });
    });

    it("two approvals at once write one invoice", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paymentStatus: "PENDING",
      });
      const results = await Promise.all([
        payments.approvePayment(orderId),
        payments.approvePayment(orderId),
      ]);
      expect(results.filter((r) => r.ok && r.data.approved)).toHaveLength(1);
      expect(await db.invoice.count({ where: { orderId } })).toBe(1);
    });

    it("story from a reset: f and k approved, l without payment, then o (level 3)", async () => {
      vi.stubEnv("ENABLE_TEST_RESET", "true");
      vi.stubEnv("NODE_ENV", "test");
      expect(await invoices.resetAccounting()).toMatchObject({ ok: true });
      const customerId = await createCustomer(db);
      const f = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
        paymentStatus: "PENDING",
      });
      const k = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: 599 })],
        paymentStatus: "PENDING",
      });
      const l = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paid: false,
      });
      expect((await payments.approvePayment(f)).ok).toBe(true);
      expect((await payments.approvePayment(k)).ok).toBe(true);
      expect(await invoices.getInvoiceForOrder(l)).toMatchObject({
        ok: false,
        status: 404,
      });
      const listed = await invoices.listInvoices({ customerId });
      expect(
        listed.ok && listed.data.reduce((sum, i) => sum + i.grossTotalMinor, 0),
      ).toBe(11_881);
      expect(
        listed.ok && listed.data.every((i) => i.paymentStatus === "paid"),
      ).toBe(true);
    });
  },
);
