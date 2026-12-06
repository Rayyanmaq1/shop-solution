import "server-only";
import {
  getOrCreateCustomer,
  readShopActor,
  type CustomerLink,
} from "@/features/admin-identity/server";
import type { SyncCartInput } from "../../schemas/cart.schema";
import {
  findOrCreateActiveCart,
  replaceCartItems,
  type StoredCart,
} from "../repositories/cart-repository";

export type CartServiceResult =
  | { kind: "ok"; cart: StoredCart }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export interface CartServiceDeps {
  readActor: typeof readShopActor;
  provisionCustomer: (userId: string) => Promise<CustomerLink>;
  findOrCreateCart: (
    customerId: string,
    currency?: string,
  ) => Promise<StoredCart>;
  replaceItems: (
    cartId: string,
    items: Array<{ offerItemId: string; quantity: number }>,
  ) => Promise<StoredCart>;
}

const defaultDeps: CartServiceDeps = {
  readActor: readShopActor,
  provisionCustomer: getOrCreateCustomer,
  findOrCreateCart: findOrCreateActiveCart,
  replaceItems: replaceCartItems,
};

function aggregateOfferItems(
  items: SyncCartInput["items"],
): Array<{ offerItemId: string; quantity: number }> {
  const byOfferItem = new Map<string, number>();
  for (const item of items) {
    if (!item.offerItemId) continue;
    const prev = byOfferItem.get(item.offerItemId) ?? 0;
    byOfferItem.set(item.offerItemId, Math.min(99, prev + item.quantity));
  }
  return Array.from(byOfferItem.entries()).map(([offerItemId, quantity]) => ({
    offerItemId,
    quantity,
  }));
}

export function createCartService(deps: CartServiceDeps = defaultDeps) {
  async function resolveCustomerCart(
    headers: Headers,
  ): Promise<CartServiceResult> {
    const actorResult = await deps.readActor(headers);
    if (actorResult.kind === "anonymous") {
      return { kind: "unauthenticated" };
    }
    if (actorResult.kind === "unavailable") {
      return { kind: "unavailable" };
    }

    try {
      const { customerId } = await deps.provisionCustomer(
        actorResult.actor.userId,
      );
      const cart = await deps.findOrCreateCart(customerId, "EUR");
      return { kind: "ok", cart };
    } catch {
      return { kind: "unavailable" };
    }
  }

  async function syncCustomerCart(
    headers: Headers,
    input: SyncCartInput,
  ): Promise<CartServiceResult> {
    const resolved = await resolveCustomerCart(headers);
    if (resolved.kind !== "ok") {
      return resolved;
    }

    try {
      const aggregated = aggregateOfferItems(input.items);
      const updated = await deps.replaceItems(resolved.cart.id, aggregated);
      return { kind: "ok", cart: updated };
    } catch {
      return { kind: "unavailable" };
    }
  }

  return {
    loadCustomerCart: resolveCustomerCart,
    syncCustomerCart,
  };
}

const defaultService = createCartService();

export const loadCustomerCart = defaultService.loadCustomerCart;
export const syncCustomerCart = defaultService.syncCustomerCart;
