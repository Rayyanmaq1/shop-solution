import "server-only";
import { catalogSchema, purchaseGroupsSchema } from "../../schemas/contracts";
import type {
  CatalogSnapshot,
  IndexedOffer,
  OfferSource,
  PurchaseSource,
} from "../../types/discovery";
import { DiscoveryError } from "../services/errors";

const catalogUnavailable = () =>
  new DiscoveryError(
    "CATALOG_UNAVAILABLE",
    503,
    "Catalog data is temporarily unavailable.",
  );
const purchasesUnavailable = () =>
  new DiscoveryError(
    "RECOMMENDATION_DATA_UNAVAILABLE",
    503,
    "Purchase data is temporarily unavailable.",
  );

// A rejected initialization is not cached; successful immutable snapshots live for this process.
function lazySnapshot<T>(
  load: () => Promise<T>,
  failure: () => DiscoveryError,
) {
  let pending: Promise<T> | undefined;
  return () => {
    if (!pending)
      pending = load().catch(() => {
        pending = undefined;
        throw failure();
      });
    return pending;
  };
}

function isScopedCatalog(
  value: unknown,
): value is { public: unknown; moderation: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "public" in value &&
    "moderation" in value
  );
}

function freezeOffers(raw: unknown): IndexedOffer[] {
  return catalogSchema
    .parse(raw)
    .filter((offer) => offer.status !== "removed")
    .map((offer) =>
      Object.freeze({
        ...offer,
        attributes: Object.freeze({ ...offer.attributes }),
        imageUrls: Object.freeze([...offer.imageUrls]),
      }),
    );
}

function freezePair(
  publicOffers: readonly IndexedOffer[],
  moderationOffers: readonly IndexedOffer[],
) {
  const active = publicOffers.filter((offer) => offer.status === "active");
  const byId = new Map(moderationOffers.map((offer) => [offer.offerId, offer]));
  for (const offer of active)
    if (!byId.has(offer.offerId)) byId.set(offer.offerId, offer);
  return Object.freeze({
    public: Object.freeze({ offers: Object.freeze(active) }),
    moderation: Object.freeze({ offers: Object.freeze([...byId.values()]) }),
  });
}

export function catalogSnapshot(raw: unknown): {
  public: CatalogSnapshot;
  moderation: CatalogSnapshot;
} {
  if (isScopedCatalog(raw))
    return freezePair(freezeOffers(raw.public), freezeOffers(raw.moderation));
  const offers = freezeOffers(raw);
  return freezePair(offers, offers);
}

export async function snapshotFromSource(source: OfferSource) {
  try {
    return catalogSnapshot(await source.loadOffers());
  } catch (error) {
    if (error instanceof DiscoveryError) throw error;
    throw catalogUnavailable();
  }
}

export async function purchasesFromSource(source: PurchaseSource) {
  try {
    return Object.freeze(
      purchaseGroupsSchema.parse(await source.loadPurchaseGroups()).map((g) =>
        Object.freeze({
          purchaseId: g.purchaseId,
          productIds: Object.freeze([...new Set(g.productIds)]),
        }),
      ),
    );
  } catch (error) {
    if (error instanceof DiscoveryError) throw error;
    throw purchasesUnavailable();
  }
}

export function createCatalogLoader(source: OfferSource) {
  return lazySnapshot(() => snapshotFromSource(source), catalogUnavailable);
}

export function createPurchaseLoader(source: PurchaseSource) {
  return lazySnapshot(() => purchasesFromSource(source), purchasesUnavailable);
}
