import type { StatusDisplay } from "../utils/order-display";

/**
 * Status pill. The label carries the meaning in body-text color; the tone
 * token only colors the dot, border and tint, so contrast never depends on it.
 */
export function OrderStatusBadge({
  display,
  srPrefix,
}: {
  display: StatusDisplay;
  /** Visually hidden context, e.g. "Order status:". */
  srPrefix?: string;
}) {
  return (
    <span
      className={`storefront-orders__badge storefront-orders__badge--${display.tone}`}
    >
      <span aria-hidden="true" className="storefront-orders__badge-dot" />
      {srPrefix ? <span className="sr-only">{srPrefix} </span> : null}
      {display.label}
    </span>
  );
}
