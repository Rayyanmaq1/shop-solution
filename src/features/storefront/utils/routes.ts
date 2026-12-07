/**
 * Central list of Storefront routes.
 *
 * Every link in the shop should use these constants. Entries point at pages
 * that exist in this app.
 */

export const ROUTES = {
  home: "/",
  catalogue: "/products",
  cart: "/cart",
  wishlist: "/wishlist",
  checkout: "/checkout",
  login: "/login",
  register: "/register",

  account: "/account/profile",
  profile: "/account/profile",
  orders: "/account/orders",
  messages: "/account/support",
  seller: "/seller",
  invoices: "/accounting/invoices",
  promotions: "/marketing/promotions",
  customers: "/crm",
  shipments: "/logistics",
  staff: "/admin/users",

  about: "/info/about",
  terms: "/info/terms",
  privacy: "/info/privacy",
  contact: "/info/contact",
} as const;

export function productUrl(productId: string): string {
  return `${ROUTES.catalogue}/${encodeURIComponent(productId)}`;
}

/** Order history, optionally filtered (`all` is the unfiltered list). */
export function ordersUrl(filter: string = "all"): string {
  return filter === "all"
    ? ROUTES.orders
    : `${ROUTES.orders}?status=${encodeURIComponent(filter)}`;
}

/** Detail page for one of the signed-in customer's orders. */
export function orderUrl(orderId: string): string {
  return `${ROUTES.orders}/${encodeURIComponent(orderId)}`;
}

/** Product listing filtered to one category. */
export function categoryUrl(category: string): string {
  return `${ROUTES.catalogue}?category=${encodeURIComponent(category)}`;
}

/** Login URL that returns the customer to `next` after signing in. */
export function loginWithReturn(next: string): string {
  return `${ROUTES.login}?next=${encodeURIComponent(next)}`;
}

/** Routes that require an authenticated session. */
export function isProtectedAccountRoute(
  pathname: string | null,
): pathname is string {
  return Boolean(
    pathname &&
    (pathname === "/account" ||
      pathname === ROUTES.account ||
      pathname.startsWith("/account/")),
  );
}

/**
 * Accept only paths inside this app (e.g. "/checkout").
 * Anything else — absolute URLs, "//host", "javascript:" — falls back.
 */
export function safeInternalPath(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return value;
}
