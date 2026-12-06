import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestShipment,
  shipmentBody,
} from "../server/repositories/logistics-client";
import type { ShipmentRequestData } from "../server/repositories/payment-repository";

const order: ShipmentRequestData = {
  orderId: "O-200002",
  customerId: "cus-1",
  shippingMethodId: "EXPRESS",
  paymentReference: "PAY-200002-a1",
  address: {
    recipientName: "Lea Hoffmann",
    street: "Hauptstr. 5",
    postalCode: "94469",
    city: "Deggendorf",
    country: "DE",
  },
  hasShipment: false,
};
const env = {
  LOGISTICS_API_URL: "http://logistics.test/",
  LOGISTICS_ACCOUNTING_TOKEN: "partner-token-for-tests",
};
const fetchMock = vi.fn();
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("the shipment request to Logistics (agreed in session 7)", () => {
  it("sends Logistics' createShipment body with the partner token", async () => {
    fetchMock.mockResolvedValue(answer(201, { shipmentId: "S-1001" }));
    expect(await requestShipment(order, env)).toEqual({
      kind: "created",
      shipmentId: "S-1001",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://logistics.test/shipments");
    expect(init.headers.Authorization).toBe("Bearer partner-token-for-tests");
    expect(JSON.parse(init.body)).toEqual({
      orderId: "O-200002",
      customerId: "cus-1",
      paymentStatus: "PAID",
      shippingAddress: order.address,
      shippingMethod: "EXPRESS",
      paymentReference: "PAY-200002-a1",
    });
  });

  it("maps unknown shipping methods to STANDARD", () => {
    expect(
      shipmentBody({ ...order, shippingMethodId: "acc-test-free" })
        .shippingMethod,
    ).toBe("STANDARD");
  });

  it.each([
    [
      409,
      { error: { code: "ORDER_ALREADY_HAS_SHIPMENT" } },
      { kind: "exists" },
    ],
    [
      422,
      { error: { message: "postalCode is invalid" } },
      { kind: "rejected", message: "postalCode is invalid" },
    ],
    [
      403,
      {},
      {
        kind: "unavailable",
        message: expect.stringContaining("LOGISTICS_ACCOUNTING_TOKEN"),
      },
    ],
    [500, { detail: "boom" }, { kind: "unavailable", message: "boom" }],
  ])("maps Logistics' %i", async (status, body, expected) => {
    fetchMock.mockResolvedValue(answer(status, body));
    expect(await requestShipment(order, env)).toEqual(expected);
  });

  it("reports an unreachable Logistics without throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await requestShipment(order, env)).toMatchObject({
      kind: "unavailable",
    });
  });

  it("asks nothing when the shipment exists or there is no delivery address", async () => {
    expect(await requestShipment({ ...order, hasShipment: true }, env)).toEqual(
      { kind: "exists" },
    );
    expect(await requestShipment({ ...order, address: null }, env)).toEqual({
      kind: "no_address",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
