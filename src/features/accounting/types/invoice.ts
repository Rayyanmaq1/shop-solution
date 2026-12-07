// Accounting's invoice as the shared app shows it. Stored in the shared tables Invoice and
// InvoiceLine; payments and shipment come from the order (Payment, Shipment).

/**
 * open: not fully paid; paid: confirmed payments cover the invoice; partially_refunded:
 * some of the payment was refunded; refunded: all of it was refunded. The invoice itself
 * never changes: refunds are recorded against it.
 */
export type PaymentStatus = "open" | "paid" | "partially_refunded" | "refunded";

export type InvoiceLine = {
  lineNumber: number;
  orderLineId: string | null;
  description: string;
  quantity: number;
  /** Unit price incl. VAT, from the order line (null for the shipping line). */
  unitPriceMinor: number | null;
  /** The line's stored discount incl. VAT (0 if none). */
  discountMinor: number;
  netMinor: number;
  vatRatePercent: number;
  vatMinor: number;
  grossMinor: number;
};

export type InvoicePayment = {
  paymentId: string;
  amountMinor: number;
  provider: string;
  providerReference: string | null;
  confirmedAt: string | null;
};

export type Invoice = {
  /** The invoice number, e.g. INV-123456 (Invoice.number). */
  invoiceId: string;
  orderId: string;
  customerId: string;
  currency: string;
  issuedAt: string;
  netTotalMinor: number;
  vatTotalMinor: number;
  grossTotalMinor: number;
  discountTotalMinor: number;
  /** The VAT checkout stored on the order (Order.taxTotalMinor); differs if checkout rounds differently. */
  checkoutVatMinor: number;
  paymentStatus: PaymentStatus;
  /** Logistics' shipment status, or null while there is no shipment. */
  shipmentStatus: string | null;
  shipmentId: string | null;
  lines: InvoiceLine[];
  payments: InvoicePayment[];
};

export type InvoiceSummary = Pick<
  Invoice,
  | "invoiceId"
  | "orderId"
  | "customerId"
  | "currency"
  | "issuedAt"
  | "grossTotalMinor"
  | "paymentStatus"
>;

/** The order's address as Storefront stored it (OrderAddress). */
export type InvoiceAddress = {
  recipientName: string;
  street: string;
  postalCode: string;
  city: string;
  /** ISO 3166-1 alpha-2, e.g. DE. */
  country: string;
};

export type InvoiceRefund = {
  amountMinor: number;
  recordedAt: string;
  reason: string | null;
};

/** Everything the invoice PDF shows besides the issuer. */
export type InvoiceDocument = {
  invoice: Invoice;
  orderPlacedAt: string;
  /**
   * The shared schema stores one address per order (the delivery address); it is the
   * invoice address until Storefront stores a separate billing address. Null if none.
   */
  invoiceAddress: InvoiceAddress | null;
  /** Marketplace seller per invoice line number (OrderLine.sellerDisplayName). */
  sellerByLineNumber: Record<number, string>;
  refunds: InvoiceRefund[];
};

/** A paid order that could not be invoiced, with the reason. */
export type InvoicingProblem = {
  orderId: string;
  code: string;
  message: string;
};

/** Outcome of an Accounting operation; the status is the HTTP status the routes answer with. */
export type AccountingResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 404 | 409 | 422 | 503;
      code: string;
      message: string;
      fieldErrors?: Record<string, string[]>;
    };
