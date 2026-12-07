/**
 * TypeScript definitions for Storefront products and the cart.
 * Product fields follow the Marketplace mapping in docs/ui-spec.md §4
 * (`name`, `price`, `images`, `availability`, `category`, `seller`, `description`).
 */

export interface ProductVariation {
  /** Group label shown above the options, e.g. "Size" */
  label: string;
  options: string[];
  /**
   * Optional photo per option (option → path, also listed in Product.images).
   * Choosing the option shows that photo in the gallery.
   */
  images?: Record<string, string>;
}

export interface Product {
  productId: string;
  /** Optional canonical Marketplace OfferItem ID for DB cart/order sync */
  offerItemId?: string;
  name: string;
  sellerName: string;
  category: string;
  /** Unit price in EUR, VAT included */
  price: number;
  /** Former price; set only when the product is reduced */
  originalPrice?: number;
  /** Image paths; the first one is the thumbnail */
  images: string[];
  /** One-sentence summary shown on product cards */
  summary: string;
  description: string;
  /** Key facts shown as a list on the product page */
  details: string[];
  /**
   * Option groups the customer must choose from before adding to cart
   * (e.g. Size and Colour). Omitted when the product has no variations.
   */
  variations?: ProductVariation[];
  inStock: boolean;
  /**
   * Set when the product comes from the Marketplace catalog (not the mock
   * catalogue): the offer shown on the page and its sellable items. The item
   * matching the chosen variations is what goes into the cart.
   */
  catalog?: CatalogOffer;
}

/** The Marketplace offer a catalog product page sells (`Offer`). */
export interface CatalogOffer {
  offerId: string;
  sellerId: string;
  items: CatalogItem[];
}

/** One sellable Marketplace item (`OfferItem`): one variant of the offer. */
export interface CatalogItem {
  offerItemId: string;
  /** The variant's options, e.g. { Size: "M", Color: "Blue" }; empty without variations */
  options: Record<string, string>;
  /** Unit price in EUR, VAT included */
  price: number;
  /** Units customers can still buy (`onHand − held`) */
  available: number;
  /** The item's own photo, if it has one */
  image: string | null;
}

/**
 * What a cart line shows for a catalog product, saved when it is added.
 * Display only: checkout re-reads the price from the catalog on the server.
 */
export interface CartLineSnapshot {
  name: string;
  sellerName: string;
  category: string;
  /** Unit price in EUR at the time it was added, VAT included */
  price: number;
  image: string | null;
}

/** One stored cart row: a product × variation with a quantity. */
export interface CartLine {
  lineId: string;
  productId: string;
  /** Marketplace OfferItem ID when backed by a canonical offer item. */
  offerItemId?: string;
  /** e.g. "Size: M"; null when the product has no variation */
  variation: string | null;
  quantity: number;
  /** Display data for catalog products, which are not in the mock catalogue */
  snapshot?: CartLineSnapshot;
}
