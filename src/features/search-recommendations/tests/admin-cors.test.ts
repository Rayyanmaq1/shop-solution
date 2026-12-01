import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkShopPermission } from "@/features/admin-identity/server";
import * as route from "@/app/api/v1/search/route";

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

const admin = "http://localhost:8000";
const url = "http://localhost:3006/api/v1/search?scope=moderation";

beforeEach(() => {
  vi.mocked(checkShopPermission).mockReset();
  vi.mocked(checkShopPermission).mockResolvedValue({ kind: "unauthenticated" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("local Admin moderation CORS", () => {
  it("returns credentialed CORS on authorized and denied browser requests", async () => {
    vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", "true");
    vi.mocked(checkShopPermission)
      .mockResolvedValueOnce({
        kind: "allowed",
        actor: { userId: "user_1", emailVerified: true },
      })
      .mockResolvedValueOnce({ kind: "forbidden" })
      .mockResolvedValueOnce({ kind: "unauthenticated" });
    for (const status of [200, 403, 401]) {
      const response = await route.GET(
        new Request(url, {
          headers:
            status === 401
              ? { Origin: admin }
              : { Origin: admin, Cookie: "better-auth.session_token=test" },
        }),
      );
      expect(response.status).toBe(status);
      expect(response.headers.get("access-control-allow-origin")).toBe(admin);
      expect(response.headers.get("access-control-allow-credentials")).toBe(
        "true",
      );
      expect(response.headers.get("vary")).toContain("Origin");
    }
  });

  it("withholds CORS from other origins and when the local option is off", async () => {
    for (const [enabled, origin] of [
      ["true", "http://localhost:8001"],
      ["false", admin],
    ]) {
      vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", enabled);
      const response = await route.GET(
        new Request(url, { headers: { Origin: origin } }),
      );
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
      expect(
        response.headers.get("access-control-allow-credentials"),
      ).toBeNull();
    }
  });

  it("uses the configured origin for both the preflight and the response", async () => {
    vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", "true");
    const origin = "https://admin.example.test";
    vi.stubEnv("SEARCH_ADMIN_UI_ORIGIN", origin + "/");
    const preflight = route.OPTIONS(
      new Request(url, {
        method: "OPTIONS",
        headers: { Origin: origin, "Access-Control-Request-Method": "GET" },
      }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
    const response = await route.GET(
      new Request(url, { headers: { Origin: origin } }),
    );
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    const local = await route.GET(
      new Request(url, { headers: { Origin: admin } }),
    );
    expect(local.headers.get("access-control-allow-origin")).toBeNull();
  });

  it.each(["*", "null", "https://admin.example.test/path"])(
    "rejects invalid Admin origin configuration %s",
    async (value) => {
      vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", "true");
      vi.stubEnv("SEARCH_ADMIN_UI_ORIGIN", value);
      const response = await route.GET(
        new Request(url, { headers: { Origin: admin } }),
      );
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    },
  );

  it("falls back to localhost for a blank Admin origin", async () => {
    vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", "true");
    vi.stubEnv("SEARCH_ADMIN_UI_ORIGIN", " ");
    const response = await route.GET(
      new Request(url, { headers: { Origin: admin } }),
    );
    expect(response.headers.get("access-control-allow-origin")).toBe(admin);
  });

  it("allows a GET preflight with Content-Type and rejects unsupported methods or headers", async () => {
    vi.stubEnv("SEARCH_ENABLE_LOCAL_ADMIN_CORS", "true");
    for (const [method, header, status] of [
      ["GET", "content-type", 204],
      ["POST", "content-type", 403],
      ["GET", "authorization", 403],
    ] as const) {
      const response = await route.OPTIONS(
        new Request(url, {
          method: "OPTIONS",
          headers: {
            Origin: admin,
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": header,
          },
        }),
      );
      expect(response.status).toBe(status);
      expect(response.headers.get("access-control-allow-origin")).toBe(
        status === 204 ? admin : null,
      );
    }
  });
});
