import { describe, expect, it } from "vitest";
import type {
  OfferItem,
  Product as MarketplaceProduct,
  ProductOffer,
} from "@/features/marketplace";
import {
  cartSnapshot,
  findCatalogItem,
  hasPriceRange,
  LEGACY_OPTION_LABEL,
  restoredCartLine,
  toStorefrontProduct,
} from "../utils/catalog-product";

const image = (key: string) => ({
  imageKey: key,
  imageUrl: `/api/v1/marketplace/images/${key}`,
});

function item(overrides: Partial<OfferItem> = {}): OfferItem {
  return {
    offerItemId: "item-default",
    productVariantId: "variant-default",
    variantCode: "default",
    label: "Default",
    options: {},
    priceMinor: 1999,
    currency: "EUR",
    stock: 5,
    available: 5,
    availability: "in_stock",
    images: [],
    inheritsImages: true,
    ...overrides,
  };
}

function offer(overrides: Partial<ProductOffer> = {}): ProductOffer {
  return {
    offerId: "offer-1",
    productId: "prod-1",
    sellerId: "seller-1",
    sellerDisplayName: "Anna's Ceramics",
    name: "Stoneware mug",
    description: "A mug.",
    categorySlug: "home-kitchen",
    attributes: { Material: "Stoneware" },
    hasVariations: false,
    items: [item()],
    variationOptions: [],
    priceMinor: 1999,
    maximumPriceMinor: 1999,
    currency: "EUR",
    stock: 5,
    availability: "in_stock",
    images: [image("offer-main")],
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    weightGrams: null,
    status: "active",
    statusReason: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function catalogProduct(offers: ProductOffer[]): MarketplaceProduct {
  return {
    productId: "prod-1",
    name: "Stoneware mug",
    description: "A mug.",
    categorySlug: "home-kitchen",
    attributes: { Material: "Stoneware" },
    status: "active",
    offers,
  };
}

/** Size × Color offer: Blue/L is not sold, Red/M has no stock, every item has a colour photo. */
const variedOffer = offer({
  hasVariations: true,
  variationOptions: [
    { name: "Size", values: ["M", "L"] },
    { name: "Color", values: ["Blue", "Red"] },
  ],
  items: [
    item({
      offerItemId: "item-m-blue",
      options: { Size: "M", Color: "Blue" },
      priceMinor: 1999,
      images: [image("blue")],
      inheritsImages: false,
    }),
    item({
      offerItemId: "item-m-red",
      options: { Size: "M", Color: "Red" },
      priceMinor: 2499,
      available: 0,
      images: [image("red")],
      inheritsImages: false,
    }),
    item({
      offerItemId: "item-l-red",
      options: { Size: "L", Color: "Red" },
      priceMinor: 2499,
      images: [image("red")],
      inheritsImages: false,
    }),
  ],
});

describe("toStorefrontProduct", () => {
  it("maps a product without variations to its single item", () => {
    const product = toStorefrontProduct(catalogProduct([offer()]))!;
    expect(product.offerItemId).toBe("item-default");
    expect(product.variations).toBeUndefined();
    expect(product.price).toBe(19.99);
    expect(product.sellerName).toBe("Anna's Ceramics");
    expect(product.category).toBe("home-kitchen");
    expect(product.details).toEqual(["Material: Stoneware"]);
    expect(product.images).toEqual(["/api/v1/marketplace/images/offer-main"]);
    expect(product.catalog?.items).toHaveLength(1);
  });

  it("turns variation options into choice groups with the items' own photos", () => {
    const product = toStorefrontProduct(catalogProduct([variedOffer]))!;
    expect(product.offerItemId).toBeUndefined(); // the customer has to choose
    expect(product.variations).toEqual([
      // M comes in blue and red, so it has no single photo; L only in red.
      {
        label: "Size",
        options: ["M", "L"],
        images: { L: "/api/v1/marketplace/images/red" },
      },
      {
        label: "Color",
        options: ["Blue", "Red"],
        images: {
          Blue: "/api/v1/marketplace/images/blue",
          Red: "/api/v1/marketplace/images/red",
        },
      },
    ]);
    expect(product.images).toEqual([
      "/api/v1/marketplace/images/offer-main",
      "/api/v1/marketplace/images/blue",
      "/api/v1/marketplace/images/red",
    ]);
    expect(product.price).toBe(19.99); // cheapest item
    expect(hasPriceRange(product)).toBe(true);
  });

  it("gives an option no photo when its items show different ones", () => {
    const mixed = offer({
      hasVariations: true,
      variationOptions: [{ name: "Size", values: ["M"] }],
      items: [
        item({
          offerItemId: "a",
          options: { Size: "M" },
          images: [image("a")],
          inheritsImages: false,
        }),
        item({ offerItemId: "b", options: { Size: "M" } }),
      ],
    });
    expect(toStorefrontProduct(catalogProduct([mixed]))!.variations).toEqual([
      { label: "Size", options: ["M"] },
    ]);
  });

  it("is in stock while any item can still be bought", () => {
    const soldOut = offer({ items: [item({ available: 0 })] });
    expect(toStorefrontProduct(catalogProduct([soldOut]))!.inStock).toBe(false);
    expect(toStorefrontProduct(catalogProduct([variedOffer]))!.inStock).toBe(
      true,
    );
  });

  it("offers variations created before Marketplace had options by their labels", () => {
    const legacy = offer({
      hasVariations: true,
      variationOptions: [],
      items: [
        item({ offerItemId: "item-small", label: "Small" }),
        item({ offerItemId: "item-large", label: "Large" }),
      ],
    });
    const product = toStorefrontProduct(catalogProduct([legacy]))!;
    expect(product.variations).toEqual([
      { label: LEGACY_OPTION_LABEL, options: ["Small", "Large"] },
    ]);
    expect(
      findCatalogItem(product, { [LEGACY_OPTION_LABEL]: "Large" })?.offerItemId,
    ).toBe("item-large");
  });

  it("returns null when there is no offer the Storefront can sell", () => {
    expect(toStorefrontProduct(catalogProduct([]))).toBeNull();
    expect(
      toStorefrontProduct(catalogProduct([offer({ currency: "USD" })])),
    ).toBeNull();
  });

  it("shows the cheapest offer, which Marketplace lists first", () => {
    const second = offer({
      offerId: "offer-2",
      sellerDisplayName: "Other shop",
      items: [item({ offerItemId: "other-item", priceMinor: 2999 })],
    });
    const product = toStorefrontProduct(catalogProduct([offer(), second]))!;
    expect(product.catalog?.offerId).toBe("offer-1");
    expect(product.offerItemId).toBe("item-default");
  });
});

describe("findCatalogItem", () => {
  const product = toStorefrontProduct(catalogProduct([variedOffer]))!;

  it("picks the item matching every choice", () => {
    expect(
      findCatalogItem(product, { Size: "L", Color: "Red" })?.offerItemId,
    ).toBe("item-l-red");
  });

  it("returns null while a choice is missing", () => {
    expect(findCatalogItem(product, { Size: "M" })).toBeNull();
  });

  it("returns null for a combination the seller does not sell", () => {
    expect(findCatalogItem(product, { Size: "L", Color: "Blue" })).toBeNull();
  });

  it("returns the item even when it is out of stock, so the page can say so", () => {
    expect(findCatalogItem(product, { Size: "M", Color: "Red" })).toMatchObject(
      { offerItemId: "item-m-red", available: 0 },
    );
  });

  it("returns null for mock products", () => {
    const mock = { ...product, catalog: undefined };
    expect(findCatalogItem(mock, { Size: "M", Color: "Blue" })).toBeNull();
  });
});

describe("cartSnapshot", () => {
  it("keeps the chosen item's price and photo", () => {
    const product = toStorefrontProduct(catalogProduct([variedOffer]))!;
    const red = findCatalogItem(product, { Size: "M", Color: "Red" })!;
    expect(cartSnapshot(product, red)).toEqual({
      name: "Stoneware mug",
      sellerName: "Anna's Ceramics",
      category: "home-kitchen",
      price: 24.99,
      image: "/api/v1/marketplace/images/red",
    });
    // An item without its own photo shows the offer's first image.
    const plain = toStorefrontProduct(catalogProduct([offer()]))!;
    expect(cartSnapshot(plain, plain.catalog!.items[0]).image).toBe(
      "/api/v1/marketplace/images/offer-main",
    );
  });
});

describe("restoredCartLine", () => {
  const display = {
    productName: "Stoneware mug",
    sellerName: "Anna's Ceramics",
    categorySlug: "home-kitchen",
    priceMinor: 2499,
    currency: "EUR",
    variantCode: "v_abc123",
    variantLabel: "M / Blue",
    options: { Size: "M", Color: "Blue" },
    imageUrl: "/api/v1/marketplace/images/blue",
  };

  it("rebuilds the variation text the product page uses, and the snapshot", () => {
    expect(restoredCartLine(display)).toEqual({
      variation: "Size: M, Color: Blue",
      snapshot: {
        name: "Stoneware mug",
        sellerName: "Anna's Ceramics",
        category: "home-kitchen",
        price: 24.99,
        image: "/api/v1/marketplace/images/blue",
      },
    });
  });

  it("has no variation for a product without variations", () => {
    expect(
      restoredCartLine({ ...display, variantCode: "default", options: {} })
        .variation,
    ).toBeNull();
  });

  it("uses the label for variations created before options existed", () => {
    expect(
      restoredCartLine({ ...display, options: {}, variantLabel: "Large" })
        .variation,
    ).toBe(`${LEGACY_OPTION_LABEL}: Large`);
  });
});
