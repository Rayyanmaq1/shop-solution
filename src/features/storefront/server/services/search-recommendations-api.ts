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

/** Validates one item against the contract; returns null when it does not match. */
function parseItem(raw: unknown): RecommendationItem | null {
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
    imageUrls: item.imageUrls.filter(
      (url): url is string =>
        typeof url === "string" && /^https?:\/\//i.test(url),
    ),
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
 */
export async function getSimilarProducts(
  productId: string,
  limit = 4,
): Promise<SimilarProductsResult> {
  const isBrowser = typeof window !== "undefined";
  const base = isBrowser
    ? window.location.origin
    : SEARCH_RECOMMENDATIONS_API_BASE;
  const url = new URL(`${base}/api/v1/recommendations/similar`);
  url.searchParams.set("productId", productId);
  url.searchParams.set("limit", String(limit));

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(isBrowser ? {} : { next: { revalidate: REVALIDATE_SECONDS } }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      `[Search & Recommendations] Request failed for ${productId}: ${message}`,
    );
    return { status: "error", message };
  }

  if (response.status === 404) {
    // The service does not know this productId (e.g. catalogue IDs not aligned yet).
    console.warn(
      `[Search & Recommendations] productId "${productId}" is unknown to the service (404).`,
    );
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
    .map(parseItem)
    .filter(
      (item): item is RecommendationItem =>
        item !== null && item.productId !== productId,
    )
    .slice(0, limit);

  return { status: "ok", items };
}
