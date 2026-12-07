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
// Storefront's order page: the customer's invoice as a PDF, after its ownership check.
export {
  getInvoicePdf,
  getInvoicePdfForOrder,
  type InvoicePdf,
} from "./services/invoice-pdf";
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
  getInvoicePdfHandler,
  listInvoicesHandler,
  listPaymentsHandler,
  rejectPaymentHandler,
  resetHandler,
} from "./actions/api-handlers";
export { openApiYamlResponse } from "./docs";
export { InvoicesScreen } from "../components/invoices-screen";
export { AccountingDocs } from "../components/docs/accounting-docs";
