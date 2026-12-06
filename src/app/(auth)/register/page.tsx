import type { Metadata } from "next";
import Link from "next/link";
import { safeReturnPath } from "@/features/admin-identity";
import { redirectIfAuthenticated } from "@/features/storefront/server";
import RegisterForm from "@/features/storefront/components/RegisterForm";
import { ROUTES, loginWithReturn } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "Register | Storefront",
  description: "Create a new customer account.",
};

export default async function RegisterPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { next } = await props.searchParams;
  const returnTo = safeReturnPath(Array.isArray(next) ? next[0] : next);
  await redirectIfAuthenticated(returnTo);
  const loginHref =
    returnTo !== ROUTES.home ? loginWithReturn(returnTo) : ROUTES.login;

  return (
    <div className="flex items-center justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <section className="w-full max-w-lg">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Create an account
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Sign up to start shopping and track your orders.
            </p>
          </div>

          <RegisterForm next={returnTo} />

          <p className="mt-7 text-center text-sm text-slate-600">
            Already have an account?{" "}
            <Link
              className="font-semibold text-[var(--color-primary)] hover:underline"
              href={loginHref}
            >
              Login
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
