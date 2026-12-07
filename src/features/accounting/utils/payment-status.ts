import type { PaymentStatus } from "../types/invoice";

/** How the workspace and the invoice PDF name an invoice's payment status. */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  open: "Open",
  paid: "Paid",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
};
