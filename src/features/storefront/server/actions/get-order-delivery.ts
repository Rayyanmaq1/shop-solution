import "server-only";
import { z } from "zod";
import type { OrderDelivery } from "../../types/order-delivery";

// Delivery status of an order from Logistics (contract 1.3.0,
// src/features/logistics/api/openapi.yaml). Logistics keeps shipments in its
// own service, so Storefront asks it: `listShipments` with the order ID, then
// `getShipmentEvents`. These two reads are what Logistics' Storefront partner
// token (LOGISTICS_STOREFRONT_TOKEN, demo_api) allows. Never throws: Logistics
// being down is a normal state of the order page.

type Env = Record<string, string | undefined>;

const statusSchema = z.enum([
  "CREATED",
  "LABEL_CREATED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "DELIVERY_FAILED",
  "RETURNED",
  "CANCELLED",
]);

const shipmentListSchema = z.object({
  data: z.array(
    z.object({
      shipmentId: z.string().regex(/^S-[0-9]{4,}$/),
      orderId: z.string(),
      carrierCode: z.string(),
      trackingNumber: z.string(),
      status: statusSchema,
      updatedAt: z.string(),
    }),
  ),
});

const eventListSchema = z.object({
  data: z.array(
    z.object({
      previousStatus: statusSchema,
      status: statusSchema,
      updatedAt: z.string(),
    }),
  ),
});

const TIMEOUT_MS = 3000;

function logisticsBase(env: Env): string {
  return (env.LOGISTICS_API_URL?.trim() || "http://127.0.0.1:8000").replace(
    /\/+$/,
    "",
  );
}

async function getJson(
  url: string,
  env: Env,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const token = env.LOGISTICS_STOREFRONT_TOKEN?.trim();
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Logistics answered ${response.status}`);
  return response.json();
}

/**
 * The shipment of a paid order and its history, oldest first. Internal to
 * getMyOrder, which checks the session and that the order is the customer's
 * before calling it; not exported from the server entry point.
 * `preparing` when Logistics has no shipment for the order yet; `unavailable`
 * when Logistics cannot be reached or answers unexpectedly.
 */
export async function getOrderDelivery(
  orderId: string,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<Exclude<OrderDelivery, { state: "not_requested" }>> {
  const base = logisticsBase(env);
  let shipment;
  try {
    const list = shipmentListSchema.parse(
      await getJson(
        `${base}/shipments?orderId=${encodeURIComponent(orderId)}`,
        env,
        fetchImpl,
      ),
    );
    shipment = list.data.find((row) => row.orderId === orderId);
  } catch {
    return { state: "unavailable" };
  }
  if (!shipment) return { state: "preparing" };

  // If only the history fails, the shipment is still shown, without it.
  let events = null;
  try {
    events = eventListSchema.parse(
      await getJson(
        `${base}/shipments/${encodeURIComponent(shipment.shipmentId)}/events`,
        env,
        fetchImpl,
      ),
    ).data;
  } catch {
    events = null;
  }

  return {
    state: "shipped",
    shipment: {
      shipmentId: shipment.shipmentId,
      carrierCode: shipment.carrierCode,
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      updatedAt: shipment.updatedAt,
    },
    events,
  };
}
