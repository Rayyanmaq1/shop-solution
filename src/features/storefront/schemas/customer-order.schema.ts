import { z } from "zod";

/**
 * Order ID taken from the `/account/orders/[orderId]` URL. Only the shape is
 * checked here; ownership is enforced by the customer-scoped query.
 */
export const customerOrderIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

/** Maximum number of orders the history list returns (newest first). */
export const CUSTOMER_ORDER_LIST_LIMIT = 50;

/**
 * `?status=` filter on `/account/orders`. Unknown or missing values fall back
 * to "all", so a hand-edited URL still shows the customer's own orders.
 */
export const customerOrderFilterSchema = z
  .enum(["all", "in_progress", "completed", "cancelled"])
  .catch("all");
