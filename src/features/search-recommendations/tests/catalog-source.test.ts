import { describe, expect, it } from "vitest";
import type { Offer } from "@/features/marketplace/types/marketplace";
import { catalogSchema } from "../schemas/contracts";
import {
  absoluteImageUrl,
  appOrigin,
  mapDiscoveryOffer,
} from "../server/repositories/catalog-source";
import { catalogSnapshot } from "../server/repositories/snapshots";
import { purchaseGroupsFrom } from "../server/repositories/purchase-source";

const origin = "http://localhost:3000";

function marketplaceOffer(patch: Partial<Offer> = {}): Offer {
  return {
    offerId: "off_a",
    productId: "prd_a",
    sellerId: "sel_a",
    name: "Lamp",
    description: "A lamp",
    categorySlug: "home-kitchen",
    attributes: { color: "white" },
    hasVariations: false,
    items: [],
    variationOptions: [],
    priceMinor: 1999,
    maximumPriceMinor: 1999,
    currency: "EUR",
    stock: 3,
    availability: "in_stock",
    images: [{ imageKey: "img", imageUrl: "/api/v1/marketplace/images/img" }],
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    weightGrams: null,
    status: "active",
    statusReason: null,
    updatedAt: "2026-10-26T12:00:00.000Z",
    ...patch,
  };
}

describe("catalog mapping", () => {
  it("uses the deployed host when the auth URL is unset", () => {
    expect(
      appOrigin({
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: "shop-solution.vercel.app",
      }),
    ).toBe("https://shop-solution.vercel.app");
  });

  it("maps a marketplace offer onto the search offer", () => {
    expect(mapDiscoveryOffer(marketplaceOffer(), origin)).toMatchObject({
      offerId: "off_a",
      productId: "prd_a",
      sellerId: "sel_a",
      category: "home-kitchen",
      priceMinor: 1999,
      availability: "in_stock",
      currency: "EUR",
      imageUrls: ["http://localhost:3000/api/v1/marketplace/images/img"],
    });
  });

  it("keeps an absolute image and drops a relative image without an origin", () => {
    const offer = marketplaceOffer({
      images: [
        { imageKey: "abs", imageUrl: "https://cdn.example/a.jpg" },
        { imageKey: "rel", imageUrl: "/api/v1/marketplace/images/rel" },
      ],
    });
    expect(mapDiscoveryOffer(offer, "")?.imageUrls).toEqual([
      "https://cdn.example/a.jpg",
    ]);
    expect(absoluteImageUrl("/api/v1/marketplace/images/rel", origin)).toBe(
      "http://localhost:3000/api/v1/marketplace/images/rel",
    );
  });

  it("skips a non-EUR or otherwise unusable row", () => {
    expect(
      mapDiscoveryOffer(marketplaceOffer({ currency: "USD" }), origin),
    ).toBe(null);
    expect(
      mapDiscoveryOffer(marketplaceOffer({ updatedAt: "yesterday" }), origin),
    ).toBe(null);
  });

  it("accepts two offers of one product and leaves removed offers out of the snapshot", () => {
    const first = mapDiscoveryOffer(marketplaceOffer(), origin);
    const second = mapDiscoveryOffer(
      marketplaceOffer({
        offerId: "off_b",
        sellerId: "sel_b",
        priceMinor: 2500,
      }),
      origin,
    );
    const removed = mapDiscoveryOffer(
      marketplaceOffer({ offerId: "off_c", status: "removed" }),
      origin,
    );
    expect(first && second && removed).toBeTruthy();
    expect(catalogSchema.safeParse([first, second]).success).toBe(true);
    const snapshot = catalogSnapshot([first, second, removed]);
    expect(snapshot.public.offers.map((offer) => offer.offerId)).toEqual([
      "off_a",
      "off_b",
    ]);
    expect(
      snapshot.moderation.offers.some((offer) => offer.status === "removed"),
    ).toBe(false);
  });
});

describe("purchase groups", () => {
  it("deduplicates product ids per order and drops empty orders", () => {
    expect(
      purchaseGroupsFrom([
        { id: "ord_1", productIds: ["prd_a", "prd_a", "prd_b"] },
        { id: "ord_2", productIds: [] },
      ]),
    ).toEqual([{ purchaseId: "ord_1", productIds: ["prd_a", "prd_b"] }]);
  });
});
