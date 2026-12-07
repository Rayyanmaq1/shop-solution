"use client";

/**
 * ProductPurchasePanel — ui-spec §3.3
 *
 * The interactive part of the product page, top to bottom:
 *   1. Variation selectors — one button group per option group (a product can
 *      have several, e.g. Colour and Size). Every group must be chosen before
 *      the product can be added (ui-spec §8). Options with their own photo show
 *      it as a small swatch, and choosing one shows the photo in the gallery
 *      (choices are shared through ProductSelectionContext).
 *   2. `deliveryInfo` — shipping time and return policy, rendered by the page.
 *   3. Quantity control.
 *   4. Add to cart (full width) + wishlist toggle. The heart "pops" with a
 *      small burst when saved and shrinks back when removed (.pdp-heart* in
 *      globals.css; reduced-motion users get no animation).
 *   5. StickyAddToCart — a bar fixed to the bottom of the screen once the Add
 *      to cart button has been scrolled out of view (in-stock products only).
 *
 * Adding writes to the browser cart (src/lib/cart-store) with the choices
 * joined into one variation string, e.g. "Colour: Navy, Size: M".
 * For a Marketplace catalog product the choices pick one offer item
 * (utils/catalog-product): its offerItemId and a display snapshot go into the
 * cart, its price is shown, and quantity is limited to its available stock. The button
 * briefly shows "✓ Added" and a PurchaseToast confirms what was added; the
 * header badge updates by itself.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import QuantityControl from "@/features/storefront/components/QuantityControl";
import PurchaseToast, {
  type ToastData,
} from "@/features/storefront/components/PurchaseToast";
import StickyAddToCart from "@/features/storefront/components/StickyAddToCart";
import { useProductSelection } from "@/features/storefront/components/ProductSelectionContext";
import { addToCart } from "@/features/storefront/utils/cart-store";
import {
  toggleWishlist,
  useIsInWishlist,
} from "@/features/storefront/utils/wishlist-store";
import { Product } from "@/features/storefront/types/product";
import {
  cartSnapshot,
  findCatalogItem,
} from "@/features/storefront/utils/catalog-product";
import { MAX_QUANTITY } from "@/features/storefront/utils/cart-store";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";

/** How long the Add to cart button shows "✓ Added" */
const JUST_ADDED_MS = 2000;
/** How long a variation group is highlighted after "Choose options" */
const ATTENTION_MS = 1600;

export default function ProductPurchasePanel({
  product,
  deliveryInfo,
}: {
  product: Product;
  deliveryInfo?: ReactNode;
}) {
  // Selections come from the page-wide context; local state is the fallback
  // when the panel is used without a ProductSelectionProvider.
  const shared = useProductSelection();
  const [localSelections, setLocalSelections] = useState<
    Record<string, string>
  >({});
  const selections = shared?.selections ?? localSelections;
  const select =
    shared?.select ??
    ((label: string, option: string) =>
      setLocalSelections((c) => ({ ...c, [label]: option })));

  const [quantity, setQuantity] = useState(1);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [justAdded, setJustAdded] = useState(false);
  const [stickyVisible, setStickyVisible] = useState(false);
  const [attentionLabel, setAttentionLabel] = useState<string | null>(null);
  /** Heart animation to play; `id` changes on every click so it restarts */
  const [heartAnim, setHeartAnim] = useState<{
    kind: "add" | "remove";
    id: number;
  } | null>(null);
  const justAddedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attentionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const isWishlisted = useIsInWishlist(product.productId);

  const variations = product.variations ?? [];
  const missing = variations.filter((group) => !selections[group.label]);
  const needsOption = missing.length > 0;
  // Catalog products: the offer item for the choices (null while incomplete,
  // or when the seller does not sell this combination).
  const catalogItem = product.catalog
    ? findCatalogItem(product, selections)
    : null;
  const itemUnavailable =
    Boolean(product.catalog) &&
    !needsOption &&
    (!catalogItem || catalogItem.available <= 0);
  const canAdd = product.inStock && !needsOption && !itemUnavailable;
  const maxQuantity = catalogItem
    ? Math.max(1, Math.min(MAX_QUANTITY, catalogItem.available))
    : MAX_QUANTITY;
  const addQuantity = Math.min(quantity, maxQuantity);
  // What is shown and added: the chosen item's price for catalog products.
  const shownProduct = catalogItem
    ? { ...product, price: catalogItem.price }
    : product;
  const chosenVariation =
    variations.length > 0 && !needsOption
      ? variations
          .map((group) => `${group.label}: ${selections[group.label]}`)
          .join(", ")
      : null;

  useEffect(
    () => () => {
      if (justAddedTimer.current) clearTimeout(justAddedTimer.current);
      if (attentionTimer.current) clearTimeout(attentionTimer.current);
    },
    [],
  );

  // Show the sticky bar once the Add to cart row has scrolled up out of view
  // (not while it is still further down the page).
  useEffect(() => {
    const row = actionsRef.current;
    if (!row || !product.inStock) return;
    const observer = new IntersectionObserver(([entry]) => {
      setStickyVisible(
        !entry.isIntersecting && entry.boundingClientRect.top < 0,
      );
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [product.inStock]);

  const handleAddToCart = () => {
    if (!canAdd) return;
    addToCart(
      product.productId,
      chosenVariation,
      addQuantity,
      catalogItem?.offerItemId ?? product.offerItemId,
      catalogItem ? cartSnapshot(product, catalogItem) : undefined,
    );
    setToast({
      id: Date.now(),
      kind: "cart",
      product: shownProduct,
      variation: chosenVariation,
      quantity: addQuantity,
    });
    setQuantity(1);
    setJustAdded(true);
    if (justAddedTimer.current) clearTimeout(justAddedTimer.current);
    justAddedTimer.current = setTimeout(
      () => setJustAdded(false),
      JUST_ADDED_MS,
    );
  };

  /** From the sticky bar: scroll to the first unchosen group and highlight it. */
  const handleChooseOptions = () => {
    const group = missing[0];
    if (!group) return;
    const fieldset = document.getElementById(
      variationId(product.productId, group.label),
    );
    if (!fieldset) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    fieldset.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
    fieldset.querySelector("button")?.focus({ preventScroll: true });
    setAttentionLabel(group.label);
    if (attentionTimer.current) clearTimeout(attentionTimer.current);
    attentionTimer.current = setTimeout(
      () => setAttentionLabel(null),
      ATTENTION_MS,
    );
  };

  const handleToggleWishlist = () => {
    const added = toggleWishlist(product.productId);
    setToast({
      id: Date.now(),
      kind: added ? "wishlist-add" : "wishlist-remove",
      product,
    });
    setHeartAnim({ kind: added ? "add" : "remove", id: Date.now() });
  };

  return (
    <div className="flex flex-col gap-5">
      {variations.map((group) => {
        const selected = selections[group.label];
        return (
          <fieldset
            key={group.label}
            id={variationId(product.productId, group.label)}
            className={
              attentionLabel === group.label
                ? "pdp-variation is-attention"
                : "pdp-variation"
            }
          >
            <legend
              className="text-sm mb-2"
              style={{ color: "var(--color-text-main)" }}
            >
              <span className="font-semibold">{group.label}:</span>{" "}
              <span
                style={{
                  color: selected
                    ? "var(--color-text-main)"
                    : "var(--color-text-muted)",
                }}
              >
                {selected ?? "Please choose"}
              </span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {group.options.map((option) => {
                const swatch = group.images?.[option];
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === selected}
                    onClick={() => select(group.label, option)}
                    className={
                      swatch ? "option-btn pdp-option--swatch" : "option-btn"
                    }
                    style={{ minWidth: "3rem" }}
                  >
                    {swatch && (
                      <span className="pdp-option__swatch" aria-hidden="true">
                        <Image
                          src={swatch}
                          alt=""
                          fill
                          sizes="28px"
                          style={{ objectFit: "cover" }}
                          unoptimized={isUnoptimizedImage(swatch)}
                        />
                      </span>
                    )}
                    {option}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      {deliveryInfo}

      <div>
        <QuantityControl
          value={addQuantity}
          onChange={setQuantity}
          label="Quantity"
          max={maxQuantity}
        />
      </div>

      <div ref={actionsRef} className="flex items-stretch gap-3">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!canAdd}
          aria-describedby={
            product.inStock && (needsOption || itemUnavailable)
              ? "variation-hint"
              : undefined
          }
          className="btn btn-primary flex-1"
          style={{ minHeight: "48px" }}
        >
          {!product.inStock || (itemUnavailable && catalogItem)
            ? "Out of stock"
            : itemUnavailable
              ? "Not available"
              : justAdded
                ? "✓ Added"
                : "Add to cart"}
        </button>
        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          aria-pressed={isWishlisted}
          title={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          className="pdp-wishlist-btn"
        >
          {heartAnim?.kind === "add" && (
            <span
              key={`burst-${heartAnim.id}`}
              className="pdp-heart-burst"
              aria-hidden="true"
            >
              {[0, 60, 120, 180, 240, 300].map((angle) => (
                <span
                  key={angle}
                  style={{ "--angle": `${angle}deg` } as React.CSSProperties}
                />
              ))}
            </span>
          )}
          <svg
            key={heartAnim?.id ?? "heart"}
            xmlns="http://www.w3.org/2000/svg"
            className={`h-6 w-6 pdp-heart${heartAnim ? ` pdp-heart--${heartAnim.kind}` : ""}`}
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

      {product.inStock && needsOption && (
        <p
          id="variation-hint"
          className="text-xs -mt-2"
          style={{ color: "var(--color-text-muted)" }}
        >
          Please choose{" "}
          {formatList(missing.map((group) => `a ${group.label.toLowerCase()}`))}{" "}
          to add this product to your cart.
        </p>
      )}

      {product.inStock && itemUnavailable && (
        <p
          id="variation-hint"
          role="status"
          className="text-xs -mt-2"
          style={{ color: "var(--color-text-muted)" }}
        >
          {catalogItem
            ? "This option is out of stock. Please choose another one."
            : "This combination is not available. Please choose other options."}
        </p>
      )}

      {product.inStock && !itemUnavailable && (
        <StickyAddToCart
          product={shownProduct}
          visible={stickyVisible}
          selectionSummary={chosenVariation}
          needsOption={needsOption}
          quantity={addQuantity}
          justAdded={justAdded}
          onAdd={handleAddToCart}
          onChooseOptions={handleChooseOptions}
        />
      )}

      <PurchaseToast
        toast={toast}
        onClose={() => setToast(null)}
        raised={stickyVisible}
      />
    </div>
  );
}

function variationId(productId: string, label: string) {
  return `variation-${productId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

/** ["a size"] → "a size"; ["a colour", "a size"] → "a colour and a size" */
function formatList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
