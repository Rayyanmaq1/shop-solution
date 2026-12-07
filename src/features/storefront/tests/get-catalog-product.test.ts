import { beforeEach, describe, expect, it, vi } from "vitest";

const marketplace = vi.hoisted(() => {
  class MarketplaceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return { MarketplaceError, getProduct: vi.fn() };
});

vi.mock("@/features/marketplace/server", () => marketplace);

import { getCatalogProduct } from "../server/actions/get-catalog-product";

const PRODUCT = {
  productId: "prod-1",
  name: "Stoneware mug",
  description: "A mug.",
  categorySlug: "home-kitchen",
  attributes: {},
  status: "active",
  offers: [
    {
      offerId: "offer-1",
      productId: "prod-1",
      sellerId: "seller-1",
      sellerDisplayName: "Anna's Ceramics",
      name: "Stoneware mug",
      description: "A mug.",
      categorySlug: "home-kitchen",
      attributes: {},
      hasVariations: false,
      items: [
        {
          offerItemId: "item-default",
          productVariantId: "variant-default",
          variantCode: "default",
          label: "Default",
          options: {},
          priceMinor: 1999,
          currency: "EUR",
          stock: 5,
          available: 5,
          availability: "in_stock",
          images: [],
          inheritsImages: true,
        },
      ],
      variationOptions: [],
      priceMinor: 1999,
      maximumPriceMinor: 1999,
      currency: "EUR",
      stock: 5,
      availability: "in_stock",
      images: [],
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      weightGrams: null,
      status: "active",
      statusReason: null,
      updatedAt: "2026-12-01T10:00:00.000Z",
    },
  ],
};

beforeEach(() => {
  marketplace.getProduct.mockReset();
});

describe("getCatalogProduct", () => {
  it("maps the Marketplace product", async () => {
    marketplace.getProduct.mockResolvedValue(PRODUCT);
    expect((await getCatalogProduct("prod-1"))?.offerItemId).toBe(
      "item-default",
    );
    expect(marketplace.getProduct).toHaveBeenCalledWith("prod-1");
  });

  it("returns null for an unknown product", async () => {
    marketplace.getProduct.mockRejectedValue(
      new marketplace.MarketplaceError(404, "PRODUCT_NOT_FOUND", "Not found."),
    );
    expect(await getCatalogProduct("missing")).toBeNull();
  });

  it("returns null for a malformed ID without asking Marketplace", async () => {
    expect(await getCatalogProduct("../etc/passwd")).toBeNull();
    expect(await getCatalogProduct("x".repeat(65))).toBeNull();
    expect(marketplace.getProduct).not.toHaveBeenCalled();
  });

  it("lets other failures through, so the page shows its error state", async () => {
    marketplace.getProduct.mockRejectedValue(new Error("database down"));
    await expect(getCatalogProduct("prod-1")).rejects.toThrow("database down");
  });
});
