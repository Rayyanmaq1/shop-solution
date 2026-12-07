import { describe, expect, it, vi } from "vitest";
import { getOrderDelivery } from "../server/actions/get-order-delivery";

const SHIPMENT = {
  shipmentId: "S-2001",
  orderId: "O-123456",
  customerId: "cust-1",
  carrierCode: "DHL",
  trackingNumber: "DHL-1",
  shippingMethod: "STANDARD",
  status: "IN_TRANSIT",
  updatedAt: "2026-12-03T12:00:00.000Z",
  failedAttempts: 0,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function fakeLogistics(
  answers: Record<string, () => Response | Promise<Response>>,
) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const key = `${url.pathname}${url.search}`;
    const answer = answers[key];
    if (!answer) throw new Error(`unexpected ${key}`);
    return answer();
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const ENV = { LOGISTICS_API_URL: "http://logistics.test/" };

describe("getOrderDelivery", () => {
  it("returns the shipment and its history", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () =>
        json(200, { data: [SHIPMENT], pagination: {} }),
      "/shipments/S-2001/events": () =>
        json(200, {
          data: [
            {
              shipmentId: "S-2001",
              orderId: "O-123456",
              carrierCode: "DHL",
              trackingNumber: "DHL-1",
              previousStatus: "CREATED",
              status: "IN_TRANSIT",
              updatedAt: "2026-12-03T12:00:00.000Z",
            },
          ],
        }),
    });
    expect(await getOrderDelivery("O-123456", ENV, fetchImpl)).toEqual({
      state: "shipped",
      shipment: {
        shipmentId: "S-2001",
        carrierCode: "DHL",
        trackingNumber: "DHL-1",
        status: "IN_TRANSIT",
        updatedAt: "2026-12-03T12:00:00.000Z",
      },
      events: [
        {
          previousStatus: "CREATED",
          status: "IN_TRANSIT",
          updatedAt: "2026-12-03T12:00:00.000Z",
        },
      ],
    });
  });

  it("is preparing while Logistics has no shipment for the order", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () => json(200, { data: [] }),
    });
    expect(await getOrderDelivery("O-123456", ENV, fetchImpl)).toEqual({
      state: "preparing",
    });
  });

  it("ignores shipments of another order", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () =>
        json(200, { data: [{ ...SHIPMENT, orderId: "O-999999" }] }),
    });
    expect(await getOrderDelivery("O-123456", ENV, fetchImpl)).toEqual({
      state: "preparing",
    });
  });

  it("keeps the shipment when only the history fails", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () => json(200, { data: [SHIPMENT] }),
      "/shipments/S-2001/events": () => json(404, { error: {} }),
    });
    expect(await getOrderDelivery("O-123456", ENV, fetchImpl)).toMatchObject({
      state: "shipped",
      events: null,
    });
  });

  it.each([
    ["an error status", () => json(503, { error: {} })],
    ["a malformed answer", () => json(200, { data: [{ shipmentId: 1 }] })],
    [
      "no connection",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("is unavailable on %s", async (_name, answer) => {
    const fetchImpl = fakeLogistics({ "/shipments?orderId=O-123456": answer });
    expect(await getOrderDelivery("O-123456", ENV, fetchImpl)).toEqual({
      state: "unavailable",
    });
  });

  it("sends the Storefront partner token when it is set", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () => json(200, { data: [] }),
    });
    await getOrderDelivery(
      "O-123456",
      { ...ENV, LOGISTICS_STOREFRONT_TOKEN: "sf-token" },
      fetchImpl,
    );
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer sf-token",
    );
  });

  it("sends no Authorization header without a token", async () => {
    const fetchImpl = fakeLogistics({
      "/shipments?orderId=O-123456": () => json(200, { data: [] }),
    });
    await getOrderDelivery("O-123456", ENV, fetchImpl);
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(init.headers).not.toHaveProperty("Authorization");
  });
});
