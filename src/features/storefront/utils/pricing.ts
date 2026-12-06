/**
 * Price helpers shared by the product pages, cart and checkout.
 *
 * All prices are in EUR and include VAT, so the VAT line shows the portion
 * already contained in the total.
 *
 * Per ERP architectural rules and cross-module agreement:
 * Accounting calculates the VAT based on the subtotal and returns the VAT amount
 * to Storefront to be included in the total.
 */

/** Stand-in for Accounting `vatRate` (19% standard rate, Germany, per contracts/accounting.yaml). */
export const VAT_RATE = 0.19;

/** e.g. "19%" — for the VAT line in summaries */
export const VAT_PERCENT_LABEL = `${Math.round(VAT_RATE * 100)}%`;

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** Minor units (euro cents) to euros, e.g. 2999 → 29.99 */
export function minorToMajor(amountMinor: number): number {
  return amountMinor / 100;
}

export function formatCurrency(amount: number): string {
  return `€${amount.toFixed(2)}`;
}

/** VAT portion contained in a VAT-inclusive amount (integer half-up cents). */
export function includedVat(grossAmount: number): number {
  const grossMinor = Math.round(grossAmount * 100);
  if (grossMinor <= 0) return 0;
  const vatBps = Math.round(VAT_RATE * 10_000);
  const vatMinor = Math.floor(
    (2 * grossMinor * vatBps + (10_000 + vatBps)) / (2 * (10_000 + vatBps)),
  );
  return minorToMajor(vatMinor);
}

/**
 * Delegated Accounting VAT calculation service:
 * Accounting calculates the VAT based on the subtotal and returns the amount to Storefront.
 */
export interface AccountingVatSummary {
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  currency: "EUR";
}

export function calculateAccountingVat(subtotal: number): AccountingVatSummary {
  return {
    subtotal,
    vatRate: VAT_RATE,
    vatAmount: includedVat(subtotal),
    currency: "EUR",
  };
}
