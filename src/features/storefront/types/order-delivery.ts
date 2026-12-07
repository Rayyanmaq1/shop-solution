/** Logistics shipment status (contract 1.3.0). */
export type ShipmentStatus =
  | "CREATED"
  | "LABEL_CREATED"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "DELIVERY_FAILED"
  | "RETURNED"
  | "CANCELLED";

export interface ShipmentView {
  shipmentId: string;
  carrierCode: string;
  trackingNumber: string;
  status: ShipmentStatus;
  updatedAt: string;
}

export interface ShipmentEventView {
  previousStatus: ShipmentStatus;
  status: ShipmentStatus;
  updatedAt: string;
}

/**
 * Delivery of one order, from Logistics:
 * - `not_requested`: the payment is not approved, so no shipment is requested yet;
 * - `preparing`: paid, Logistics has no shipment for the order yet;
 * - `shipped`: the shipment, with its history (null when only the history failed);
 * - `unavailable`: Logistics could not be asked (not configured or not reachable).
 */
export type OrderDelivery =
  | { state: "not_requested" }
  | { state: "preparing" }
  | {
      state: "shipped";
      shipment: ShipmentView;
      events: ShipmentEventView[] | null;
    }
  | { state: "unavailable" };
