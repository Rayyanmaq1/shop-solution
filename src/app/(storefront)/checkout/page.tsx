"use client";

/**
 * Checkout Page — ui-spec §3.5 & DESIGN.md
 *
 * 4-step flow:
 *   1. Address (shipping, optional separate billing address)
 *   2. Shipping method
 *   3. Review & Purchase (with discount code validation)
 *   4. Confirmation
 *
 * Items and totals come from the browser cart (src/lib/cart-store).
 * Calls to other modules are simulated in src/lib/mock-api:
 *   - Logistics  → fetchShippingMethods
 *   - Marketing  → validateDiscountCode (inside DiscountCodeBox)
 *   - Accounting → placeOrder
 *
 * Styled with tokens.css and the shared classes in globals.css (DESIGN.md).
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";
import DiscountCodeBox from "@/features/storefront/components/DiscountCodeBox";
import {
  mockDefaultShippingAddress,
  mockDefaultBillingAddress,
  mockSavedPaymentMethods,
} from "@/features/storefront/data/checkout";
import {
  Address,
  CheckoutCartItem,
  ConfirmedOrder,
  CreditCardDetails,
  ShippingMethod,
} from "@/features/storefront/types/checkout";
import {
  CartSummary,
  clearCart,
  useCartSummary,
} from "@/features/storefront/utils/cart-store";
import {
  OrderError,
  fetchShippingMethods,
  submitCheckoutOrder,
} from "@/features/storefront/utils/mock-api";
import { recordOrderPlacedEvent } from "@/features/storefront/utils/marketing-api";
import {
  getAttributionToken,
  clearAttributionToken,
} from "@/features/storefront/utils/attribution";
import { authClient } from "@/features/admin-identity";
import {
  VAT_PERCENT_LABEL,
  formatCurrency,
} from "@/features/storefront/utils/pricing";
import {
  ROUTES,
  loginWithReturn,
  orderUrl,
} from "@/features/storefront/utils/routes";
import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  inferCountryFromBrowser,
} from "@/features/storefront/utils/countries";
import {
  AddressSuggestion,
  lookupAddressOnline,
} from "@/features/storefront/utils/address-lookup";
import CreditCardIcons from "@/features/storefront/components/CreditCardIcons";
import PaymentSection, {
  detectCardBrand,
  validateCardDetails,
} from "@/features/storefront/components/PaymentSection";

// ---------------------------------------------------------------------------
// Types & Steps
// ---------------------------------------------------------------------------
type Step = 1 | 2 | 3 | 4;

const STEPS: { label: string; id: Step }[] = [
  { label: "Address", id: 1 },
  { label: "Shipping", id: 2 },
  { label: "Review & Purchase", id: 3 },
  { label: "Confirmation", id: 4 },
];

type ShippingLoad =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; methods: ShippingMethod[] };

/** Everything the confirmation step shows; kept after the cart has been emptied. */
interface Confirmation {
  order: ConfirmedOrder;
  email: string;
  discountCode: string | null;
  shippingCost: number;
  vatAmount: number;
  paymentMethod?: string;
}

// Each step's heading carries this id; focus moves there on step changes (ui-spec §7)
const STEP_HEADING_ID = "checkout-step-heading";

// ---------------------------------------------------------------------------
// Address validation — rules and texts from ui-spec §6
// ---------------------------------------------------------------------------
type AddressErrors = Partial<Record<keyof Address, string>>;

const ADDRESS_FIELD_ORDER: (keyof Address)[] = [
  "fullName",
  "street",
  "houseNumber",
  "postcode",
  "city",
  "country",
];

function validateAddress(address: Address): AddressErrors {
  const errors: AddressErrors = {};
  if (!address.fullName.trim()) errors.fullName = "Full name is required.";
  if (!address.street.trim()) errors.street = "Street is required.";
  if (!address.houseNumber.trim())
    errors.houseNumber = "House number is required.";
  if (!address.postcode.trim()) errors.postcode = "Postcode is required.";
  else if (!/^\d{4,10}$/.test(address.postcode.trim()))
    errors.postcode = "Please enter a valid postcode.";
  if (!address.city.trim()) errors.city = "City is required.";
  if (!COUNTRIES.includes(address.country as (typeof COUNTRIES)[number]))
    errors.country = "Please select a country.";
  return errors;
}

function validateEmail(email: string): string | undefined {
  if (!email.trim()) return "Email is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return "Please enter a valid email address.";
  return undefined;
}

// ---------------------------------------------------------------------------
// Sub-component: Progress Bar
// ---------------------------------------------------------------------------
function ProgressBar({ currentStep }: { currentStep: Step }) {
  return (
    <nav aria-label="Checkout progress" className="mb-8">
      <ol role="list" className="flex items-center w-full">
        {STEPS.map((step, idx) => {
          const isActive = step.id === currentStep;
          const isCompleted = step.id < currentStep;
          const isLast = idx === STEPS.length - 1;
          return (
            <li
              key={step.id}
              className={
                isLast
                  ? "flex items-center shrink-0"
                  : "flex items-center flex-1 min-w-0"
              }
              aria-current={isActive ? "step" : undefined}
            >
              <div className="flex items-center gap-2 shrink-0">
                <div
                  className="w-7 h-7 shrink-0 flex items-center justify-center text-xs font-semibold transition-colors"
                  style={{
                    borderRadius: "var(--radius)",
                    background:
                      isCompleted || isActive
                        ? "var(--color-primary)"
                        : "var(--color-neutral-200)",
                    color:
                      isCompleted || isActive
                        ? "var(--color-primary-fg)"
                        : "var(--color-text-muted)",
                  }}
                >
                  {isCompleted ? "✓" : step.id}
                </div>
                <span className="sr-only">
                  {isCompleted
                    ? "Completed: "
                    : isActive
                      ? "Current step: "
                      : ""}
                  {step.label}
                </span>
                <span
                  aria-hidden="true"
                  className="text-xs hidden sm:inline-block font-medium whitespace-nowrap"
                  style={{
                    color: isActive
                      ? "var(--color-primary)"
                      : "var(--color-text-muted)",
                    fontWeight: isActive
                      ? "var(--font-weight-bold)"
                      : "var(--font-weight-medium)",
                  }}
                >
                  {step.label}
                </span>
              </div>
              {/* Connector line */}
              {!isLast && (
                <div
                  className="flex-1 h-0.5 mx-3"
                  style={{
                    background: isCompleted
                      ? "var(--color-primary)"
                      : "var(--color-frame)",
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Checkout Gate (unauthenticated users)
// ---------------------------------------------------------------------------
function CheckoutGate({
  onContinueAsGuest,
}: {
  onContinueAsGuest: () => void;
}) {
  return (
    <div className="card p-8 flex flex-col items-center gap-5 text-center max-w-lg mx-auto">
      <div
        aria-hidden="true"
        className="w-12 h-12 flex items-center justify-center text-xl font-bold"
        style={{
          borderRadius: "var(--radius)",
          background: "var(--color-primary-subtle)",
          color: "var(--color-primary)",
        }}
      >
        👤
      </div>
      <div>
        <h2
          className="text-xl font-bold mb-1"
          style={{ color: "var(--color-text-main)" }}
        >
          How would you like to check out?
        </h2>
        <p
          className="text-sm max-w-sm"
          style={{ color: "var(--color-text-muted)" }}
        >
          Sign in to use your saved addresses, or continue as a guest.
        </p>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-xs mt-2">
        <Link
          href={loginWithReturn(ROUTES.checkout)}
          className="btn btn-primary w-full"
        >
          Log in to your account
        </Link>
        <button
          type="button"
          onClick={onContinueAsGuest}
          className="btn btn-secondary w-full"
        >
          Continue as guest
        </button>
      </div>

      <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
        New here?{" "}
        <Link
          href={`${ROUTES.register}?next=${encodeURIComponent(ROUTES.checkout)}`}
          className="font-semibold underline"
          style={{ color: "var(--color-primary)" }}
        >
          Create an account
        </Link>
      </p>

      <div
        className="flex flex-col items-center gap-1.5 mt-2 pt-4 border-t w-full max-w-xs"
        style={{ borderColor: "var(--color-frame)" }}
      >
        <span
          className="text-[11px] font-semibold"
          style={{ color: "var(--color-text-muted)" }}
        >
          Accepted payment methods
        </span>
        <CreditCardIcons size="sm" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components: form fields
// ---------------------------------------------------------------------------
function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} className="field-error">
      ⚠ {message}
    </span>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  type = "text",
  autoComplete,
  inputMode,
  className = "",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: "text" | "email";
  autoComplete?: string;
  inputMode?: "numeric";
  className?: string;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label
        htmlFor={id}
        className="text-sm font-semibold"
        style={{ color: "var(--color-text-main)" }}
      >
        {label}{" "}
        <span aria-hidden="true" style={{ color: "var(--color-error)" }}>
          *
        </span>
      </label>
      <input
        id={id}
        type={type}
        required
        autoComplete={autoComplete}
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className="field-input"
      />
      <FieldError id={errorId} message={error} />
      {!error && hint && (
        <span
          id={hintId}
          className="text-xs"
          style={{ color: "var(--color-text-muted)" }}
        >
          {hint}
        </span>
      )}
    </div>
  );
}

function StreetAutocompleteField({
  id,
  label,
  value,
  onChange,
  onSelectSuggestion,
  error,
  autoComplete,
  className = "",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion: (suggestion: AddressSuggestion) => void;
  error?: string;
  autoComplete?: string;
  className?: string;
}) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isClientOnline, setIsClientOnline] = useState<boolean>(() => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.onLine === "boolean"
    ) {
      return navigator.onLine;
    }
    return true;
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const errorId = `${id}-error`;

  useEffect(() => {
    const handleOnline = () => setIsClientOnline(true);
    const handleOffline = () => {
      setIsClientOnline(false);
      setIsOpen(false);
      setSuggestions([]);
      setIsLoading(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    // If offline or value is too short, do not look up the address
    if (!isClientOnline || !value || value.trim().length < 3) {
      queueMicrotask(() => {
        setSuggestions([]);
        setIsOpen(false);
        setIsLoading(false);
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsLoading(true);
      lookupAddressOnline(value, controller.signal)
        .then((results) => {
          setSuggestions(results);
          setIsOpen(results.length > 0);
          setActiveIndex(-1);
        })
        .catch(() => {
          setSuggestions([]);
          setIsOpen(false);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, isClientOnline]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < suggestions.length) {
        e.preventDefault();
        onSelectSuggestion(suggestions[activeIndex]);
        setIsOpen(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const handleSelect = (suggestion: AddressSuggestion) => {
    onSelectSuggestion(suggestion);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-1.5 ${className}`}
    >
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="text-sm font-semibold"
          style={{ color: "var(--color-text-main)" }}
        >
          {label}{" "}
          <span aria-hidden="true" style={{ color: "var(--color-error)" }}>
            *
          </span>
        </label>
        {isLoading && (
          <span
            className="text-xs"
            style={{ color: "var(--color-text-muted)" }}
          >
            Searching…
          </span>
        )}
      </div>

      <div className="relative">
        <input
          id={id}
          type="text"
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (isClientOnline && suggestions.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          role="combobox"
          className="field-input w-full"
          placeholder="e.g. Maximilianstraße"
        />
      </div>

      <FieldError id={errorId} message={error} />

      {/* Autocomplete Suggestions Popover */}
      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label="Address suggestions"
          className="absolute left-0 right-0 top-full mt-1 z-50 overflow-hidden shadow-lg border"
          style={{
            background: "var(--color-surface)",
            borderColor: "var(--color-frame)",
            borderRadius: "var(--radius)",
            maxHeight: "260px",
            overflowY: "auto",
          }}
        >
          <li
            className="px-3 py-1.5 text-[11px] font-semibold tracking-wider uppercase border-b select-none flex items-center justify-between"
            style={{
              background: "var(--color-neutral-100)",
              color: "var(--color-text-muted)",
              borderColor: "var(--color-frame)",
            }}
          >
            <span>Suggested addresses</span>
            <span className="text-[10px] lowercase font-normal">
              Click to auto-fill
            </span>
          </li>
          {suggestions.map((suggestion, index) => {
            const isHighlighted = index === activeIndex;
            return (
              <li
                key={suggestion.id}
                role="option"
                aria-selected={isHighlighted}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => handleSelect(suggestion)}
                className="px-3 py-2.5 cursor-pointer text-left transition-colors border-b last:border-b-0"
                style={{
                  background: isHighlighted
                    ? "var(--color-primary-subtle)"
                    : "transparent",
                  borderColor: "var(--color-frame)",
                }}
              >
                <div
                  className="text-sm font-semibold"
                  style={{ color: "var(--color-text-main)" }}
                >
                  {suggestion.street} {suggestion.houseNumber}
                </div>
                <div
                  className="text-xs truncate"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  {[suggestion.postcode, suggestion.city, suggestion.country]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The six address fields; used for the shipping and the billing address. */
function AddressFields({
  idPrefix,
  legend,
  address,
  onChange,
  errors,
  onClearError,
}: {
  /** "shipping" or "billing" — prefixes the field ids and the autofill section */
  idPrefix: "shipping" | "billing";
  legend: string;
  address: Address;
  onChange: (address: Address) => void;
  errors: AddressErrors;
  onClearError: (field: keyof Address) => void;
}) {
  const update = (field: keyof Address) => (value: string) => {
    onChange({ ...address, [field]: value });
    if (errors[field]) onClearError(field);
  };
  const countryId = `${idPrefix}-country`;

  const handleSelectSuggestion = (s: AddressSuggestion) => {
    const updated: Address = {
      ...address,
      street: s.street || address.street,
      houseNumber: s.houseNumber || address.houseNumber,
      postcode: s.postcode || address.postcode,
      city: s.city || address.city,
      country: COUNTRIES.includes(s.country as (typeof COUNTRIES)[number])
        ? s.country
        : address.country,
    };
    onChange(updated);
    if (s.street) onClearError("street");
    if (s.houseNumber) onClearError("houseNumber");
    if (s.postcode) onClearError("postcode");
    if (s.city) onClearError("city");
    if (s.country) onClearError("country");
  };

  return (
    <fieldset>
      <legend
        className="text-base font-bold mb-3"
        style={{ color: "var(--color-text-main)" }}
      >
        {legend}
      </legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          id={`${idPrefix}-fullName`}
          label="Full name"
          value={address.fullName}
          onChange={update("fullName")}
          error={errors.fullName}
          autoComplete={`${idPrefix} name`}
          className="sm:col-span-2"
        />
        <StreetAutocompleteField
          id={`${idPrefix}-street`}
          label="Street"
          value={address.street}
          onChange={update("street")}
          onSelectSuggestion={handleSelectSuggestion}
          error={errors.street}
          autoComplete={`${idPrefix} address-line1`}
        />
        <TextField
          id={`${idPrefix}-houseNumber`}
          label="House number"
          value={address.houseNumber}
          onChange={update("houseNumber")}
          error={errors.houseNumber}
          autoComplete={`${idPrefix} address-line2`}
        />
        <TextField
          id={`${idPrefix}-postcode`}
          label="Postcode"
          value={address.postcode}
          onChange={update("postcode")}
          error={errors.postcode}
          hint="Digits only, e.g. 80539"
          autoComplete={`${idPrefix} postal-code`}
          inputMode="numeric"
        />
        <TextField
          id={`${idPrefix}-city`}
          label="City"
          value={address.city}
          onChange={update("city")}
          error={errors.city}
          autoComplete={`${idPrefix} address-level2`}
        />

        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <label
            htmlFor={countryId}
            className="text-sm font-semibold"
            style={{ color: "var(--color-text-main)" }}
          >
            Country{" "}
            <span aria-hidden="true" style={{ color: "var(--color-error)" }}>
              *
            </span>
          </label>
          <select
            id={countryId}
            required
            autoComplete={`${idPrefix} country-name`}
            value={address.country}
            onChange={(e) => update("country")(e.target.value)}
            aria-invalid={errors.country ? true : undefined}
            aria-describedby={errors.country ? `${countryId}-error` : undefined}
            className="field-input"
          >
            <option value="">Select a country</option>
            {COUNTRIES.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
          <FieldError id={`${countryId}-error`} message={errors.country} />
        </div>
      </div>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Sub-components: read-only order parts (used in Review and Confirmation)
// ---------------------------------------------------------------------------
function OrderItems({ items }: { items: CheckoutCartItem[] }) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.itemId} className="py-3 flex items-center gap-4">
          <div
            className="relative w-14 h-14 overflow-hidden flex-shrink-0"
            style={{
              borderRadius: "var(--radius)",
              background: "var(--color-neutral-100)",
              border: "1px solid var(--color-frame)",
            }}
          >
            {item.thumbnailUrl && (
              <Image
                src={item.thumbnailUrl}
                alt=""
                fill
                sizes="56px"
                className="object-cover"
                unoptimized={isUnoptimizedImage(item.thumbnailUrl)}
              />
            )}
          </div>
          <div className="flex-1 text-left" style={{ minWidth: 0 }}>
            <p
              className="text-sm font-semibold truncate"
              style={{ color: "var(--color-text-main)" }}
            >
              {item.productName}
            </p>
            <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
              Seller: {item.sellerName}
            </p>
            {item.variants && item.variants.length > 0 ? (
              <div className="flex flex-wrap gap-1 mt-0.5">
                {item.variants.map((v, pIdx) => (
                  <span
                    key={pIdx}
                    className="inline-block px-1.5 py-0.5 text-[11px] font-medium rounded"
                    style={{
                      background: "var(--color-neutral-100)",
                      color: "var(--color-text-muted)",
                      border: "1px solid var(--color-frame)",
                    }}
                  >
                    {v.key}: {v.value}
                  </span>
                ))}
              </div>
            ) : item.variation ? (
              <p
                className="text-xs mt-0.5"
                style={{ color: "var(--color-text-muted)" }}
              >
                {item.variation}
              </p>
            ) : null}
            <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
              Quantity: {item.quantity}
            </p>
          </div>
          <div className="text-right">
            <p
              className="text-sm font-bold"
              style={{ color: "var(--color-text-main)" }}
            >
              {formatCurrency(item.lineTotal)}
            </p>
            <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
              {formatCurrency(item.unitPrice)} each
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function OrderTotals({
  subtotal,
  discountCode,
  discountAmount,
  shippingCost,
  vatAmount,
  total,
  totalLabel = "Total Amount",
}: {
  subtotal: number;
  discountCode: string | null;
  discountAmount: number;
  /** null while no shipping method has been chosen */
  shippingCost: number | null;
  vatAmount: number;
  total: number;
  totalLabel?: string;
}) {
  return (
    <>
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex justify-between">
          <dt style={{ color: "var(--color-text-muted)" }}>
            Subtotal{" "}
            <span className="text-xs font-normal">
              (incl. {VAT_PERCENT_LABEL} VAT)
            </span>
          </dt>
          <dd style={{ color: "var(--color-text-main)" }}>
            {formatCurrency(subtotal)}
          </dd>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between">
            <dt style={{ color: "var(--color-text-muted)" }}>
              Discount ({discountCode})
            </dt>
            <dd style={{ color: "var(--color-success)" }}>
              −{formatCurrency(discountAmount)}
            </dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt style={{ color: "var(--color-text-muted)" }}>Shipping</dt>
          <dd style={{ color: "var(--color-text-main)" }}>
            {shippingCost === null
              ? "—"
              : shippingCost === 0
                ? "Free"
                : formatCurrency(shippingCost)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt style={{ color: "var(--color-text-muted)" }}>
            Included VAT ({VAT_PERCENT_LABEL})
          </dt>
          <dd style={{ color: "var(--color-text-muted)" }}>
            {formatCurrency(vatAmount)}
          </dd>
        </div>
        <div className="flex justify-between font-bold border-t pt-3 text-base">
          <dt style={{ color: "var(--color-text-main)" }}>{totalLabel}</dt>
          <dd style={{ color: "var(--color-primary)" }}>
            {formatCurrency(total)}
          </dd>
        </div>
      </dl>
      <p className="text-xs mt-2" style={{ color: "var(--color-text-muted)" }}>
        All item prices and subtotal include statutory {VAT_PERCENT_LABEL} VAT.
      </p>
    </>
  );
}

function AddressBlock({ address }: { address: Address }) {
  return (
    <address
      className="text-sm"
      style={{ fontStyle: "normal", color: "var(--color-text-muted)" }}
    >
      <span
        className="font-medium block"
        style={{ color: "var(--color-text-main)" }}
      >
        {address.fullName}
      </span>
      <span className="block">
        {address.street} {address.houseNumber}
      </span>
      <span className="block">
        {address.postcode} {address.city}, {address.country}
      </span>
    </address>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Step 1 — Address
// ---------------------------------------------------------------------------
function StepAddress({
  shippingAddress,
  setShippingAddress,
  billingSameAsShipping,
  setBillingSameAsShipping,
  billingAddress,
  setBillingAddress,
  guestEmail,
  setGuestEmail,
  isGuest,
  onContinue,
}: {
  shippingAddress: Address;
  setShippingAddress: (addr: Address) => void;
  billingSameAsShipping: boolean;
  setBillingSameAsShipping: (same: boolean) => void;
  billingAddress: Address;
  setBillingAddress: (addr: Address) => void;
  guestEmail: string;
  setGuestEmail: (email: string) => void;
  isGuest: boolean;
  onContinue: () => void;
}) {
  const [emailError, setEmailError] = useState<string | undefined>();
  const [shippingErrors, setShippingErrors] = useState<AddressErrors>({});
  const [billingErrors, setBillingErrors] = useState<AddressErrors>({});

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();

    const nextEmailError = isGuest ? validateEmail(guestEmail) : undefined;
    const nextShippingErrors = validateAddress(shippingAddress);
    const nextBillingErrors = billingSameAsShipping
      ? {}
      : validateAddress(billingAddress);
    setEmailError(nextEmailError);
    setShippingErrors(nextShippingErrors);
    setBillingErrors(nextBillingErrors);

    // Move focus to the first field with an error (ui-spec §8)
    const firstShippingError = ADDRESS_FIELD_ORDER.find(
      (field) => nextShippingErrors[field],
    );
    const firstBillingError = ADDRESS_FIELD_ORDER.find(
      (field) => nextBillingErrors[field],
    );
    const firstInvalidId = nextEmailError
      ? "guest-email"
      : firstShippingError
        ? `shipping-${firstShippingError}`
        : firstBillingError
          ? `billing-${firstBillingError}`
          : null;

    if (firstInvalidId) {
      document.getElementById(firstInvalidId)?.focus();
      return;
    }
    onContinue();
  };

  return (
    <form
      onSubmit={handleContinue}
      noValidate
      className="card p-6 flex flex-col gap-5"
    >
      <div className="flex items-center justify-between gap-3 border-b pb-3">
        <h2
          id={STEP_HEADING_ID}
          tabIndex={-1}
          className="text-lg font-bold"
          style={{ color: "var(--color-text-main)", outline: "none" }}
        >
          1. Address
        </h2>
        <span
          className="text-xs px-2.5 py-0.5 font-medium"
          style={{
            background: "var(--color-primary-subtle)",
            color: "var(--color-primary)",
            borderRadius: "var(--radius)",
          }}
        >
          {isGuest ? "Guest checkout" : "Saved address"}
        </span>
      </div>

      <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
        Fields marked with{" "}
        <span aria-hidden="true" style={{ color: "var(--color-error)" }}>
          *
        </span>{" "}
        are required.
      </p>

      {isGuest && (
        <TextField
          id="guest-email"
          label="Email address"
          type="email"
          value={guestEmail}
          onChange={(value) => {
            setGuestEmail(value);
            if (emailError) setEmailError(undefined);
          }}
          error={emailError}
          hint="Your order confirmation and tracking updates will be sent here."
          autoComplete="email"
        />
      )}

      <AddressFields
        idPrefix="shipping"
        legend="Shipping address"
        address={shippingAddress}
        onChange={setShippingAddress}
        errors={shippingErrors}
        onClearError={(field) =>
          setShippingErrors((errors) => ({ ...errors, [field]: undefined }))
        }
      />

      <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
        <input
          type="checkbox"
          checked={billingSameAsShipping}
          onChange={(e) => setBillingSameAsShipping(e.target.checked)}
          style={{ accentColor: "var(--color-primary)" }}
        />
        <span style={{ color: "var(--color-text-main)" }}>
          Billing address is the same as shipping address
        </span>
      </label>

      {!billingSameAsShipping && (
        <AddressFields
          idPrefix="billing"
          legend="Billing address"
          address={billingAddress}
          onChange={setBillingAddress}
          errors={billingErrors}
          onClearError={(field) =>
            setBillingErrors((errors) => ({ ...errors, [field]: undefined }))
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
        <Link href={ROUTES.cart} className="btn btn-secondary">
          ← Back to Cart
        </Link>
        <button type="submit" className="btn btn-primary">
          Continue to Shipping →
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Step 2 — Shipping
// ---------------------------------------------------------------------------
function StepShipping({
  shippingLoad,
  selectedMethod,
  setSelectedMethod,
  summary,
  onRetry,
  onBack,
  onContinue,
}: {
  shippingLoad: ShippingLoad;
  selectedMethod: ShippingMethod | null;
  setSelectedMethod: (m: ShippingMethod) => void;
  summary: CartSummary;
  onRetry: () => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const canContinue =
    shippingLoad.status === "ready" && selectedMethod !== null;

  return (
    <div className="card p-6 flex flex-col gap-6">
      <div className="border-b pb-3">
        <h2
          id={STEP_HEADING_ID}
          tabIndex={-1}
          className="text-lg font-bold"
          style={{ color: "var(--color-text-main)", outline: "none" }}
        >
          2. Shipping Method
        </h2>
      </div>

      {/* Loading */}
      {shippingLoad.status === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <span className="sr-only" role="status">
            Loading shipping options…
          </span>
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton" style={{ height: "68px" }} />
          ))}
        </div>
      )}

      {/* Error (Logistics unreachable) */}
      {shippingLoad.status === "error" && (
        <div
          role="alert"
          className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm font-medium"
          style={{
            background: "var(--color-error-subtle)",
            color: "var(--color-error)",
            borderRadius: "var(--radius)",
          }}
        >
          <span>
            ⚠ Shipping options are currently unavailable. Please try again.
          </span>
          <button type="button" onClick={onRetry} className="btn btn-secondary">
            Try again
          </button>
        </div>
      )}

      {/* No options */}
      {shippingLoad.status === "ready" && shippingLoad.methods.length === 0 && (
        <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
          No shipping options are available for your address.
        </p>
      )}

      {/* Shipping Options */}
      {shippingLoad.status === "ready" && shippingLoad.methods.length > 0 && (
        <fieldset>
          <legend className="sr-only">Choose a shipping method</legend>
          <div className="flex flex-col gap-3">
            {shippingLoad.methods.map((method) => {
              const isSelected = selectedMethod?.id === method.id;
              return (
                <label
                  key={method.id}
                  className="flex items-center gap-4 p-4 cursor-pointer transition-colors"
                  style={{
                    border: isSelected
                      ? "2px solid var(--color-primary)"
                      : "1px solid var(--color-frame)",
                    borderRadius: "var(--radius)",
                    background: isSelected
                      ? "var(--color-primary-subtle)"
                      : "transparent",
                  }}
                >
                  <input
                    type="radio"
                    name="shipping-method"
                    value={method.id}
                    checked={isSelected}
                    onChange={() => setSelectedMethod(method)}
                    style={{ accentColor: "var(--color-primary)" }}
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className="text-sm font-semibold"
                        style={{ color: "var(--color-text-main)" }}
                      >
                        {method.label}
                      </p>
                      {method.carrier && (
                        <span
                          className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded"
                          style={{
                            background: "var(--color-surface-raised)",
                            color: "var(--color-text-muted)",
                            border: "1px solid var(--color-frame)",
                          }}
                        >
                          {method.carrier}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs"
                      style={{ color: "var(--color-text-muted)" }}
                    >
                      {method.description} ({method.estimatedDelivery})
                    </p>
                  </div>
                  <span
                    className="text-sm font-bold"
                    style={{ color: "var(--color-text-main)" }}
                  >
                    {method.price === 0 ? "Free" : formatCurrency(method.price)}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Live order summary — updates with the selected shipping method */}
      <div
        className="p-4"
        aria-live="polite"
        style={{
          background: "var(--color-surface-raised)",
          border: "1px solid var(--color-frame)",
          borderRadius: "var(--radius)",
        }}
      >
        <h3
          className="text-sm font-semibold mb-2"
          style={{ color: "var(--color-text-main)" }}
        >
          Order summary
        </h3>
        <OrderTotals
          subtotal={summary.subtotal}
          discountCode={summary.discountCode}
          discountAmount={summary.discountAmount}
          shippingCost={selectedMethod ? summary.shippingCost : null}
          vatAmount={summary.vatAmount}
          total={summary.total}
          totalLabel="Estimated Total"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
        <button type="button" onClick={onBack} className="btn btn-secondary">
          ← Back to Address
        </button>
        <button
          type="button"
          onClick={onContinue}
          disabled={!canContinue}
          className="btn btn-primary"
        >
          Continue to Review →
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Step 3 — Review & Purchase
// ---------------------------------------------------------------------------
function StepReview({
  summary,
  shippingAddress,
  billingAddress,
  shippingMethod,
  selectedPaymentId,
  setSelectedPaymentId,
  newCard,
  setNewCard,
  isLoggedIn,
  onEditAddress,
  onEditShipping,
  onPlaceOrder,
}: {
  summary: CartSummary;
  shippingAddress: Address;
  /** null when billing is the same as shipping */
  billingAddress: Address | null;
  shippingMethod: ShippingMethod;
  selectedPaymentId: string;
  setSelectedPaymentId: (id: string) => void;
  newCard: CreditCardDetails;
  setNewCard: (card: CreditCardDetails) => void;
  isLoggedIn: boolean;
  onEditAddress: () => void;
  onEditShipping: () => void;
  /** Resolves when the order was created; rejects with OrderError otherwise */
  onPlaceOrder: () => Promise<void>;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<
    Partial<Record<keyof CreditCardDetails, string>>
  >({});

  const handleClearCardError = (field: keyof CreditCardDetails) => {
    setCardErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleBuyNowClick = async () => {
    if (isSubmitting) return;

    // Validate credit card if entering a new card (guest or logged-in choosing 'new')
    if (selectedPaymentId === "new") {
      const errors = validateCardDetails(newCard);
      if (Object.keys(errors).length > 0) {
        setCardErrors(errors);
        return;
      }
    }

    setIsSubmitting(true);
    setOrderError(null);
    try {
      await onPlaceOrder(); // on success the page moves on to the confirmation step
    } catch (error) {
      // Stay on this step; address, shipping and cart data are untouched (ui-spec §5)
      setOrderError(
        error instanceof OrderError && error.kind === "unavailable"
          ? "Order service is currently unavailable. Please try again later."
          : error instanceof OrderError && error.kind === "items_unavailable"
            ? "Some items in your cart are no longer available or cannot be ordered. Please check your cart; nothing was ordered."
            : "We could not place your order. Please try again.",
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      {/* Left Column: Items, Addresses & Shipping, Payment */}
      <div className="flex-1 flex flex-col gap-6" style={{ minWidth: 0 }}>
        {/* 1. Read-only cart items */}
        <div className="card p-6">
          <h2
            id={STEP_HEADING_ID}
            tabIndex={-1}
            className="text-lg font-bold mb-2"
            style={{ color: "var(--color-text-main)", outline: "none" }}
          >
            3. Review &amp; Purchase
          </h2>
          <h3
            className="text-base font-bold"
            style={{ color: "var(--color-text-main)" }}
          >
            Order Items ({summary.itemCount})
          </h3>
          <OrderItems items={summary.items} />
        </div>

        {/* 2. Addresses & shipping method */}
        <div className="card p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex justify-between items-center mb-2">
              <h3
                className="text-sm font-bold"
                style={{ color: "var(--color-text-main)" }}
              >
                Shipping Address
              </h3>
              <button
                type="button"
                onClick={onEditAddress}
                className="text-xs font-semibold underline"
                style={{ color: "var(--color-accent)" }}
              >
                Edit<span className="sr-only"> addresses</span>
              </button>
            </div>
            <AddressBlock address={shippingAddress} />

            <h3
              className="text-sm font-bold mt-4 mb-2"
              style={{ color: "var(--color-text-main)" }}
            >
              Billing Address
            </h3>
            {billingAddress ? (
              <AddressBlock address={billingAddress} />
            ) : (
              <p
                className="text-sm"
                style={{ color: "var(--color-text-muted)" }}
              >
                Same as shipping address
              </p>
            )}
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <h3
                className="text-sm font-bold"
                style={{ color: "var(--color-text-main)" }}
              >
                Shipping Method
              </h3>
              <button
                type="button"
                onClick={onEditShipping}
                className="text-xs font-semibold underline"
                style={{ color: "var(--color-accent)" }}
              >
                Edit<span className="sr-only"> shipping method</span>
              </button>
            </div>
            <p
              className="text-sm font-medium"
              style={{ color: "var(--color-text-main)" }}
            >
              {shippingMethod.label}
              {shippingMethod.carrier ? ` (${shippingMethod.carrier})` : ""}
            </p>
            <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
              {shippingMethod.description}
            </p>
            <p
              className="text-xs font-semibold mt-1"
              style={{ color: "var(--color-text-main)" }}
            >
              Fee:{" "}
              {shippingMethod.price === 0
                ? "Free"
                : formatCurrency(shippingMethod.price)}
            </p>
          </div>
        </div>

        {/* 3. Payment Method */}
        <PaymentSection
          savedMethods={isLoggedIn ? mockSavedPaymentMethods : []}
          selectedMethodId={selectedPaymentId}
          onSelectMethodId={(id) => {
            setSelectedPaymentId(id);
            setCardErrors({});
          }}
          newCard={newCard}
          onNewCardChange={setNewCard}
          errors={cardErrors}
          onClearError={handleClearCardError}
          isLoggedIn={isLoggedIn}
        />
      </div>

      {/* Right Column: Order Summary (with Buy now directly below total) and Discount Code below */}
      <aside className="checkout-sidebar flex flex-col gap-6">
        {/* 4. Order Summary & Purchase Card */}
        <div className="card p-6 flex flex-col gap-5">
          <h3
            className="text-base font-bold"
            style={{ color: "var(--color-text-main)" }}
          >
            Order Summary
          </h3>
          <OrderTotals
            subtotal={summary.subtotal}
            discountCode={summary.discountCode}
            discountAmount={summary.discountAmount}
            shippingCost={summary.shippingCost}
            vatAmount={summary.vatAmount}
            total={summary.total}
          />

          {/* Terms and Conditions + Buy now directly beneath Total Amount */}
          <div
            className="pt-4 border-t flex flex-col gap-4"
            style={{ borderColor: "var(--color-frame)" }}
          >
            <div role="alert">
              {orderError && (
                <p
                  className="p-4 text-sm font-medium"
                  style={{
                    background: "var(--color-error-subtle)",
                    color: "var(--color-error)",
                    borderRadius: "var(--radius)",
                  }}
                >
                  ⚠ {orderError}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleBuyNowClick}
                disabled={isSubmitting}
                className="btn btn-primary w-full py-3 text-base font-bold"
              >
                {isSubmitting ? "Placing order…" : "Buy now"}
              </button>
            </div>

            <p
              className="text-xs text-center leading-relaxed"
              style={{ color: "var(--color-text-muted)" }}
            >
              By placing your order, you agree to our{" "}
              <Link
                href={ROUTES.terms}
                target="_blank"
                className="underline font-medium hover:text-primary"
              >
                Terms &amp; Conditions
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>{" "}
              and the withdrawal policy.
            </p>

            <div
              className="flex flex-col items-center gap-2 pt-3 border-t text-xs text-center"
              style={{
                borderColor: "var(--color-frame)",
                color: "var(--color-text-muted)",
              }}
            >
              <span className="flex items-center gap-1.5 font-medium">
                🔒 Guaranteed safe &amp; secure checkout
              </span>
              <CreditCardIcons size="sm" />
            </div>
          </div>
        </div>

        {/* 5. Discount code below Order Summary */}
        <DiscountCodeBox summary={summary} />
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Step 4 — Confirmation
// ---------------------------------------------------------------------------
function StepConfirmation({
  confirmation,
  isGuest,
}: {
  confirmation: Confirmation;
  isGuest: boolean;
}) {
  const { order } = confirmation;
  const paymentMethodLabel =
    confirmation.paymentMethod || order.paymentMethod || "Credit Card";
  const detectedBrand = /visa/i.test(paymentMethodLabel)
    ? "Visa"
    : /mastercard/i.test(paymentMethodLabel)
      ? "Mastercard"
      : /american express|amex/i.test(paymentMethodLabel)
        ? "American Express"
        : /maestro/i.test(paymentMethodLabel)
          ? "Maestro"
          : /discover/i.test(paymentMethodLabel)
            ? "Discover"
            : /diners/i.test(paymentMethodLabel)
              ? "Diners Club"
              : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="card p-8 flex flex-col items-center gap-5 text-center">
        <div
          aria-hidden="true"
          className="w-14 h-14 flex items-center justify-center text-2xl font-bold"
          style={{
            borderRadius: "var(--radius)",
            background: "var(--color-success-subtle)",
            color: "var(--color-success)",
          }}
        >
          ✓
        </div>
        <div>
          <h2
            id={STEP_HEADING_ID}
            tabIndex={-1}
            className="text-xl font-bold mb-1"
            style={{ color: "var(--color-text-main)", outline: "none" }}
          >
            Thank you for your order!
          </h2>
          <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
            We have received your order. A confirmation will be sent to{" "}
            {confirmation.email}.
          </p>
        </div>

        <div
          className="p-4 text-sm w-full max-w-sm"
          style={{
            background: "var(--color-surface-raised)",
            border: "1px solid var(--color-frame)",
            borderRadius: "var(--radius)",
          }}
        >
          <span
            className="text-xs uppercase tracking-wider font-semibold block mb-1"
            style={{ color: "var(--color-text-muted)" }}
          >
            Order Number
          </span>
          <strong
            className="text-xl font-bold"
            style={{ color: "var(--color-primary)" }}
          >
            {order.orderId}
          </strong>
        </div>
      </div>

      {/* Final order summary */}
      <div className="card p-6 flex flex-col gap-4">
        <h3
          className="text-base font-bold"
          style={{ color: "var(--color-text-main)" }}
        >
          Order Summary
        </h3>
        <OrderItems items={order.cartItems} />
        <OrderTotals
          subtotal={order.subtotal}
          discountCode={confirmation.discountCode}
          discountAmount={order.discountAmount}
          shippingCost={confirmation.shippingCost}
          vatAmount={confirmation.vatAmount}
          total={order.totalAmount}
          totalLabel={
            order.paymentStatus === "pending" ? "Order Total" : "Total Paid"
          }
        />
      </div>

      <div className="card p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h3
            className="text-sm font-bold mb-2"
            style={{ color: "var(--color-text-main)" }}
          >
            Shipping Address
          </h3>
          <AddressBlock address={order.shippingAddress} />
        </div>
        <div>
          <h3
            className="text-sm font-bold mb-2"
            style={{ color: "var(--color-text-main)" }}
          >
            Shipping Method
          </h3>
          <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
            {order.shippingMethod}
          </p>

          <h3
            className="text-sm font-bold mt-4 mb-2"
            style={{ color: "var(--color-text-main)" }}
          >
            Payment
          </h3>
          <div className="flex items-center gap-2">
            <span
              className="text-sm font-medium"
              style={{ color: "var(--color-text-main)" }}
            >
              {paymentMethodLabel}
            </span>
            <CreditCardIcons size="sm" brand={detectedBrand} />
          </div>
          {order.paymentStatus === "pending" && (
            <p
              className="text-xs mt-1"
              style={{ color: "var(--color-text-muted)" }}
            >
              Pending Accounting approval
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-center gap-3">
        <Link
          href={ROUTES.home}
          className={isGuest ? "btn btn-primary" : "btn btn-secondary"}
        >
          Continue shopping
        </Link>
        {!isGuest &&
          (order.paymentStatus === "pending" ? (
            // Saved in the shop (signed-in checkout): open the order itself
            <Link href={orderUrl(order.orderId)} className="btn btn-primary">
              View your order
            </Link>
          ) : (
            <Link href={ROUTES.account} className="btn btn-primary">
              Your account
            </Link>
          ))}
      </div>

      {isGuest && (
        <p
          className="text-xs text-center"
          style={{ color: "var(--color-text-muted)" }}
        >
          Want to track future orders effortlessly?{" "}
          <Link href={ROUTES.register} className="underline font-medium">
            Create an account
          </Link>
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Checkout Page
// ---------------------------------------------------------------------------
// Guests start with an address form pre-filled with the inferred default country (ui-spec §3.5 Step 1)
const createEmptyAddress = (country: string = DEFAULT_COUNTRY): Address => ({
  fullName: "",
  street: "",
  houseNumber: "",
  postcode: "",
  city: "",
  country,
});

const EMPTY_ADDRESS: Address = createEmptyAddress(DEFAULT_COUNTRY);

export default function CheckoutPage() {
  const [step, setStep] = useState<Step>(1);

  // Auth state: null until the browser session has been read.
  // TODO: replace the mock session with Admin & Identity `isAuthenticated`.
  const { data: session, isPending } = authClient.useSession();
  const isLoggedIn = isPending ? null : Boolean(session?.user);
  const [continuedAsGuest, setContinuedAsGuest] = useState(false);
  const isGuestMode = !isLoggedIn;
  // Unauthenticated customers see the gate until they choose "Continue as guest"
  const showGate = isLoggedIn === false && !continuedAsGuest;

  // Address form state: starts empty until a saved CRM address is loaded
  const [shippingAddress, setShippingAddress] =
    useState<Address>(EMPTY_ADDRESS);
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billingAddress, setBillingAddress] = useState<Address>(EMPTY_ADDRESS);
  const [guestEmail, setGuestEmail] = useState("");

  // Shipping options (Logistics) and the customer's selection
  const [shippingLoad, setShippingLoad] = useState<ShippingLoad>({
    status: "loading",
  });
  const [selectedShipping, setSelectedShipping] =
    useState<ShippingMethod | null>(null);

  // Cart items and totals, including the selected shipping cost and the applied discount code
  const summary = useCartSummary(selectedShipping?.price ?? 0);

  // Payment method selection and credit card details
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>("pm-1");
  const [newCard, setNewCard] = useState<CreditCardDetails>({
    cardholderName: "",
    cardNumber: "4242 4242 4242 4242",
    expiryDate: "12/28",
    cvv: "123",
    saveForFuture: false,
  });

  // Name on card automatically takes the name of the shipping address
  const [prevShippingName, setPrevShippingName] = useState(
    shippingAddress.fullName,
  );
  if (prevShippingName !== shippingAddress.fullName) {
    setPrevShippingName(shippingAddress.fullName);
    if (newCard.cardholderName !== shippingAddress.fullName) {
      setNewCard((prev) => ({
        ...prev,
        cardholderName: shippingAddress.fullName,
      }));
    }
  }

  const [prevIsLoggedIn, setPrevIsLoggedIn] = useState(isLoggedIn);
  if (prevIsLoggedIn !== isLoggedIn) {
    setPrevIsLoggedIn(isLoggedIn);
    if (isLoggedIn === false) {
      setSelectedPaymentId("new");
    } else if (isLoggedIn === true) {
      setSelectedPaymentId("pm-1");
    }
  }

  // Set once the order has been placed; drives Step 4
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const currentStep: Step = confirmation ? 4 : step;

  // Move focus to the new step's heading after Continue / Back (not on first load)
  const previousStep = useRef(currentStep);
  useEffect(() => {
    if (previousStep.current === currentStep) return;
    previousStep.current = currentStep;
    document.getElementById(STEP_HEADING_ID)?.focus();
  }, [currentStep]);

  // Ensure default country is inferred from browser language when addresses lack country
  useEffect(() => {
    queueMicrotask(() => {
      const defaultCountry = inferCountryFromBrowser();
      setShippingAddress((prev) =>
        prev.country ? prev : { ...prev, country: defaultCountry },
      );
      setBillingAddress((prev) =>
        prev.country ? prev : { ...prev, country: defaultCountry },
      );
    });
  }, []);

  const handleContinueAsGuest = () => {
    const defaultCountry = inferCountryFromBrowser();
    setShippingAddress(createEmptyAddress(defaultCountry));
    setBillingAddress(createEmptyAddress(defaultCountry));
    setBillingSameAsShipping(true);
    setGuestEmail("");
    setSelectedPaymentId("new");
    setStep(1);
    setContinuedAsGuest(true);
  };

  const loadShippingMethods = (country?: string, postcode?: string) => {
    setShippingLoad({ status: "loading" });
    fetchShippingMethods({ country, postcode })
      .then((methods) => {
        setShippingLoad({ status: "ready", methods });
        // Pre-select the first option, as long as the customer has not chosen one yet
        setSelectedShipping((current) => current ?? methods[0] ?? null);
      })
      .catch(() => setShippingLoad({ status: "error" }));
  };

  const goToShipping = () => {
    setStep(2);
    if (shippingLoad.status !== "ready") {
      loadShippingMethods(shippingAddress.country, shippingAddress.postcode);
    }
  };

  /** Sends `checkoutData` to Accounting (payment assumed settled) and shows the confirmation. */
  const handlePlaceOrder = async () => {
    if (!summary || !selectedShipping) return;

    let paymentMethodLabel = "Credit Card";
    if (!isGuestMode && selectedPaymentId !== "new") {
      const saved = mockSavedPaymentMethods.find(
        (m) => m.id === selectedPaymentId,
      );
      paymentMethodLabel = saved
        ? `${saved.brand} ending in •••• ${saved.last4}`
        : "Credit Card";
    } else {
      const brand = detectCardBrand(newCard.cardNumber);
      const digits = newCard.cardNumber.replace(/\D/g, "");
      const last4 = digits.slice(-4) || "••••";
      paymentMethodLabel = `${brand === "generic" ? "Card" : brand} ending in •••• ${last4}`;
    }

    const shippingMethodCode =
      selectedShipping.code ||
      (selectedShipping.id === "express-delivery" ? "EXPRESS" : "STANDARD");

    const appliedCode = summary.discount?.valid
      ? summary.discountCode
      : summary.discountAmount > 0
        ? summary.discountCode
        : null;
    const isPromotion = summary.discount?.appliedBy === "promotion";
    const eventDiscountCode = isPromotion ? null : appliedCode;

    const order = await submitCheckoutOrder(
      {
        // The server takes the customer from the session; never a sample ID
        customerId: null,
        guestEmail: isGuestMode ? guestEmail.trim() : null,
        shippingAddress,
        billingAddress: billingSameAsShipping
          ? shippingAddress
          : billingAddress,
        shippingMethod: selectedShipping.label,
        shippingMethodCode,
        paymentMethod: paymentMethodLabel,
        cartItems: summary.items,
        subtotal: summary.subtotal,
        discountCode: eventDiscountCode,
        discountAmount: summary.discountAmount,
        totalAmount: summary.total,
        currency: "EUR",
      },
      !isGuestMode,
    );

    setConfirmation({
      order,
      // The signed-in customer's own email (not the sample customer's)
      email: isGuestMode ? guestEmail.trim() : (session?.user?.email ?? ""),
      discountCode: isPromotion
        ? summary.discount?.promotion?.name || "Promotion"
        : appliedCode,
      shippingCost: summary.shippingCost,
      vatAmount: summary.vatAmount,
      paymentMethod: paymentMethodLabel,
    });

    // Notify Marketing of order placement (records redemption if discount applied; omitted if automatic promotion won, MAR-21)
    recordOrderPlacedEvent({
      orderId: order.orderId,
      // Saved orders carry the real customer ID; preview orders have none
      customerId: order.customerId ?? null,
      guestEmail: isGuestMode ? guestEmail.trim() : null,
      items: summary.items,
      total: summary.total,
      currency: "EUR",
      discountCode: eventDiscountCode,
      attributionToken: getAttributionToken(),
    }).catch((err) =>
      console.warn("Failed to notify Marketing of order placed:", err),
    );
  };

  // The cart is emptied and attribution token is consumed once the confirmation is on screen (ui-spec §3.5 Step 4)
  useEffect(() => {
    if (confirmation) {
      clearCart();
      clearAttributionToken();
    }
  }, [confirmation]);

  const isLoading = isLoggedIn === null || summary === null;
  const isCartEmpty = summary !== null && summary.items.length === 0;

  return (
    <div
      className={`mx-auto px-4 py-8 ${currentStep === 3 ? "max-w-screen-xl" : "max-w-3xl"}`}
    >
      <h1
        className="text-2xl font-bold mb-6"
        style={{ color: "var(--color-text-main)" }}
      >
        Checkout
      </h1>

      {confirmation ? (
        <>
          <ProgressBar currentStep={4} />
          <StepConfirmation confirmation={confirmation} isGuest={isGuestMode} />
        </>
      ) : isLoading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <span className="sr-only" role="status">
            Loading checkout…
          </span>
          <div className="skeleton" style={{ height: "28px" }} />
          <div className="skeleton" style={{ height: "320px" }} />
        </div>
      ) : isCartEmpty ? (
        <div className="card flex flex-col items-center gap-4 p-8 text-center">
          <p className="text-lg" style={{ color: "var(--color-text-muted)" }}>
            Your cart is empty. Add a product before you check out.
          </p>
          <Link href={ROUTES.home} className="btn btn-primary">
            Start shopping
          </Link>
        </div>
      ) : (
        <>
          <ProgressBar currentStep={step} />

          {showGate ? (
            <CheckoutGate onContinueAsGuest={handleContinueAsGuest} />
          ) : (
            <>
              {step === 1 && (
                <StepAddress
                  shippingAddress={shippingAddress}
                  setShippingAddress={setShippingAddress}
                  billingSameAsShipping={billingSameAsShipping}
                  setBillingSameAsShipping={setBillingSameAsShipping}
                  billingAddress={billingAddress}
                  setBillingAddress={setBillingAddress}
                  guestEmail={guestEmail}
                  setGuestEmail={setGuestEmail}
                  isGuest={isGuestMode}
                  onContinue={goToShipping}
                />
              )}

              {step === 2 && (
                <StepShipping
                  shippingLoad={shippingLoad}
                  selectedMethod={selectedShipping}
                  setSelectedMethod={setSelectedShipping}
                  summary={summary}
                  onRetry={loadShippingMethods}
                  onBack={() => setStep(1)}
                  onContinue={() => setStep(3)}
                />
              )}

              {step === 3 && selectedShipping && (
                <StepReview
                  summary={summary}
                  shippingAddress={shippingAddress}
                  billingAddress={billingSameAsShipping ? null : billingAddress}
                  shippingMethod={selectedShipping}
                  selectedPaymentId={selectedPaymentId}
                  setSelectedPaymentId={setSelectedPaymentId}
                  newCard={newCard}
                  setNewCard={setNewCard}
                  isLoggedIn={!isGuestMode}
                  onEditAddress={() => setStep(1)}
                  onEditShipping={goToShipping}
                  onPlaceOrder={handlePlaceOrder}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
