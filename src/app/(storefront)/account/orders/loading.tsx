import { AccountOrdersShell } from "@/features/storefront/components/account-orders-shell";

/** Order list loading state: skeleton filters and cards laid out like the list. */
export default function StorefrontOrdersLoading() {
  return (
    <AccountOrdersShell>
      <div className="storefront-orders" aria-busy="true">
        <p role="status" className="sr-only">
          Loading your orders…
        </p>
        <div className="skeleton" style={{ width: "180px", height: "32px" }} />
        <div className="storefront-orders__filters" aria-hidden="true">
          <ul>
            {[96, 112, 112, 104].map((width, i) => (
              <li key={i}>
                <div
                  className="skeleton"
                  style={{
                    width: `${width}px`,
                    height: "44px",
                    borderRadius: "999px",
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
        <ul className="storefront-orders__cards" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="storefront-orders__card">
              <div className="storefront-orders__card-head">
                <div className="storefront-orders__card-heading">
                  <div
                    className="skeleton"
                    style={{ width: "160px", height: "18px" }}
                  />
                  <div
                    className="skeleton"
                    style={{ width: "120px", height: "14px" }}
                  />
                </div>
                <div
                  className="skeleton"
                  style={{ width: "150px", height: "22px" }}
                />
              </div>
              <div className="storefront-orders__card-body">
                <div className="storefront-orders__products">
                  {[0, 1].map((j) => (
                    <div
                      key={j}
                      style={{
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                      }}
                    >
                      <div className="skeleton storefront-orders__thumb--sm" />
                      <div
                        className="skeleton"
                        style={{ width: "45%", height: "14px" }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="storefront-orders__card-foot">
                <div
                  className="skeleton"
                  style={{ width: "88px", height: "28px" }}
                />
                <div
                  className="skeleton"
                  style={{ width: "120px", height: "44px" }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </AccountOrdersShell>
  );
}
