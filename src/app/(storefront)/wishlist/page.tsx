"use client";

/**
 * Wishlist Page — customer's saved items
 *
 * Route: /wishlist
 *
 * Allows customers to view their saved products, quickly move them to the cart,
 * or remove them from their wishlist.
 */

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  useWishlistProducts,
  removeFromWishlist,
  clearWishlist,
} from "@/features/storefront/utils/wishlist-store";
import { addToCart } from "@/features/storefront/utils/cart-store";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { ROUTES, productUrl } from "@/features/storefront/utils/routes";

export default function WishlistPage() {
  const products = useWishlistProducts();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleMoveToCart = (
    productId: string,
    productName: string,
    offerItemId?: string,
  ) => {
    addToCart(productId, null, 1, offerItemId);
    removeFromWishlist(productId);
    setStatusMessage(`Moved "${productName}" to your cart.`);
  };

  const handleAddToCart = (
    productId: string,
    productName: string,
    offerItemId?: string,
  ) => {
    addToCart(productId, null, 1, offerItemId);
    setStatusMessage(`Added "${productName}" to your cart.`);
  };

  const handleRemove = (productId: string, productName: string) => {
    removeFromWishlist(productId);
    setStatusMessage(`Removed "${productName}" from your wishlist.`);
  };

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8 flex flex-col gap-6">
      {/* ── Breadcrumb ── */}
      <nav
        aria-label="Breadcrumb"
        className="text-sm"
        style={{ color: "var(--color-text-muted)" }}
      >
        <ol className="flex items-center gap-2">
          <li>
            <Link href={ROUTES.home}>Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" style={{ color: "var(--color-text-main)" }}>
            Wishlist
          </li>
        </ol>
      </nav>

      {/* ── Header ── */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 border-b pb-4"
        style={{ borderColor: "var(--color-border)" }}
      >
        <div>
          <h1
            className="text-2xl font-bold"
            style={{ color: "var(--color-text-main)" }}
          >
            My Wishlist
          </h1>
          <p
            className="text-sm mt-1"
            style={{ color: "var(--color-text-muted)" }}
          >
            {products.length === 0
              ? "No items saved"
              : `${products.length} ${products.length === 1 ? "item" : "items"} saved`}
          </p>
        </div>

        {products.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clearWishlist();
              setStatusMessage("All items removed from wishlist.");
            }}
            className="text-sm underline hover:no-underline"
            style={{ color: "var(--color-text-muted)" }}
          >
            Clear wishlist
          </button>
        )}
      </div>

      {/* ── Status notification ── */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 text-sm flex items-center justify-between gap-2"
          style={{
            background: "var(--color-primary-subtle)",
            color: "var(--color-primary)",
            borderRadius: "var(--radius)",
          }}
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs font-semibold hover:underline"
            aria-label="Dismiss notification"
          >
            ✕ Dismiss
          </button>
        </div>
      )}

      {/* ── Content ── */}
      {products.length === 0 ? (
        <div
          className="card p-12 text-center flex flex-col items-center justify-center gap-4 my-6"
          style={{
            background: "var(--color-canvas)",
            border: "1px solid var(--color-frame)",
            borderRadius: "var(--radius)",
          }}
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center"
            style={{
              background: "var(--color-primary-subtle)",
              color: "var(--color-primary)",
            }}
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-8 w-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
              />
            </svg>
          </div>
          <h2
            className="text-xl font-bold"
            style={{ color: "var(--color-text-main)" }}
          >
            Your wishlist is empty
          </h2>
          <p
            className="text-sm max-w-md"
            style={{ color: "var(--color-text-muted)" }}
          >
            Explore our product catalog and click the heart icon on any product
            to save it to your wishlist for later.
          </p>
          <Link href={ROUTES.catalogue} className="btn btn-primary mt-2">
            Explore products
          </Link>
        </div>
      ) : (
        <ul className="product-grid">
          {products.map((product) => (
            <li
              key={product.productId}
              className="card product-card flex flex-col overflow-hidden h-full relative"
              style={{ color: "var(--color-text-main)" }}
            >
              <div
                className="relative w-full aspect-square"
                style={{ background: "var(--color-neutral-100)" }}
              >
                <Image
                  src={product.images[0]}
                  alt={product.name}
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                  className="object-cover"
                />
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
                {/* Remove button overlay */}
                <button
                  type="button"
                  onClick={() => handleRemove(product.productId, product.name)}
                  aria-label={`Remove ${product.name} from wishlist`}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 hover:bg-white shadow-sm transition-colors"
                  style={{ color: "var(--color-neutral-600)" }}
                  title="Remove from wishlist"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              <div className="flex flex-col flex-1 gap-2 p-4">
                <p
                  className="text-xs uppercase tracking-wider"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  {product.category} · {product.sellerName}
                </p>
                <Link
                  href={productUrl(product.productId)}
                  className="hover:underline"
                >
                  <h3 className="text-base font-bold line-clamp-1">
                    {product.name}
                  </h3>
                </Link>
                <p
                  className="text-sm flex-1 line-clamp-2"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  {product.summary}
                </p>
                <p className="flex items-center gap-2 mt-1">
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

                <div className="flex flex-col gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleAddToCart(
                        product.productId,
                        product.name,
                        product.offerItemId,
                      )
                    }
                    disabled={!product.inStock}
                    className="btn btn-primary w-full text-sm"
                  >
                    {product.inStock ? "Add to cart" : "Out of stock"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMoveToCart(
                        product.productId,
                        product.name,
                        product.offerItemId,
                      )
                    }
                    disabled={!product.inStock}
                    className="text-xs text-center underline hover:no-underline py-1"
                    style={{ color: "var(--color-accent)" }}
                  >
                    Move to cart
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
