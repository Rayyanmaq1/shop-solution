/**
 * Read models for the signed-in customer's own orders (`/account/orders`).
 *
 * Values are plain JSON-safe data: money stays in integer minor units with the
 * order currency, and timestamps are ISO 8601 strings formatted at the UI.
 * Status values mirror the canonical Prisma enums. Amounts are the values
 * stored on the order at purchase; the read models never recalculate them.
 */

export type CustomerOrderStatus = "PLACED" | "CANCELLED" | "COMPLETED";

export type CustomerPaymentStatus =
  "PENDING" | "CONFIRMED" | "FAILED" | "CANCELLED";

/** The facts needed to describe one payment's state to the customer. */
export interface CustomerPaymentState {
  status: CustomerPaymentStatus;
  amountMinor: number;
  /** Sum of the recorded refunds for this payment. */
  refundedMinor: number;
}

export interface CustomerOrderSummary {
  id: string;
  status: CustomerOrderStatus;
  /** The order's primary payment (see `selectPrimaryPayment`), or null. */
  payment: CustomerPaymentState | null;
  currency: string;
  grandTotalMinor: number;
  /** Sum of line quantities. */
  itemCount: number;
  /** The first purchased lines (up to three), in line order. */
  previewLines: CustomerOrderPreviewLine[];
  /** Number of lines not included in `previewLines`. */
  moreLineCount: number;
  placedAt: string;
}

/** One purchased line as the order history shows it. */
export interface CustomerOrderPreviewLine {
  /** Product name stored on the order line at purchase. */
  productName: string;
  quantity: number;
  /** Current catalog thumbnail from Marketplace, or null for the placeholder. */
  thumbnailUrl: string | null;
}

/** Order-history filters, each mapped to persisted order statuses. */
export type CustomerOrderFilter =
  "all" | "in_progress" | "completed" | "cancelled";

/** Number of the customer's orders per filter. */
export type CustomerOrderCounts = Record<CustomerOrderFilter, number>;

/**
 * Invoice availability for one order, read from Accounting after the
 * ownership check. Accounting has no PDF export yet (see the README).
 */
export type CustomerOrderInvoice =
  | {
      kind: "issued";
      /** Accounting's invoice number, e.g. INV-123456. */
      invoiceNumber: string;
      issuedAt: string;
      /** False until Accounting publishes an official PDF export. */
      pdfAvailable: boolean;
    }
  | { kind: "not_issued" }
  | { kind: "unavailable" };

export interface CustomerOrderLine {
  id: string;
  productName: string;
  variantLabel: string;
  sellerDisplayName: string;
  quantity: number;
  unitPriceMinor: number;
  /** Stored line total before discounts (VAT-inclusive). */
  totalMinor: number;
  /** Discount allocated to this line at purchase, reversed ones included. */
  discountMinor: number;
  /** Current catalog thumbnail from Marketplace, or null for the placeholder. */
  thumbnailUrl: string | null;
}

export interface CustomerOrderDiscount {
  label: string;
  appliedMinor: number;
  /** Set when the discount was reversed after purchase. */
  reversedAt: string | null;
}

export interface CustomerOrderRefund {
  amountMinor: number;
  recordedAt: string;
}

export interface CustomerOrderPayment extends CustomerPaymentState {
  /** Payment method exactly as recorded on the payment (`Payment.provider`). */
  method: string;
  createdAt: string;
  confirmedAt: string | null;
  /** Recorded refunds, oldest first. */
  refunds: CustomerOrderRefund[];
}

export interface CustomerOrderDetail {
  id: string;
  status: CustomerOrderStatus;
  currency: string;
  itemsSubtotalMinor: number;
  shippingMinor: number;
  /** Stored discount total; authoritative for the order summary. */
  discountTotalMinor: number;
  /** VAT contained in the VAT-inclusive grand total. */
  taxTotalMinor: number;
  grandTotalMinor: number;
  placedAt: string;
  shippingMethod: {
    name: string;
    minDeliveryDays: number;
    maxDeliveryDays: number;
  };
  deliveryAddress: {
    recipientName: string;
    street: string;
    postalCode: string;
    city: string;
    country: string;
  } | null;
  lines: CustomerOrderLine[];
  /** Discounts recorded on the order, in the order they were applied. */
  discounts: CustomerOrderDiscount[];
  /** Payment attempts, newest first (ties broken by ID). */
  payments: CustomerOrderPayment[];
}
