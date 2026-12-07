// Who issues the invoice: the shop operator, whose legal details every invoice must show.
// The shared schema has no table for the operator, so the details come from Accounting's
// environment (ACCOUNTING_ISSUER_*). Without them the PDF shows clearly marked sample
// details, so the local demo works; a real deployment sets them.

type Env = Record<string, string | undefined>;

export type InvoiceIssuer = {
  legalName: string;
  addressLines: string[];
  vatId: string | null;
  email: string | null;
  /** True when ACCOUNTING_ISSUER_NAME is not set and sample details are shown. */
  sample: boolean;
};

const SAMPLE_ISSUER: InvoiceIssuer = {
  legalName: "Shop Solution Demo GmbH",
  addressLines: ["Demostraße 1", "94469 Deggendorf", "Germany"],
  vatId: null,
  email: null,
  sample: true,
};

const clean = (value: string | undefined) => value?.trim() || null;

/** ACCOUNTING_ISSUER_ADDRESS separates lines with "|", e.g. "Street 1|94469 Deggendorf|Germany". */
export function invoiceIssuer(env: Env = process.env): InvoiceIssuer {
  const legalName = clean(env.ACCOUNTING_ISSUER_NAME);
  if (!legalName) return SAMPLE_ISSUER;
  return {
    legalName,
    addressLines: (env.ACCOUNTING_ISSUER_ADDRESS ?? "")
      .split("|")
      .map((line) => line.trim())
      .filter(Boolean),
    vatId: clean(env.ACCOUNTING_ISSUER_VAT_ID),
    email: clean(env.ACCOUNTING_ISSUER_EMAIL),
    sample: false,
  };
}
