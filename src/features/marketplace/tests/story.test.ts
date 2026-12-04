import { describe, expect, it } from "vitest";
import { createOfferSchema } from "../schemas/marketplace.schema";
import {
  isPublic,
  planNewItems,
  planOfferUpdate,
  type OfferState,
} from "../server/services/rules";
import { batteries, mouseM1 } from "./story-fixtures";

// Marketplace's part of the demo story at module level (level 1), without a
// database. story.db.test.ts runs the same part through the API.

const listing = (product: typeof mouseM1) =>
  createOfferSchema.parse({
    ...product,
    categorySlug: "electronics",
    imageKeys: [`mkt_seller1_${"0".repeat(32)}`],
  });

describe("step d: a seller lists the story products", () => {
  it("accepts M1 at 59.90 EUR as one item", () => {
    expect(planNewItems(listing(mouseM1))).toMatchObject([
      { isDefault: true, priceMinor: 5990, stock: 10 },
    ]);
  });

  it("needs an image", () => {
    const result = createOfferSchema.safeParse({
      ...listing(mouseM1),
      imageKeys: [],
    });
    expect(result.error?.issues[0].path).toEqual(["imageKeys"]);
  });

  it("is public only after the shop, the offer and the product are active", () => {
    expect(isPublic("pending", "active", "draft")).toBe(false);
    expect(isPublic("active", "pending", "active")).toBe(false);
    expect(isPublic("active", "active", "active")).toBe(true);
  });
});

describe("data for step f: price of a pack", () => {
  it("keeps the pack price the seller set, not 4 times the single price", () => {
    const [single, pack] = planNewItems(listing(batteries));
    expect(single).toMatchObject({ priceMinor: 150, stock: 20 });
    expect(pack).toMatchObject({
      options: { Pack: "Pack of 4" },
      priceMinor: 500,
      stock: 5,
    });
    expect(pack.priceMinor).not.toBe(4 * single.priceMinor);
  });
});

describe("data for step l: stock held by checkout", () => {
  it("refuses a seller's stock change below the held units", () => {
    const { categorySlug, imageKeys } = listing(mouseM1);
    const current: OfferState = {
      status: "active",
      name: mouseM1.name,
      description: mouseM1.description,
      categorySlug,
      attributes: {},
      imageKeys,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      weightGrams: null,
      items: planNewItems(listing(mouseM1)).map((item) => ({
        ...item,
        id: "item_m1",
        held: 3,
      })),
    };
    expect(() => planOfferUpdate(current, { stock: 2 })).toThrow(
      expect.objectContaining({ code: "STOCK_BELOW_HELD" }),
    );
    expect(planOfferUpdate(current, { stock: 3 }).items[0].stock).toBe(3);
  });
});
