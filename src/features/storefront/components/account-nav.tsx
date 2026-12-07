/**
 * AccountNav — side navigation shared by the Storefront account pages
 * (`/account/profile`, `/account/orders`, `/account/orders/[orderId]`).
 */

import Link from "next/link";
import { SignOutButton } from "@/features/admin-identity";
import { ORDERS_ICON_PATHS } from "../utils/account-icons";
import { ROUTES } from "../utils/routes";

export type AccountNavSection = "account" | "orders";

function NavIcon({ paths }: { paths: string[] }) {
  return (
    <svg
      aria-hidden="true"
      className="storefront-account__nav-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const NAV_ICONS = {
  account: ["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"],
  support: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"],
  orders: ORDERS_ICON_PATHS,
  logout: [
    "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
    "m16 17 5-5-5-5",
    "M21 12H9",
  ],
};

const LINKS: Array<{
  section: AccountNavSection | null;
  href: string;
  label: string;
  icon: string[];
}> = [
  {
    section: "account",
    href: ROUTES.account,
    label: "My account",
    icon: NAV_ICONS.account,
  },
  {
    section: "orders",
    href: ROUTES.orders,
    label: "Orders",
    icon: NAV_ICONS.orders,
  },
  {
    section: null,
    href: ROUTES.messages,
    label: "Support",
    icon: NAV_ICONS.support,
  },
];

export function AccountNav({
  active,
  isSectionRoot = true,
}: {
  /** Section the current page belongs to. */
  active: AccountNavSection;
  /** False on a page below the section root, such as one order's details. */
  isSectionRoot?: boolean;
}) {
  return (
    <nav aria-label="Account navigation" className="storefront-account__nav">
      {LINKS.map((link) => {
        const isActive = link.section === active;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={
              isActive ? (isSectionRoot ? "page" : "true") : undefined
            }
            className={
              isActive
                ? "storefront-account__nav-link storefront-account__nav-link--active"
                : "storefront-account__nav-link"
            }
          >
            <NavIcon paths={link.icon} />
            <span>{link.label}</span>
          </Link>
        );
      })}
      <span aria-hidden="true" className="storefront-account__nav-divider" />
      <SignOutButton
        variant="ghost"
        redirectTo="/"
        className="storefront-account__nav-link storefront-account__nav-logout"
      >
        <NavIcon paths={NAV_ICONS.logout} />
        <span>Log out</span>
      </SignOutButton>
    </nav>
  );
}
