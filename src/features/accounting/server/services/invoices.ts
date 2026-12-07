import "server-only";

import type { z } from "zod";
import {
  invoiceFilterSchema,
  invoiceNumberSchema,
  orderIdSchema,
} from "../../schemas/invoice.schema";
import type {
  AccountingResult,
  Invoice,
  InvoiceDocument,
  InvoiceSummary,
  InvoicingProblem,
  PaymentStatus,
} from "../../types/invoice";
import { computeInvoice } from "../../utils/invoice-calculation";
import {
  deleteAllInvoices,
  findInvoiceByNumber,
  findInvoiceByOrderId,
  findInvoices,
  findPaidOrderIdsWithoutInvoice,
  insertInvoice,
  loadOrderToInvoice,
  type InvoiceDocumentRow,
  type InvoiceRow,
} from "../repositories/invoice-repository";

// Story steps f, k and o. Storefront saves the paid order (Order, OrderLine,
// OrderDiscountAllocation, Payment CONFIRMED) in the shared database; Accounting turns it
// into the one binding invoice (Invoice, InvoiceLine). Storefront creates no invoice.

const UNAVAILABLE = {
  ok: false,
  status: 503,
  code: "ACCOUNTING_UNAVAILABLE",
  message:
    "The shop database cannot be reached right now. Try again in a moment.",
} as const;

function invalid(error: z.ZodError): AccountingResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues)
    (fieldErrors[issue.path.join(".") || "_"] ??= []).push(issue.message);
  return {
    ok: false,
    status: 422,
    code: "VALIDATION_ERROR",
    message: "The request is not valid.",
    fieldErrors,
  };
}

async function guarded<T>(
  run: () => Promise<AccountingResult<T>>,
): Promise<AccountingResult<T>> {
  try {
    return await run();
  } catch {
    return UNAVAILABLE;
  }
}

function paymentStatusOf(row: InvoiceRow): PaymentStatus {
  const confirmed = row.order.payments.reduce(
    (sum, p) => sum + p.amountMinor,
    0,
  );
  const refunded = row.order.payments
    .flatMap((p) => p.refunds)
    .reduce((sum, r) => sum + r.amountMinor, 0);
  if (refunded > 0)
    return refunded >= confirmed ? "refunded" : "partially_refunded";
  return confirmed >= row.grossMinor ? "paid" : "open";
}

/** The invoice plus what its PDF shows besides the issuer (address, sellers, refunds). */
export function toInvoiceDocument(row: InvoiceDocumentRow): InvoiceDocument {
  const sellerByLineNumber: Record<number, string> = {};
  for (const line of row.lines)
    if (line.orderLine?.sellerDisplayName)
      sellerByLineNumber[line.lineNumber] = line.orderLine.sellerDisplayName;
  return {
    invoice: toInvoice(row),
    orderPlacedAt: row.order.placedAt.toISOString(),
    invoiceAddress: row.order.deliveryAddress,
    sellerByLineNumber,
    refunds: row.order.payments
      .flatMap((p) => p.refunds)
      .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())
      .map((r) => ({
        amountMinor: r.amountMinor,
        recordedAt: r.recordedAt.toISOString(),
        reason: r.reason,
      })),
  };
}

export function toInvoice(row: InvoiceRow): Invoice {
  const lines = row.lines.map((line) => {
    const discountMinor = (line.orderLine?.discounts ?? [])
      .filter((a) => a.discount.reversedAt === null)
      .reduce((sum, a) => sum + a.amountMinor, 0);
    return {
      lineNumber: line.lineNumber,
      orderLineId: line.orderLineId,
      description: line.description,
      quantity: line.quantity,
      unitPriceMinor: line.orderLine?.unitPriceMinor ?? null,
      discountMinor,
      netMinor: line.netMinor,
      vatRatePercent: line.taxRateBasisPoints / 100,
      vatMinor: line.taxMinor,
      grossMinor: line.grossMinor,
    };
  });
  return {
    invoiceId: row.number,
    orderId: row.orderId,
    customerId: row.order.customerId,
    currency: row.currency,
    issuedAt: row.issuedAt.toISOString(),
    netTotalMinor: row.netMinor,
    vatTotalMinor: row.taxMinor,
    grossTotalMinor: row.grossMinor,
    discountTotalMinor: lines.reduce(
      (sum, line) => sum + line.discountMinor,
      0,
    ),
    checkoutVatMinor: row.order.taxTotalMinor,
    paymentStatus: paymentStatusOf(row),
    shipmentStatus: row.order.shipment?.status ?? null,
    shipmentId: row.order.shipment?.id ?? null,
    lines,
    payments: row.order.payments.map((p) => ({
      paymentId: p.id,
      amountMinor: p.amountMinor,
      provider: p.provider,
      providerReference: p.providerReference,
      confirmedAt: p.confirmedAt?.toISOString() ?? null,
    })),
  };
}

export type InvoiceOrderOutcome = { invoice: Invoice; created: boolean };

/**
 * Creates the invoice for one paid order, from what is stored in the shared database.
 * Safe to call more than once: an order that already has its invoice returns it
 * (`created: false`). Storefront may call this right after saving an order.
 *
 * Errors: 404 no such order; 409 NOT_PAID (no confirmed payment for the full amount yet);
 * 422 DISCOUNT_NOT_ALLOCATED / TOTAL_MISMATCH / INVALID_ORDER (nothing is written);
 * 503 the database cannot be reached.
 */
export async function invoiceOrder(
  orderId: unknown,
): Promise<AccountingResult<InvoiceOrderOutcome>> {
  const parsed = orderIdSchema.safeParse(orderId);
  if (!parsed.success) return invalid(parsed.error);
  return guarded(async () => {
    const loaded = await loadOrderToInvoice(parsed.data);
    if (!loaded)
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        message: `Order ${parsed.data} does not exist.`,
      };

    if (loaded.existingInvoiceNumber === null) {
      if (loaded.paidMinor < loaded.order.grandTotalMinor)
        return {
          ok: false,
          status: 409,
          code: "NOT_PAID",
          message: `Order ${parsed.data} has no confirmed payment for its total yet, so it gets no invoice.`,
        };
      const computed = computeInvoice(loaded.order);
      if (!computed.ok)
        return {
          ok: false,
          status: 422,
          code: computed.problem.code,
          message: computed.problem.message,
        };
      const written = await insertInvoice(parsed.data, computed.invoice);
      const row = await findInvoiceByOrderId(parsed.data);
      if (!row) return UNAVAILABLE;
      return {
        ok: true,
        data: { invoice: toInvoice(row), created: written === "created" },
      };
    }

    const row = await findInvoiceByOrderId(parsed.data);
    if (!row) return UNAVAILABLE;
    return { ok: true, data: { invoice: toInvoice(row), created: false } };
  });
}

/**
 * Safety net: invoices every paid order that has no invoice yet (at most `limit` per call).
 * Runs when Accounting staff open the invoice workspace, so no paid order stays without
 * an invoice even if nobody called invoiceOrder.
 */
export async function invoicePaidOrders(
  limit = 50,
): Promise<
  AccountingResult<{ created: string[]; problems: InvoicingProblem[] }>
> {
  return guarded(async () => {
    const created: string[] = [];
    const problems: InvoicingProblem[] = [];
    for (const orderId of await findPaidOrderIdsWithoutInvoice(limit)) {
      const result = await invoiceOrder(orderId);
      if (result.ok) {
        if (result.data.created) created.push(result.data.invoice.invoiceId);
      } else if (result.code !== "NOT_PAID") {
        problems.push({ orderId, code: result.code, message: result.message });
      }
    }
    return { ok: true, data: { created, problems } };
  });
}

export async function listInvoices(
  filter: unknown = {},
): Promise<AccountingResult<InvoiceSummary[]>> {
  const parsed = invoiceFilterSchema.safeParse(filter);
  if (!parsed.success) return invalid(parsed.error);
  return guarded(async () => {
    const rows = await findInvoices(parsed.data);
    const invoices = rows
      .map(toInvoice)
      .filter(
        (invoice) =>
          !parsed.data.paymentStatus ||
          invoice.paymentStatus === parsed.data.paymentStatus,
      )
      .map(
        ({
          invoiceId,
          orderId,
          customerId,
          currency,
          issuedAt,
          grossTotalMinor,
          paymentStatus,
        }) => ({
          invoiceId,
          orderId,
          customerId,
          currency,
          issuedAt,
          grossTotalMinor,
          paymentStatus,
        }),
      );
    return { ok: true, data: invoices };
  });
}

export async function getInvoice(
  invoiceId: unknown,
): Promise<AccountingResult<Invoice>> {
  const parsed = invoiceNumberSchema.safeParse(invoiceId);
  if (!parsed.success) return invalid(parsed.error);
  return guarded(async () => {
    const row = await findInvoiceByNumber(parsed.data);
    return row
      ? { ok: true, data: toInvoice(row) }
      : {
          ok: false,
          status: 404,
          code: "NOT_FOUND",
          message: `Invoice ${parsed.data} does not exist.`,
        };
  });
}

/** The invoice of one order (story step o), or 404 (e.g. the failed purchase of step l). */
export async function getInvoiceForOrder(
  orderId: unknown,
): Promise<AccountingResult<Invoice>> {
  const parsed = orderIdSchema.safeParse(orderId);
  if (!parsed.success) return invalid(parsed.error);
  return guarded(async () => {
    const row = await findInvoiceByOrderId(parsed.data);
    return row
      ? { ok: true, data: toInvoice(row) }
      : {
          ok: false,
          status: 404,
          code: "NOT_FOUND",
          message: `Order ${parsed.data} has no invoice.`,
        };
  });
}

/** Test environments only (ENABLE_TEST_RESET=true, never in production): removes every invoice. */
export function testResetEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.ENABLE_TEST_RESET === "true" && env.NODE_ENV !== "production";
}

export async function resetAccounting(): Promise<
  AccountingResult<{ deletedInvoices: number }>
> {
  if (!testResetEnabled())
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "The reset exists only in test environments.",
    };
  return guarded(async () => ({
    ok: true,
    data: { deletedInvoices: await deleteAllInvoices() },
  }));
}
