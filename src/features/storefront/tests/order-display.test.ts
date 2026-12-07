import { describe, expect, it } from "vitest";
import type { CustomerPaymentState } from "../types/customer-order";
import {
  countOrdersByFilter,
  displayVariantLabel,
  formatCountry,
  formatDeliveryWindow,
  formatItemCount,
  formatMinor,
  formatOrderDate,
  formatOrderDateTime,
  formatPaymentMethod,
  invoiceAvailabilityDisplay,
  orderStatusDisplay,
  paymentStatusDisplay,
  selectPrimaryPayment,
  statusesForFilter,
  sumMinor,
  summarizeDiscounts,
} from "../utils/order-display";

const payment = (
  status: CustomerPaymentState["status"],
  refundedMinor = 0,
): CustomerPaymentState => ({ status, amountMinor: 4899, refundedMinor });

describe("order display helpers", () => {
  it("formats integer minor units in the order currency", () => {
    expect(formatMinor(2999, "EUR")).toBe("€29.99");
    expect(formatMinor(0, "EUR")).toBe("€0.00");
    expect(formatMinor(123456, "EUR")).toBe("€1,234.56");
  });

  it("falls back to a plain amount for an unknown currency code", () => {
    expect(formatMinor(500, "??")).toBe("5.00 ??");
  });

  it("formats timestamps in the shop time zone", () => {
    // 23:30 UTC on 1 Dec is already 2 Dec in Berlin (UTC+1 in winter).
    expect(formatOrderDate("2026-12-01T23:30:00.000Z")).toBe("2 Dec 2026");
    expect(formatOrderDateTime("2026-12-01T17:05:00.000Z")).toBe(
      "1 Dec 2026, 18:05",
    );
  });

  it("labels every order status in words", () => {
    expect(orderStatusDisplay("PLACED")).toEqual({
      label: "Placed",
      tone: "info",
    });
    expect(orderStatusDisplay("COMPLETED").label).toBe("Completed");
    expect(orderStatusDisplay("CANCELLED").label).toBe("Cancelled");
  });

  it("pluralizes counts and delivery windows", () => {
    expect(formatItemCount(1)).toBe("1 item");
    expect(formatItemCount(3)).toBe("3 items");
    expect(formatDeliveryWindow(3, 5)).toBe("3–5 business days");
    expect(formatDeliveryWindow(1, 1)).toBe("1 business day");
  });

  it("keeps a masked card number together without changing the text", () => {
    expect(formatPaymentMethod("Visa ending in •••• 4242")).toBe(
      "Visa ending in •••• 4242",
    );
    expect(formatPaymentMethod("PayPal")).toBe("PayPal");
  });

  it("hides placeholder variant labels", () => {
    expect(displayVariantLabel("Matte black")).toBe("Matte black");
    expect(displayVariantLabel("Default")).toBeNull();
    expect(displayVariantLabel(" default ")).toBeNull();
    expect(displayVariantLabel("")).toBeNull();
  });

  it("sums stored minor amounts", () => {
    expect(sumMinor([])).toBe(0);
    expect(sumMinor([{ amountMinor: 500 }, { amountMinor: 400 }])).toBe(900);
  });

  it("names countries from their ISO code", () => {
    expect(formatCountry("DE")).toBe("Germany");
    expect(formatCountry("de")).toBe("Germany");
  });
});

describe("payment status", () => {
  it("shows Paid only for a confirmed payment", () => {
    expect(paymentStatusDisplay(payment("CONFIRMED"))).toEqual({
      label: "Paid",
      tone: "success",
    });
    for (const status of ["PENDING", "FAILED", "CANCELLED"] as const) {
      expect(paymentStatusDisplay(payment(status)).label).not.toBe("Paid");
      expect(paymentStatusDisplay(payment(status)).tone).not.toBe("success");
    }
    expect(paymentStatusDisplay(payment("PENDING")).label).toBe(
      "Payment pending",
    );
    expect(paymentStatusDisplay(payment("FAILED")).label).toBe(
      "Payment failed",
    );
    expect(paymentStatusDisplay(null).label).toBe("No payment recorded");
  });

  it("reflects partial and full refunds of a confirmed payment", () => {
    expect(paymentStatusDisplay(payment("CONFIRMED", 1000)).label).toBe(
      "Partially refunded",
    );
    expect(paymentStatusDisplay(payment("CONFIRMED", 4899)).label).toBe(
      "Refunded",
    );
  });

  it("never turns an unconfirmed payment into a success through refunds", () => {
    expect(paymentStatusDisplay(payment("PENDING", 4899)).label).toBe(
      "Payment pending",
    );
  });

  it("prefers the newest confirmed payment over a later failed attempt", () => {
    const failedRetry = payment("FAILED");
    const confirmed = payment("CONFIRMED");
    expect(selectPrimaryPayment([failedRetry, confirmed])).toBe(confirmed);
    expect(selectPrimaryPayment([failedRetry])).toBe(failedRetry);
    expect(selectPrimaryPayment([])).toBeNull();
  });
});

describe("discount summary", () => {
  const applied = { label: "Winter 10", appliedMinor: 500, reversedAt: null };

  it("lists recorded discounts that add up to the stored total", () => {
    expect(summarizeDiscounts([applied], 500)).toEqual({
      breakdown: [applied],
      breakdownMatchesTotal: true,
      hasReversed: false,
    });
  });

  it("keeps reversed discounts in the breakdown and flags them", () => {
    const reversed = { ...applied, reversedAt: "2026-12-02T10:00:00.000Z" };
    expect(summarizeDiscounts([reversed], 500)).toEqual({
      breakdown: [reversed],
      breakdownMatchesTotal: true,
      hasReversed: true,
    });
  });

  it("hides a breakdown that disagrees with the stored total", () => {
    expect(summarizeDiscounts([applied], 800).breakdownMatchesTotal).toBe(
      false,
    );
    expect(summarizeDiscounts([], 500).breakdownMatchesTotal).toBe(false);
  });
});

describe("order filters", () => {
  it("maps each filter to persisted order statuses", () => {
    expect(statusesForFilter("all")).toBeNull();
    expect(statusesForFilter("in_progress")).toEqual(["PLACED"]);
    expect(statusesForFilter("completed")).toEqual(["COMPLETED"]);
    expect(statusesForFilter("cancelled")).toEqual(["CANCELLED"]);
  });

  it("counts orders per filter", () => {
    expect(countOrdersByFilter({ PLACED: 2, CANCELLED: 1 })).toEqual({
      all: 3,
      in_progress: 2,
      completed: 0,
      cancelled: 1,
    });
    expect(countOrdersByFilter({}).all).toBe(0);
  });
});

describe("invoice availability", () => {
  const issued = {
    kind: "issued" as const,
    invoiceNumber: "INV-123456",
    issuedAt: "2026-12-02T09:00:00.000Z",
    pdfAvailable: false,
  };

  it("names an issued invoice and says when no PDF can be downloaded", () => {
    expect(invoiceAvailabilityDisplay(issued, payment("CONFIRMED"))).toEqual({
      title: "Invoice INV-123456",
      message:
        "Your invoice has been issued. A PDF copy can't be downloaded here yet.",
    });
  });

  it("explains a missing invoice from the stored payment state", () => {
    const none = { kind: "not_issued" as const };
    expect(invoiceAvailabilityDisplay(none, payment("PENDING")).title).toBe(
      "Invoice not available yet",
    );
    expect(invoiceAvailabilityDisplay(none, payment("CONFIRMED")).title).toBe(
      "Invoice not available yet",
    );
    expect(invoiceAvailabilityDisplay(none, payment("FAILED")).title).toBe(
      "No invoice",
    );
    expect(invoiceAvailabilityDisplay(none, null).title).toBe("No invoice");
  });

  it("never invents an invoice when Accounting cannot be reached", () => {
    const result = invoiceAvailabilityDisplay(
      { kind: "unavailable" },
      payment("CONFIRMED"),
    );
    expect(result.title).toBe("Invoice");
    expect(result.message).toMatch(/couldn't check/);
  });
});
