import "server-only";

import type { z } from "zod";
import { orderIdSchema } from "../../schemas/invoice.schema";
import type { AccountingResult, Invoice } from "../../types/invoice";
import { computeInvoice } from "../../utils/invoice-calculation";
import {
  findInvoiceByOrderId,
  loadOrderToInvoice,
} from "../repositories/invoice-repository";
import {
  requestShipment,
  type ShipmentOutcome,
} from "../repositories/logistics-client";
import {
  approvePaymentWithInvoice,
  findPaymentsToApprove,
  loadShipmentRequest,
  rejectPendingPayment,
  type PaymentToApprove,
} from "../repositories/payment-repository";
import { toInvoice } from "./invoices";

// Story steps f, g and k, as agreed with Storefront (PR #65): Storefront saves the order
// with its Payment PENDING. Accounting reviews it and approves it: the payment becomes
// CONFIRMED and the invoice is written in one transaction. Only then is the order released
// to Logistics (Accounting requests the shipment, as agreed in session 7). Or Accounting
// rejects it: the payment becomes FAILED, no invoice, no shipment.

const UNAVAILABLE = {
  ok: false,
  status: 503,
  code: "ACCOUNTING_UNAVAILABLE",
  message:
    "The shop database cannot be reached right now. Try again in a moment.",
} as const;

function invalid(error: z.ZodError): AccountingResult<never> {
  return {
    ok: false,
    status: 422,
    code: "VALIDATION_ERROR",
    message:
      error.issues.map((issue) => issue.message).join(" ") ||
      "Invalid order ID.",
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

export function listPaymentsToApprove(
  limit = 100,
): Promise<AccountingResult<PaymentToApprove[]>> {
  return guarded(async () => ({
    ok: true,
    data: await findPaymentsToApprove(limit),
  }));
}

export type ApprovalOutcome = {
  invoice: Invoice;
  /** false when the payment had already been approved (the call is safe to repeat). */
  approved: boolean;
  shipment: ShipmentOutcome;
};

/** Releases an approved order to Logistics. Never fails the approval itself. */
export async function releaseToLogistics(
  orderId: string,
): Promise<ShipmentOutcome> {
  try {
    const data = await loadShipmentRequest(orderId);
    if (!data)
      return { kind: "rejected", message: `Order ${orderId} does not exist.` };
    return await requestShipment(data);
  } catch {
    return {
      kind: "unavailable",
      message: "The shipment request could not be prepared.",
    };
  }
}

/**
 * Approves the order's pending payment: checks that it covers the order and that the
 * stored amounts give a valid invoice, then confirms the payment and writes the invoice in
 * one transaction, then requests the shipment from Logistics.
 *
 * Errors (nothing changes): 404 unknown order; 409 NO_PENDING_PAYMENT; 422 AMOUNT_MISMATCH
 * (the payment does not equal the order total) or DISCOUNT_NOT_ALLOCATED / TOTAL_MISMATCH /
 * INVALID_ORDER (the order does not add up); 503 database down.
 */
export async function approvePayment(
  orderId: unknown,
): Promise<AccountingResult<ApprovalOutcome>> {
  const parsed = orderIdSchema.safeParse(orderId);
  if (!parsed.success) return invalid(parsed.error);
  const id = parsed.data;
  return guarded(async () => {
    const loaded = await loadOrderToInvoice(id);
    if (!loaded)
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        message: `Order ${id} does not exist.`,
      };

    if (loaded.existingInvoiceNumber === null) {
      const pending = loaded.pendingPayment;
      if (!pending)
        return {
          ok: false,
          status: 409,
          code: "NO_PENDING_PAYMENT",
          message: `Order ${id} has no payment waiting for approval.`,
        };
      if (pending.amountMinor !== loaded.order.grandTotalMinor)
        return {
          ok: false,
          status: 422,
          code: "AMOUNT_MISMATCH",
          message: `The payment (${pending.amountMinor} cents) does not equal the order total (${loaded.order.grandTotalMinor} cents).`,
        };
      const computed = computeInvoice(loaded.order);
      if (!computed.ok)
        return {
          ok: false,
          status: 422,
          code: computed.problem.code,
          message: computed.problem.message,
        };
      const written = await approvePaymentWithInvoice(
        id,
        pending.paymentId,
        computed.invoice,
      );
      if (written === "not_pending")
        return {
          ok: false,
          status: 409,
          code: "NO_PENDING_PAYMENT",
          message: `The payment of order ${id} was approved or rejected meanwhile.`,
        };
    }

    const row = await findInvoiceByOrderId(id);
    if (!row) return UNAVAILABLE;
    const approved = loaded.existingInvoiceNumber === null;
    return {
      ok: true,
      data: {
        invoice: toInvoice(row),
        approved,
        shipment: await releaseToLogistics(id),
      },
    };
  });
}

/** Rejects the order's pending payment (FAILED): no invoice, no shipment. */
export async function rejectPayment(
  orderId: unknown,
): Promise<AccountingResult<{ orderId: string }>> {
  const parsed = orderIdSchema.safeParse(orderId);
  if (!parsed.success) return invalid(parsed.error);
  const id = parsed.data;
  return guarded(async () => {
    const loaded = await loadOrderToInvoice(id);
    if (!loaded)
      return {
        ok: false,
        status: 404,
        code: "NOT_FOUND",
        message: `Order ${id} does not exist.`,
      };
    if (!loaded.pendingPayment || loaded.existingInvoiceNumber !== null)
      return {
        ok: false,
        status: 409,
        code: "NO_PENDING_PAYMENT",
        message: `Order ${id} has no payment waiting for approval.`,
      };
    const rejected = await rejectPendingPayment(
      id,
      loaded.pendingPayment.paymentId,
    );
    return rejected
      ? { ok: true, data: { orderId: id } }
      : {
          ok: false,
          status: 409,
          code: "NO_PENDING_PAYMENT",
          message: `The payment of order ${id} was approved or rejected meanwhile.`,
        };
  });
}
