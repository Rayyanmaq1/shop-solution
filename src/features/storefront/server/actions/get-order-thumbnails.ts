import "server-only";
import { getOffer } from "@/features/marketplace/server";
import { catalogThumbnailUrl } from "../../utils/catalog-thumbnail";

/** The catalog listing an order line was bought from. */
export interface OrderLineOfferRef {
  offerId: string;
  offerItemId: string;
}

/** Offers read at once; keeps a long history from flooding the pool. */
const CONCURRENCY = 6;

/**
 * Current catalog thumbnails for purchased lines, keyed by `offerItemId`.
 * Used by `listMyOrders` and `getMyOrder` after their customer-scoped read;
 * not part of the public server API.
 *
 * Images come only from Marketplace's public read (`getOffer`), the same
 * contract the product page uses. Order rows stay the source for names,
 * quantities and prices. A listing that is no longer public, has no image,
 * or cannot be read has no entry, and the page shows a neutral placeholder.
 * This function never throws, so a thumbnail never blocks an order page.
 */
export async function getOrderThumbnails(
  refs: readonly OrderLineOfferRef[],
): Promise<Map<string, string>> {
  const thumbnails = new Map<string, string>();
  const offerIds = [...new Set(refs.map((ref) => ref.offerId))];
  let failures = 0;

  for (let i = 0; i < offerIds.length; i += CONCURRENCY) {
    const batch = offerIds.slice(i, i + CONCURRENCY);
    const offers = await Promise.allSettled(
      batch.map((offerId) => getOffer(offerId)),
    );
    offers.forEach((result, index) => {
      if (result.status === "rejected") {
        failures += 1;
        return;
      }
      const offer = result.value;
      for (const ref of refs) {
        if (ref.offerId !== batch[index]) continue;
        const item = offer.items.find((i) => i.offerItemId === ref.offerItemId);
        // Item images already include the offer's images when the item has
        // none of its own; a retired item falls back to the offer's images.
        const image = item?.images[0] ?? offer.images[0];
        const url = image ? catalogThumbnailUrl(image.imageUrl) : null;
        if (url) thumbnails.set(ref.offerItemId, url);
      }
    });
  }

  if (failures > 0) {
    // Usually listings that are no longer public; not an error for the page.
    console.info("[storefront] order thumbnails unavailable", {
      offers: failures,
    });
  }
  return thumbnails;
}
