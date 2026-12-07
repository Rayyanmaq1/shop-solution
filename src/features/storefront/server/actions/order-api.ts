import "server-only";
import { NextResponse } from "next/server";
import { placeOrderSchema } from "../../schemas/order.schema";
import {
  placeCustomerOrder,
  type PlaceOrderServiceResult,
} from "../services/order-service";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

function mapOrderServiceError(
  result: Exclude<PlaceOrderServiceResult, { kind: "ok" }>,
): NextResponse {
  if (result.kind === "unauthenticated") {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Sign in to persist your order.",
        },
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  return NextResponse.json(
    {
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Order persistence is temporarily unavailable.",
      },
    },
    { status: 503, headers: NO_STORE_HEADERS },
  );
}

export async function placeOrderHandler(
  request: Request,
): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = placeOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Invalid order payload.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await placeCustomerOrder(request.headers, parsed.data);
  if (result.kind !== "ok") {
    return mapOrderServiceError(result);
  }

  if (!result.order.persisted && result.order.reason === "items_unavailable") {
    return NextResponse.json(
      {
        error: {
          code: "ITEMS_UNAVAILABLE",
          message:
            "Some items in your cart are no longer available or cannot be ordered. Nothing was ordered.",
          unavailableOfferItemIds: result.order.unavailableOfferItemIds,
          unavailableProductIds: result.order.unavailableProductIds,
        },
      },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  }

  const status = result.order.persisted ? 201 : 200;
  return NextResponse.json(
    { data: result.order },
    { status, headers: NO_STORE_HEADERS },
  );
}
