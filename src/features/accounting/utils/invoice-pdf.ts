import type { InvoiceDocument } from "../types/invoice";
import type { InvoiceIssuer } from "./invoice-issuer";
import { formatMinor } from "./money";
import {
  A4,
  buildPdf,
  wrapText,
  type PdfPage,
  type PdfText,
} from "./pdf-document";

// The invoice as an A4 PDF, from the stored invoice only: every amount is the one on
// Invoice / InvoiceLine, nothing is recalculated except the VAT summary per rate, which is
// the sum of the stored lines. Long orders continue on further pages with the table
// header repeated; every page carries the invoice number and "Page i of n".

const LEFT = 50;
const RIGHT = A4.width - 50;
const TOP = A4.height - 50;
const BOTTOM = 72;
const ITEM_WIDTH = 200;
// Right edges of the amount columns.
const COL = {
  qty: 285,
  unit: 345,
  discount: 400,
  net: 452,
  vat: 500,
  total: RIGHT,
};

const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "Europe/Berlin",
});
const countries = new Intl.DisplayNames(["en"], { type: "region" });

function formatDate(iso: string) {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? iso : date.format(value);
}

function countryName(code: string) {
  try {
    return countries.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

const PAYMENT_STATUS = {
  open: "Open",
  paid: "Paid",
  partially_refunded: "Paid, partially refunded",
  refunded: "Refunded",
} as const;

export function invoicePdfFileName(invoiceId: string) {
  return `${invoiceId.replace(/[^A-Za-z0-9-]/g, "_")}.pdf`;
}

export function renderInvoicePdf(
  doc: InvoiceDocument,
  issuer: InvoiceIssuer,
): Uint8Array<ArrayBuffer> {
  const { invoice } = doc;
  const money = (minor: number) => formatMinor(minor, invoice.currency);
  const pages: PdfPage[] = [];
  let page: PdfPage = [];
  let y = TOP;

  const text = (
    x: number,
    at: number,
    value: string,
    options: Omit<PdfText, "kind" | "x" | "y" | "text" | "size"> & {
      size?: number;
    } = {},
  ) =>
    page.push({
      kind: "text",
      x,
      y: at,
      text: value,
      size: options.size ?? 9,
      font: options.font,
      align: options.align,
      grey: options.grey,
    });
  const rule = (at: number, width = 0.5, from = LEFT) =>
    page.push({ kind: "line", x1: from, y1: at, x2: RIGHT, y2: at, width });

  const tableHeader = () => {
    const at = y;
    const head = { size: 8, font: "bold" as const };
    text(LEFT, at, "Item", head);
    text(COL.qty, at, "Qty", { ...head, align: "right" });
    text(COL.unit, at, "Unit price", { ...head, align: "right" });
    text(COL.discount, at, "Discount", { ...head, align: "right" });
    text(COL.net, at, "Net", { ...head, align: "right" });
    text(COL.vat, at, "VAT", { ...head, align: "right" });
    text(COL.total, at, "Total", { ...head, align: "right" });
    rule(at - 5);
    y = at - 18;
  };
  const newPage = (repeatTableHeader: boolean) => {
    pages.push(page);
    page = [];
    y = TOP;
    text(LEFT, y, `Invoice ${invoice.invoiceId} (continued)`, {
      font: "bold",
      size: 10,
    });
    y -= 24;
    if (repeatTableHeader) tableHeader();
  };
  const ensure = (height: number, inTable = false) => {
    if (y - height < BOTTOM) newPage(inTable);
  };

  // Issuer (left) and invoice data (right).
  text(LEFT, y, issuer.legalName, { font: "bold", size: 13 });
  let left = y - 16;
  for (const line of issuer.addressLines) {
    text(LEFT, left, line);
    left -= 12;
  }
  if (issuer.vatId) {
    text(LEFT, left, `VAT ID ${issuer.vatId}`);
    left -= 12;
  }
  if (issuer.email) {
    text(LEFT, left, issuer.email);
    left -= 12;
  }
  if (issuer.sample) {
    text(LEFT, left, "Sample issuer details (ACCOUNTING_ISSUER_* not set)", {
      size: 7,
      grey: true,
    });
    left -= 12;
  }

  text(RIGHT, y - 4, "Invoice", { font: "bold", size: 22, align: "right" });
  let right = y - 30;
  for (const [label, value] of [
    ["Invoice no.", invoice.invoiceId],
    ["Invoice date", formatDate(invoice.issuedAt)],
    ["Order no.", invoice.orderId],
    ["Order date", formatDate(doc.orderPlacedAt)],
    ["Customer no.", invoice.customerId],
  ]) {
    text(330, right, label, { grey: true });
    text(RIGHT, right, value, { align: "right" });
    right -= 13;
  }

  // Invoice address.
  y = Math.min(left, right) - 20;
  text(LEFT, y, "Invoice address (the order's delivery address)", {
    size: 7.5,
    grey: true,
  });
  y -= 14;
  if (doc.invoiceAddress) {
    const address = doc.invoiceAddress;
    text(LEFT, y, address.recipientName, { font: "bold", size: 10 });
    y -= 13;
    for (const line of [
      address.street,
      `${address.postalCode} ${address.city}`,
      countryName(address.country),
    ]) {
      text(LEFT, y, line);
      y -= 12;
    }
  } else {
    text(LEFT, y, `Customer ${invoice.customerId}`, { font: "bold" });
    y -= 12;
    text(LEFT, y, "No address is stored for this order.", { grey: true });
    y -= 12;
  }

  // Lines.
  y -= 22;
  tableHeader();
  for (const line of invoice.lines) {
    const wrapped = wrapText(line.description, ITEM_WIDTH - 8, 8.5);
    const description = wrapped.slice(0, 3);
    if (wrapped.length > 3) description[2] += " …";
    const seller = doc.sellerByLineNumber[line.lineNumber];
    const detail = [
      seller ? `Sold by ${seller}` : null,
      `VAT ${line.vatRatePercent} %`,
    ]
      .filter(Boolean)
      .join(" · ");
    const height = description.length * 11 + 16;
    ensure(height, true);
    const at = y;
    description.forEach((part, index) =>
      text(LEFT, at - index * 11, part, { size: 8.5 }),
    );
    text(LEFT, at - description.length * 11, detail, {
      size: 7,
      grey: true,
    });
    const cell = (x: number, value: string, bold = false) =>
      text(x, at, value, {
        size: 8.5,
        align: "right",
        font: bold ? "bold" : undefined,
      });
    cell(COL.qty, String(line.quantity));
    cell(
      COL.unit,
      line.unitPriceMinor === null ? "–" : money(line.unitPriceMinor),
    );
    cell(
      COL.discount,
      line.discountMinor ? `-${money(line.discountMinor)}` : "–",
    );
    cell(COL.net, money(line.netMinor));
    cell(COL.vat, money(line.vatMinor));
    cell(COL.total, money(line.grossMinor), true);
    rule(at - description.length * 11 - 6, 0.25);
    y = at - height - 2;
  }

  // Totals, with the VAT per rate.
  const rates = new Map<number, { net: number; vat: number }>();
  for (const line of invoice.lines) {
    const sum = rates.get(line.vatRatePercent) ?? { net: 0, vat: 0 };
    sum.net += line.netMinor;
    sum.vat += line.vatMinor;
    rates.set(line.vatRatePercent, sum);
  }
  ensure(30 + rates.size * 13 + 30);
  const labelX = 330;
  y -= 4;
  text(labelX, y, "Net total");
  text(RIGHT, y, money(invoice.netTotalMinor), { align: "right" });
  for (const [rate, sum] of [...rates].sort(([a], [b]) => b - a)) {
    y -= 13;
    text(labelX, y, `VAT ${rate} % on ${money(sum.net)}`);
    text(RIGHT, y, money(sum.vat), { align: "right" });
  }
  y -= 8;
  rule(y, 0.75, labelX);
  y -= 14;
  text(labelX, y, "Total incl. VAT", { font: "bold", size: 10.5 });
  text(RIGHT, y, money(invoice.grossTotalMinor), {
    font: "bold",
    size: 10.5,
    align: "right",
  });
  if (invoice.discountTotalMinor > 0) {
    y -= 13;
    text(
      labelX,
      y,
      `Includes discounts of ${money(invoice.discountTotalMinor)}`,
      {
        size: 8,
        grey: true,
      },
    );
  }

  // Notes, payment and refunds.
  const paragraph = (value: string, options: { grey?: boolean } = {}) => {
    for (const part of wrapText(value, RIGHT - LEFT, 8.5)) {
      ensure(12);
      text(LEFT, y, part, { size: 8.5, grey: options.grey });
      y -= 12;
    }
  };
  y -= 28;
  ensure(40);
  paragraph(
    "Prices include VAT. VAT is calculated per line on the price after its discount and rounded half up; shipping is its own line.",
    { grey: true },
  );
  y -= 6;
  ensure(30);
  text(LEFT, y, `Payment status: ${PAYMENT_STATUS[invoice.paymentStatus]}`, {
    font: "bold",
    size: 9,
  });
  y -= 14;
  if (invoice.payments.length === 0) paragraph("No payment received yet.");
  for (const payment of invoice.payments) {
    paragraph(
      `Received ${money(payment.amountMinor)}` +
        (payment.confirmedAt ? ` on ${formatDate(payment.confirmedAt)}` : "") +
        ` via ${payment.provider}, reference ${payment.providerReference ?? payment.paymentId}.`,
    );
  }
  if (doc.refunds.length > 0) {
    y -= 8;
    ensure(30);
    text(LEFT, y, "Refunds", { font: "bold", size: 9 });
    y -= 14;
    for (const refund of doc.refunds) {
      paragraph(
        `${formatDate(refund.recordedAt)}: ${money(refund.amountMinor)} refunded` +
          (refund.reason ? ` (${refund.reason})` : "") +
          ".",
      );
    }
    paragraph(
      "This invoice stays as issued; refunds are recorded against it.",
      { grey: true },
    );
  }

  pages.push(page);
  const count = pages.length;
  pages.forEach((each, index) => {
    const footer = [issuer.legalName, issuer.vatId && `VAT ID ${issuer.vatId}`]
      .filter(Boolean)
      .join(" · ");
    each.push(
      { kind: "line", x1: LEFT, y1: 52, x2: RIGHT, y2: 52, width: 0.25 },
      { kind: "text", x: LEFT, y: 40, text: footer, size: 7, grey: true },
      {
        kind: "text",
        x: RIGHT,
        y: 40,
        text: `Invoice ${invoice.invoiceId} · Page ${index + 1} of ${count}`,
        size: 7,
        grey: true,
        align: "right",
      },
    );
  });
  return buildPdf(pages, `Invoice ${invoice.invoiceId}`);
}
