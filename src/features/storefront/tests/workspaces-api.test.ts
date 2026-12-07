import { beforeEach, describe, expect, it, vi } from "vitest";

const readShopActor = vi.hoisted(() => vi.fn());
const checkShopPermission = vi.hoisted(() => vi.fn());
const readActor = vi.hoisted(() => vi.fn());
const getMyShop = vi.hoisted(() => vi.fn());

vi.mock("@/features/admin-identity/server", () => ({
  readShopActor,
  checkShopPermission,
}));

vi.mock("@/features/marketplace/server", () => ({
  readActor,
  getMyShop,
}));

import { getWorkspacesHandler } from "../server/actions/workspaces-api";

describe("getWorkspacesHandler", () => {
  beforeEach(() => {
    readShopActor.mockReset();
    checkShopPermission.mockReset();
    readActor.mockReset();
    getMyShop.mockReset();

    readShopActor.mockResolvedValue({
      kind: "authenticated",
      actor: { userId: "user-1", emailVerified: true },
    });
    checkShopPermission.mockResolvedValue({ kind: "forbidden" });
    readActor.mockResolvedValue({
      userId: "user-1",
      email: "seller@example.com",
      permissions: new Set(["marketplace:sell"]),
    });
    getMyShop.mockResolvedValue({ seller: null, rejectedReason: null });
  });

  it("returns empty workspaces for anonymous visitors", async () => {
    readShopActor.mockResolvedValue({ kind: "anonymous" });

    const response = await getWorkspacesHandler(
      new Request("http://localhost:3000/api/v1/storefront/workspaces"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: { workspaces: [] },
    });
  });

  it("includes Seller Dashboard when the signed-in customer owns a seller shop", async () => {
    getMyShop.mockResolvedValue({
      seller: { id: "seller-1", status: "ACTIVE", displayName: "Campus Shop" },
      rejectedReason: null,
    });

    const response = await getWorkspacesHandler(
      new Request("http://localhost:3000/api/v1/storefront/workspaces"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: {
        workspaces: [
          {
            id: "seller",
            href: "/seller",
            label: "Seller Dashboard",
          },
        ],
      },
    });
  });

  it("does not include Seller Dashboard when the customer has no shop", async () => {
    const response = await getWorkspacesHandler(
      new Request("http://localhost:3000/api/v1/storefront/workspaces"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: { workspaces: [] },
    });
  });

  it("returns only Admin Dashboard when user has users:read", async () => {
    checkShopPermission.mockImplementation(async (_headers, permission) =>
      permission === "users:read"
        ? { kind: "allowed", actor: { userId: "user-1" } }
        : { kind: "forbidden" },
    );
    getMyShop.mockResolvedValue({
      seller: { id: "seller-1", status: "ACTIVE", displayName: "Campus Shop" },
      rejectedReason: null,
    });

    const response = await getWorkspacesHandler(
      new Request("http://localhost:3000/api/v1/storefront/workspaces"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: {
        workspaces: [
          {
            id: "staff",
            href: "/admin/users",
            label: "Admin Dashboard",
          },
        ],
      },
    });
  });
});
