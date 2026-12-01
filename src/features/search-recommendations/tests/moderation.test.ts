import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkShopPermission } from "@/features/admin-identity/server";
import { GET } from "@/app/api/v1/search/route";
import { moderationSearchResponseSchema } from "../schemas/contracts";
import { toolDefinitions } from "../server/mcp/tools";

vi.mock("@/features/admin-identity/server", () => ({
  checkShopPermission: vi.fn(),
}));

vi.mock("../server/repositories/catalog-source", async () => {
  const { createMockOffers } =
    await import("../server/repositories/mock-sources");
  return {
    catalogOfferSource: { loadOffers: async () => createMockOffers() },
  };
});

vi.mock("../server/repositories/purchase-source", async () => {
  const { mockPurchaseSource } =
    await import("../server/repositories/mock-sources");
  return { orderPurchaseSource: mockPurchaseSource };
});

function request(query: string) {
  return new Request(`http://localhost:3006/api/v1/search?${query}`);
}

beforeEach(() => {
  vi.mocked(checkShopPermission).mockReset();
  vi.mocked(checkShopPermission).mockResolvedValue({ kind: "unauthenticated" });
});

describe("moderation search", () => {
  it("checks offers:approve on each request and excludes removed offers", async () => {
    vi.mocked(checkShopPermission)
      .mockResolvedValueOnce({
        kind: "allowed",
        actor: { userId: "user_1", emailVerified: true },
      })
      .mockResolvedValueOnce({ kind: "forbidden" });
    const response = await GET(request("scope=moderation&pageSize=100"));
    const { data } = moderationSearchResponseSchema.parse(
      await response.json(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(data.total).toBe(23);
    expect(
      new Set(data.items.map((item: { status: string }) => item.status)),
    ).toEqual(new Set(["active", "pending", "rejected", "blocked"]));
    expect(checkShopPermission).toHaveBeenCalledWith(
      expect.any(Headers),
      "offers:approve",
    );
    const revoked = await GET(request("scope=moderation"));
    expect(revoked.status).toBe(403);
    expect(await revoked.json()).toEqual({
      error: { code: "FORBIDDEN", message: expect.any(String) },
    });
    expect(checkShopPermission).toHaveBeenCalledTimes(2);
  });

  it("leaves public search independent of the permission check", async () => {
    const implicit = await GET(request("pageSize=100"));
    const explicit = await GET(request("scope=public&pageSize=100"));
    const body = await implicit.json();
    expect(explicit.status).toBe(200);
    expect(await explicit.json()).toEqual(body);
    expect(body.data.total).toBe(20);
    expect(body.data.items.every((item: object) => !("status" in item))).toBe(
      true,
    );
    expect(checkShopPermission).not.toHaveBeenCalled();
    expect(
      toolDefinitions.search.schema.safeParse({ scope: "moderation" }).success,
    ).toBe(false);
  });

  it("rejects missing login and an invalid scope", async () => {
    const response = await GET(request("scope=moderation"));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    expect(checkShopPermission).toHaveBeenCalledTimes(1);
    expect((await GET(request("scope=unknown"))).status).toBe(400);
    expect(checkShopPermission).toHaveBeenCalledTimes(1);
  });

  it("fails closed when the permission check is unavailable", async () => {
    vi.mocked(checkShopPermission).mockResolvedValue({ kind: "unavailable" });
    const response = await GET(request("scope=moderation"));
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("IDENTITY_UNAVAILABLE");
  });

  it("does not log protected search text", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const response = await GET(request("scope=moderation&q=private-notes"));
      expect(response.status).toBe(401);
      expect(JSON.parse(log.mock.calls[0][0]).query).toEqual({
        scope: "moderation",
      });
    } finally {
      log.mockRestore();
    }
  });
});
