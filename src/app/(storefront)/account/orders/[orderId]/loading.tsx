import { AccountOrdersShell } from "@/features/storefront/components/account-orders-shell";

/** Order detail loading state: skeleton blocks laid out like the detail page. */
export default function StorefrontOrderDetailLoading() {
  return (
    <AccountOrdersShell isSectionRoot={false}>
      <div className="storefront-orders" aria-busy="true">
        <p role="status" className="sr-only">
          Loading order details…
        </p>
        <div className="skeleton" style={{ width: "96px", height: "20px" }} />
        <div className="skeleton" style={{ width: "260px", height: "32px" }} />
        <div className="storefront-orders__detail-grid" aria-hidden="true">
          <div
            className="skeleton storefront-orders__items"
            style={{ height: "240px" }}
          />
          <div className="storefront-orders__aside">
            <div className="skeleton" style={{ height: "260px" }} />
            <div className="skeleton" style={{ height: "120px" }} />
          </div>
          <div
            className="skeleton storefront-orders__delivery"
            style={{ height: "180px" }}
          />
        </div>
      </div>
    </AccountOrdersShell>
  );
}
