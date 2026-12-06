import "server-only";
import {
  getOrCreateCustomer,
  readShopActor,
  type CustomerLink,
} from "@/features/admin-identity/server";
import type { PlaceOrderInput } from "../../schemas/order.schema";
import {
  createPersistedCustomerOrder,
  type PersistedOrderResult,
  type UnpersistedOrderResult,
} from "../repositories/order-repository";

export type PlaceOrderServiceResult =
  | { kind: "ok"; order: PersistedOrderResult | UnpersistedOrderResult }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export interface OrderServiceDeps {
  readActor: typeof readShopActor;
  provisionCustomer: (userId: string) => Promise<CustomerLink>;
  createOrder: (
    customerId: string,
    input: PlaceOrderInput,
  ) => Promise<PersistedOrderResult | UnpersistedOrderResult>;
}

const defaultDeps: OrderServiceDeps = {
  readActor: readShopActor,
  provisionCustomer: getOrCreateCustomer,
  createOrder: createPersistedCustomerOrder,
};

export function createOrderService(deps: OrderServiceDeps = defaultDeps) {
  async function placeCustomerOrder(
    headers: Headers,
    input: PlaceOrderInput,
  ): Promise<PlaceOrderServiceResult> {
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
      const order = await deps.createOrder(customerId, input);
      return { kind: "ok", order };
    } catch {
      return { kind: "unavailable" };
    }
  }

  return {
    placeCustomerOrder,
  };
}

export const { placeCustomerOrder } = createOrderService();
