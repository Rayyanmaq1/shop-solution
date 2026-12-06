import { afterEach, describe, expect, it, vi } from "vitest";
import {
  imagesForRecommendation,
  relatedProductsSource,
} from "./related-products";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("relatedProductsSource", () => {
  it("uses catalog recommendations when no preview override is set", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE", "");
    expect(relatedProductsSource()).toBe("api");
  });

  it("uses the preview list only when that override is set", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE", "mock");
    expect(relatedProductsSource()).toBe("mock");
  });

  it("keeps production on catalog recommendations", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE", "mock");
    expect(relatedProductsSource()).toBe("api");
  });
});

describe("imagesForRecommendation", () => {
  it("uses the published sample photo when the catalog sends no image", () => {
    expect(
      imagesForRecommendation(
        "Ceramic Coffee Mug",
        [],
        [
          {
            name: "Ceramic Coffee Mug",
            images: ["/assets/images/products/coffee-mug.jpg"],
          },
        ],
      ),
    ).toEqual(["/assets/images/products/coffee-mug.jpg"]);
  });
});
