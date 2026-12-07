import { describe, expect, it, vi } from "vitest";
import {
  createCartService,
  type CartServiceDeps,
} from "../server/services/cart-service";
import type { StoredCart } from "../server/repositories/cart-repository";

function makeDeps(overrides: Partial<CartServiceDeps> = {}): CartServiceDeps {
  const emptyCart: StoredCart = {
    id: "cart-1",
    customerId: "cust-1",
    currency: "EUR",
    items: [],
  };

  return {
    readActor: vi.fn(async () => ({
      kind: "authenticated" as const,
      actor: { userId: "user-1", emailVerified: true },
    })),
    provisionCustomer: vi.fn(async (userId: string) => ({
      customerId: "cust-1",
      userId,
    })),
    findOrCreateCart: vi.fn(async () => emptyCart),
    replaceItems: vi.fn(
      async (
        cartId: string,
        items: Array<{ offerItemId: string; quantity: number }>,
      ) => ({
        id: cartId,
        customerId: "cust-1",
        currency: "EUR",
        items: items.map((item) => ({
          offerItemId: item.offerItemId,
          productId: "prod-1",
          quantity: item.quantity,
          display: {
            productName: "Stoneware mug",
            sellerName: "Anna's Ceramics",
            categorySlug: "home-kitchen",
            priceMinor: 1999,
            currency: "EUR",
            variantCode: "default",
            variantLabel: "Default",
            options: {},
            imageUrl: null,
          },
        })),
      }),
    ),
    ...overrides,
  };
}

describe("storefront cart service", () => {
  it("returns unauthenticated when anonymous and never provisions a customer", async () => {
    const deps = makeDeps({
      readActor: vi.fn(async () => ({ kind: "anonymous" as const })),
    });
    const service = createCartService(deps);

    const result = await service.loadCustomerCart(new Headers());

    expect(result).toEqual({ kind: "unauthenticated" });
    expect(deps.provisionCustomer).not.toHaveBeenCalled();
  });

  it("returns unavailable when session authority is unavailable", async () => {
    const deps = makeDeps({
      readActor: vi.fn(async () => ({ kind: "unavailable" as const })),
    });
    const service = createCartService(deps);

    const result = await service.loadCustomerCart(new Headers());

    expect(result).toEqual({ kind: "unavailable" });
    expect(deps.provisionCustomer).not.toHaveBeenCalled();
  });

  it("calls getOrCreateCustomer and resolves active cart atomically on first use", async () => {
    const deps = makeDeps({
      findOrCreateCart: vi.fn(async (customerId: string, currency = "EUR") => ({
        id: "cart-new",
        customerId,
        currency,
        items: [],
      })),
    });
    const service = createCartService(deps);

    const result = await service.loadCustomerCart(new Headers());

    expect(deps.provisionCustomer).toHaveBeenCalledWith("user-1");
    expect(deps.findOrCreateCart).toHaveBeenCalledWith("cust-1", "EUR");
    expect(result).toEqual({
      kind: "ok",
      cart: {
        id: "cart-new",
        customerId: "cust-1",
        currency: "EUR",
        items: [],
      },
    });
  });

  it("aggregates offerItemId quantities and skips mock-only items without offerItemId", async () => {
    const deps = makeDeps();
    const service = createCartService(deps);

    const result = await service.syncCustomerCart(new Headers(), {
      items: [
        { productId: "prod-1", offerItemId: "oi-1", quantity: 2 },
        { productId: "prod-1", offerItemId: "oi-1", quantity: 3 },
        { productId: "mock-only", quantity: 1 },
      ],
    });

    expect(deps.provisionCustomer).toHaveBeenCalledWith("user-1");
    expect(deps.replaceItems).toHaveBeenCalledWith("cart-1", [
      { offerItemId: "oi-1", quantity: 5 },
    ]);
    expect(result.kind).toBe("ok");
  });
});
