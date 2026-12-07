import "server-only";
import { resolveShopCustomer } from "@/features/admin-identity/server";
import { db } from "@/server/db";
import {
  CUSTOMER_ORDER_LIST_LIMIT,
  customerOrderFilterSchema,
} from "../../schemas/customer-order.schema";
import type {
  CustomerOrderCounts,
  CustomerOrderFilter,
  CustomerOrderSummary,
} from "../../types/customer-order";
import {
  countOrdersByFilter,
  selectPrimaryPayment,
  statusesForFilter,
  sumMinor,
} from "../../utils/order-display";
import { getOrderThumbnails } from "./get-order-thumbnails";

export type CustomerOrderListResult =
  | {
      kind: "ok";
      orders: CustomerOrderSummary[];
      limit: number;
      filter: CustomerOrderFilter;
      counts: CustomerOrderCounts;
    }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

const PREVIEW_LINE_COUNT = 3;

const NO_ORDERS: CustomerOrderCounts = {
  all: 0,
  in_progress: 0,
  completed: 0,
  cancelled: 0,
};

/**
 * The signed-in customer's order history, newest first (`placedAt`, then
 * `id`), with per-filter counts.
 *
 * The customer comes from the verified Better Auth session through Admin &
 * Identity (`resolveShopCustomer`), never from the request. `status` is the
 * untrusted `?status=` value; Zod maps anything unknown to "all". Every query
 * filters on the session's `customerId`; the status filter only narrows it.
 * A user without a `Customer` row has no orders, and nothing is provisioned.
 */
export async function listMyOrders(
  headers: Headers,
  status?: unknown,
): Promise<CustomerOrderListResult> {
  const customer = await resolveShopCustomer(headers);
  if (customer.kind === "anonymous") return { kind: "unauthenticated" };
  if (customer.kind === "unavailable") return { kind: "unavailable" };

  const limit = CUSTOMER_ORDER_LIST_LIMIT;
  const filter = customerOrderFilterSchema.parse(status);
  const customerId = customer.customerId;
  if (!customerId) {
    return { kind: "ok", orders: [], limit, filter, counts: NO_ORDERS };
  }

  const statuses = statusesForFilter(filter);
  let rows;
  let groups;
  try {
    [rows, groups] = await Promise.all([
      db.order.findMany({
        where: statuses
          ? { customerId, status: { in: [...statuses] } }
          : { customerId },
        orderBy: [{ placedAt: "desc" }, { id: "desc" }],
        take: limit,
        select: {
          id: true,
          status: true,
          currency: true,
          grandTotalMinor: true,
          placedAt: true,
          lines: {
            orderBy: { id: "asc" },
            select: {
              productName: true,
              quantity: true,
              offerItemId: true,
              offerItem: { select: { offerId: true } },
            },
          },
          payments: {
            // Newest attempt first; the ID breaks identical timestamps.
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: {
              status: true,
              amountMinor: true,
              refunds: { select: { amountMinor: true } },
            },
          },
        },
      }),
      db.order.groupBy({
        by: ["status"],
        where: { customerId },
        _count: { _all: true },
      }),
    ]);
  } catch (error) {
    console.error("[storefront] listing customer orders failed", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return { kind: "unavailable" };
  }

  const previews = rows.map((order) =>
    order.lines.slice(0, PREVIEW_LINE_COUNT),
  );
  const thumbnails = await getOrderThumbnails(
    previews.flat().map((line) => ({
      offerId: line.offerItem.offerId,
      offerItemId: line.offerItemId,
    })),
  );

  const orders = rows.map((order, index) => ({
    id: order.id,
    status: order.status,
    payment: selectPrimaryPayment(
      order.payments.map((payment) => ({
        status: payment.status,
        amountMinor: payment.amountMinor,
        refundedMinor: sumMinor(payment.refunds),
      })),
    ),
    currency: order.currency,
    grandTotalMinor: order.grandTotalMinor,
    itemCount: order.lines.reduce((sum, line) => sum + line.quantity, 0),
    previewLines: previews[index].map((line) => ({
      productName: line.productName,
      quantity: line.quantity,
      thumbnailUrl: thumbnails.get(line.offerItemId) ?? null,
    })),
    moreLineCount: Math.max(0, order.lines.length - PREVIEW_LINE_COUNT),
    placedAt: order.placedAt.toISOString(),
  }));

  return {
    kind: "ok",
    orders,
    limit,
    filter,
    counts: countOrdersByFilter(
      Object.fromEntries(groups.map((g) => [g.status, g._count._all])),
    ),
  };
}
