import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  shippingMethodRow,
  type ShippingMethodCode,
} from "../utils/shipping-methods";

/**
 * Writes Logistics' values for one shipping method into the shared `shipping_method` table and
 * returns the row. Logistics is the only module that writes this table: Storefront calls this in
 * its order transaction instead of upserting its own defaults, so every order points at the
 * carrier, delivery time and price Logistics offers.
 */
export async function ensureShippingMethod(
  tx: Prisma.TransactionClient,
  code: ShippingMethodCode,
) {
  const { id, ...values } = shippingMethodRow(code);
  return tx.shippingMethod.upsert({
    where: { id },
    update: values,
    create: { id, ...values },
  });
}
