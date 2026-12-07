import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolveShopCustomer: vi.fn(),
  findMany: vi.fn(),
  groupBy: vi.fn(),
  getOrderThumbnails: vi.fn(),
}));

vi.mock("@/features/admin-identity/server", () => ({
  resolveShopCustomer: mocks.resolveShopCustomer,
}));
vi.mock("@/server/db", () => ({
  db: { order: { findMany: mocks.findMany, groupBy: mocks.groupBy } },
}));
vi.mock("../server/actions/get-order-thumbnails", () => ({
  getOrderThumbnails: mocks.getOrderThumbnails,
}));

import { listMyOrders } from "../server/actions/list-my-orders";
import { CUSTOMER_ORDER_LIST_LIMIT } from "../schemas/customer-order.schema";

const ACTOR = { userId: "user-1", emailVerified: true };

const ROW = {
  id: "O-123456",
  status: "PLACED",
  currency: "EUR",
  grandTotalMinor: 3899,
  placedAt: new Date("2026-12-01T17:00:00.000Z"),
  lines: [
    {
      productName: "Desk lamp",
      quantity: 2,
      offerItemId: "item-lamp",
      offerItem: { offerId: "offer-lamp" },
    },
    {
      productName: "Notebook",
      quantity: 1,
      offerItemId: "item-book",
      offerItem: { offerId: "offer-book" },
    },
  ],
  payments: [
    { status: "FAILED", amountMinor: 3899, refunds: [] },
    {
      status: "CONFIRMED",
      amountMinor: 3899,
      refunds: [{ amountMinor: 500 }, { amountMinor: 400 }],
    },
  ],
};

function signedIn(customerId: string | null = "cust-1") {
  mocks.resolveShopCustomer.mockResolvedValue({
    kind: "authenticated",
    actor: ACTOR,
    customerId,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  signedIn();
  mocks.findMany.mockResolvedValue([ROW]);
  mocks.groupBy.mockResolvedValue([
    { status: "PLACED", _count: { _all: 1 } },
    { status: "COMPLETED", _count: { _all: 2 } },
  ]);
  mocks.getOrderThumbnails.mockResolvedValue(
    new Map([["item-lamp", "/img/lamp.jpg"]]),
  );
});

describe("listMyOrders", () => {
  it("rejects anonymous callers without reading orders", async () => {
    mocks.resolveShopCustomer.mockResolvedValue({ kind: "anonymous" });

    expect(await listMyOrders(new Headers())).toEqual({
      kind: "unauthenticated",
    });
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.groupBy).not.toHaveBeenCalled();
  });

  it("reports the identity service being unavailable", async () => {
    mocks.resolveShopCustomer.mockResolvedValue({ kind: "unavailable" });

    expect(await listMyOrders(new Headers())).toEqual({ kind: "unavailable" });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("reads and counts only the session customer's orders", async () => {
    const result = await listMyOrders(new Headers());

    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { customerId: "cust-1" },
        orderBy: [{ placedAt: "desc" }, { id: "desc" }],
        take: CUSTOMER_ORDER_LIST_LIMIT,
      }),
    );
    expect(mocks.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { customerId: "cust-1" } }),
    );
    expect(mocks.getOrderThumbnails).toHaveBeenCalledWith([
      { offerId: "offer-lamp", offerItemId: "item-lamp" },
      { offerId: "offer-book", offerItemId: "item-book" },
    ]);
    expect(result).toEqual({
      kind: "ok",
      orders: [
        {
          id: "O-123456",
          status: "PLACED",
          // The newest confirmed payment wins over the failed attempt.
          payment: {
            status: "CONFIRMED",
            amountMinor: 3899,
            refundedMinor: 900,
          },
          currency: "EUR",
          grandTotalMinor: 3899,
          itemCount: 3,
          previewLines: [
            {
              productName: "Desk lamp",
              quantity: 2,
              thumbnailUrl: "/img/lamp.jpg",
            },
            { productName: "Notebook", quantity: 1, thumbnailUrl: null },
          ],
          moreLineCount: 0,
          placedAt: "2026-12-01T17:00:00.000Z",
        },
      ],
      limit: CUSTOMER_ORDER_LIST_LIMIT,
      filter: "all",
      counts: { all: 3, in_progress: 1, completed: 2, cancelled: 0 },
    });
  });

  it.each([
    ["in_progress", ["PLACED"]],
    ["completed", ["COMPLETED"]],
    ["cancelled", ["CANCELLED"]],
  ] as const)(
    "narrows the customer's own orders for the %s filter",
    async (filter, statuses) => {
      const result = await listMyOrders(new Headers(), filter);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { customerId: "cust-1", status: { in: statuses } },
        }),
      );
      // Counts always cover all of this customer's orders.
      expect(mocks.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ where: { customerId: "cust-1" } }),
      );
      expect(result).toMatchObject({ kind: "ok", filter });
    },
  );

  it.each([undefined, "", "PLACED", "shipped", ["completed", "all"], 7])(
    "treats filter %j as all orders",
    async (filter) => {
      const result = await listMyOrders(new Headers(), filter);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { customerId: "cust-1" } }),
      );
      expect(result).toMatchObject({ kind: "ok", filter: "all" });
    },
  );

  it("only asks for thumbnails of the first three lines", async () => {
    const line = (n: number) => ({
      productName: `Product ${n}`,
      quantity: 1,
      offerItemId: `item-${n}`,
      offerItem: { offerId: `offer-${n}` },
    });
    mocks.findMany.mockResolvedValue([
      { ...ROW, lines: [1, 2, 3, 4, 5].map(line) },
    ]);

    const result = await listMyOrders(new Headers());

    expect(mocks.getOrderThumbnails.mock.calls[0][0]).toHaveLength(3);
    expect(result).toMatchObject({
      orders: [{ itemCount: 5, moreLineCount: 2 }],
    });
  });

  it("returns an empty history for a user without a customer record", async () => {
    signedIn(null);

    expect(await listMyOrders(new Headers(), "completed")).toEqual({
      kind: "ok",
      orders: [],
      limit: CUSTOMER_ORDER_LIST_LIMIT,
      filter: "completed",
      counts: { all: 0, in_progress: 0, completed: 0, cancelled: 0 },
    });
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.groupBy).not.toHaveBeenCalled();
  });

  it("maps a database failure to unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.groupBy.mockRejectedValue(new Error("connection lost"));

    expect(await listMyOrders(new Headers())).toEqual({ kind: "unavailable" });
  });
});
