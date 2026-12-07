// Story steps f, k, l and o against a disposable PostgreSQL (level 2: one test per step;
// level 3: Accounting's part of the story in order, from a reset). Orders are saved the
// way Storefront saves them; the checks read Accounting's tables. Skipped unless
// ACCOUNTING_TEST_DATABASE_URL is set (see story-fixtures.ts).
// Expected cents from .claude/skills/accounting-tests/scripts/expected.py
// (share 5990 19 119 -> 956, 500 -> 80, 5391 -> 861, 499 -> 80).
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  batteryPack,
  createCatalog,
  createCustomer,
  createOrder,
  mouse,
  M1_PROMOTION_DISCOUNT,
  pointAtTestDatabase,
  testDatabaseUrl,
  type Catalog,
} from "./story-fixtures";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "Accounting's story steps against PostgreSQL",
  async () => {
    const { db } = await import("@/server/db");
    const accounting = await import("../server/services/invoices");
    let catalog: Catalog;

    beforeAll(async () => {
      catalog = await createCatalog(db);
    });

    const storedLines = (orderId: string) =>
      db.invoiceLine.findMany({
        where: { orderId },
        orderBy: { lineNumber: "asc" },
        select: {
          description: true,
          orderLineId: true,
          taxRateBasisPoints: true,
          netMinor: true,
          taxMinor: true,
          grossMinor: true,
        },
      });

    it("f: the paid order becomes one invoice; the pack of 4 at the pack price", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
      });

      const result = await accounting.invoiceOrder(orderId);
      expect(result).toMatchObject({ ok: true, data: { created: true } });
      if (!result.ok) return;
      expect(result.data.invoice).toMatchObject({
        invoiceId: orderId.replace(/^O-/, "INV-"),
        grossTotalMinor: 6_490,
        vatTotalMinor: 956 + 80,
        netTotalMinor: 6_490 - 1_036,
        paymentStatus: "paid",
      });
      const lines = await storedLines(orderId);
      expect(
        lines.map((l) => [l.description, l.taxMinor, l.grossMinor]).sort(),
      ).toEqual(
        [
          ["AA battery (Pack of 4)", 80, 500],
          ["Wireless mouse M1", 956, 5_990],
        ].sort(),
      );
      expect(
        lines.every(
          (l) => l.orderLineId !== null && l.taxRateBasisPoints === 1_900,
        ),
      ).toBe(true);
    });

    it("k: Marketing's stored discount is on the line; VAT after the discount", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: M1_PROMOTION_DISCOUNT })],
      });
      const result = await accounting.invoiceOrder(orderId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          invoice: {
            grossTotalMinor: 5_391,
            vatTotalMinor: 861,
            discountTotalMinor: 599,
          },
        },
      });
      if (result.ok)
        expect(result.data.invoice.lines[0]).toMatchObject({
          unitPriceMinor: 5_990,
          discountMinor: 599,
        });
    });

    it("l: the failed purchase (no confirmed payment) gets no invoice", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paid: false,
      });
      expect(await accounting.invoiceOrder(orderId)).toMatchObject({
        ok: false,
        status: 409,
        code: "NOT_PAID",
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(0);
      expect(await accounting.getInvoiceForOrder(orderId)).toMatchObject({
        ok: false,
        status: 404,
      });
    });

    it("o: the customer's invoices with their payments", async () => {
      const customerId = await createCustomer(db);
      const f = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
      });
      const k = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: 599 })],
      });
      await accounting.invoiceOrder(f);
      await accounting.invoiceOrder(k);

      const listed = await accounting.listInvoices({ customerId });
      expect(
        listed.ok && listed.data.map((i) => i.grossTotalMinor).sort(),
      ).toEqual([5_391, 6_490]);
      expect(
        listed.ok && listed.data.every((i) => i.paymentStatus === "paid"),
      ).toBe(true);
      const detail = await accounting.getInvoiceForOrder(k);
      expect(detail.ok && detail.data.payments).toEqual([
        expect.objectContaining({
          amountMinor: 5_391,
          provider: "card-test",
          providerReference: `PAY-${k}`,
        }),
      ]);
    });

    it("invoices each order once, however often it is called", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
      });
      const [a, b] = await Promise.all([
        accounting.invoiceOrder(orderId),
        accounting.invoiceOrder(orderId),
      ]);
      expect([a, b].every((r) => r.ok)).toBe(true);
      expect(await accounting.invoiceOrder(orderId)).toMatchObject({
        ok: true,
        data: { created: false },
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(1);
    });

    it("shipping is its own 19 % line, and checkout's different VAT is kept only as a note", async () => {
      const customerId = await createCustomer(db);
      // Storefront today takes VAT once on the grand total: 5890 -> 940. Per line: 861 + 80 = 941.
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: 599 })],
        shippingMethodId: "acc-test-standard",
        checkoutTaxTotalMinor: 940,
      });
      const result = await accounting.invoiceOrder(orderId);
      expect(result).toMatchObject({
        ok: true,
        data: {
          invoice: {
            grossTotalMinor: 5_890,
            vatTotalMinor: 941,
            checkoutVatMinor: 940,
          },
        },
      });
      expect(
        (await storedLines(orderId)).map((l) => [
          l.description,
          l.orderLineId,
          l.taxMinor,
          l.grossMinor,
        ]),
      ).toEqual([
        ["Wireless mouse M1", expect.any(String), 861, 5_391],
        ["Shipping (Standard)", null, 80, 499],
      ]);
    });

    it("writes nothing when the order's discount is not allocated to its lines", async () => {
      const customerId = await createCustomer(db);
      const orderId = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        unallocatedDiscountMinor: 599,
      });
      expect(await accounting.invoiceOrder(orderId)).toMatchObject({
        ok: false,
        status: 422,
        code: "DISCOUNT_NOT_ALLOCATED",
      });
      expect(await db.invoice.count({ where: { orderId } })).toBe(0);
    });

    it("story in order from a reset: f, k, l, then o (level 3)", async () => {
      vi.stubEnv("ENABLE_TEST_RESET", "true");
      vi.stubEnv("NODE_ENV", "test");
      expect(await accounting.resetAccounting()).toMatchObject({ ok: true });
      expect(await db.invoice.count()).toBe(0);

      const customerId = await createCustomer(db);
      const f = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog), batteryPack(catalog)],
      });
      const k = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog, { discountMinor: 599 })],
      });
      const l = await createOrder(db, catalog, customerId, {
        lines: [mouse(catalog)],
        paid: false,
      });

      // Nobody called invoiceOrder: the workspace's safety net picks the paid orders up.
      // (The reset clears only Accounting's tables, so paid orders of the tests above are
      // invoiced again too; in the shared story reset Storefront clears its orders.)
      // Newest first, so f and k are in the first run whatever else the database holds.
      const sync = await accounting.invoicePaidOrders();
      expect(sync.ok && sync.data.created).toEqual(
        expect.arrayContaining([f, k].map((id) => id.replace(/^O-/, "INV-"))),
      );
      expect(sync.ok && sync.data.created).not.toContain(
        l.replace(/^O-/, "INV-"),
      );
      expect(await db.invoice.count({ where: { orderId: l } })).toBe(0);

      const listed = await accounting.listInvoices({ customerId });
      expect(
        listed.ok && listed.data.reduce((sum, i) => sum + i.grossTotalMinor, 0),
      ).toBe(11_881);
      vi.unstubAllEnvs();
    });
  },
);
