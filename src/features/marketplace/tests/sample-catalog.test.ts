import { describe, expect, it } from "vitest";
import {
  createOfferSchema,
  MAX_VARIATIONS,
} from "../schemas/marketplace.schema";
import {
  isLocalDatabase,
  SAMPLE_CATEGORIES,
  SAMPLE_SHOPS,
  sampleOfferInput,
  sampleSellerEmail,
} from "../utils/sample-catalog";

const image = "mkt_seller1_" + "a".repeat(32);

describe("sample catalog", () => {
  const slugs = new Set(SAMPLE_CATEGORIES.map(([slug]) => slug));

  it.each(SAMPLE_SHOPS.map((shop) => [shop.name, shop] as const))(
    "%s only has valid, distinct products in known categories",
    (_name, shop) => {
      const names = shop.products.map(([name]) => name);
      expect(new Set(names).size).toBe(names.length);
      for (const product of shop.products) {
        const input = sampleOfferInput(shop, product, [image], () => 3);
        const result = createOfferSchema.safeParse(input);
        expect(result.error, product[0]).toBeUndefined();
        expect(slugs.has(input.categorySlug), product[0]).toBe(true);
        expect(input.variations.length).toBeLessThanOrEqual(MAX_VARIATIONS);
      }
    },
  );

  it("uses every category and gives each shop its own sign-in", () => {
    const used = SAMPLE_SHOPS.flatMap((s) => s.products.map((p) => p[1]));
    expect(new Set(used)).toEqual(slugs);
    const emails = SAMPLE_SHOPS.map((_, index) => sampleSellerEmail(index));
    expect(new Set(emails).size).toBe(SAMPLE_SHOPS.length);
    for (const email of emails) expect(email).toMatch(/@example\.test$/);
  });
});

describe("isLocalDatabase (the seed's safety check)", () => {
  it.each([
    "postgresql://shop:shop@localhost:5432/shop",
    "postgresql://shop:shop@127.0.0.1/shop",
    "postgresql://shop:shop@[::1]:5432/shop",
  ])("accepts %s", (url) => expect(isLocalDatabase(url)).toBe(true));

  it.each([
    undefined,
    "",
    "not a url",
    "postgresql://u:p@db.example.com/shop",
    "postgresql://u:p@localhost.example.com/shop",
    "postgresql://u:p@localhost/shop?host=db.example.com",
    "postgresql://u:p@localhost/shop?hostaddr=203.0.113.5",
  ])("refuses %s", (url) => expect(isLocalDatabase(url)).toBe(false));
});
