"use client";

/**
 * ProductCard — DESIGN.md §3 "Product Card"
 *
 * Image on top, name, price and a primary action at the bottom.
 * The whole card is one link to the product detail page, with a quick-save
 * wishlist toggle button.
 *
 * Accepts a full catalogue `Product` or the smaller data other modules
 * provide (e.g. Search & Recommendations items have no seller name or summary).
 */

import Image from "next/image";
import Link from "next/link";
import { productUrl } from "@/features/storefront/utils/routes";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { Product } from "@/features/storefront/types/product";
import {
  toggleWishlist,
  useIsInWishlist,
} from "@/features/storefront/utils/wishlist-store";

export type ProductCardData = Pick<
  Product,
  "productId" | "name" | "category" | "price" | "images" | "inStock"
> &
  Partial<Pick<Product, "sellerName" | "summary" | "originalPrice">>;

const isRemote = (src: string) => /^https?:\/\//i.test(src);

export default function ProductCard({
  product,
  showAvailability = false,
}: {
  product: ProductCardData;
  /** Show an "In stock" / "Out of stock" line under the price */
  showAvailability?: boolean;
}) {
  const image = product.images[0];
  const isWishlisted = useIsInWishlist(product.productId);

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.productId);
  };

  return (
    <Link
      href={productUrl(product.productId)}
      className="card product-card flex flex-col overflow-hidden h-full group"
      style={{ color: "var(--color-text-main)" }}
    >
      <div
        className="relative w-full aspect-square"
        style={{ background: "var(--color-neutral-100)" }}
      >
        {image ? (
          <Image
            src={image}
            alt="" // decorative here: the product name follows as text in the same link
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover"
            // Other modules' image hosts are not known in advance (no remotePatterns), so serve them as-is
            unoptimized={isRemote(image) || image.startsWith("/api/")}
          />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center text-sm"
            style={{ color: "var(--color-text-muted)" }}
          >
            No image available
          </div>
        )}
        {!product.inStock && (
          <span
            className="absolute top-2 left-2 text-xs font-semibold px-2.5 py-0.5"
            style={{
              background: "var(--color-canvas)",
              border: "1px solid var(--color-frame)",
              borderRadius: "var(--radius)",
              color: "var(--color-text-muted)",
            }}
          >
            Out of stock
          </span>
        )}

        <button
          type="button"
          onClick={handleWishlistClick}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          aria-pressed={isWishlisted}
          className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 hover:bg-white shadow-sm transition-colors z-10"
          style={{
            color: isWishlisted
              ? "var(--color-primary)"
              : "var(--color-neutral-600)",
          }}
          title={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            fill={isWishlisted ? "currentColor" : "none"}
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
            />
          </svg>
        </button>
      </div>

      <div className="flex flex-col flex-1 gap-2 p-4">
        <p
          className="text-xs uppercase tracking-wider"
          style={{ color: "var(--color-text-muted)" }}
        >
          {product.category}
          {product.sellerName && ` · ${product.sellerName}`}
        </p>
        <h3 className="text-base font-bold">{product.name}</h3>
        {product.summary ? (
          <p
            className="text-sm flex-1"
            style={{ color: "var(--color-text-muted)" }}
          >
            {product.summary}
          </p>
        ) : (
          <div className="flex-1" />
        )}
        <p className="flex items-center gap-2">
          <span
            className="text-lg font-bold"
            style={{ color: "var(--color-primary)" }}
          >
            {formatCurrency(product.price)}
          </span>
          {product.originalPrice !== undefined && (
            <span
              className="text-sm line-through"
              style={{ color: "var(--color-text-muted)" }}
            >
              <span className="sr-only">Former price: </span>
              {formatCurrency(product.originalPrice)}
            </span>
          )}
        </p>
        {showAvailability && (
          <p
            className="text-sm font-semibold"
            style={{
              color: product.inStock
                ? "var(--color-success)"
                : "var(--color-text-muted)",
            }}
          >
            {product.inStock ? "In stock" : "Out of stock"}
          </p>
        )}
        <span className="btn btn-primary w-full mt-2">View details</span>
      </div>
    </Link>
  );
}
