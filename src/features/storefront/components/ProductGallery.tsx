"use client";

/**
 * ProductGallery — ui-spec §3.3 "Image slideshow"
 *
 * Layout (public/Layouts/ProductPageLayout.png):
 *   - ≥768px: a vertically scrollable thumbnail column on the left, the main
 *     image on its right. Below 768px the thumbnails move under the main image
 *     and scroll horizontally.
 *   - Main image: fixed square frame, image fitted with object-fit: contain so
 *     portrait and landscape photos are shown whole. ‹ › arrows (wrap around),
 *     an "n / total" counter, and arrow keys while focus is inside the gallery.
 *     The thumbnail strip is a single Tab stop; when arrows are used on a
 *     thumbnail, focus follows the selected one.
 *   - Choosing a variation option that has its own photo (e.g. Colour: Navy)
 *     in the purchase panel shows that photo (ProductSelectionContext).
 *   - Clicking the main image opens a full-screen viewer (ProductImageViewer)
 *     where the customer can zoom in and pan.
 *
 * Styles: .pdp-gallery* / .gallery-arrow / .gallery-thumb in globals.css.
 */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import ProductImageViewer from "@/features/storefront/components/ProductImageViewer";
import { useProductSelection } from "@/features/storefront/components/ProductSelectionContext";

export default function ProductGallery({
  images,
  productName,
}: {
  images: string[];
  productName: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const thumbListRef = useRef<HTMLUListElement>(null);
  /** Set when arrow keys are used while a thumbnail has focus: focus then follows the selection */
  const focusThumbRef = useRef(false);
  const total = images.length;
  const hasMany = total > 1;

  const show = (index: number) => setActiveIndex((index + total) % total);

  // Show the photo of the option just chosen in the purchase panel.
  const imageRequest = useProductSelection()?.imageRequest;
  const [prevImageRequest, setPrevImageRequest] = useState(imageRequest);
  if (imageRequest !== prevImageRequest) {
    setPrevImageRequest(imageRequest);
    if (imageRequest) {
      const index = images.indexOf(imageRequest.src);
      if (index >= 0) setActiveIndex(index);
    }
  }

  // Keep the active thumbnail visible inside the scrollable strip without
  // scrolling the page itself (scrollIntoView would).
  useEffect(() => {
    const list = thumbListRef.current;
    const thumb = list?.children[activeIndex] as HTMLElement | undefined;
    if (!list || !thumb) return;
    // Move focus along with the selection, so the focus ring is never left on
    // the previously selected thumbnail.
    if (focusThumbRef.current) {
      focusThumbRef.current = false;
      thumb.querySelector("button")?.focus({ preventScroll: true });
    }
    const vertical = list.scrollHeight > list.clientHeight;
    if (vertical) {
      const top = thumb.offsetTop; // list is the offsetParent (positioned in CSS)
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + thumb.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = top + thumb.offsetHeight - list.clientHeight;
      }
    } else {
      const left = thumb.offsetLeft;
      if (left < list.scrollLeft) list.scrollLeft = left;
      else if (left + thumb.offsetWidth > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = left + thumb.offsetWidth - list.clientWidth;
      }
    }
  }, [activeIndex]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasMany || viewerOpen) return;
    const step =
      event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? -1
        : event.key === "ArrowRight" || event.key === "ArrowDown"
          ? 1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    focusThumbRef.current =
      thumbListRef.current?.contains(document.activeElement) ?? false;
    show(activeIndex + step);
  };

  if (total === 0) {
    return (
      <div
        className="pdp-gallery__frame flex items-center justify-center text-sm"
        style={{ color: "var(--color-text-muted)" }}
      >
        No image available
      </div>
    );
  }

  return (
    <div
      className={hasMany ? "pdp-gallery" : "pdp-gallery pdp-gallery--single"}
      onKeyDown={handleKeyDown}
    >
      {hasMany && (
        <div className="pdp-gallery__thumbs">
          <ul
            ref={thumbListRef}
            className="pdp-gallery__thumb-list"
            aria-label="Product image thumbnails"
          >
            {images.map((src, index) => (
              <li key={src}>
                <button
                  type="button"
                  className="gallery-thumb"
                  aria-label={`Show image ${index + 1} of ${total}`}
                  aria-pressed={index === activeIndex}
                  // Roving focus: one Tab stop for the strip, arrow keys move within it
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => show(index)}
                >
                  <Image
                    src={src}
                    alt=""
                    fill
                    sizes="80px"
                    style={{ objectFit: "cover" }}
                    unoptimized={
                      src.startsWith("/api/") || /^https?:\/\//i.test(src)
                    }
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pdp-gallery__frame">
        <button
          type="button"
          className="pdp-gallery__zoom-trigger"
          onClick={() => setViewerOpen(true)}
          aria-label={`Enlarge image ${activeIndex + 1} of ${total}`}
          aria-haspopup="dialog"
        >
          <Image
            src={images[activeIndex]}
            alt={
              hasMany
                ? `${productName} — image ${activeIndex + 1} of ${total}`
                : productName
            }
            fill
            priority
            sizes="(min-width: 1280px) 620px, (min-width: 768px) 50vw, 100vw"
            unoptimized={
              images[activeIndex].startsWith("/api/") ||
              /^https?:\/\//i.test(images[activeIndex])
            }
            style={{ objectFit: "contain" }}
          />
          <span className="pdp-gallery__zoom-hint" aria-hidden="true">
            <ZoomIcon /> Click to enlarge
          </span>
        </button>

        {hasMany && (
          <>
            <button
              type="button"
              className="gallery-arrow"
              style={{ left: "var(--space-3)" }}
              aria-label="Previous image"
              onClick={() => show(activeIndex - 1)}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className="gallery-arrow"
              style={{ right: "var(--space-3)" }}
              aria-label="Next image"
              onClick={() => show(activeIndex + 1)}
            >
              <span aria-hidden="true">›</span>
            </button>
            <p aria-live="polite" className="pdp-gallery__counter">
              <span className="sr-only">Image </span>
              {activeIndex + 1} / {total}
            </p>
          </>
        )}
      </div>

      {viewerOpen && (
        <ProductImageViewer
          images={images}
          productName={productName}
          index={activeIndex}
          onIndexChange={show}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </div>
  );
}

export function ZoomIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35M11 8v6M8 11h6" strokeLinecap="round" />
    </svg>
  );
}
