/**
 * Turns a Marketplace listing image URL into the thumbnail URL the order
 * pages show. Uses the same published-image mapping as the recommendation
 * cards: catalog photos copied into `public/marketplace-images` are served
 * from there, and Marketplace's placeholder image is treated as "no image".
 */

import {
  placeholderImageKeys,
  publishedMarketplaceImages,
} from "../data/published-marketplace-images";

const LISTING_IMAGE_PATH = "/api/v1/marketplace/images/";

export function catalogThumbnailUrl(
  imageUrl: string,
  published: Readonly<Record<string, string>> = publishedMarketplaceImages,
): string | null {
  if (!imageUrl.startsWith(LISTING_IMAGE_PATH)) return null;
  let key: string;
  try {
    key = decodeURIComponent(imageUrl.slice(LISTING_IMAGE_PATH.length));
  } catch {
    return null; // malformed percent-encoding
  }
  if (!key || key.includes("/")) return null;
  if (placeholderImageKeys.has(key)) return null;
  return published[key] ?? `${LISTING_IMAGE_PATH}${encodeURIComponent(key)}`;
}
