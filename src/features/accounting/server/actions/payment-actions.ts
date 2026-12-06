"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { formatMinor } from "../../utils/money";
import type { ShipmentOutcome } from "../repositories/logistics-client";
import {
  approvePayment,
  rejectPayment,
  releaseToLogistics,
} from "../services/payments";
import { checkAccountingStaff } from "../session";

export type DecisionState =
  | { kind: "idle" }
  | { kind: "done"; message: string; invoiceId?: string }
  | { kind: "error"; message: string };

function shipmentText(outcome: ShipmentOutcome): string {
  switch (outcome.kind) {
    case "created":
      return outcome.shipmentId
        ? `Logistics created shipment ${outcome.shipmentId}.`
        : "Logistics created the shipment.";
    case "exists":
      return "Logistics already has the shipment.";
    case "no_address":
      return "The order has no delivery address, so no shipment was requested.";
    case "rejected":
      return `Logistics rejected the shipment: ${outcome.message}`;
    case "unavailable":
      return `Shipment not requested yet: ${outcome.message}`;
  }
}

/** The Approve / Reject buttons of the invoice workspace. Needs invoices:write. */
export async function decidePayment(
  previous: DecisionState,
  formData: FormData,
): Promise<DecisionState> {
  void previous;
  const access = await checkAccountingStaff(await headers(), "invoices:write");
  if (!access.ok)
    return { kind: "error", message: "You may not approve payments." };
  const orderId = String(formData.get("orderId") ?? "");
  const intent = formData.get("intent");

  if (intent === "reject") {
    const result = await rejectPayment(orderId);
    if (!result.ok) return { kind: "error", message: result.message };
    revalidatePath("/accounting/invoices");
    return {
      kind: "done",
      message: `Payment of order ${orderId} rejected. No invoice, no shipment.`,
    };
  }

  const result = await approvePayment(orderId);
  if (!result.ok) return { kind: "error", message: result.message };
  revalidatePath("/accounting/invoices");
  const { invoice, shipment } = result.data;
  return {
    kind: "done",
    invoiceId: invoice.invoiceId,
    message: `Payment of order ${orderId} approved: invoice ${invoice.invoiceId} over ${formatMinor(invoice.grossTotalMinor, invoice.currency)}. ${shipmentText(shipment)}`,
  };
}

/** "Request shipment again" on an approved invoice. Needs invoices:write. */
export async function retryShipment(
  previous: DecisionState,
  formData: FormData,
): Promise<DecisionState> {
  void previous;
  const access = await checkAccountingStaff(await headers(), "invoices:write");
  if (!access.ok)
    return { kind: "error", message: "You may not request shipments." };
  const orderId = String(formData.get("orderId") ?? "");
  const outcome = await releaseToLogistics(orderId);
  revalidatePath("/accounting/invoices");
  return outcome.kind === "created" || outcome.kind === "exists"
    ? { kind: "done", message: shipmentText(outcome) }
    : { kind: "error", message: shipmentText(outcome) };
}
