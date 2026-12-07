// The invoice PDF (story step o: the customer's invoice): the PDF writer, the layout and
// the issuer details. Amounts are story step k: M1 59.90 with Marketing's 5.99 off, VAT
// 861 (.claude/skills/accounting-tests/scripts/expected.py share 5391 19 119), shipping
// 4.99 at 19 % -> VAT 80 (share 499 19 119).
import { describe, expect, it } from "vitest";
import type { Invoice, InvoiceDocument } from "../types/invoice";
import { invoiceIssuer, type InvoiceIssuer } from "../utils/invoice-issuer";
import { invoicePdfFileName, renderInvoicePdf } from "../utils/invoice-pdf";
import {
  buildPdf,
  pdfString,
  textWidth,
  winAnsiBytes,
  wrapText,
} from "../utils/pdf-document";

const ascii = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

// The text the PDF shows: every literal string drawn with Tj, unescaped, WinAnsi decoded.
function pdfTexts(bytes: Uint8Array): string[] {
  const texts: string[] = [];
  for (const match of ascii(bytes).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)) {
    const raw = match[1].replace(/\\([0-7]{3}|.)/g, (_, esc: string) =>
      esc.length === 3 ? String.fromCharCode(parseInt(esc, 8)) : esc,
    );
    texts.push(
      raw.replace(/\x80/g, "€").replace(/\x85/g, "…").replace(/\x96/g, "–"),
    );
  }
  return texts;
}

const issuer: InvoiceIssuer = {
  legalName: "Shop Solution GmbH",
  addressLines: ["Hauptplatz 1", "94469 Deggendorf", "Germany"],
  vatId: "DE123456789",
  email: "invoices@example.com",
  sample: false,
};

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    invoiceId: "INV-200002",
    orderId: "O-200002",
    customerId: "cus-1",
    currency: "EUR",
    issuedAt: "2026-12-02T10:00:00.000Z",
    netTotalMinor: 4_530 + 419,
    vatTotalMinor: 861 + 80,
    grossTotalMinor: 5_391 + 499,
    discountTotalMinor: 599,
    checkoutVatMinor: 941,
    paymentStatus: "paid",
    shipmentStatus: null,
    shipmentId: null,
    lines: [
      {
        lineNumber: 1,
        orderLineId: "line-1",
        description: "Wireless mouse M1",
        quantity: 1,
        unitPriceMinor: 5_990,
        discountMinor: 599,
        netMinor: 4_530,
        vatRatePercent: 19,
        vatMinor: 861,
        grossMinor: 5_391,
      },
      {
        lineNumber: 2,
        orderLineId: null,
        description: "Shipping (Standard)",
        quantity: 1,
        unitPriceMinor: null,
        discountMinor: 0,
        netMinor: 419,
        vatRatePercent: 19,
        vatMinor: 80,
        grossMinor: 499,
      },
    ],
    payments: [
      {
        paymentId: "pay-1",
        amountMinor: 5_890,
        provider: "card",
        providerReference: "PAY-200002-a1",
        confirmedAt: "2026-12-02T09:59:00.000Z",
      },
    ],
    ...overrides,
  };
}

function doc(overrides: Partial<InvoiceDocument> = {}): InvoiceDocument {
  return {
    invoice: invoice(),
    orderPlacedAt: "2026-12-02T09:58:00.000Z",
    invoiceAddress: {
      recipientName: "Lea Hoffmann",
      street: "Hauptstr. 5",
      postalCode: "94469",
      city: "Deggendorf",
      country: "DE",
    },
    sellerByLineNumber: { 1: "Tech Seller" },
    refunds: [],
    ...overrides,
  };
}

describe("PDF writer", () => {
  it("writes WinAnsi text: € as one byte, unknown characters as ?", () => {
    expect(winAnsiBytes("€5 – ä")).toEqual([
      0x80, 0x35, 0x20, 0x96, 0x20, 0xe4,
    ]);
    expect(winAnsiBytes("日")).toEqual([0x3f]);
    expect(pdfString("a(b)c\\")).toBe("(a\\(b\\)c\\\\)");
    expect(pdfString("€1")).toBe("(\\2001)");
  });

  it("measures Helvetica: digits are 556/1000 em, so amounts line up", () => {
    expect(textWidth("0123456789", 10)).toBeCloseTo(55.6);
    expect(textWidth("1", 10, "bold")).toBeCloseTo(5.56);
  });

  it("wraps text at the width and cuts words longer than a line", () => {
    expect(wrapText("Wireless mouse M1 with a long name", 70, 9)).toEqual([
      "Wireless mouse",
      "M1 with a long",
      "name",
    ]);
    const cut = wrapText("x".repeat(40), 50, 9);
    expect(cut.length).toBeGreaterThan(1);
    expect(cut.join("")).toBe("x".repeat(40));
  });

  it("builds a valid file: every xref offset points at its object", () => {
    const bytes = buildPdf(
      [
        [{ kind: "text", x: 50, y: 800, text: "Page one", size: 9 }],
        [{ kind: "line", x1: 50, y1: 700, x2: 500, y2: 700 }],
      ],
      "Test",
    );
    const file = ascii(bytes);
    expect(file.startsWith("%PDF-1.4\n")).toBe(true);
    expect(file.endsWith("%%EOF\n")).toBe(true);
    expect(file).toContain("/Count 2");

    const startxref = Number(file.match(/startxref\n(\d+)\n/)![1]);
    expect(file.slice(startxref, startxref + 4)).toBe("xref");
    const entries = [...file.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    );
    expect(entries).toHaveLength(9); // 5 fixed objects + 2 per page
    entries.forEach((offset, index) =>
      expect(file.slice(offset)).toMatch(new RegExp(`^${index + 1} 0 obj\\n`)),
    );
    for (const stream of file.matchAll(
      /<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g,
    ))
      expect(stream[2].length).toBe(Number(stream[1]));
  });
});

describe("invoice PDF layout", () => {
  it("shows issuer, invoice address, lines with seller and the totals", () => {
    const bytes = renderInvoicePdf(doc(), issuer);
    const texts = pdfTexts(bytes);
    expect(ascii(bytes)).toContain("/Title (Invoice INV-200002)");
    expect(texts).toEqual(
      expect.arrayContaining([
        "Shop Solution GmbH",
        "Hauptplatz 1",
        "VAT ID DE123456789",
        "Invoice",
        "INV-200002",
        "O-200002",
        "2 Dec 2026",
        "Lea Hoffmann",
        "Hauptstr. 5",
        "94469 Deggendorf",
        "Germany",
        "Wireless mouse M1",
        "Sold by Tech Seller · VAT 19 %",
        "Shipping (Standard)",
        "VAT 19 %",
        "-€5.99",
        "€45.30",
        "€8.61",
        "€53.91",
        "Net total",
        "€49.49",
        "VAT 19 % on €49.49",
        "€9.41",
        "Total incl. VAT",
        "€58.90",
        "Includes discounts of €5.99",
        "Payment status: Paid",
        "Invoice INV-200002 · Page 1 of 1",
      ]),
    );
    expect(texts).toContain(
      "Received €58.90 on 2 Dec 2026 via card, reference PAY-200002-a1.",
    );
    expect(texts.join(" ")).not.toContain("Refunds");
  });

  it("sums the VAT per rate from the stored lines", () => {
    const base = invoice();
    const sevenPercent = {
      ...base.lines[0],
      lineNumber: 3,
      orderLineId: "line-3",
      description: "Book",
      unitPriceMinor: 1_070,
      discountMinor: 0,
      netMinor: 1_000,
      vatRatePercent: 7,
      vatMinor: 70,
      grossMinor: 1_070,
    };
    const texts = pdfTexts(
      renderInvoicePdf(
        doc({ invoice: { ...base, lines: [...base.lines, sevenPercent] } }),
        issuer,
      ),
    );
    expect(texts).toEqual(
      expect.arrayContaining([
        "VAT 19 % on €49.49",
        "VAT 7 % on €10.00",
        "€0.70",
      ]),
    );
    expect(texts.indexOf("VAT 19 % on €49.49")).toBeLessThan(
      texts.indexOf("VAT 7 % on €10.00"),
    );
  });

  it("keeps the invoice as issued and lists refunds against it", () => {
    const texts = pdfTexts(
      renderInvoicePdf(
        doc({
          invoice: invoice({ paymentStatus: "partially_refunded" }),
          refunds: [
            {
              amountMinor: 499,
              recordedAt: "2026-12-04T12:00:00.000Z",
              reason: "Shipping refunded",
            },
          ],
        }),
        issuer,
      ),
    );
    expect(texts).toEqual(
      expect.arrayContaining([
        "€58.90",
        "Payment status: Paid, partially refunded",
        "Refunds",
        "4 Dec 2026: €4.99 refunded (Shipping refunded).",
        "This invoice stays as issued; refunds are recorded against it.",
      ]),
    );
  });

  it("says so when the order has no stored address", () => {
    const texts = pdfTexts(
      renderInvoicePdf(doc({ invoiceAddress: null }), issuer),
    );
    expect(texts).toEqual(
      expect.arrayContaining([
        "Customer cus-1",
        "No address is stored for this order.",
      ]),
    );
  });

  it("continues long orders on further pages with the header repeated", () => {
    const base = invoice();
    const lines = Array.from({ length: 60 }, (_, index) => ({
      ...base.lines[0],
      lineNumber: index + 1,
      description: `Item ${index + 1}`,
    }));
    const bytes = renderInvoicePdf(
      doc({ invoice: { ...base, lines }, sellerByLineNumber: {} }),
      issuer,
    );
    const texts = pdfTexts(bytes);
    const pages = Number(ascii(bytes).match(/\/Count (\d+)/)![1]);
    expect(pages).toBeGreaterThan(1);
    expect(texts).toContain(`Invoice INV-200002 · Page ${pages} of ${pages}`);
    // Every page after the first starts with the invoice number; the table header is
    // repeated on each page that holds lines (the totals may start a page of their own).
    expect(
      texts.filter((t) => t === "Invoice INV-200002 (continued)"),
    ).toHaveLength(pages - 1);
    expect(
      texts.filter((t) => t === "Unit price").length,
    ).toBeGreaterThanOrEqual(pages - 1);
    expect(texts).toEqual(expect.arrayContaining(["Item 1", "Item 60"]));
  });

  it("cuts a very long description after three lines", () => {
    const base = invoice();
    const long = { ...base.lines[0], description: "word ".repeat(80).trim() };
    const texts = pdfTexts(
      renderInvoicePdf(doc({ invoice: { ...base, lines: [long] } }), issuer),
    );
    const descriptionLines = texts.filter((t) => t.startsWith("word"));
    expect(descriptionLines).toHaveLength(3);
    expect(descriptionLines[2].endsWith(" …")).toBe(true);
  });

  it("names the file after the invoice number", () => {
    expect(invoicePdfFileName("INV-200002")).toBe("INV-200002.pdf");
    expect(invoicePdfFileName('INV-1"; x')).toBe("INV-1___x.pdf");
  });
});

describe("invoice issuer", () => {
  it("reads the shop operator's details from ACCOUNTING_ISSUER_*", () => {
    expect(
      invoiceIssuer({
        ACCOUNTING_ISSUER_NAME: " Shop Solution GmbH ",
        ACCOUNTING_ISSUER_ADDRESS: "Hauptplatz 1| 94469 Deggendorf |Germany",
        ACCOUNTING_ISSUER_VAT_ID: "DE123456789",
        ACCOUNTING_ISSUER_EMAIL: "",
      }),
    ).toEqual({
      legalName: "Shop Solution GmbH",
      addressLines: ["Hauptplatz 1", "94469 Deggendorf", "Germany"],
      vatId: "DE123456789",
      email: null,
      sample: false,
    });
  });

  it("falls back to marked sample details, which the PDF labels", () => {
    const sample = invoiceIssuer({});
    expect(sample.sample).toBe(true);
    expect(pdfTexts(renderInvoicePdf(doc(), sample))).toContain(
      "Sample issuer details (ACCOUNTING_ISSUER_* not set)",
    );
  });
});
