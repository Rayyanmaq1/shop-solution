/**
 * Presentation helpers for the customer order pages. Pure functions, safe on
 * server and client. Status wording follows the canonical order and payment
 * enums so every screen uses the same terms. Nothing here recalculates a
 * stored order amount.
 */

import type {
  CustomerOrderCounts,
  CustomerOrderDiscount,
  CustomerOrderFilter,
  CustomerOrderInvoice,
  CustomerOrderStatus,
  CustomerPaymentState,
} from "../types/customer-order";

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface StatusDisplay {
  label: string;
  tone: StatusTone;
}

const ORDER_STATUS: Record<CustomerOrderStatus, StatusDisplay> = {
  PLACED: { label: "Placed", tone: "info" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export function orderStatusDisplay(status: CustomerOrderStatus): StatusDisplay {
  return ORDER_STATUS[status];
}

/**
 * Order-history filters. Each maps to persisted `Order.status` values only;
 * "In progress" is a placed order that is neither completed nor cancelled.
 */
export const ORDER_FILTERS: ReadonlyArray<{
  value: CustomerOrderFilter;
  label: string;
  statuses: readonly CustomerOrderStatus[] | null;
}> = [
  { value: "all", label: "All orders", statuses: null },
  { value: "in_progress", label: "In progress", statuses: ["PLACED"] },
  { value: "completed", label: "Completed", statuses: ["COMPLETED"] },
  { value: "cancelled", label: "Cancelled", statuses: ["CANCELLED"] },
];

/** Order statuses a filter selects; null means every status. */
export function statusesForFilter(
  filter: CustomerOrderFilter,
): readonly CustomerOrderStatus[] | null {
  return ORDER_FILTERS.find((f) => f.value === filter)?.statuses ?? null;
}

/** Per-filter counts from per-status counts. */
export function countOrdersByFilter(
  byStatus: Partial<Record<CustomerOrderStatus, number>>,
): CustomerOrderCounts {
  const count = (statuses: readonly CustomerOrderStatus[] | null) =>
    (statuses ?? (["PLACED", "COMPLETED", "CANCELLED"] as const)).reduce(
      (sum, status) => sum + (byStatus[status] ?? 0),
      0,
    );
  return {
    all: count(null),
    in_progress: count(statusesForFilter("in_progress")),
    completed: count(statusesForFilter("completed")),
    cancelled: count(statusesForFilter("cancelled")),
  };
}

export interface InvoiceAvailability {
  title: string;
  message: string;
}

/**
 * Customer-facing invoice state. Only an invoice Accounting has issued is
 * described as issued; everything else says why there is none (yet).
 */
export function invoiceAvailabilityDisplay(
  invoice: CustomerOrderInvoice,
  primaryPayment: CustomerPaymentState | null,
): InvoiceAvailability {
  if (invoice.kind === "issued") {
    return invoice.pdfAvailable
      ? {
          title: `Invoice ${invoice.invoiceNumber}`,
          message: "Download the official invoice as a PDF.",
        }
      : {
          title: `Invoice ${invoice.invoiceNumber}`,
          message:
            "Your invoice has been issued. A PDF copy can't be downloaded here yet.",
        };
  }
  if (invoice.kind === "unavailable") {
    return {
      title: "Invoice",
      message:
        "We couldn't check your invoice right now. Please try again later.",
    };
  }
  switch (primaryPayment?.status) {
    case "PENDING":
      return {
        title: "Invoice not available yet",
        message: "Your invoice is issued once your payment is confirmed.",
      };
    case "CONFIRMED":
      return {
        title: "Invoice not available yet",
        message: "No invoice has been issued for this order yet.",
      };
    default:
      return {
        title: "No invoice",
        message:
          "This order has no confirmed payment, so no invoice is issued.",
      };
  }
}

/**
 * Picks the payment that describes the order: the newest confirmed payment
 * if one exists, otherwise the newest attempt. `payments` must be sorted
 * newest first (the queries sort by `createdAt`, then `id`).
 */
export function selectPrimaryPayment<T extends CustomerPaymentState>(
  payments: readonly T[],
): T | null {
  return (
    payments.find((payment) => payment.status === "CONFIRMED") ??
    payments[0] ??
    null
  );
}

/**
 * Customer-facing payment state. Only a CONFIRMED payment is ever shown as
 * paid; recorded refunds turn it into "Refunded" or "Partially refunded".
 */
export function paymentStatusDisplay(
  payment: CustomerPaymentState | null,
): StatusDisplay {
  if (!payment) return { label: "No payment recorded", tone: "neutral" };

  switch (payment.status) {
    case "CONFIRMED":
      if (payment.refundedMinor > 0) {
        return payment.refundedMinor >= payment.amountMinor
          ? { label: "Refunded", tone: "neutral" }
          : { label: "Partially refunded", tone: "info" };
      }
      return { label: "Paid", tone: "success" };
    case "PENDING":
      return { label: "Payment pending", tone: "warning" };
    case "FAILED":
      return { label: "Payment failed", tone: "danger" };
    case "CANCELLED":
      return { label: "Payment cancelled", tone: "neutral" };
  }
}

export interface DiscountSummary {
  /** Recorded discounts to list under the stored discount total. */
  breakdown: CustomerOrderDiscount[];
  /** True when the recorded rows add up to the stored discount total. */
  breakdownMatchesTotal: boolean;
  hasReversed: boolean;
}

/**
 * Describes the order's discounts without changing the stored total. The
 * stored `discountTotalMinor` stays authoritative; recorded discount rows are
 * only listed as a breakdown when they add up to it.
 */
export function summarizeDiscounts(
  discounts: readonly CustomerOrderDiscount[],
  discountTotalMinor: number,
): DiscountSummary {
  const recordedMinor = discounts.reduce((sum, d) => sum + d.appliedMinor, 0);
  return {
    breakdown: [...discounts],
    breakdownMatchesTotal:
      discounts.length > 0 && recordedMinor === discountTotalMinor,
    hasReversed: discounts.some((d) => d.reversedAt !== null),
  };
}

/** Sum of stored amounts in minor units, e.g. a payment's refunds. */
export function sumMinor(rows: ReadonlyArray<{ amountMinor: number }>): number {
  return rows.reduce((sum, row) => sum + row.amountMinor, 0);
}

/** Integer minor units to a localized amount, e.g. (2999, "EUR") → "€29.99". */
export function formatMinor(amountMinor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
    }).format(amountMinor / 100);
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}

/** Shop time zone used for order timestamps (the shop trades in Germany). */
export const ORDER_TIME_ZONE = "Europe/Berlin";

/** ISO timestamp to e.g. "5 Dec 2026, 14:03" in the shop time zone. */
export function formatOrderDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: ORDER_TIME_ZONE,
  }).format(new Date(iso));
}

/** ISO timestamp to e.g. "5 Dec 2026" in the shop time zone. */
export function formatOrderDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: ORDER_TIME_ZONE,
  }).format(new Date(iso));
}

/**
 * Stored payment method text for display. The text is unchanged except that
 * a masked group and its digits ("•••• 4242") never wrap onto two lines.
 */
export function formatPaymentMethod(method: string): string {
  return method.replace(/(•+)\s+(\d)/g, "$1 $2");
}

/**
 * Variant label worth showing to the customer. A simple product's single
 * variant is commonly labelled "Default", which adds nothing on screen.
 */
export function displayVariantLabel(label: string): string | null {
  const trimmed = label.trim();
  return trimmed && trimmed.toLowerCase() !== "default" ? trimmed : null;
}

export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

export function formatDeliveryWindow(minDays: number, maxDays: number): string {
  if (minDays === maxDays) {
    return `${minDays} business ${minDays === 1 ? "day" : "days"}`;
  }
  return `${minDays}–${maxDays} business days`;
}

/** ISO 3166-1 alpha-2 code to an English country name, falling back to the code. */
export function formatCountry(code: string): string {
  try {
    return (
      new Intl.DisplayNames(["en"], { type: "region" }).of(
        code.toUpperCase(),
      ) ?? code
    );
  } catch {
    return code;
  }
}
