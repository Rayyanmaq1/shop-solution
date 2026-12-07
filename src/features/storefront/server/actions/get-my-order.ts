import "server-only";
import { getInvoiceForOrder } from "@/features/accounting/server";
import { resolveShopCustomer } from "@/features/admin-identity/server";
import { db } from "@/server/db";
import { customerOrderIdSchema } from "../../schemas/customer-order.schema";
import type {
  CustomerOrderDetail,
  CustomerOrderInvoice,
} from "../../types/customer-order";
import type { OrderDelivery } from "../../types/order-delivery";
import { sumMinor } from "../../utils/order-display";
import { getOrderDelivery } from "./get-order-delivery";
import { getOrderThumbnails } from "./get-order-thumbnails";

export type CustomerOrderDetailResult =
  | {
      kind: "ok";
      order: CustomerOrderDetail;
      invoice: CustomerOrderInvoice;
      delivery: OrderDelivery;
    }
  | { kind: "not_found" }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

/**
 * Accounting's invoice state for an order already known to belong to
 * `customerId`. Storefront never creates or changes an invoice; it only reads
 * Accounting's public `getInvoiceForOrder`.
 */
async function readInvoice(
  customerId: string,
  orderId: string,
): Promise<CustomerOrderInvoice> {
  try {
    const result = await getInvoiceForOrder(orderId);
    if (!result.ok) {
      return result.status === 404
        ? { kind: "not_issued" }
        : { kind: "unavailable" };
    }
    // Defence in depth: the invoice must be for this order and customer.
    if (
      result.data.orderId !== orderId ||
      result.data.customerId !== customerId
    ) {
      console.error("[storefront] invoice does not match the order owner");
      return { kind: "unavailable" };
    }
    return {
      kind: "issued",
      invoiceNumber: result.data.invoiceId,
      issuedAt: result.data.issuedAt,
      // Accounting exposes no PDF export yet (see the Storefront README).
      pdfAvailable: false,
    };
  } catch (error) {
    console.error("[storefront] invoice lookup failed", {
      name: errorName(error),
    });
    return { kind: "unavailable" };
  }
}

/**
 * One of the signed-in customer's orders, with its lines, discounts,
 * payments and refunds exactly as stored, its current catalog thumbnails and
 * Accounting's invoice state.
 *
 * The customer comes from the verified Better Auth session through Admin &
 * Identity (`resolveShopCustomer`). `orderId` is the untrusted URL segment
 * and is validated with Zod before any read. The query filters on both the
 * order ID and the session's `customerId`, so a missing order and another
 * customer's order both return `not_found`. Marketplace and Accounting are
 * only asked after that ownership check.
 */
export async function getMyOrder(
  headers: Headers,
  orderId: unknown,
): Promise<CustomerOrderDetailResult> {
  const customer = await resolveShopCustomer(headers);
  if (customer.kind === "anonymous") return { kind: "unauthenticated" };
  if (customer.kind === "unavailable") return { kind: "unavailable" };

  const parsed = customerOrderIdSchema.safeParse(orderId);
  const customerId = customer.customerId;
  if (!parsed.success || !customerId) return { kind: "not_found" };

  let row;
  try {
    row = await db.order.findFirst({
      where: { id: parsed.data, customerId },
      select: {
        id: true,
        status: true,
        currency: true,
        itemsSubtotalMinor: true,
        shippingMinor: true,
        discountTotalMinor: true,
        taxTotalMinor: true,
        grandTotalMinor: true,
        placedAt: true,
        shippingMethod: {
          select: { name: true, minDeliveryDays: true, maxDeliveryDays: true },
        },
        deliveryAddress: {
          select: {
            recipientName: true,
            street: true,
            postalCode: true,
            city: true,
            country: true,
          },
        },
        lines: {
          orderBy: { id: "asc" },
          select: {
            id: true,
            productName: true,
            variantLabel: true,
            sellerDisplayName: true,
            quantity: true,
            unitPriceMinor: true,
            totalMinor: true,
            offerItemId: true,
            offerItem: { select: { offerId: true } },
            // All allocations recorded at purchase, so the line amounts agree
            // with the stored order discount total even after a reversal.
            discounts: { select: { amountMinor: true } },
          },
        },
        discounts: {
          orderBy: [{ appliedAt: "asc" }, { id: "asc" }],
          select: { label: true, appliedMinor: true, reversedAt: true },
        },
        payments: {
          // Newest attempt first; the ID breaks identical timestamps.
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            provider: true,
            status: true,
            amountMinor: true,
            createdAt: true,
            confirmedAt: true,
            refunds: {
              orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
              select: { amountMinor: true, recordedAt: true },
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("[storefront] reading customer order failed", {
      name: errorName(error),
    });
    return { kind: "unavailable" };
  }
  if (!row) return { kind: "not_found" };

  // Logistics ships an order only after Accounting confirmed its payment
  // (#72), so it is asked only then, and only after the ownership check.
  const paid = row.payments.some((payment) => payment.status === "CONFIRMED");
  const [thumbnails, invoice, delivery] = await Promise.all([
    getOrderThumbnails(
      row.lines.map((line) => ({
        offerId: line.offerItem.offerId,
        offerItemId: line.offerItemId,
      })),
    ),
    readInvoice(customerId, row.id),
    paid
      ? getOrderDelivery(row.id)
      : Promise.resolve<OrderDelivery>({ state: "not_requested" }),
  ]);

  const order: CustomerOrderDetail = {
    id: row.id,
    status: row.status,
    currency: row.currency,
    itemsSubtotalMinor: row.itemsSubtotalMinor,
    shippingMinor: row.shippingMinor,
    discountTotalMinor: row.discountTotalMinor,
    taxTotalMinor: row.taxTotalMinor,
    grandTotalMinor: row.grandTotalMinor,
    placedAt: row.placedAt.toISOString(),
    shippingMethod: row.shippingMethod,
    deliveryAddress: row.deliveryAddress,
    lines: row.lines.map((line) => ({
      id: line.id,
      productName: line.productName,
      variantLabel: line.variantLabel,
      sellerDisplayName: line.sellerDisplayName,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      totalMinor: line.totalMinor,
      discountMinor: sumMinor(line.discounts),
      thumbnailUrl: thumbnails.get(line.offerItemId) ?? null,
    })),
    discounts: row.discounts.map((discount) => ({
      label: discount.label,
      appliedMinor: discount.appliedMinor,
      reversedAt: discount.reversedAt?.toISOString() ?? null,
    })),
    payments: row.payments.map((payment) => ({
      method: payment.provider,
      status: payment.status,
      amountMinor: payment.amountMinor,
      refundedMinor: sumMinor(payment.refunds),
      createdAt: payment.createdAt.toISOString(),
      confirmedAt: payment.confirmedAt?.toISOString() ?? null,
      refunds: payment.refunds.map((refund) => ({
        amountMinor: refund.amountMinor,
        recordedAt: refund.recordedAt.toISOString(),
      })),
    })),
  };
  return { kind: "ok", order, invoice, delivery };
}
