/**
 * CustomerOrderList — the signed-in customer's order history, newest first,
 * with status filters. Server component; data comes from `listMyOrders`,
 * which has already scoped every order and count to the customer.
 */

import Link from "next/link";
import { Card } from "@/shared/components/ui/card";
import type {
  CustomerOrderCounts,
  CustomerOrderFilter,
  CustomerOrderSummary,
} from "../types/customer-order";
import {
  formatItemCount,
  formatMinor,
  formatOrderDate,
  ORDER_FILTERS,
  orderStatusDisplay,
  paymentStatusDisplay,
} from "../utils/order-display";
import { orderUrl, ordersUrl, ROUTES } from "../utils/routes";
import { OrderStatusBadge } from "./order-status-badge";
import { OrderThumbnail } from "./order-thumbnail";

const EMPTY_FILTER_TEXT: Record<Exclude<CustomerOrderFilter, "all">, string> = {
  in_progress: "You have no orders in progress.",
  completed: "You have no completed orders yet.",
  cancelled: "You have no cancelled orders.",
};

export function OrderFilters({
  active,
  counts,
}: {
  active: CustomerOrderFilter;
  counts: CustomerOrderCounts;
}) {
  return (
    <nav
      aria-label="Filter orders by status"
      className="storefront-orders__filters"
    >
      <ul>
        {ORDER_FILTERS.map((filter) => {
          const isActive = filter.value === active;
          return (
            <li key={filter.value}>
              <Link
                href={ordersUrl(filter.value)}
                aria-current={isActive ? "page" : undefined}
                className={`storefront-orders__filter${isActive ? " storefront-orders__filter--active" : ""}`}
              >
                {filter.label}
                <span className="storefront-orders__filter-count">
                  <span className="sr-only">(</span>
                  {counts[filter.value]}
                  <span className="sr-only"> orders)</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function OrderCard({ order }: { order: CustomerOrderSummary }) {
  const titleId = `order-${order.id}`;
  return (
    <article className="storefront-orders__card" aria-labelledby={titleId}>
      <header className="storefront-orders__card-head">
        <div className="storefront-orders__card-heading">
          <h3 id={titleId} className="storefront-orders__card-title">
            Order {order.id}
          </h3>
          <p className="storefront-orders__meta">
            Placed{" "}
            <time dateTime={order.placedAt}>
              {formatOrderDate(order.placedAt)}
            </time>
            <span aria-hidden="true"> · </span>
            {formatItemCount(order.itemCount)}
          </p>
        </div>
        <div className="storefront-orders__row-status">
          <OrderStatusBadge
            display={orderStatusDisplay(order.status)}
            srPrefix="Order status:"
          />
          <OrderStatusBadge
            display={paymentStatusDisplay(order.payment)}
            srPrefix="Payment:"
          />
        </div>
      </header>

      <div className="storefront-orders__card-body">
        <ul className="storefront-orders__products" aria-label="Products">
          {order.previewLines.map((line, index) => (
            <li key={`${index}-${line.productName}`}>
              <OrderThumbnail url={line.thumbnailUrl} size="sm" />
              <span className="storefront-orders__product-name">
                {line.productName}
              </span>
              <span className="storefront-orders__product-qty">
                <span className="sr-only">Quantity </span>
                <span aria-hidden="true">×</span>
                {line.quantity}
              </span>
            </li>
          ))}
        </ul>
        {order.moreLineCount > 0 ? (
          <p className="storefront-orders__more">
            + {order.moreLineCount} more{" "}
            {order.moreLineCount === 1 ? "product" : "products"}
          </p>
        ) : null}
      </div>

      <footer className="storefront-orders__card-foot">
        <p className="storefront-orders__card-total">
          <span className="storefront-orders__label">Total</span>
          <span className="storefront-orders__card-amount">
            {formatMinor(order.grandTotalMinor, order.currency)}
          </span>
        </p>
        <Link
          href={orderUrl(order.id)}
          className="btn btn-secondary storefront-orders__action"
          aria-label={`View details for order ${order.id}`}
        >
          View details
        </Link>
      </footer>
    </article>
  );
}

export function CustomerOrderList({
  orders,
  limit,
  filter,
  counts,
}: {
  orders: CustomerOrderSummary[];
  limit: number;
  filter: CustomerOrderFilter;
  counts: CustomerOrderCounts;
}) {
  if (counts.all === 0) {
    return (
      <Card
        role="region"
        aria-labelledby="orders-empty"
        className="storefront-orders__state storefront-orders__state--empty"
      >
        <span className="storefront-orders__state-icon" aria-hidden="true">
          <OrderThumbnail url={null} />
        </span>
        <h2 id="orders-empty" className="storefront-orders__state-title">
          No orders yet
        </h2>
        <p>
          When you check out while signed in, your orders appear here so you can
          follow their status and see their details.
        </p>
        <div>
          <Link
            href={ROUTES.catalogue}
            className="btn btn-primary storefront-orders__action"
          >
            Browse products
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div
      role="region"
      aria-labelledby="orders-list"
      className="storefront-orders__history"
    >
      <h2 id="orders-list" className="sr-only">
        Order history
      </h2>
      <OrderFilters active={filter} counts={counts} />

      {orders.length === 0 && filter !== "all" ? (
        <Card
          role="status"
          className="storefront-orders__state storefront-orders__state--empty"
        >
          <p className="storefront-orders__state-title">
            {EMPTY_FILTER_TEXT[filter]}
          </p>
          <div>
            <Link
              href={ordersUrl()}
              className="btn btn-secondary storefront-orders__action"
            >
              Show all orders
            </Link>
          </div>
        </Card>
      ) : (
        <ul className="storefront-orders__cards">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderCard order={order} />
            </li>
          ))}
        </ul>
      )}

      {orders.length >= limit ? (
        <p className="storefront-orders__footnote">
          Showing your {limit} most recent orders.
        </p>
      ) : null}
    </div>
  );
}
