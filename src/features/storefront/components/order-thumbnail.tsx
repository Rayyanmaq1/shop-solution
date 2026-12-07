/**
 * OrderThumbnail — a purchased product's current catalog photo, or a neutral
 * placeholder when Marketplace has none (listing removed, not public, or no
 * image). Decorative: the product name is always printed next to it.
 */

import { ORDERS_ICON_PATHS } from "../utils/account-icons";

export function OrderThumbnail({
  url,
  size = "md",
}: {
  url: string | null;
  size?: "sm" | "md";
}) {
  const className = `storefront-orders__thumb storefront-orders__thumb--${size}`;
  if (!url) {
    return (
      <span
        className={`${className} storefront-orders__thumb--empty`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ORDERS_ICON_PATHS.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      </span>
    );
  }
  return (
    // Plain <img>: catalog images are served by Marketplace's image route
    // and the published copies in /public; both are small and same-origin.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}
