import "server-only";
import { listDiscoveryOffers } from "@/features/marketplace/server";
import type { Offer } from "@/features/marketplace/types/marketplace";
import { z } from "zod";
import { offerSchema } from "../../schemas/contracts";
import type { OfferSource } from "../../types/discovery";

const httpUrl = z.url({ protocol: /^https?$/ });

type OriginEnv = Record<string, string | undefined>;

export function appOrigin(env: OriginEnv = process.env) {
  const raw = env.BETTER_AUTH_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // An unusable auth URL falls through to the deployed host.
    }
  }
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return "";
}

export function absoluteImageUrl(value: string, origin: string) {
  if (/^https?:\/\//i.test(value)) return value;
  if (!value.startsWith("/") || !origin) return null;
  try {
    return new URL(value, origin).href;
  } catch {
    return null;
  }
}

/** Marketplace offer to the search wire offer. A row that cannot be published is omitted. */
export function mapDiscoveryOffer(offer: Offer, origin: string) {
  const imageUrls = offer.images.flatMap((image) => {
    const absolute = absoluteImageUrl(image.imageUrl, origin);
    return absolute && httpUrl.safeParse(absolute).success ? [absolute] : [];
  });
  const parsed = offerSchema.safeParse({
    offerId: offer.offerId,
    productId: offer.productId,
    sellerId: offer.sellerId,
    name: offer.name,
    description: offer.description,
    category: offer.categorySlug,
    attributes: offer.attributes,
    imageUrls,
    priceMinor: offer.priceMinor,
    currency: offer.currency,
    availability: offer.availability,
    status: offer.status,
    updatedAt: offer.updatedAt,
  });
  return parsed.success ? parsed.data : null;
}

export function mapDiscoveryOffers(offers: readonly Offer[], origin: string) {
  return offers.flatMap((offer) => {
    const mapped = mapDiscoveryOffer(offer, origin);
    return mapped ? [mapped] : [];
  });
}

export const catalogOfferSource: OfferSource = {
  async loadOffers() {
    const origin = appOrigin();
    const [publicOffers, moderationOffers] = await Promise.all([
      listDiscoveryOffers("public"),
      listDiscoveryOffers("moderation"),
    ]);
    return {
      public: mapDiscoveryOffers(publicOffers, origin),
      moderation: mapDiscoveryOffers(moderationOffers, origin),
    };
  },
};
