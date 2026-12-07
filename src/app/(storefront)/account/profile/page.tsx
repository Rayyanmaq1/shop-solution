import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  OwnAccountView,
  readOwnAccount,
} from "@/features/admin-identity/server";
import { AccountNav } from "@/features/storefront/components/account-nav";
import { loginWithReturn, ROUTES } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "My account · Storefront",
  description: "Manage your account details, password, and active sessions.",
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
        <AccountNav active="account" />

        <div className="storefront-account__content">
          <OwnAccountView result={result} />
        </div>
      </div>
    </div>
  );
}
