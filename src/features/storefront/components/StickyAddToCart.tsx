"use client";

/**
 * StickyAddToCart — product page bar fixed to the bottom of the screen.
 *
 * ProductPurchasePanel shows it once the main Add to cart button has been
 * scrolled out of view. It repeats the thumbnail, name, chosen options and
 * price, with one action:
 *   - "Add to cart" when everything is chosen (same handler as the main button);
 *   - "Choose options" otherwise, which scrolls back up to the first unchosen
 *     variation group and highlights it.
 *
 * While hidden it is `inert` (not focusable or announced). While visible the
 * page gets bottom padding so the bar never covers the end of the page.
 * Styles: .pdp-sticky* in globals.css.
 */

import { useEffect } from "react";
import Image from "next/image";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";
import { formatCurrency } from "@/features/storefront/utils/pricing";
import { Product } from "@/features/storefront/types/product";

const BAR_SPACE = "88px";

export default function StickyAddToCart({
  product,
  visible,
  selectionSummary,
  needsOption,
  quantity,
  justAdded,
  onAdd,
  onChooseOptions,
}: {
  product: Product;
  visible: boolean;
  selectionSummary: string | null;
  needsOption: boolean;
  quantity: number;
  justAdded: boolean;
  onAdd: () => void;
  onChooseOptions: () => void;
}) {
  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.paddingBottom;
    document.body.style.paddingBottom = BAR_SPACE;
    return () => {
      document.body.style.paddingBottom = previous;
    };
  }, [visible]);

  return (
    <div
      className={visible ? "pdp-sticky is-visible" : "pdp-sticky"}
      role="region"
      aria-label="Quick add to cart"
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className="pdp-sticky__inner">
        {product.images[0] && (
          <div className="pdp-sticky__thumb">
            <Image
              src={product.images[0]}
              alt=""
              fill
              sizes="48px"
              style={{ objectFit: "cover" }}
              unoptimized={isUnoptimizedImage(product.images[0])}
            />
          </div>
        )}
        <div className="pdp-sticky__text">
          <p className="pdp-sticky__name">{product.name}</p>
          <p className="pdp-sticky__meta">
            {needsOption
              ? "Choose your options"
              : (selectionSummary ??
                (quantity > 1 ? `Qty ${quantity}` : product.sellerName))}
          </p>
        </div>
        <p className="pdp-sticky__price">
          {formatCurrency(product.price)}
          <span className="pdp-sticky__vat">incl. VAT</span>
        </p>
        <button
          type="button"
          className="btn btn-primary pdp-sticky__action"
          onClick={needsOption ? onChooseOptions : onAdd}
        >
          {needsOption
            ? "Choose options"
            : justAdded
              ? "✓ Added"
              : "Add to cart"}
        </button>
      </div>
    </div>
  );
}
