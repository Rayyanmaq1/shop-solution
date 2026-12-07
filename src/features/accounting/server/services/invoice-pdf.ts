import "server-only";

import { z } from "zod";
import {
  invoiceNumberSchema,
  orderIdSchema,
} from "../../schemas/invoice.schema";
import type { AccountingResult } from "../../types/invoice";
import { invoiceIssuer } from "../../utils/invoice-issuer";
import { invoicePdfFileName, renderInvoicePdf } from "../../utils/invoice-pdf";
import {
  findInvoiceDocument,
  type InvoiceDocumentRow,
} from "../repositories/invoice-repository";
import { toInvoiceDocument } from "./invoices";

// The invoice as a PDF file, built on the server from the stored invoice (story step o).
// - Customers: Storefront calls getInvoicePdfForOrder after it has checked, with the
//   signed-in session, that the order belongs to the customer; Accounting checks again
//   that the invoice is that customer's and answers 404 otherwise.
// - Accounting staff: GET /api/v1/accounting/invoices/{invoiceId}/pdf (invoices:read).

export type InvoicePdf = {
  invoiceId: string;
  fileName: string;
  contentType: "application/pdf";
  bytes: Uint8Array<ArrayBuffer>;
};

export const invoicePdfForOrderSchema = z.strictObject({
  orderId: orderIdSchema,
  customerId: z.string().trim().min(1).max(64),
});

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

function toPdf(row: InvoiceDocumentRow): InvoicePdf {
  return {
    invoiceId: row.number,
    fileName: invoicePdfFileName(row.number),
    contentType: "application/pdf",
    bytes: renderInvoicePdf(toInvoiceDocument(row), invoiceIssuer()),
  };
}

async function load(
  where: { number: string } | { orderId: string },
): Promise<InvoiceDocumentRow | null | "unavailable"> {
  try {
    return await findInvoiceDocument(where);
  } catch {
    return "unavailable";
  }
}

/**
 * The PDF of a customer's invoice, for Storefront's order page. Call it only after
 * verifying with the signed-in session that the order is the customer's own
 * (resolveShopCustomer). Answers 404 NOT_FOUND when the order has no invoice yet or the
 * invoice belongs to another customer, so the answer never reveals other customers' orders.
 *
 * Errors: 422 VALIDATION_ERROR, 404 NOT_FOUND, 503 ACCOUNTING_UNAVAILABLE.
 */
export async function getInvoicePdfForOrder(
  input: unknown,
): Promise<AccountingResult<InvoicePdf>> {
  const parsed = invoicePdfForOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const row = await load({ orderId: parsed.data.orderId });
  if (row === "unavailable") return UNAVAILABLE;
  if (!row || row.order.customerId !== parsed.data.customerId)
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: `Order ${parsed.data.orderId} has no invoice for this customer.`,
    };
  return { ok: true, data: toPdf(row) };
}

/** The PDF of any invoice by its number, for Accounting staff. */
export async function getInvoicePdf(
  invoiceId: unknown,
): Promise<AccountingResult<InvoicePdf>> {
  const parsed = invoiceNumberSchema.safeParse(invoiceId);
  if (!parsed.success) return invalid(parsed.error);
  const row = await load({ number: parsed.data });
  if (row === "unavailable") return UNAVAILABLE;
  if (!row)
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: `Invoice ${parsed.data} does not exist.`,
    };
  return { ok: true, data: toPdf(row) };
}
