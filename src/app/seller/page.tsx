import type { Metadata } from "next";
import { headers } from "next/headers";
import { SignOutButton } from "@/features/admin-identity";
import { SellerWorkspace } from "@/features/marketplace";
import { readActor } from "@/features/marketplace/server";
import { ProjectHeader } from "@/shared/components/project-header";

export const metadata: Metadata = { title: "Your shop · Marketplace" };
export const dynamic = "force-dynamic";

export default async function SellerPage() {
  const actor = await readActor(await headers());
  return (
    <>
      <ProjectHeader
        account={
          actor && (
            <SignOutButton
              size="sm"
              className="min-h-11"
              redirectTo="/seller"
            />
          )
        }
      />
      <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        {/* The key starts fresh for each user, so nobody sees the previous shop. */}
        <SellerWorkspace
          key={actor?.userId ?? "visitor"}
          signedIn={actor !== null}
        />
      </main>
    </>
  );
}
