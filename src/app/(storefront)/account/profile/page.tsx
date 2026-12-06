import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  OwnAccountView,
  readOwnAccount,
} from "@/features/admin-identity/server";
import { SignOutButton } from "@/features/admin-identity";
import { loginWithReturn, ROUTES } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "My account · Storefront",
  description: "Manage your account details, password, and active sessions.",
};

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
  orders: [
    "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z",
    "m3.3 7 8.7 5 8.7-5",
    "M12 22V12",
  ],
  logout: [
    "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
    "m16 17 5-5-5-5",
    "M21 12H9",
  ],
};

export default async function StorefrontAccountProfilePage() {
  const result = await readOwnAccount(await headers());
  if (result.kind === "unauthenticated") {
    redirect(loginWithReturn(ROUTES.profile));
  }

  const emailVerified =
    result.kind === "ok" ? String(result.account.emailVerified) : undefined;

  return (
    <div className="storefront-account" data-email-verified={emailVerified}>
      <div className="storefront-account__shell">
        <nav
          aria-label="Account navigation"
          className="storefront-account__nav"
        >
          <Link
            href={ROUTES.account}
            aria-current="page"
            className="storefront-account__nav-link storefront-account__nav-link--active"
          >
            <NavIcon paths={NAV_ICONS.account} />
            <span>My account</span>
          </Link>
          <Link href={ROUTES.messages} className="storefront-account__nav-link">
            <NavIcon paths={NAV_ICONS.support} />
            <span>Support</span>
          </Link>
          <span
            aria-disabled="true"
            title="Order history is coming soon"
            className="storefront-account__nav-link storefront-account__nav-link--disabled"
          >
            <NavIcon paths={NAV_ICONS.orders} />
            <span>Orders</span>
          </span>
          <span
            aria-hidden="true"
            className="storefront-account__nav-divider"
          />
          <SignOutButton
            variant="ghost"
            redirectTo="/"
            className="storefront-account__nav-link storefront-account__nav-logout"
          >
            <NavIcon paths={NAV_ICONS.logout} />
            <span>Log out</span>
          </SignOutButton>
        </nav>

        <div className="storefront-account__content">
          <OwnAccountView result={result} />
        </div>
      </div>
    </div>
  );
}
