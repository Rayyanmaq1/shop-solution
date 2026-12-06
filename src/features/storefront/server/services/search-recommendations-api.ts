/**
 * Search & Recommendations API client.
 * Contract: /docs/search-recommendations/openapi.yaml on this app.
 *
 * Storefront only consumes recommendations; ranking is owned by
 * Search & Recommendations.
 *
 * The browser calls this app's origin. The server uses
 * SEARCH_RECOMMENDATIONS_API_URL when set, otherwise this app's origin.
 */

import type {
  RecommendationItem,
  SimilarProductsResult,
} from "@/features/storefront/types/recommendation";
import {
  placeholderImageKeys,
  publishedMarketplaceImages,
} from "@/features/storefront/data/published-marketplace-images";

function searchOrigin() {
  const configured = process.env.SEARCH_RECOMMENDATIONS_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const app = process.env.BETTER_AUTH_URL?.trim();
  if (app) {
    try {
      return new URL(app).origin;
    } catch {
      // BETTER_AUTH_URL is not a usable origin; use the local app.
    }
  }
  return "http://localhost:3000";
}

export const SEARCH_RECOMMENDATIONS_API_BASE = searchOrigin();

/** Seconds a successful response is reused before it is fetched again. */
const REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 5000;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

const CATALOG_IMAGE_PATH = "/api/v1/marketplace/images/";

/**
 * Catalog images are stored as app paths. Search publishes them with
 * BETTER_AUTH_URL, which can be a different port from the page the customer
 * is viewing. Keep the path and load the file from this page.
 */
export function recommendationImageUrl(
  url: string,
  pageOrigin: string,
  published: Readonly<Record<string, string>> = publishedMarketplaceImages,
) {
  try {
    const parsed = new URL(url, pageOrigin);
    if (!parsed.pathname.startsWith(CATALOG_IMAGE_PATH)) return url;
    const key = decodeURIComponent(
      parsed.pathname.slice(CATALOG_IMAGE_PATH.length),
    );
    if (placeholderImageKeys.has(key)) return "";
    if (published[key]) return published[key];
    return new URL(parsed.pathname + parsed.search, pageOrigin).href;
  } catch {
    return url;
  }
}

export function catalogRecommendationId(
  requestedId: string,
  productName: string,
  matches: readonly { productId: string; name: string }[],
): string | null {
  const name = productName.trim().toLocaleLowerCase();
  if (!name) return null;
  const ids = [
    ...new Set(
      matches
        .filter(
          (item) =>
            item.productId !== requestedId &&
            item.name.trim().toLocaleLowerCase() === name,
        )
        .map((item) => item.productId),
    ),
  ];
  return ids.length === 1 ? ids[0] : null;
}

function namedCatalogProducts(
  raw: unknown,
): { productId: string; name: string }[] {
  const items = (raw as { data?: { items?: unknown } } | null)?.data?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as Record<string, unknown>;
    if (!isNonEmptyString(row.productId) || !isNonEmptyString(row.name)) {
      return [];
    }
    return [{ productId: row.productId, name: row.name }];
  });
}
function parseItem(
  raw: unknown,
  pageOrigin: string,
): RecommendationItem | null {
  if (typeof raw !== "object" || raw === null) return null;
  const item = raw as Record<string, unknown>;

  if (
    !isNonEmptyString(item.offerId) ||
    !isNonEmptyString(item.productId) ||
    !isNonEmptyString(item.sellerId) ||
    !isNonEmptyString(item.name) ||
    !isNonEmptyString(item.category) ||
    !Array.isArray(item.imageUrls) ||
    !Number.isSafeInteger(item.priceMinor) ||
    (item.priceMinor as number) < 0 ||
    item.currency !== "EUR" ||
    (item.availability !== "in_stock" && item.availability !== "out_of_stock")
  ) {
    return null;
  }

  return {
    offerId: item.offerId,
    productId: item.productId,
    sellerId: item.sellerId,
    name: item.name,
    category: item.category,
    imageUrls: item.imageUrls.flatMap((url) => {
      if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return [];
      const image = recommendationImageUrl(url, pageOrigin);
      return image ? [image] : [];
    }),
    priceMinor: item.priceMinor as number,
    currency: "EUR",
    availability: item.availability,
  };
}

/**
 * GET /api/v1/recommendations/similar?productId=…&limit=…
 *
 * Never throws: failures come back as `{ status: 'error' }` so the product
 * page still renders when the recommendation service is down.
 *
 * Sample storefront ids such as P-2 are not catalog ids. When the service
 * does not know the page id, one catalog product with the same name supplies
 * the recommendations.
 */
export async function getSimilarProducts(
  productId: string,
  limit = 4,
  productName = "",
): Promise<SimilarProductsResult> {
  const isBrowser = typeof window !== "undefined";
  const base = isBrowser
    ? window.location.origin
    : SEARCH_RECOMMENDATIONS_API_BASE;
  const direct = await fetchSimilar(productId, limit, base);
  if (direct.status !== "not-found" || productName.trim().length === 0) {
    return direct;
  }
  const catalogId = await catalogIdForName(productName, productId, base);
  if (!catalogId) return direct;
  return fetchSimilar(catalogId, limit, base);
}

async function catalogIdForName(
  productName: string,
  requestedId: string,
  base: string,
): Promise<string | null> {
  const url = new URL(`${base}/api/v1/search`);
  url.searchParams.set("q", productName.trim());
  url.searchParams.set("pageSize", "20");
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const json: unknown = await response.json().catch(() => null);
    return catalogRecommendationId(
      requestedId,
      productName,
      namedCatalogProducts(json),
    );
  } catch {
    return null;
  }
}

async function fetchSimilar(
  productId: string,
  limit: number,
  base: string,
): Promise<SimilarProductsResult> {
  const url = new URL(`${base}/api/v1/recommendations/similar`);
  url.searchParams.set("productId", productId);
  url.searchParams.set("limit", String(limit));

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(typeof window === "undefined"
        ? { next: { revalidate: REVALIDATE_SECONDS } }
        : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      `[Search & Recommendations] Request failed for ${productId}: ${message}`,
    );
    return { status: "error", message };
  }

  if (response.status === 404) {
    return { status: "not-found" };
  }

  if (!response.ok) {
    const message = `HTTP ${response.status}`;
    console.warn(`[Search & Recommendations] ${message} for ${productId}`);
    return { status: "error", message };
  }

  const json: unknown = await response.json().catch(() => null);
  const rawItems = (json as { data?: { items?: unknown } } | null)?.data?.items;
  if (!Array.isArray(rawItems)) {
    console.warn(
      "[Search & Recommendations] Malformed response: missing data.items",
    );
    return { status: "error", message: "Malformed response" };
  }

  const items = rawItems
    .map((raw) => parseItem(raw, base))
    .filter(
      (item): item is RecommendationItem =>
        item !== null && item.productId !== productId,
    )
    .slice(0, limit);

  return { status: "ok", items };
}
