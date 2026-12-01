import "server-only";
import { db } from "@/server/db";
import type { PurchaseSource } from "../../types/discovery";

export function purchaseGroupsFrom(
  orders: readonly { id: string; productIds: readonly string[] }[],
) {
  return orders.flatMap((order) => {
    const productIds = [
      ...new Set(order.productIds.filter((id) => id.length > 0)),
    ];
    if (productIds.length === 0) return [];
    return [{ purchaseId: order.id, productIds }];
  });
}

/**
 * Co-purchase groups for also-bought. Reads Order, Payment, and OrderLine.
 * Qualifying orders are not cancelled and have a confirmed payment. No
 * customer, email, or address is selected.
 */
export const orderPurchaseSource: PurchaseSource = {
  async loadPurchaseGroups() {
    const orders = await db.order.findMany({
      where: {
        status: { not: "CANCELLED" },
        payments: { some: { status: "CONFIRMED" } },
      },
      select: {
        id: true,
        lines: { select: { offerItem: { select: { productId: true } } } },
      },
    });
    return purchaseGroupsFrom(
      orders.map((order) => ({
        id: order.id,
        productIds: order.lines.map((line) => line.offerItem.productId),
      })),
    );
  },
};
