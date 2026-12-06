import "server-only";

import type { ShipmentRequestData } from "./payment-repository";

// Agreed in session 7 (Logistics README): Accounting verifies the payment and asks
// Logistics for the shipment. Logistics' API (src/features/logistics/api/openapi.yaml,
// POST /shipments) runs at LOGISTICS_API_URL; Accounting calls it with its partner token
// LOGISTICS_ACCOUNTING_TOKEN. Never throws: every outcome is a result.

type Env = Record<string, string | undefined>;

export type ShipmentOutcome =
  | { kind: "created"; shipmentId: string | null }
  | { kind: "exists" }
  | { kind: "no_address" }
  | { kind: "rejected"; message: string }
  | { kind: "unavailable"; message: string };

export function shipmentBody(order: ShipmentRequestData) {
  return {
    orderId: order.orderId,
    customerId: order.customerId,
    paymentStatus: "PAID",
    shippingAddress: order.address,
    shippingMethod:
      order.shippingMethodId === "EXPRESS" ? "EXPRESS" : "STANDARD",
    ...(order.paymentReference && { paymentReference: order.paymentReference }),
  };
}

export async function requestShipment(
  order: ShipmentRequestData,
  env: Env = process.env,
): Promise<ShipmentOutcome> {
  if (order.hasShipment) return { kind: "exists" };
  if (!order.address) return { kind: "no_address" };
  const base = (
    env.LOGISTICS_API_URL?.trim() || "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
  const token = env.LOGISTICS_ACCOUNTING_TOKEN?.trim();
  let response: Response;
  try {
    response = await fetch(`${base}/shipments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(shipmentBody(order)),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return {
      kind: "unavailable",
      message:
        "Logistics could not be reached; request the shipment again later.",
    };
  }
  const payload = (await response.json().catch(() => null)) as {
    shipmentId?: unknown;
    error?: { message?: unknown };
    detail?: unknown;
  } | null;
  if (response.status === 201)
    return {
      kind: "created",
      shipmentId:
        typeof payload?.shipmentId === "string" ? payload.shipmentId : null,
    };
  if (response.status === 409) return { kind: "exists" };
  if (response.status === 401 || response.status === 403)
    return {
      kind: "unavailable",
      message:
        "Logistics refused Accounting's token (LOGISTICS_ACCOUNTING_TOKEN).",
    };
  const message =
    (typeof payload?.error?.message === "string" && payload.error.message) ||
    (typeof payload?.detail === "string" && payload.detail) ||
    `Logistics answered ${response.status}.`;
  return response.status >= 500
    ? { kind: "unavailable", message }
    : { kind: "rejected", message };
}
