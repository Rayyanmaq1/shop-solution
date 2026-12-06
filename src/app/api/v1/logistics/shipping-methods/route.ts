import { NextResponse } from "next/server";
import { shippingMethodList } from "@/features/logistics/server";
export const runtime = "nodejs";

// Public: the delivery options at checkout need no staff session or token (contract 1.2.0,
// listShippingMethods). Same body as the Python API's GET /shipping/methods.
export function GET(request: Request) {
  if (new URL(request.url).search)
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "listShippingMethods takes no query parameters",
        },
      },
      { status: 422 },
    );
  return NextResponse.json(shippingMethodList(), {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
