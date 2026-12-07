"use client";

/**
 * PurchaseToast — product page confirmation for "Add to cart" and the wishlist.
 *
 * A card fixed to the bottom-right corner (full width at the bottom on small
 * screens) showing what was added: thumbnail, name, chosen variation, quantity
 * and line price, with "View cart" / "Continue shopping" (or "View wishlist").
 *
 * Closes after AUTO_CLOSE_MS. The countdown is the CSS animation of the
 * progress bar (.pdp-toast__progress), so hovering or focusing the toast pauses
 * it (animation-play-state) and closing happens on animationend. Esc or ✕ close
 * it immediately. It never takes focus; the surrounding role="status" region
 * announces it to screen readers.
 */

import Image from "next/image";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";
import Link from "next/link";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { ROUTES } from "@/features/storefront/utils/routes";
import { Product } from "@/features/storefront/types/product";

export const AUTO_CLOSE_MS = 6000;

export type ToastData =
  | {
      id: number;
      kind: "cart";
      product: Product;
      variation: string | null;
      quantity: number;
    }
  | { id: number; kind: "wishlist-add" | "wishlist-remove"; product: Product };

export default function PurchaseToast({
  toast,
  onClose,
  raised = false,
}: {
  toast: ToastData | null;
  onClose: () => void;
  /** Sit higher, above the sticky add-to-cart bar */
  raised?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={raised ? "pdp-toast-region is-raised" : "pdp-toast-region"}
    >
      {toast && (
        <div
          key={toast.id} // a new toast restarts the countdown
          className={`pdp-toast pdp-toast--${toast.kind}`}
          onKeyDown={(event) => event.key === "Escape" && onClose()}
        >
          <div className="pdp-toast__header">
            <p className="pdp-toast__title">
              <span className="pdp-toast__icon" aria-hidden="true">
                {toast.kind === "cart"
                  ? "✓"
                  : toast.kind === "wishlist-add"
                    ? "♥"
                    : "♡"}
              </span>
              {toast.kind === "cart"
                ? "Added to your cart"
                : toast.kind === "wishlist-add"
                  ? "Saved to your wishlist"
                  : "Removed from your wishlist"}
            </p>
            <button
              type="button"
              className="pdp-toast__close"
              onClick={onClose}
              aria-label="Close notification"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          <div className="pdp-toast__body">
            {toast.product.images[0] && (
              <div className="pdp-toast__thumb">
                <Image
                  src={toast.product.images[0]}
                  alt=""
                  fill
                  sizes="56px"
                  style={{ objectFit: "cover" }}
                  unoptimized={isUnoptimizedImage(toast.product.images[0])}
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="pdp-toast__name">{toast.product.name}</p>
              {toast.kind === "cart" && (
                <>
                  {toast.variation && (
                    <p className="pdp-toast__meta">{toast.variation}</p>
                  )}
                  <p className="pdp-toast__meta">
                    Qty {toast.quantity} ·{" "}
                    <span
                      style={{
                        color: "var(--color-text-main)",
                        fontWeight: 600,
                      }}
                    >
                      {formatCurrency(toast.product.price * toast.quantity)}
                    </span>{" "}
                    incl. VAT
                  </p>
                </>
              )}
            </div>
          </div>

          {toast.kind === "cart" ? (
            <div className="pdp-toast__actions">
              <Link href={ROUTES.cart} className="btn btn-primary">
                View cart
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Continue shopping
              </button>
            </div>
          ) : toast.kind === "wishlist-add" ? (
            <div className="pdp-toast__actions">
              <Link href={ROUTES.wishlist} className="btn btn-secondary">
                View wishlist
              </Link>
            </div>
          ) : null}

          <span
            className="pdp-toast__progress"
            style={{ animationDuration: `${AUTO_CLOSE_MS}ms` }}
            onAnimationEnd={onClose}
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}
