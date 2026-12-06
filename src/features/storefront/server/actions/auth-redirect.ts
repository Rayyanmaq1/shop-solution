import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readShopActor } from "@/features/admin-identity/server";
import { ROUTES } from "../../utils/routes";

const AUTH_PATHS = new Set<string>([ROUTES.login, ROUTES.register, "/signup"]);

export async function redirectIfAuthenticated(returnTo: string): Promise<void> {
  const actor = await readShopActor(await headers());
  if (actor.kind !== "authenticated") return;

  const pathname = returnTo.split(/[?#]/)[0] ?? "";
  const target = AUTH_PATHS.has(pathname) ? ROUTES.home : returnTo;
  redirect(target);
}
