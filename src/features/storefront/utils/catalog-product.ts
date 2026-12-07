/**
 * Marketplace catalog product → the Storefront product page.
 *
 * Marketplace (contract 3.0.0, `getProduct` from @/features/marketplace/server)
 * describes a product as offers, each with sellable items (`OfferItem`): one
 * per variant, with its own price, stock and options such as
 * { Size: "M", Color: "Blue" }. The product page shows the cheapest offer; the
 * customer's variation choices pick one of its items, and that item's
 * `offerItemId` is what the cart and checkout store.
 *
 * Pure functions: no database, no browser. Prices become EUR numbers because
 * the Storefront UI works in EUR; checkout re-reads the price in minor units
 * from the catalog on the server, so these values are for display only.
 */

import type {
  OfferItem as MarketplaceOfferItem,
  Product as MarketplaceProduct,
  ProductOffer,
} from "@/features/marketplace";
import type {
  CartLineSnapshot,
  CatalogItem,
  Product,
  ProductVariation,
} from "../types/product";

/** Option name used for variations created before Marketplace had options. */
export const LEGACY_OPTION_LABEL = "Option";

const toEuros = (minor: number) => minor / 100;

/** The item's own photo; null when it shows the offer's images. */
function ownImage(item: MarketplaceOfferItem): string | null {
  if (item.inheritsImages) return null;
  return item.images[0]?.imageUrl ?? null;
}

/**
 * The options of each item. Variations listed before Marketplace stored
 * options have only a label; they become one "Option" group with the labels.
 */
function itemOptions(offer: ProductOffer): Array<Record<string, string>> {
  const legacy = offer.hasVariations && offer.variationOptions.length === 0;
  return offer.items.map((item) =>
    legacy ? { [LEGACY_OPTION_LABEL]: item.label } : item.options,
  );
}

function variationsOf(
  offer: ProductOffer,
  items: CatalogItem[],
): ProductVariation[] | undefined {
  if (!offer.hasVariations) return undefined;
  const groups =
    offer.variationOptions.length > 0
      ? offer.variationOptions.map((group) => ({
          label: group.name,
          options: group.values,
        }))
      : [
          {
            label: LEGACY_OPTION_LABEL,
            options: items.map((item) => item.options[LEGACY_OPTION_LABEL]),
          },
        ];

  return groups.map(({ label, options }) => {
    // An option shows a photo when chosen only if every item with that option
    // has that same photo (e.g. all "Red" items show the red mug). Otherwise
    // the photo belongs to another choice, and showing it would mislead.
    const images: Record<string, string> = {};
    for (const option of options) {
      const photos = items
        .filter((item) => item.options[label] === option)
        .map((item) => item.image);
      const [first] = photos;
      if (first && photos.every((photo) => photo === first)) {
        images[option] = first;
      }
    }
    return Object.keys(images).length > 0
      ? { label, options, images }
      : { label, options };
  });
}

/**
 * The product page's product for a Marketplace catalog product, or null when
 * it has no public offer the Storefront can sell (no offer, or not in EUR).
 */
export function toStorefrontProduct(
  catalog: MarketplaceProduct,
): Product | null {
  const offer = catalog.offers[0]; // Marketplace lists the cheapest first
  if (!offer || offer.currency !== "EUR" || offer.items.length === 0) {
    return null;
  }

  const options = itemOptions(offer);
  const items: CatalogItem[] = offer.items.map((item, index) => ({
    offerItemId: item.offerItemId,
    options: options[index],
    price: toEuros(item.priceMinor),
    available: item.available,
    image: ownImage(item),
  }));

  const offerImages = offer.images.map((image) => image.imageUrl);
  const itemImages = items
    .map((item) => item.image)
    .filter((src): src is string => src !== null);
  const images = [...new Set([...offerImages, ...itemImages])];

  return {
    productId: catalog.productId,
    // A product without variations has exactly one item: no choice needed.
    ...(offer.hasVariations ? {} : { offerItemId: items[0].offerItemId }),
    name: catalog.name,
    sellerName: offer.sellerDisplayName,
    category: catalog.categorySlug,
    price: Math.min(...items.map((item) => item.price)),
    images,
    summary: catalog.description,
    description: catalog.description,
    details: Object.entries(catalog.attributes).map(
      ([name, value]) => `${name}: ${value}`,
    ),
    variations: variationsOf(offer, items),
    inStock: items.some((item) => item.available > 0),
    catalog: { offerId: offer.offerId, sellerId: offer.sellerId, items },
  };
}

/**
 * The catalog item for the customer's choices: the item whose options match
 * every variation group. null while a choice is missing, when the seller does
 * not sell that combination, or for a product that is not from the catalog.
 */
export function findCatalogItem(
  product: Product,
  selections: Record<string, string>,
): CatalogItem | null {
  if (!product.catalog) return null;
  const groups = product.variations ?? [];
  if (groups.length === 0) return product.catalog.items[0] ?? null;
  if (groups.some((group) => !selections[group.label])) return null;
  return (
    product.catalog.items.find((item) =>
      groups.every(
        (group) => item.options[group.label] === selections[group.label],
      ),
    ) ?? null
  );
}

/** True when the catalog items do not all cost the same ("From €…"). */
export function hasPriceRange(product: Product): boolean {
  const prices = new Set(product.catalog?.items.map((item) => item.price));
  return prices.size > 1;
}

/** What the cart line shows for this catalog item (display only). */
export function cartSnapshot(
  product: Product,
  item: CatalogItem,
): CartLineSnapshot {
  return {
    name: product.name,
    sellerName: product.sellerName,
    category: product.category,
    price: item.price,
    image: item.image ?? product.images[0] ?? null,
  };
}

/**
 * `ProductVariant.code` of a product without variations: Marketplace's
 * `DEFAULT_VARIANT_CODE` (contract 3.0.0). Not imported, because Marketplace's
 * client entry point also exports its seller dashboard component.
 */
const DEFAULT_VARIANT_CODE = "default";

/** What `GET /api/v1/storefront/cart` sends to show a cart item (see cart-repository). */
export interface ServerCartItemDisplay {
  productName: string;
  sellerName: string;
  categorySlug: string;
  priceMinor: number;
  currency: string;
  variantCode: string;
  variantLabel: string;
  options: Record<string, string>;
  imageUrl: string | null;
}

/**
 * A cart line restored from the server cart (another device, or after signing
 * in again): its variation text, in the product page's format
 * ("Size: M, Color: Blue"), and the snapshot the cart shows.
 */
export function restoredCartLine(display: ServerCartItemDisplay): {
  variation: string | null;
  snapshot: CartLineSnapshot;
} {
  const options = Object.entries(display.options);
  const variation =
    display.variantCode === DEFAULT_VARIANT_CODE
      ? null
      : options.length > 0
        ? options.map(([name, value]) => `${name}: ${value}`).join(", ")
        : `${LEGACY_OPTION_LABEL}: ${display.variantLabel}`;
  return {
    variation,
    snapshot: {
      name: display.productName,
      sellerName: display.sellerName,
      category: display.categorySlug,
      price: display.priceMinor / 100,
      image: display.imageUrl,
    },
  };
}
