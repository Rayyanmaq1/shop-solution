import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { listMyOrders } from "@/features/storefront/server";
import {
  AccountOrdersShell,
  OrdersUnavailable,
} from "@/features/storefront/components/account-orders-shell";
import { CustomerOrderList } from "@/features/storefront/components/customer-order-list";
import { loginWithReturn, ROUTES } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "My orders · Storefront",
  description: "See the orders you placed and check their status.",
};

export default async function StorefrontOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  // Validated (unknown values mean "all") and always combined with the
  // signed-in customer's ID by the service.
  const result = await listMyOrders(await headers(), status);
  if (result.kind === "unauthenticated") {
    redirect(loginWithReturn(ROUTES.orders));
  }

  return (
    <AccountOrdersShell>
      <div className="storefront-orders">
        <header className="storefront-orders__header">
          <div>
            <h1 className="storefront-orders__title">My orders</h1>
            <p className="storefront-orders__meta">
              Follow your orders, payments and refunds, and open any order for
              its full details.
            </p>
          </div>
        </header>
        {result.kind === "ok" ? (
          <CustomerOrderList
            orders={result.orders}
            limit={result.limit}
            filter={result.filter}
            counts={result.counts}
          />
        ) : (
          <OrdersUnavailable
            message="We couldn't load your orders right now. Please try again in a moment."
            retryHref={ROUTES.orders}
          />
        )}
      </div>
    </AccountOrdersShell>
  );
}
