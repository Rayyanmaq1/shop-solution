/**
 * Mock module calls — the only place where Storefront pretends to talk to
 * other ERP modules. Each function stands for a contract that already exists
 * in docs/ui-spec.md §4; replace the body with the real call once the backend
 * is ready and keep the signature.
 *
 * Error states can be forced with the `simulate` query parameter, e.g.
 * /checkout?simulate=order-error (see src/data/README.md).
 */

import {
  mockDiscountCodes,
  DiscountReasonCode,
} from "@/features/storefront/data/discounts";
import {
  Address,
  CheckoutCartItem,
  CheckoutData,
  ConfirmedOrder,
  LogisticsShippingMethodCode,
  NormalizedLogisticsAddress,
  ShippingMethod,
} from "@/features/storefront/types/checkout";
import { roundMoney } from "@/features/storefront/utils/pricing";
import { validateCouponWithMarketingApi } from "@/features/storefront/utils/marketing-api";
import { getCountryIsoCode } from "@/features/storefront/utils/countries";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Value of `?simulate=` in the current URL, or null. */
function simulatedScenario(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("simulate");
}

// ---------------------------------------------------------------------------
// Marketing — discount validation (`ValidateRequest` → `ValidateResult`)
// ---------------------------------------------------------------------------
export interface DiscountResult {
  valid: boolean;
  reasonCode?: DiscountReasonCode;
  /** Amount in EUR to subtract from the order; 0 when not valid */
  discountTotal: number;
  currency?: string;
  campaignId?: string | null;
  appliedBy?: "code" | "promotion" | null;
  promotionId?: string | null;
  promotion?: {
    promotionId: string;
    name: string;
    discountTotal: number;
    items: { productId: string; discount: number }[];
  };
  items?: { productId: string; discount: number }[];
}

/** Applies the mock Marketing rules to a code. Pure, so totals can be re-derived when the cart changes. */
export function evaluateDiscountCode(
  rawCode: string,
  subtotal: number,
  shippingCost = 0,
): DiscountResult {
  const sanitized = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "");
  const rule = mockDiscountCodes[sanitized];

  if (!rule)
    return { valid: false, reasonCode: "code_not_found", discountTotal: 0 };
  if (rule.status === "inactive")
    return { valid: false, reasonCode: "code_inactive", discountTotal: 0 };
  if (rule.status === "not_started")
    return { valid: false, reasonCode: "code_not_started", discountTotal: 0 };
  if (rule.status === "expired")
    return { valid: false, reasonCode: "code_expired", discountTotal: 0 };
  if (rule.minOrder !== undefined && subtotal < rule.minOrder) {
    return {
      valid: false,
      reasonCode: "min_order_not_reached",
      discountTotal: 0,
    };
  }

  let amount: number;
  if (rule.kind === "percent") amount = subtotal * (rule.value / 100);
  else if (rule.kind === "shipping") amount = shippingCost;
  else amount = rule.value;

  // A discount never exceeds what it is deducted from
  return {
    valid: true,
    discountTotal: roundMoney(Math.min(amount, subtotal + shippingCost)),
  };
}

/**
 * Validates a discount code.
 * Calls Marketing module API (contracts/marketing.yaml) when cart items are provided,
 * or falls back to mock evaluation if the external service is unavailable.
 * Rejects when the service is unreachable in forced simulation (?simulate=discount-error).
 */
export async function validateDiscountCode(
  code: string,
  subtotal: number,
  shippingCost = 0,
  items: CheckoutCartItem[] = [],
  customerId?: string | null,
  attributionToken?: string | null,
): Promise<DiscountResult> {
  if (simulatedScenario() === "discount-error")
    throw new Error("Discount validation unavailable");

  // If cart items are available, attempt validation against live Marketing API
  if (items.length > 0) {
    try {
      const marketingResult = await validateCouponWithMarketingApi({
        code,
        items,
        customerId,
        attributionToken: attributionToken || undefined,
        currency: "EUR",
      });
      return {
        valid: marketingResult.valid,
        reasonCode: marketingResult.reasonCode,
        discountTotal: marketingResult.discountTotal,
        currency: marketingResult.currency,
        campaignId: marketingResult.campaignId,
        appliedBy: marketingResult.appliedBy,
        promotionId: marketingResult.promotionId,
        promotion: marketingResult.promotion,
        items: marketingResult.items,
      };
    } catch (error) {
      console.warn(
        "[Marketing Integration] Live API validation failed, falling back to mock rules:",
        error,
      );
    }
  }

  await delay(400);
  return evaluateDiscountCode(code, subtotal, shippingCost);
}

// ---------------------------------------------------------------------------
// Logistics — shipping options (`shippingInfo`) via Logistics API
// ---------------------------------------------------------------------------
export interface ShippingDestination {
  country?: string;
  postcode?: string;
}

/**
 * Normalizes an internal Storefront Address into the standardized contract structure
 * required by Logistics (`contracts/logistics.yaml` -> ShippingAddress) and Accounting.
 */
export function normalizeAddressForLogistics(
  address: Address,
): NormalizedLogisticsAddress {
  const streetPart = address.street ? address.street.trim() : "";
  const housePart = address.houseNumber ? address.houseNumber.trim() : "";
  const combinedStreet = [streetPart, housePart].filter(Boolean).join(" ");

  return {
    recipientName: address.fullName ? address.fullName.trim() : "",
    street: combinedStreet || streetPart,
    postalCode: address.postcode ? address.postcode.trim() : "",
    city: address.city ? address.city.trim() : "",
    country: getCountryIsoCode(address.country),
  };
}

interface LogisticsShippingMethodOption {
  code: LogisticsShippingMethodCode;
  carrierCode: string;
  name: string;
  description: string;
  estimatedDeliveryDays: {
    min: number;
    max: number;
  };
  price: {
    amountMinor: number;
    currency: string;
  };
}

function formatEstimatedDeliveryDays(days: {
  min: number;
  max: number;
}): string {
  if (days.min === days.max) {
    return `${days.min} business ${days.min === 1 ? "day" : "days"}`;
  }
  return `${days.min}–${days.max} business days`;
}

/**
 * Fetches available delivery options and pricing from the Logistics API
 * (`GET /api/v1/logistics/shipping-methods`).
 * Rejects with `?simulate=shipping-error`; resolves to an empty list with `?simulate=shipping-empty`.
 */
export async function fetchShippingMethods(
  destination?: ShippingDestination,
): Promise<ShippingMethod[]> {
  void destination;
  const scenario = simulatedScenario();
  if (scenario === "shipping-error")
    throw new Error("Shipping options unavailable from Logistics service");
  if (scenario === "shipping-empty") return [];

  const response = await fetch("/api/v1/logistics/shipping-methods", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Shipping options unavailable from Logistics service");
  }

  const payload = (await response.json()) as {
    data?: LogisticsShippingMethodOption[];
  };
  if (!Array.isArray(payload.data)) {
    throw new Error("Invalid shipping options response from Logistics service");
  }

  return payload.data.map((option) => ({
    id: option.code,
    code: option.code,
    carrier: option.carrierCode,
    label: option.name,
    description: option.description,
    price: roundMoney(option.price.amountMinor / 100),
    estimatedDelivery: formatEstimatedDeliveryDays(
      option.estimatedDeliveryDays,
    ),
  }));
}

// ---------------------------------------------------------------------------
// Accounting — VAT calculation & order creation (`contracts/accounting.yaml`)
// ---------------------------------------------------------------------------
export interface AccountingVatResult {
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  currency: "EUR";
}

/**
 * Accounting VAT Calculation Service:
 * Accounting calculates the VAT based on the order subtotal and returns the VAT amount
 * to Storefront to be included in the total.
 */
export async function calculateAccountingVat(
  subtotal: number,
): Promise<AccountingVatResult> {
  await delay(150);
  const vatRate = 0.19; // 19% standard VAT rate (contracts/accounting.yaml)
  const vatAmount = roundMoney(subtotal * (vatRate / (1 + vatRate)));
  return {
    subtotal,
    vatRate,
    vatAmount,
    currency: "EUR",
  };
}

export class OrderError extends Error {
  constructor(
    public readonly kind: "failed" | "unavailable" | "items_unavailable",
  ) {
    super(
      kind === "unavailable"
        ? "Order service unavailable"
        : kind === "items_unavailable"
          ? "Some cart items are no longer available"
          : "Order could not be placed",
    );
  }
}

const STORAGE_KEY_USED_ORDERS = "storefront.usedOrderNumbers";

/**
 * Generates a random 6-digit order number (100000 - 999999).
 * Tracks used numbers in localStorage to prevent duplicate order IDs.
 */
function generateRandomOrderNumber(): number {
  let usedNumbers = new Set<number>();
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY_USED_ORDERS);
      if (stored) {
        usedNumbers = new Set(JSON.parse(stored));
      }
    } catch {
      // Storage unavailable
    }
  }

  let orderNum = 100000;
  let attempts = 0;
  do {
    orderNum = Math.floor(100000 + Math.random() * 900000);
    attempts++;
  } while (usedNumbers.has(orderNum) && attempts < 100);

  // If 100 random attempts had collisions, find first available slot
  if (usedNumbers.has(orderNum)) {
    for (let candidate = 100000; candidate <= 999999; candidate++) {
      if (!usedNumbers.has(candidate)) {
        orderNum = candidate;
        break;
      }
    }
  }

  if (typeof window !== "undefined") {
    try {
      usedNumbers.add(orderNum);
      window.localStorage.setItem(
        STORAGE_KEY_USED_ORDERS,
        JSON.stringify(Array.from(usedNumbers)),
      );
    } catch {
      // Storage unavailable
    }
  }

  return orderNum;
}

/**
 * Accounting Order & Invoice Handover:
 * Once the order is placed on checkout, Storefront provides all checkout details to Accounting:
 * - Customer details (ID or guest email, shipping and billing addresses)
 * - What the customer paid for & grand total (converted to cents/minor units per Accounting contract)
 * - All cart line items (product IDs, variations, quantities, unit prices, line totals)
 * - Generated order number (ORD-xxxx) matching the created invoice number (INV-xxxx)
 */
export async function placeOrder(
  checkoutData: CheckoutData,
): Promise<ConfirmedOrder> {
  await delay(900);
  const scenario = simulatedScenario();
  if (scenario === "order-error") throw new OrderError("failed");
  if (scenario === "order-unavailable") throw new OrderError("unavailable");

  // Random 6-digit strictly numeric order number conforming to ^O-[0-9]{6}$
  const orderNum = generateRandomOrderNumber();
  const orderId = `O-${orderNum}`;
  const accountingOrderId = `ORD-${orderNum}`;
  const invoiceId = `INV-${orderNum}`;
  const paymentReference = checkoutData.paymentReference || `PAY-${orderNum}`;
  const shippingMethodCode =
    checkoutData.shippingMethodCode ||
    (checkoutData.shippingMethod.toUpperCase().includes("EXPRESS")
      ? "EXPRESS"
      : "STANDARD");

  // Formatted payload matching Accounting's POST /invoices schema (contracts/accounting.yaml)
  // Storefront submits order with payment_status: 'open' (pending) — Accounting must verify payment before settling
  const accountingInvoicePayload = {
    order_id: accountingOrderId,
    order_ref: orderId,
    invoice_id: invoiceId,
    customer_id:
      checkoutData.customerId ||
      (checkoutData.guestEmail
        ? `GUEST-${checkoutData.guestEmail}`
        : "CUS-GUEST"),
    currency: checkoutData.currency,
    payment_status: "open", // Pending confirmation by Accounting
    payment_reference: paymentReference,
    shipping_method: shippingMethodCode,
    customer: {
      email: checkoutData.guestEmail,
      shipping_address: normalizeAddressForLogistics(
        checkoutData.shippingAddress,
      ),
      billing_address: normalizeAddressForLogistics(
        checkoutData.billingAddress,
      ),
    },
    totals: {
      subtotal_minor: Math.round(checkoutData.subtotal * 100),
      discount_minor: Math.round(checkoutData.discountAmount * 100),
      total_gross_minor: Math.round(checkoutData.totalAmount * 100),
    },
    items: checkoutData.cartItems.map((item) => ({
      product_id: item.productId,
      seller_id: item.sellerName || "SEL-DEFAULT",
      quantity: item.quantity,
      unit_price_net_minor: Math.round((item.unitPrice / 1.19) * 100),
      discount_net_minor: 0,
      vat_category: "standard" as const,
    })),
  };

  if (process.env.NODE_ENV !== "production") {
    console.log(
      "[Accounting Integration] Invoice payload created for Accounting module (payment pending verification):",
      accountingInvoicePayload,
    );
  }

  return {
    ...checkoutData,
    orderId,
    paymentReference,
    shippingMethodCode,
    status: "confirmed",
    createdAt: new Date().toISOString(),
  };
}

export async function submitCheckoutOrder(
  checkoutData: CheckoutData,
  isAuthenticated: boolean,
): Promise<ConfirmedOrder> {
  if (!isAuthenticated) {
    return placeOrder(checkoutData);
  }

  const shippingMethodCode: "STANDARD" | "EXPRESS" =
    checkoutData.shippingMethodCode === "EXPRESS" ||
    checkoutData.shippingMethod.toUpperCase().includes("EXPRESS")
      ? "EXPRESS"
      : "STANDARD";

  const response = await fetch("/api/v1/storefront/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shippingAddress: {
        recipientName: checkoutData.shippingAddress.fullName,
        street:
          `${checkoutData.shippingAddress.street} ${checkoutData.shippingAddress.houseNumber}`.trim(),
        postalCode: checkoutData.shippingAddress.postcode,
        city: checkoutData.shippingAddress.city,
        country: getCountryIsoCode(checkoutData.shippingAddress.country),
      },
      shippingMethodCode,
      paymentMethod: checkoutData.paymentMethod,
      ...(checkoutData.discountCode
        ? { discountCode: checkoutData.discountCode }
        : {}),
      discountMinor: Math.max(0, Math.round(checkoutData.discountAmount * 100)),
      items: checkoutData.cartItems.map((item) => ({
        productId: item.productId,
        ...(item.offerItemId ? { offerItemId: item.offerItemId } : {}),
        quantity: item.quantity,
      })),
    }),
  });

  if (response.status === 503) {
    throw new OrderError("unavailable");
  }

  if (response.status === 400) {
    throw new OrderError("failed");
  }

  // A catalog item in the cart is no longer sold: nothing was saved. Do not
  // fall back to the preview, which would confirm an order that does not exist.
  if (response.status === 409) {
    throw new OrderError("items_unavailable");
  }

  // Any other refusal (e.g. 401 when the session expired): show it instead of
  // the preview, which would confirm an order that was never saved.
  if (!response.ok) {
    throw new OrderError(response.status >= 500 ? "unavailable" : "failed");
  }

  const payload = (await response.json()) as {
    data?:
      | {
          persisted: true;
          orderId: string;
          customerId: string;
          paymentReference: string;
          placedAt: string;
          grandTotalMinor: number;
        }
      | { persisted: false; reason: string };
  };

  if (payload.data?.persisted) {
    return {
      ...checkoutData,
      customerId: payload.data.customerId,
      orderId: payload.data.orderId,
      paymentReference: payload.data.paymentReference,
      shippingMethodCode,
      totalAmount: payload.data.grandTotalMinor / 100,
      status: "confirmed",
      paymentStatus: "pending",
      createdAt: payload.data.placedAt,
    };
  }

  // Only mock products in the cart (no catalog items): the in-browser preview.
  return placeOrder(checkoutData);
}
