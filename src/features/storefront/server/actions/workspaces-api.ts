import "server-only";
import { NextResponse } from "next/server";
import type { ShopPermission } from "@/features/admin-identity";
import {
  checkShopPermission,
  readShopActor,
} from "@/features/admin-identity/server";
import { getMyShop, readActor } from "@/features/marketplace/server";
import { ROUTES } from "../../utils/routes";

export interface WorkspaceLinkItem {
  id:
    "invoices" | "promotions" | "customers" | "shipments" | "staff" | "seller";
  href: string;
  label: string;
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

const ADMIN_DASHBOARD: WorkspaceLinkItem = {
  id: "staff",
  href: ROUTES.staff,
  label: "Admin Dashboard",
};

async function hasPermission(
  headers: Headers,
  permission: ShopPermission,
): Promise<boolean> {
  const result = await checkShopPermission(headers, permission);
  return result.kind === "allowed";
}

async function hasSellerShop(headers: Headers): Promise<boolean> {
  try {
    const actor = await readActor(headers);
    if (!actor) return false;
    const { seller } = await getMyShop(actor);
    return Boolean(seller);
  } catch {
    return false;
  }
}

export async function getWorkspacesHandler(
  request: Request,
): Promise<NextResponse> {
  const actorResult = await readShopActor(request.headers);
  if (actorResult.kind !== "authenticated") {
    return NextResponse.json(
      { data: { workspaces: [] } },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  const [
    isAdmin,
    canInvoices,
    canCustomers,
    canTickets,
    canMarketing,
    isSeller,
  ] = await Promise.all([
    hasPermission(request.headers, "users:read"),
    hasPermission(request.headers, "invoices:read"),
    hasPermission(request.headers, "customers:read"),
    hasPermission(request.headers, "tickets:read"),
    hasPermission(request.headers, "promotions:read"),
    hasSellerShop(request.headers),
  ]);

  if (isAdmin) {
    return NextResponse.json(
      { data: { workspaces: [ADMIN_DASHBOARD] } },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  const workspaces: WorkspaceLinkItem[] = [];
  if (isSeller) {
    workspaces.push({
      id: "seller",
      href: ROUTES.seller,
      label: "Seller Dashboard",
    });
  }
  if (canInvoices) {
    workspaces.push({
      id: "invoices",
      href: ROUTES.invoices,
      label: "Accounting Dashboard",
    });
  }
  if (canMarketing) {
    workspaces.push({
      id: "promotions",
      href: ROUTES.promotions,
      label: "Marketing Dashboard",
    });
  }
  if (canCustomers || canTickets) {
    workspaces.push({
      id: "customers",
      href: ROUTES.customers,
      label: "CRM Dashboard",
    });
  }

  return NextResponse.json(
    { data: { workspaces } },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
