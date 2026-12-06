import { describe, expect, it } from "vitest";
import {
  computeInvoice,
  divideHalfUp,
  includedVatMinor,
  invoiceNumberFor,
  type OrderForInvoice,
  type OrderLineForInvoice,
} from "../utils/invoice-calculation";

// Expected cents from .claude/skills/accounting-tests/scripts/expected.py
// (`share <gross> 19 119` / `share <gross> 7 107`), never from float rounding:
//   5990 -> 956, 500 -> 80, 5391 -> 861, 499 -> 80, 1001 -> 160, 1004 -> 160, 1999 (7 %) -> 131.

function line(
  overrides: Partial<OrderLineForInvoice> = {},
): OrderLineForInvoice {
  return {
    orderLineId: "line-m1",
    productName: "Wireless mouse M1",
    variantLabel: "",
    quantity: 1,
    unitPriceMinor: 5_990,
    taxRateBasisPoints: 1_900,
    discountMinor: 0,
    ...overrides,
  };
}

function order(overrides: Partial<OrderForInvoice> = {}): OrderForInvoice {
  return {
    orderId: "O-200001",
    currency: "EUR",
    lines: [line()],
    shippingMinor: 0,
    shippingLabel: "Standard",
    shippingDiscountMinor: 0,
    discountTotalMinor: 0,
    grandTotalMinor: 5_990,
    ...overrides,
  };
}

function ok(input: OrderForInvoice) {
  const result = computeInvoice(input);
  if (!result.ok) throw new Error(result.problem.message);
  return result.invoice;
}

describe("VAT rounding", () => {
  it("extracts VAT from gross amounts, rounded half up", () => {
    expect(includedVatMinor(5_990, 1_900)).toBe(956);
    expect(includedVatMinor(1_001, 1_900)).toBe(160); // 159.8 -> 160
    expect(includedVatMinor(1_004, 1_900)).toBe(160); // 160.3 -> 160
    expect(includedVatMinor(1_999, 700)).toBe(131);
    expect(includedVatMinor(0, 1_900)).toBe(0);
  });

  it("rounds an exact half up, never to even", () => {
    expect(divideHalfUp(1, 2)).toBe(1); // 0.5 -> 1
    expect(divideHalfUp(5, 2)).toBe(3); // 2.5 -> 3
    expect(divideHalfUp(7, 4)).toBe(2); // 1.75 -> 2
  });
});

describe("invoice numbers", () => {
  it.each([
    ["O-123456", "INV-123456"],
    ["ORD-1042", "INV-1042"],
    ["cm4x0k2a90000abcd1234efgh", "INV-cm4x0k2a90000abcd1234efgh"],
  ])("%s -> %s", (orderId, number) => {
    expect(invoiceNumberFor(orderId)).toBe(number);
  });
});

describe("story steps", () => {
  it("f: mouse plus a pack of 4 batteries at the pack price", () => {
    const invoice = ok(
      order({
        lines: [
          line(),
          line({
            orderLineId: "line-bat",
            productName: "AA battery",
            variantLabel: "Pack of 4",
            unitPriceMinor: 500,
          }),
        ],
        grandTotalMinor: 6_490,
      }),
    );
    expect(invoice).toMatchObject({
      number: "INV-200001",
      taxMinor: 956 + 80,
      grossMinor: 6_490,
      netMinor: 6_490 - 1_036,
    });
    expect(
      invoice.lines.map((l) => [l.description, l.taxMinor, l.grossMinor]),
    ).toEqual([
      ["Wireless mouse M1", 956, 5_990],
      ["AA battery (Pack of 4)", 80, 500],
    ]);
  });

  it("k: VAT on the line after Marketing's stored discount", () => {
    const invoice = ok(
      order({
        orderId: "O-200002",
        lines: [line({ discountMinor: 599 })],
        discountTotalMinor: 599,
        grandTotalMinor: 5_391,
      }),
    );
    expect(invoice.lines[0]).toMatchObject({
      grossMinor: 5_391,
      taxMinor: 861,
      netMinor: 4_530,
      orderLineId: "line-m1",
    });
  });

  it("adds shipping as its own 19 % line, so the invoice equals what was paid", () => {
    const invoice = ok(
      order({
        shippingMinor: 499,
        shippingLabel: "Standard",
        grandTotalMinor: 6_489,
      }),
    );
    expect(invoice.lines[1]).toEqual({
      lineNumber: 2,
      orderLineId: null,
      description: "Shipping (Standard)",
      quantity: 1,
      taxRateBasisPoints: 1_900,
      netMinor: 419,
      taxMinor: 80,
      grossMinor: 499,
    });
    expect(invoice.taxMinor).toBe(956 + 80);
  });

  it("adds no shipping line when a free-shipping discount covers it", () => {
    const invoice = ok(
      order({
        shippingMinor: 499,
        shippingDiscountMinor: 499,
        discountTotalMinor: 499,
        grandTotalMinor: 5_990,
      }),
    );
    expect(invoice.lines).toHaveLength(1);
  });

  it("uses each line's own rate (7 % book)", () => {
    const invoice = ok(
      order({
        lines: [
          line({
            productName: "Cookbook",
            unitPriceMinor: 1_999,
            taxRateBasisPoints: 700,
          }),
        ],
        grandTotalMinor: 1_999,
      }),
    );
    expect(invoice.lines[0].taxMinor).toBe(131);
  });
});

describe("orders that cannot be invoiced", () => {
  it("refuses a discount that is not allocated to lines", () => {
    const result = computeInvoice(
      order({ discountTotalMinor: 599, grandTotalMinor: 5_391 }),
    );
    expect(result).toMatchObject({
      ok: false,
      problem: { code: "DISCOUNT_NOT_ALLOCATED" },
    });
  });

  it("refuses when the lines do not add up to the grand total", () => {
    const result = computeInvoice(order({ grandTotalMinor: 5_989 }));
    expect(result).toMatchObject({
      ok: false,
      problem: { code: "TOTAL_MISMATCH" },
    });
  });

  it.each([
    ["no lines", order({ lines: [] })],
    ["a float price", order({ lines: [line({ unitPriceMinor: 59.9 })] })],
    ["quantity 0", order({ lines: [line({ quantity: 0 })] })],
    ["a negative discount", order({ lines: [line({ discountMinor: -1 })] })],
    [
      "a discount above the line",
      order({ lines: [line({ discountMinor: 5_991 })] }),
    ],
    [
      "a shipping discount above shipping",
      order({ shippingMinor: 100, shippingDiscountMinor: 200 }),
    ],
  ])("refuses %s", (_name, input) => {
    expect(computeInvoice(input)).toMatchObject({
      ok: false,
      problem: { code: "INVALID_ORDER" },
    });
  });
});
