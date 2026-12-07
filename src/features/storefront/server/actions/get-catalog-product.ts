import "server-only";
import { z } from "zod";
import { MarketplaceError, getProduct } from "@/features/marketplace/server";
import type { Product } from "../../types/product";
import { toStorefrontProduct } from "../../utils/catalog-product";

/** Catalog product IDs as Marketplace accepts them (contract 3.0.0, `productId`). */
const catalogProductIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/**
 * The product page's product for a Marketplace catalog product (public read,
 * no session needed). Reads Marketplace's `getProduct` (contract 3.0.0), not
 * its tables.
 *
 * null when the ID is malformed, the product is not public, or it has no offer
 * the Storefront can sell (the page shows "not found"). Other failures, such as
 * the database being unavailable, are thrown so the page shows its error state
 * instead of a misleading "not found".
 */
export async function getCatalogProduct(
  productId: string,
): Promise<Product | null> {
  const parsed = catalogProductIdSchema.safeParse(productId);
  if (!parsed.success) return null;
  try {
    return toStorefrontProduct(await getProduct(parsed.data));
  } catch (error) {
    if (error instanceof MarketplaceError && error.status === 404) return null;
    throw error;
  }
}
