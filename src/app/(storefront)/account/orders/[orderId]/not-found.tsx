import Link from "next/link";
import { Card } from "@/shared/components/ui/card";
import { AccountOrdersShell } from "@/features/storefront/components/account-orders-shell";
import { ROUTES } from "@/features/storefront/utils/routes";

/** Shown for unknown order IDs and for orders that belong to someone else. */
export default function StorefrontOrderNotFound() {
  return (
    <AccountOrdersShell isSectionRoot={false}>
      <div className="storefront-orders">
        <h1 className="storefront-orders__title">Order not found</h1>
        <Card className="storefront-orders__state">
          <p>
            We couldn&apos;t find this order in your account. Check the link, or
            open it from your order list.
          </p>
          <div>
            <Link
              href={ROUTES.orders}
              className="btn btn-primary storefront-orders__action"
            >
              View your orders
            </Link>
          </div>
        </Card>
      </div>
    </AccountOrdersShell>
  );
}
