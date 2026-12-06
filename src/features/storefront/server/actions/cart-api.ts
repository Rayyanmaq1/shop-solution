import "server-only";
import { NextResponse } from "next/server";
import { syncCartSchema } from "../../schemas/cart.schema";
import {
  loadCustomerCart,
  syncCustomerCart,
  type CartServiceResult,
} from "../services/cart-service";

function mapServiceError(
  result: Exclude<CartServiceResult, { kind: "ok" }>,
): NextResponse {
  if (result.kind === "unauthenticated") {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Sign in to access your saved cart.",
        },
      },
      { status: 401 },
    );
  }
  return NextResponse.json(
    {
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Cart storage is temporarily unavailable.",
      },
    },
    { status: 503 },
  );
}

export async function getCartHandler(request: Request): Promise<NextResponse> {
  const result = await loadCustomerCart(request.headers);
  if (result.kind !== "ok") {
    return mapServiceError(result);
  }
  return NextResponse.json({ data: result.cart }, { status: 200 });
}

export async function syncCartHandler(request: Request): Promise<NextResponse> {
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
      { status: 400 },
    );
  }

  const parsed = syncCartSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Invalid cart items payload.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const result = await syncCustomerCart(request.headers, parsed.data);
  if (result.kind !== "ok") {
    return mapServiceError(result);
  }
  return NextResponse.json({ data: result.cart }, { status: 200 });
}
