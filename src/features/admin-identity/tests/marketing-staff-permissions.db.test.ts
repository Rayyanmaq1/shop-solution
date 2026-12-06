// Marketing's promotion permissions on the test staff account: after
// seedIdentity, marketing_staff holds promotions:read and promotions:write, so
// staff-marketing@test.local can manage promotions in the demo story.
// The names were agreed with Marketing on 2026-12-02 (role marketing_manager).
// Real Better Auth, disposable PostgreSQL. See identity-test-db.ts for setup.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  apiRequest,
  cookieFrom,
  pointAtTestDatabase,
  testDatabaseUrl,
} from "./identity-test-db";
import { conformsToContract } from "./identity-contract";

pointAtTestDatabase();
// Generated per run, never stored.
const password = `marketing-${randomUUID()}`;
const promotionPermissions = ["promotions:read", "promotions:write"] as const;

describe.skipIf(!testDatabaseUrl)(
  "marketing_staff promotion permissions against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { seedIdentity } = await import("../server/services/identity-seed");
    const { handleCheckRequest } =
      await import("../server/actions/identity-api");
    const { staffEmail, testCustomer } = await import("../utils/test-accounts");
    const { db } = await import("@/server/db");

    const cookies = new Map<string, string>();
    const sessionOf = async (email: string) => {
      const cached = cookies.get(email);
      if (cached) return cached;
      const response = await auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      );
      expect(response.status).toBe(200);
      const cookie = cookieFrom(response);
      cookies.set(email, cookie);
      return cookie;
    };
    // Every response is checked against api/openapi.yaml.
    const check = async (permission: string, email?: string) => {
      const cookie = email ? await sessionOf(email) : undefined;
      const response = await handleCheckRequest(
        apiRequest(
          `/api/v1/identity/check?permission=${encodeURIComponent(permission)}`,
          { headers: cookie ? { cookie } : {} },
        ),
      );
      await conformsToContract("/api/v1/identity/check", "get", response);
      return response;
    };

    beforeAll(async () => {
      await seedIdentity({ ...process.env, IDENTITY_TEST_PASSWORD: password });
    });

    it.each(promotionPermissions)(
      "answers 200 for staff-marketing@test.local on %s",
      async (permission) => {
        const response = await check(permission, staffEmail("marketing"));
        expect(response.status).toBe(200);
        expect((await response.json()).data.permission).toBe(permission);
      },
    );

    it.each(promotionPermissions)(
      "answers 403 for customer@test.local on %s",
      async (permission) => {
        const response = await check(permission, testCustomer.email);
        expect(response.status).toBe(403);
        expect((await response.json()).error.code).toBe("FORBIDDEN");
      },
    );

    it.each(promotionPermissions)(
      "answers 403 for another module's staff user on %s",
      async (permission) => {
        for (const other of ["crm", "storefront"] as const) {
          const response = await check(permission, staffEmail(other));
          expect(response.status).toBe(403);
          expect((await response.json()).error.code).toBe("FORBIDDEN");
        }
      },
    );

    it.each(promotionPermissions)(
      "answers 401 without a session on %s",
      async (permission) => {
        const response = await check(permission);
        expect(response.status).toBe(401);
        expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
      },
    );

    // Marketing's own role, granted like an operator would at /admin/users.
    // Runs last: it grants marketing_manager to a staff user no other test here
    // uses, and removes the grant again.
    it("answers 200 on both permissions for a user holding only marketing_manager", async () => {
      const email = staffEmail("search-recommendations");
      for (const permission of promotionPermissions)
        expect((await check(permission, email)).status).toBe(403);
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      await db.userRole.create({
        data: { userId: user.id, roleId: "marketing_manager" },
      });
      try {
        for (const permission of promotionPermissions)
          expect((await check(permission, email)).status).toBe(200);
      } finally {
        await db.userRole.deleteMany({
          where: { userId: user.id, roleId: "marketing_manager" },
        });
      }
    });
  },
);
