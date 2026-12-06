/**
 * Related products — single entry point for the product page.
 *
 * Chooses where recommendations come from:
 *   - 'api'  → Search & Recommendations (src/services/search-recommendations-api.ts)
 *   - 'mock' → fixed preview list for UI development (src/data/recommendations)
 *
 * Catalog product pages use Search & Recommendations, which reads the shared
 * shop database. Set NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=mock to force the
 * fixed preview list while designing the section. Production builds always
 * use 'api', so mock data can never be shown to customers as real
 * recommendations. A sample page id such as P-2 is resolved to the one
 * catalog product with the same name before that call.
 */

import { getSimilarProducts } from "@/features/storefront/server/services/search-recommendations-api";
import type { SimilarProductsResult } from "@/features/storefront/types/recommendation";

export type RelatedProductsSource = "api" | "mock";

export type RelatedProductsResult = SimilarProductsResult & {
  source: RelatedProductsSource;
};

export function relatedProductsSource(): RelatedProductsSource {
  if (process.env.NODE_ENV === "production") return "api";
  return process.env.NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE === "mock"
    ? "mock"
    : "api";
}

export function imagesForRecommendation(
  name: string,
  imageUrls: readonly string[],
  samples: readonly { name: string; images: readonly string[] }[],
): string[] {
  if (imageUrls.length > 0) return [...imageUrls];
  const key = name.trim().toLocaleLowerCase();
  const sample = samples.find(
    (item) => item.name.trim().toLocaleLowerCase() === key,
  );
  const image = sample?.images.find((value) => value.length > 0);
  return image ? [image] : [];
}

/** Never throws; failures come back as `status: 'error'`. */
export async function loadRelatedProducts(
  productId: string,
  limit: number,
  productName = "",
): Promise<RelatedProductsResult> {
  const source = relatedProductsSource();

  if (process.env.NODE_ENV === "production" || source === "api") {
    return {
      source: "api",
      ...(await getSimilarProducts(productId, limit, productName)),
    };
  }

  try {
    // Loaded on demand so production bundles never contain the preview data
    const { fetchMockRelatedProducts } =
      await import("@/features/storefront/data/recommendations");
    const items = await fetchMockRelatedProducts(productId, limit);
    return { source, status: "ok", items };
  } catch (err) {
    return {
      source,
      status: "error",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
