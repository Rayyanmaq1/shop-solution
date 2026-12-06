import type { OwnAccountResult } from "../types/own-account";
import { ChangePasswordForm } from "./change-password-form";
import { SessionList } from "./session-list";
import { SignOutButton } from "./sign-out-button";

// The /account page body: account details, password change and active
// sessions. Profile data and addresses are CRM's and not shown here.
export function OwnAccountView({
  result,
}: {
  result: Exclude<OwnAccountResult, { kind: "unauthenticated" }>;
}) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-5 py-8 sm:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Your account</h1>
        <p className="text-sm text-muted-foreground">
          Sign-in details and the devices signed in to this account.
        </p>
      </div>

      {result.kind === "unavailable" ? (
        <section
          role="alert"
          className="rounded-xl border border-border bg-card p-6"
        >
          <h2 className="font-semibold">Your account is unavailable</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Your account cannot be loaded right now. Reload the page in a
            moment.
          </p>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="account-details"
            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6"
          >
            <h2 id="account-details" className="font-semibold">
              Details
            </h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="break-words">{result.account.name}</dd>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="break-all">{result.account.email}</dd>
              <dt className="text-muted-foreground">Email status</dt>
              <dd>
                {result.account.emailVerified ? "Verified" : "Not verified"}
              </dd>
            </dl>
            <SignOutButton
              variant="outline"
              className="h-11 self-start sm:h-9"
            />
          </section>

          <section
            aria-labelledby="account-password"
            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6"
          >
            <h2 id="account-password" className="font-semibold">
              Change password
            </h2>
            <ChangePasswordForm />
          </section>

          <section
            aria-labelledby="account-sessions"
            className="flex flex-col gap-3"
          >
            <h2 id="account-sessions" className="font-semibold">
              Signed-in devices
            </h2>
            <SessionList sessions={result.account.sessions} />
          </section>
        </>
      )}
    </main>
  );
}
