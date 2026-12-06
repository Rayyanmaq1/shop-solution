import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSimilarProducts,
  recommendationImageUrl,
} from "./search-recommendations-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recommendationImageUrl", () => {
  it("loads a published catalog photo from the site when the marketplace file is not on this server", () => {
    expect(
      recommendationImageUrl(
        "http://localhost:3006/api/v1/marketplace/images/mkt_abc",
        "http://localhost:3000",
        { mkt_abc: "/marketplace-images/mkt_abc.jpg" },
      ),
    ).toBe("/marketplace-images/mkt_abc.jpg");
  });

  it("drops the 1 pixel seed placeholder instead of showing it as a photo", () => {
    expect(
      recommendationImageUrl(
        "http://localhost:3006/api/v1/marketplace/images/mkt_cmx3qw2up00013hhj0307czzj_a455680c53000e77f668c238e41b17f9",
        "http://localhost:3000",
      ),
    ).toBe("");
  });

  it("leaves an image hosted outside this shop unchanged", () => {
    expect(
      recommendationImageUrl(
        "https://cdn.example/a.jpg",
        "http://localhost:3000",
      ),
    ).toBe("https://cdn.example/a.jpg");
  });
});

describe("getSimilarProducts", () => {
  it("uses the catalog product of the same name when the page id is unknown", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (
          url.includes("/recommendations/similar") &&
          url.includes("productId=P-2")
        ) {
          return new Response(null, { status: 404 });
        }
        if (url.includes("/api/v1/search")) {
          return Response.json({
            data: {
              items: [
                { productId: "cmx_mug", name: "Ceramic Coffee Mug" },
                { productId: "cmx_other", name: "Travel Mug" },
              ],
            },
          });
        }
        if (url.includes("productId=cmx_mug")) {
          return Response.json({
            data: {
              items: [
                {
                  offerId: "off_lamp",
                  productId: "cmx_lamp",
                  sellerId: "sel_1",
                  name: "Metal Desk Lamp",
                  category: "home-living",
                  imageUrls: [
                    "http://localhost:3006/api/v1/marketplace/images/mkt_lamp",
                  ],
                  priceMinor: 3490,
                  currency: "EUR",
                  availability: "in_stock",
                },
              ],
            },
          });
        }
        return new Response(null, { status: 500 });
      }),
    );

    const result = await getSimilarProducts("P-2", 4, "Ceramic Coffee Mug");
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.items.map((item) => item.name)).toEqual([
        "Metal Desk Lamp",
      ]);
    }
  });
});
