import "server-only";

// Accounting's public server interface. Other modules import only from here.
// Storefront saves the order with a PENDING payment; Accounting approves it
// (approvePayment), which writes the invoice and requests the shipment from Logistics.
export {
  getInvoice,
  getInvoiceForOrder,
  invoiceOrder,
  invoicePaidOrders,
  listInvoices,
  resetAccounting,
} from "./services/invoices";
export {
  approvePayment,
  listPaymentsToApprove,
  rejectPayment,
  releaseToLogistics,
} from "./services/payments";
export {
  approvePaymentHandler,
  createInvoiceHandler,
  getInvoiceHandler,
  listInvoicesHandler,
  listPaymentsHandler,
  rejectPaymentHandler,
  resetHandler,
} from "./actions/api-handlers";
export { openApiYamlResponse } from "./docs";
export { InvoicesScreen } from "../components/invoices-screen";
export { AccountingDocs } from "../components/docs/accounting-docs";
