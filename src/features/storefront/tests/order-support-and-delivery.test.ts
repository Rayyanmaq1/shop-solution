import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/server/db", () => ({ db: { order: { findMany: mocks.findMany } } }));

import {
  deliveryMessage,
  shipmentStatusLabel,
} from "../components/order-shipment-status";
import { listCustomerOrderSummaries } from "../server/actions/list-customer-order-summaries";

const LINE = {
  offerItemId: "item-mug",
  productName: "Stoneware mug",
  variantLabel: "Blue",
  quantity: 2,
  unitPriceMinor: 2995,
  totalMinor: 5990,
};

beforeEach(() => {
  mocks.findMany.mockReset();
});

describe("listCustomerOrderSummaries (CRM)", () => {
  it("returns the customer's orders in CRM's proposed shape", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "O-123456",
        placedAt: new Date("2026-12-03T10:00:00.000Z"),
        currency: "EUR",
        grandTotalMinor: 5990,
        lines: [LINE],
      },
    ]);

    expect(await listCustomerOrderSummaries("cust-1")).toEqual([
      {
        orderId: "O-123456",
        customerId: "cust-1",
        placedAt: "2026-12-03T10:00:00.000Z",
        items: [LINE],
        total: 59.9,
        totalMinor: 5990,
        currency: "EUR",
      },
    ]);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { customerId: "cust-1" } }),
    );
  });

  it("returns nothing for a malformed customer ID without reading", async () => {
    expect(await listCustomerOrderSummaries("a b")).toEqual([]);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("throws when the database cannot be read", async () => {
    mocks.findMany.mockRejectedValue(new Error("down"));
    await expect(listCustomerOrderSummaries("cust-1")).rejects.toThrow("down");
  });
});

describe("shipment wording", () => {
  it("labels Logistics' statuses", () => {
    expect(shipmentStatusLabel("IN_TRANSIT")).toBe("In transit");
    expect(shipmentStatusLabel("DELIVERY_FAILED")).toBe(
      "Delivery attempt failed",
    );
  });

  it("explains a missing shipment", () => {
    const notRequested = { state: "not_requested" } as const;
    expect(deliveryMessage(notRequested, "PENDING")).toContain(
      "once Accounting has approved",
    );
    expect(deliveryMessage(notRequested, null)).toContain(
      "once Accounting has approved",
    );
    expect(deliveryMessage(notRequested, "FAILED")).toContain(
      "will not be shipped",
    );
    expect(deliveryMessage({ state: "preparing" }, "CONFIRMED")).toContain(
      "Preparing your shipment",
    );
    expect(deliveryMessage({ state: "unavailable" }, "CONFIRMED")).toContain(
      "unavailable",
    );
  });
});
