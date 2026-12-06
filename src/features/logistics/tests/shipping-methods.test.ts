import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi } from "vitest";
import {
  SHIPPING_METHODS,
  shippingMethodCodes,
  shippingMethodList,
  shippingMethodRow,
} from "../utils/shipping-methods";
import { ensureShippingMethod } from "../server/shipping-methods";
import { GET } from "@/app/api/v1/logistics/shipping-methods/route";

const pythonRules = readFileSync(
  fileURLToPath(new URL("../api/shipment_rules.py", import.meta.url)),
  "utf8",
);

describe("shipping methods for Storefront's checkout", () => {
  it("offers Standard by DHL and Express by UPS, as the contract says", () => {
    expect(shippingMethodCodes).toEqual(["STANDARD", "EXPRESS"]);
    expect(
      SHIPPING_METHODS.map((m) => [
        m.code,
        m.carrierCode,
        m.estimatedDeliveryDays.min,
        m.estimatedDeliveryDays.max,
        m.price.amountMinor,
        m.price.currency,
      ]),
    ).toEqual([
      ["STANDARD", "DHL", 2, 4, 499, "EUR"],
      ["EXPRESS", "UPS", 1, 2, 1299, "EUR"],
    ]);
  });

  it("matches the Python API's GET /shipping/methods, so both give the same answer", () => {
    for (const method of SHIPPING_METHODS) {
      const start = pythonRules.indexOf(`"code": "${method.code}"`);
      expect(start).toBeGreaterThan(-1);
      const next = pythonRules.indexOf('"code": ', start + 1);
      const entry = pythonRules.slice(start, next === -1 ? undefined : next);
      expect(entry).toContain(`"name": "${method.name}"`);
      expect(entry).toContain(`"description": "${method.description}"`);
      expect(entry).toContain(
        `{"min": ${method.estimatedDeliveryDays.min}, "max": ${method.estimatedDeliveryDays.max}}`,
      );
      expect(entry).toContain(
        `{"amountMinor": ${method.price.amountMinor}, "currency": "${method.price.currency}"}`,
      );
    }
    expect(pythonRules).toContain(
      'CARRIER_BY_METHOD = {"STANDARD": "DHL", "EXPRESS": "UPS"}',
    );
  });

  it("returns the contract's ShippingMethodList, with no other fields", () => {
    const body = shippingMethodList();
    expect(Object.keys(body)).toEqual(["data"]);
    for (const option of body.data)
      expect(Object.keys(option).sort()).toEqual(
        [
          "carrierCode",
          "code",
          "description",
          "estimatedDeliveryDays",
          "name",
          "price",
        ].sort(),
      );
    body.data[0].price.amountMinor = 1;
    expect(SHIPPING_METHODS[0].price.amountMinor).toBe(499);
  });

  it("maps a method to its shared shipping_method row", () => {
    expect(shippingMethodRow("EXPRESS")).toEqual({
      id: "EXPRESS",
      carrierCode: "UPS",
      name: "Express delivery",
      minDeliveryDays: 1,
      maxDeliveryDays: 2,
      priceMinor: 1299,
      currency: "EUR",
      active: true,
    });
  });

  it("writes Logistics' values, also over an older row with other prices", async () => {
    const upsert = vi.fn(async (args: { create: object }) => args.create);
    const tx = { shippingMethod: { upsert } } as never;
    const row = await ensureShippingMethod(tx, "STANDARD");
    expect(upsert).toHaveBeenCalledWith({
      where: { id: "STANDARD" },
      update: {
        carrierCode: "DHL",
        name: "Standard delivery",
        minDeliveryDays: 2,
        maxDeliveryDays: 4,
        priceMinor: 499,
        currency: "EUR",
        active: true,
      },
      create: expect.objectContaining({ id: "STANDARD", priceMinor: 499 }),
    });
    expect(row).toMatchObject({ id: "STANDARD", carrierCode: "DHL" });
  });
});

describe("GET /api/v1/logistics/shipping-methods", () => {
  it("answers without a session, with both methods", async () => {
    const response = GET(
      new Request("http://shop.test/api/v1/logistics/shipping-methods"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual(shippingMethodList());
  });

  it("refuses query parameters, like the Python API", async () => {
    const response = GET(
      new Request(
        "http://shop.test/api/v1/logistics/shipping-methods?code=STANDARD",
      ),
    );
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });
});
