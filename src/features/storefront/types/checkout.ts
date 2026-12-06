/**
 * TypeScript definitions for Storefront Checkout and Orders
 * Matches specifications in docs/ui-spec.md and contracts/orders_openapi.yaml
 */

export interface Address {
  fullName: string;
  street: string;
  houseNumber: string;
  postcode: string;
  city: string;
  country: string;
}

export interface SavedPaymentMethod {
  id: string;
  brand:
    | "Visa"
    | "Mastercard"
    | "American Express"
    | "Maestro"
    | "Discover"
    | "Diners Club"
    | "generic";
  last4: string;
  expiry: string;
  cardholderName: string;
  isDefault?: boolean;
}

export interface CreditCardDetails {
  cardholderName: string;
  cardNumber: string;
  expiryDate: string;
  cvv: string;
  saveForFuture?: boolean;
}

export interface CheckoutCustomer {
  customerId?: string;
  email: string;
  isAuthenticated: boolean;
  savedShippingAddress?: Address;
  savedBillingAddress?: Address;
  savedPaymentMethods?: SavedPaymentMethod[];
}

export interface VariantPair {
  key: string;
  value: string;
}

export interface CheckoutCartItem {
  itemId: string;
  productId: string;
  offerItemId?: string;
  categoryId?: string;
  offerId?: string;
  sellerId?: string;
  productName: string;
  sellerName: string;
  thumbnailUrl: string;
  variation?: string | null;
  variants?: VariantPair[] | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export type LogisticsShippingMethodCode = "STANDARD" | "EXPRESS";

export interface NormalizedLogisticsAddress {
  recipientName: string;
  street: string;
  postalCode: string;
  city: string;
  country: string; // ISO 3166-1 alpha-2, e.g. "DE"
}

export interface ShippingMethod {
  id: string;
  label: string;
  carrier?: string;
  code?: LogisticsShippingMethodCode;
  description: string;
  price: number;
  estimatedDelivery: string;
}

export interface CheckoutOrderSummary {
  subtotal: number;
  discountCode?: string | null;
  discountAmount: number;
  promoCode?: string;
  shippingCost: number;
  vatRate: number; // e.g. 0.19 (19%)
  vatAmount: number;
  totalAmount: number;
  currency: "EUR";
}

export interface CheckoutData {
  customerId?: string | null;
  guestEmail?: string | null;
  shippingAddress: Address;
  billingAddress: Address;
  shippingMethod: string;
  shippingMethodCode?: LogisticsShippingMethodCode;
  paymentMethod?: string;
  paymentReference?: string;
  cartItems: CheckoutCartItem[];
  subtotal: number;
  discountCode?: string | null;
  discountAmount: number;
  totalAmount: number;
  currency: "EUR";
}

export interface ConfirmedOrder extends CheckoutData {
  orderId: string;
  status: "confirmed";
  paymentStatus?: "pending" | "confirmed";
  createdAt: string;
}
