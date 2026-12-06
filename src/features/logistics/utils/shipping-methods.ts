// Shipping methods offered at checkout. Logistics owns this list: the carrier, the delivery time
// and the price. It is the same list the Python API returns for GET /shipping/methods
// (contract 1.2.0, SHIPPING_METHODS in api/shipment_rules.py); a test keeps the two equal.

export const shippingMethodCodes = ["STANDARD", "EXPRESS"] as const;
export type ShippingMethodCode = (typeof shippingMethodCodes)[number];

export interface ShippingMethodOption {
  code: ShippingMethodCode;
  carrierCode: string;
  name: string;
  description: string;
  estimatedDeliveryDays: { min: number; max: number };
  price: { amountMinor: number; currency: string };
}

export const SHIPPING_METHODS: readonly ShippingMethodOption[] = [
  {
    code: "STANDARD",
    carrierCode: "DHL",
    name: "Standard delivery",
    description: "Delivered by DHL in 2 to 4 working days.",
    estimatedDeliveryDays: { min: 2, max: 4 },
    price: { amountMinor: 499, currency: "EUR" },
  },
  {
    code: "EXPRESS",
    carrierCode: "UPS",
    name: "Express delivery",
    description: "Delivered by UPS in 1 to 2 working days.",
    estimatedDeliveryDays: { min: 1, max: 2 },
    price: { amountMinor: 1299, currency: "EUR" },
  },
];

/** The body of GET /api/v1/logistics/shipping-methods: the contract's ShippingMethodList. */
export function shippingMethodList(): { data: ShippingMethodOption[] } {
  return {
    data: SHIPPING_METHODS.map((method) => ({
      ...method,
      estimatedDeliveryDays: { ...method.estimatedDeliveryDays },
      price: { ...method.price },
    })),
  };
}

/** The row Logistics keeps in the shared `shipping_method` table for one method. */
export function shippingMethodRow(code: ShippingMethodCode) {
  const method = SHIPPING_METHODS.find((option) => option.code === code);
  if (!method) throw new Error(`Unknown shipping method ${code}`);
  return {
    id: method.code,
    carrierCode: method.carrierCode,
    name: method.name,
    minDeliveryDays: method.estimatedDeliveryDays.min,
    maxDeliveryDays: method.estimatedDeliveryDays.max,
    priceMinor: method.price.amountMinor,
    currency: method.price.currency,
    active: true,
  };
}
