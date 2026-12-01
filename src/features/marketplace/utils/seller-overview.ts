import type { Offer, SaleLine } from "../types/marketplace";

// What the seller dashboard shows about products and sales. Pure and client-safe.

export const PRODUCT_VIEWS = [
  "all",
  "active",
  "pending",
  "rejected",
  "sold-out",
  "blocked",
] as const;
export type ProductView = (typeof PRODUCT_VIEWS)[number];

/** Approved, but customers cannot buy any variant. */
export const isSoldOut = (offer: Offer) =>
  offer.status === "active" && offer.availability === "out_of_stock";

const inView = (offer: Offer, view: ProductView) => {
  switch (view) {
    case "all":
      return true;
    case "sold-out":
      return isSoldOut(offer);
    case "blocked":
      return offer.status === "blocked" || offer.status === "removed";
    default:
      return offer.status === view;
  }
};

export const countByView = (offers: readonly Offer[]) =>
  Object.fromEntries(
    PRODUCT_VIEWS.map((view) => [
      view,
      offers.filter((offer) => inView(offer, view)).length,
    ]),
  ) as Record<ProductView, number>;

/** Products in a view whose name, category or variants contain every search word. */
export function findProducts(
  offers: readonly Offer[],
  view: ProductView,
  query: string,
  categoryName: (slug: string) => string,
): Offer[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return offers.filter((offer) => {
    if (!inView(offer, view)) return false;
    const text = [
      offer.name,
      categoryName(offer.categorySlug),
      ...offer.items.map((item) => item.label),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export type AttentionItem = {
  offer: Offer;
  kind: "needs-changes" | "sold-out";
};

/** What the seller can act on now: rejected products first, then sold-out ones. */
export const attentionItems = (offers: readonly Offer[]): AttentionItem[] => [
  ...offers
    .filter((offer) => offer.status === "rejected")
    .map((offer) => ({ offer, kind: "needs-changes" as const })),
  ...offers
    .filter(isSoldOut)
    .map((offer) => ({ offer, kind: "sold-out" as const })),
];

/** Stock in words: total, what open checkouts hold, and sold-out variants. */
export function stockSummary(offer: Offer) {
  const available = offer.items.reduce((sum, item) => sum + item.available, 0);
  return {
    available,
    reserved: Math.max(0, offer.stock - available),
    soldOutVariants: offer.hasVariations
      ? offer.items.filter((item) => item.available === 0).length
      : 0,
  };
}

/** Order lines and their value. Cancelled orders do not count. */
export function salesSummary(sales: readonly SaleLine[]) {
  const counted = sales.filter((line) => line.orderStatus !== "cancelled");
  const sum = (lines: readonly SaleLine[]) =>
    lines.reduce((total, line) => total + line.totalMinor, 0);
  return {
    lines: counted.length,
    totalMinor: sum(counted),
    unpaidMinor: sum(counted.filter((line) => !line.paid)),
  };
}
