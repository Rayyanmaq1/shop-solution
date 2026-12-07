import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getMyOrder } from "@/features/storefront/server";
import {
  AccountOrdersShell,
  OrdersUnavailable,
} from "@/features/storefront/components/account-orders-shell";
import { CustomerOrderDetail } from "@/features/storefront/components/customer-order-detail";
import { loginWithReturn, orderUrl } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "Order details · Storefront",
  description: "Items, totals, delivery and payment for one of your orders.",
};

export default async function StorefrontOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const result = await getMyOrder(await headers(), orderId);

  if (result.kind === "unauthenticated") {
    redirect(loginWithReturn(orderUrl(orderId)));
  }
  // Missing orders and other customers' orders look the same.
  if (result.kind === "not_found") {
    notFound();
  }

  return (
    <AccountOrdersShell isSectionRoot={false}>
      {result.kind === "ok" ? (
        <CustomerOrderDetail
          order={result.order}
          invoice={result.invoice}
          delivery={result.delivery}
        />
      ) : (
        <div className="storefront-orders">
          <h1 className="storefront-orders__title">Order details</h1>
          <OrdersUnavailable
            message="We couldn't load this order right now. Please try again in a moment."
            retryHref={orderUrl(orderId)}
          />
        </div>
      )}
    </AccountOrdersShell>
  );
}
