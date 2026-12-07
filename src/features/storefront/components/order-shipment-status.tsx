/**
 * OrderShipmentStatus — the shipment part of an order's Delivery panel:
 * Logistics' shipment status, carrier, tracking number and history once the
 * order has shipped, otherwise one line saying why there is nothing yet.
 * Server component; `delivery` comes from `getMyOrder`.
 */

import type { CustomerPaymentStatus } from "../types/customer-order";
import type { OrderDelivery, ShipmentStatus } from "../types/order-delivery";
import { formatOrderDateTime } from "../utils/order-display";

const SHIPMENT_LABELS: Record<ShipmentStatus, string> = {
  CREATED: "Shipment created",
  LABEL_CREATED: "Label created",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  DELIVERY_FAILED: "Delivery attempt failed",
  RETURNED: "Returned to sender",
  CANCELLED: "Shipment cancelled",
};

export function shipmentStatusLabel(status: ShipmentStatus): string {
  return SHIPMENT_LABELS[status];
}

/** What the panel says when there is no shipment to show. */
export function deliveryMessage(
  delivery: OrderDelivery,
  paymentStatus: CustomerPaymentStatus | null,
): string | null {
  switch (delivery.state) {
    case "not_requested":
      return paymentStatus === "FAILED" || paymentStatus === "CANCELLED"
        ? "This order will not be shipped because its payment did not go through."
        : "Your order is shipped once Accounting has approved the payment.";
    case "preparing":
      return "Preparing your shipment. Tracking details appear here once it is on its way.";
    case "unavailable":
      return "Shipment status is unavailable right now. Please try again later.";
    case "shipped":
      return null;
  }
}

export function OrderShipmentStatus({
  delivery,
  paymentStatus,
}: {
  delivery: OrderDelivery;
  paymentStatus: CustomerPaymentStatus | null;
}) {
  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <h3 className="storefront-orders__label">Shipment</h3>
      {delivery.state === "shipped" ? (
        <>
          <p className="storefront-orders__method">
            {shipmentStatusLabel(delivery.shipment.status)}
          </p>
          <p className="storefront-orders__meta">
            {delivery.shipment.carrierCode}, tracking number{" "}
            <span className="tabular-nums">
              {delivery.shipment.trackingNumber}
            </span>
          </p>
          {delivery.events === null ? (
            <p className="storefront-orders__meta">
              The shipment history is unavailable right now.
            </p>
          ) : delivery.events.length > 0 ? (
            <ol aria-label="Shipment history">
              {delivery.events.map((event) => (
                <li
                  key={`${event.status}-${event.updatedAt}`}
                  className="storefront-orders__meta"
                >
                  <time dateTime={event.updatedAt}>
                    {formatOrderDateTime(event.updatedAt)}
                  </time>{" "}
                  — {shipmentStatusLabel(event.status)}
                </li>
              ))}
            </ol>
          ) : null}
        </>
      ) : (
        <p
          className="storefront-orders__meta"
          role={delivery.state === "unavailable" ? "status" : undefined}
        >
          {deliveryMessage(delivery, paymentStatus)}
        </p>
      )}
    </div>
  );
}
