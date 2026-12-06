import type { Metadata } from "next";
import Link from "next/link";
import { safeReturnPath } from "@/features/admin-identity";
import { redirectIfAuthenticated } from "@/features/storefront/server";
import LoginForm from "@/features/storefront/components/LoginForm";
import { ROUTES } from "@/features/storefront/utils/routes";

export const metadata: Metadata = {
  title: "Login | ERP Storefront",
  description: "Sign in to your ERP Storefront account.",
};

export default async function LoginPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Where to return after signing in, e.g. /login?next=/cart
  const { next } = await props.searchParams;
  const returnTo = safeReturnPath(Array.isArray(next) ? next[0] : next);
  await redirectIfAuthenticated(returnTo);

  return (
    <div className="flex items-center justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <section className="w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Sign in to continue to your account.
            </p>
          </div>

          <LoginForm next={returnTo} />

          <p className="mt-7 text-center text-sm text-slate-600">
            Don&apos;t have an account?{" "}
            <Link
              className="font-semibold text-[var(--color-primary)] hover:underline"
              href={ROUTES.register}
            >
              Register
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
