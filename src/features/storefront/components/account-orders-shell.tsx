/**
 * Layout pieces for the customer order pages: the account shell with the
 * Orders section selected, and the shared "could not load" state.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/shared/components/ui/card";
import { AccountNav } from "./account-nav";

export function AccountOrdersShell({
  isSectionRoot = true,
  children,
}: {
  isSectionRoot?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="storefront-account">
      <div className="storefront-account__shell">
        <AccountNav active="orders" isSectionRoot={isSectionRoot} />
        <div className="storefront-account__content">{children}</div>
      </div>
    </div>
  );
}

export function OrdersUnavailable({
  message,
  retryHref,
}: {
  message: string;
  retryHref: string;
}) {
  return (
    <Card
      role="alert"
      className="storefront-orders__state storefront-orders__state--error"
    >
      <h2 className="storefront-orders__state-title">Something went wrong</h2>
      <p>{message}</p>
      <div>
        <Link
          href={retryHref}
          className="btn btn-primary storefront-orders__action"
        >
          Try again
        </Link>
      </div>
    </Card>
  );
}
