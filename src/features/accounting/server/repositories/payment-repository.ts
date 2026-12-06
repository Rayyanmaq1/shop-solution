import "server-only";

import { db } from "@/server/db";
import type { ComputedInvoice } from "../../utils/invoice-calculation";
import { isUniqueViolation, writeInvoice } from "./invoice-repository";

// Payment approval (agreed with Storefront on PR #65): Storefront saves the order with its
// Payment in status PENDING; Accounting approves it (CONFIRMED) or rejects it (FAILED).
// Approving and writing the invoice happen in one transaction.

export type PaymentToApprove = {
  orderId: string;
  customerId: string;
  placedAt: string;
  currency: string;
  grandTotalMinor: number;
  paymentId: string;
  amountMinor: number;
  provider: string;
  providerReference: string | null;
};

/** Orders whose payment waits for Accounting (status PENDING, no invoice yet), oldest first. */
export async function findPaymentsToApprove(
  limit: number,
): Promise<PaymentToApprove[]> {
  const rows = await db.order.findMany({
    where: { invoice: { is: null }, payments: { some: { status: "PENDING" } } },
    orderBy: { placedAt: "asc" },
    take: limit,
    select: {
      id: true,
      customerId: true,
      placedAt: true,
      currency: true,
      grandTotalMinor: true,
      payments: {
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: {
          id: true,
          amountMinor: true,
          provider: true,
          providerReference: true,
        },
      },
    },
  });
  return rows.flatMap((row) =>
    row.payments.map((payment) => ({
      orderId: row.id,
      customerId: row.customerId,
      placedAt: row.placedAt.toISOString(),
      currency: row.currency,
      grandTotalMinor: row.grandTotalMinor,
      paymentId: payment.id,
      amountMinor: payment.amountMinor,
      provider: payment.provider,
      providerReference: payment.providerReference,
    })),
  );
}

/**
 * Confirms the pending payment and writes the invoice, all or nothing.
 * "not_pending": the payment was approved or rejected meanwhile; "exists": the order
 * already has an invoice.
 */
export async function approvePaymentWithInvoice(
  orderId: string,
  paymentId: string,
  invoice: ComputedInvoice,
): Promise<"approved" | "not_pending" | "exists"> {
  try {
    return await db.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: paymentId, orderId, status: "PENDING" },
        data: { status: "CONFIRMED", confirmedAt: new Date() },
      });
      if (count === 0) return "not_pending" as const;
      await writeInvoice(tx, orderId, invoice);
      return "approved" as const;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return "exists";
    throw error;
  }
}

/** Marks the pending payment FAILED. Returns false if it was not pending any more. */
export async function rejectPendingPayment(
  orderId: string,
  paymentId: string,
): Promise<boolean> {
  const { count } = await db.payment.updateMany({
    where: { id: paymentId, orderId, status: "PENDING" },
    data: { status: "FAILED" },
  });
  return count === 1;
}

export type ShipmentRequestData = {
  orderId: string;
  customerId: string;
  shippingMethodId: string;
  paymentReference: string | null;
  address: {
    recipientName: string;
    street: string;
    postalCode: string;
    city: string;
    country: string;
  } | null;
  hasShipment: boolean;
};

/** What Logistics needs to ship an approved order. */
export async function loadShipmentRequest(
  orderId: string,
): Promise<ShipmentRequestData | null> {
  const row = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      customerId: true,
      shippingMethodId: true,
      deliveryAddress: {
        select: {
          recipientName: true,
          street: true,
          postalCode: true,
          city: true,
          country: true,
        },
      },
      payments: {
        where: { status: "CONFIRMED" },
        orderBy: { confirmedAt: "asc" },
        take: 1,
        select: { id: true, providerReference: true },
      },
      shipment: { select: { id: true } },
    },
  });
  if (!row) return null;
  const payment = row.payments[0];
  return {
    orderId: row.id,
    customerId: row.customerId,
    shippingMethodId: row.shippingMethodId,
    paymentReference: payment
      ? (payment.providerReference ?? payment.id)
      : null,
    address: row.deliveryAddress,
    hasShipment: row.shipment !== null,
  };
}
