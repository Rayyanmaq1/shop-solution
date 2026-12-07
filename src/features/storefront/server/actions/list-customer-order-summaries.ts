import "server-only";
import { z } from "zod";
import { db } from "@/server/db";

/** One order as CRM's support screens read it (CRM's proposal, `api/storefront-proposal.yaml`). */
export interface CustomerOrderSupportSummary {
  orderId: string;
  customerId: string;
  placedAt: string;
  items: {
    offerItemId: string;
    productName: string;
    variantLabel: string;
    quantity: number;
    unitPriceMinor: number;
    totalMinor: number;
  }[];
  /** Grand total in currency units with 2 decimals (CRM's proposal), e.g. 59.9 */
  total: number;
  totalMinor: number;
  currency: string;
}

/** Canonical Customer IDs: no whitespace, at most 64 characters. */
const customerIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** Most orders returned to CRM at once. */
const LIST_LIMIT = 100;

/**
 * CRM's read (its proposal `GET /api/v1/customers/{customerId}/orders`, here
 * as an in-app call): the customer's orders with their lines, newest first.
 *
 * Does no authorization itself: the caller (CRM's support service) must
 * already have checked that the actor may see this customer. Throws when the
 * database cannot be read; an unknown or malformed customer has no orders.
 */
export async function listCustomerOrderSummaries(
  customerId: string,
): Promise<CustomerOrderSupportSummary[]> {
  const parsed = customerIdSchema.safeParse(customerId);
  if (!parsed.success) return [];
  const rows = await db.order.findMany({
    where: { customerId: parsed.data },
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    take: LIST_LIMIT,
    select: {
      id: true,
      placedAt: true,
      currency: true,
      grandTotalMinor: true,
      lines: {
        orderBy: { id: "asc" },
        select: {
          offerItemId: true,
          productName: true,
          variantLabel: true,
          quantity: true,
          unitPriceMinor: true,
          totalMinor: true,
        },
      },
    },
  });
  return rows.map((row) => ({
    orderId: row.id,
    customerId: parsed.data,
    placedAt: row.placedAt.toISOString(),
    items: row.lines,
    total: row.grandTotalMinor / 100,
    totalMinor: row.grandTotalMinor,
    currency: row.currency,
  }));
}
