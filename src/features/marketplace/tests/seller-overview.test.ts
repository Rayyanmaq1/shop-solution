import { describe, expect, it } from "vitest";
import type { Offer, OfferItem, SaleLine } from "../types/marketplace";
import {
  attentionItems,
  countByView,
  findProducts,
  isSoldOut,
  salesSummary,
  stockSummary,
} from "../utils/seller-overview";

const item = (label: string, stock: number, available = stock): OfferItem => ({
  offerItemId: `item-${label}`,
  productVariantId: `variant-${label}`,
  variantCode: `v_${label}`,
  label,
  options: {},
  priceMinor: 1000,
  currency: "EUR",
  stock,
  available,
  availability: available > 0 ? "in_stock" : "out_of_stock",
  images: [],
  inheritsImages: true,
});

function offer(
  name: string,
  status: Offer["status"],
  items = [item("Standard", 5)],
): Offer {
  return {
    offerId: name,
    productId: name,
    sellerId: "seller",
    name,
    description: "",
    categorySlug: "clothing",
    attributes: {},
    hasVariations: items.length > 1,
    items,
    variationOptions: [],
    priceMinor: 1000,
    maximumPriceMinor: 1000,
    currency: "EUR",
    stock: items.reduce((sum, i) => sum + i.stock, 0),
    availability: items.some((i) => i.available > 0)
      ? "in_stock"
      : "out_of_stock",
    images: [],
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    weightGrams: null,
    status,
    statusReason: null,
    updatedAt: "2026-11-30T10:00:00.000Z",
  };
}

const live = offer("Wool Coat", "active", [
  item("M / Black", 4, 2),
  item("L / Black", 0),
]);
const soldOut = offer("Cardigan", "active", [item("Standard", 0)]);
const pendingEmpty = offer("Scarf", "pending", [item("Standard", 0)]);
const rejected = offer("Belt", "rejected");
const all = [
  soldOut,
  live,
  pendingEmpty,
  rejected,
  offer("Trousers", "blocked"),
  offer("Hat", "removed"),
];
const category = (slug: string) => (slug === "clothing" ? "Clothing" : slug);

describe("product views", () => {
  it("only calls approved products sold out", () => {
    expect(isSoldOut(soldOut)).toBe(true);
    expect(isSoldOut(pendingEmpty)).toBe(false);
    expect(isSoldOut(live)).toBe(false);
  });
  it("counts reserved stock as not buyable", () => {
    expect(isSoldOut(offer("Held", "active", [item("Standard", 3, 0)]))).toBe(
      true,
    );
  });
  it("counts every view, with removed products under blocked", () => {
    expect(countByView(all)).toEqual({
      all: 6,
      active: 2,
      pending: 1,
      rejected: 1,
      "sold-out": 1,
      blocked: 2,
    });
  });
  it("searches names, categories and variants, within the chosen view", () => {
    const names = (view: Parameters<typeof findProducts>[1], query: string) =>
      findProducts(all, view, query, category).map((o) => o.name);
    expect(names("all", "  wool ")).toEqual(["Wool Coat"]);
    expect(names("all", "black coat")).toEqual(["Wool Coat"]);
    expect(names("pending", "CLOTHING")).toEqual(["Scarf"]);
    expect(names("rejected", "wool")).toEqual([]);
    expect(names("all", "")).toHaveLength(6);
  });
});

describe("attention list", () => {
  it("has rejected products first, then sold-out ones, and nothing else", () => {
    expect(attentionItems(all).map((a) => [a.offer.name, a.kind])).toEqual([
      ["Belt", "needs-changes"],
      ["Cardigan", "sold-out"],
    ]);
    expect(attentionItems([live])).toEqual([]);
  });
});

describe("summaries", () => {
  it("separates available and reserved stock and counts sold-out variants", () => {
    expect(stockSummary(live)).toEqual({
      available: 2,
      reserved: 2,
      soldOutVariants: 1,
    });
    expect(stockSummary(soldOut).soldOutVariants).toBe(0);
  });
  it("leaves cancelled orders out and shows what is unpaid", () => {
    const line = (patch: Partial<SaleLine>): SaleLine => ({
      orderLineId: "line",
      orderId: "order",
      offerId: "offer",
      offerItemId: "item",
      productName: "Wool Coat",
      variantLabel: "",
      quantity: 1,
      unitPriceMinor: 1000,
      totalMinor: 1000,
      currency: "EUR",
      placedAt: "2026-11-30T10:00:00.000Z",
      orderStatus: "placed",
      paid: true,
      ...patch,
    });
    expect(
      salesSummary([
        line({}),
        line({ totalMinor: 500, paid: false }),
        line({ totalMinor: 9000, orderStatus: "cancelled", paid: false }),
      ]),
    ).toEqual({ lines: 2, totalMinor: 1500, unpaidMinor: 500 });
    expect(salesSummary([]).totalMinor).toBe(0);
  });
});
