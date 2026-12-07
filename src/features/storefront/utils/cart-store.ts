"use client";

/**
 * Cart store — the customer's cart, kept in the browser.
 *
 * The cart lives in localStorage so it survives page navigation and reloads,
 * and is shared by the header badge, product page, cart and checkout.
 * Only product ids, variations and quantities are stored; names and prices
 * are read from the mock catalogue. Marketplace catalog products are not in it,
 * so their lines also keep a display snapshot (name, seller, price, image) taken
 * when they were added; checkout re-reads the real price on the server.
 * Replace the read/write functions with the Cart API once it is connected;
 * keep the hook and action names.
 */

import { useMemo, useSyncExternalStore } from "react";
import { getProductById } from "@/features/storefront/data/products";
import {
  CheckoutCartItem,
  VariantPair,
} from "@/features/storefront/types/checkout";
import {
  CartLine,
  CartLineSnapshot,
} from "@/features/storefront/types/product";
import {
  DiscountResult,
  evaluateDiscountCode,
} from "@/features/storefront/utils/mock-api";
import { includedVat, roundMoney } from "@/features/storefront/utils/pricing";
import {
  restoredCartLine,
  type ServerCartItemDisplay,
} from "@/features/storefront/utils/catalog-product";

export const MAX_QUANTITY = 99;
const MAX_SERVER_SYNC_ITEMS = 100;

export interface CartState {
  lines: CartLine[];
  /** Discount code the customer applied, shared by cart and checkout */
  discountCode: string | null;
  /** Authoritative validation result from Marketing API */
  appliedDiscount: DiscountResult | null;
  /** Signed-in user ID owning restored server-backed cart lines */
  ownerUserId?: string | null;
}

const STORAGE_KEY = "storefront.cart";
const CHANGE_EVENT = "storefront:cart-change";
const EMPTY_CART: CartState = {
  lines: [],
  discountCode: null,
  appliedDiscount: null,
};

// useSyncExternalStore needs the same object back while nothing changed,
// so the parsed state is cached against the raw stored string.
let cachedRaw: string | null = null;
let cachedState: CartState = EMPTY_CART;
let authenticatedUserId: string | null = null;
let initializedUserId: string | null = null;
let sessionGeneration = 0;
let cartRevision = 0;
let removedOfferItemIdsDuringSync = new Set<string>();
let editedOfferItemIdsDuringSync = new Set<string>();

interface ServerCartItem {
  offerItemId: string;
  productId: string;
  quantity: number;
  /** Name, seller, price, options and image from the catalog (display only) */
  display?: ServerCartItemDisplay;
}

interface ServerCartResponse {
  data?: {
    id: string;
    customerId: string;
    currency: string;
    items: ServerCartItem[];
  };
}

function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.floor(quantity)));
}

/** A stored snapshot, or undefined when it is missing or malformed. */
function parseSnapshot(value: unknown): CartLineSnapshot | undefined {
  if (!value || typeof value !== "object") return undefined;
  const s = value as Record<string, unknown>;
  if (
    typeof s.name !== "string" ||
    typeof s.sellerName !== "string" ||
    typeof s.category !== "string" ||
    typeof s.price !== "number" ||
    !Number.isFinite(s.price) ||
    s.price < 0 ||
    (s.image !== null && typeof s.image !== "string")
  ) {
    return undefined;
  }
  return {
    name: s.name,
    sellerName: s.sellerName,
    category: s.category,
    price: s.price,
    image: s.image as string | null,
  };
}

function parseState(raw: string | null): CartState {
  if (!raw) return EMPTY_CART;
  try {
    const parsed = JSON.parse(raw) as Partial<CartState>;
    const lines = Array.isArray(parsed.lines)
      ? parsed.lines
          .filter(
            (line) =>
              line &&
              typeof line.productId === "string" &&
              typeof line.lineId === "string",
          )
          .map((line) => ({
            lineId: line.lineId,
            productId: line.productId,
            ...(typeof line.offerItemId === "string" && line.offerItemId
              ? { offerItemId: line.offerItemId }
              : {}),
            variation:
              typeof line.variation === "string" ? line.variation : null,
            quantity: clampQuantity(Number(line.quantity)),
            ...(parseSnapshot(line.snapshot)
              ? { snapshot: parseSnapshot(line.snapshot) }
              : {}),
          }))
      : [];
    return {
      lines,
      discountCode:
        typeof parsed.discountCode === "string" ? parsed.discountCode : null,
      appliedDiscount:
        parsed.appliedDiscount &&
        typeof parsed.appliedDiscount === "object" &&
        typeof parsed.appliedDiscount.valid === "boolean"
          ? (parsed.appliedDiscount as DiscountResult)
          : null,
      ownerUserId:
        typeof parsed.ownerUserId === "string" ? parsed.ownerUserId : null,
    };
  } catch {
    return EMPTY_CART; // unreadable data — start with an empty cart
  }
}

function readState(): CartState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedState; // storage blocked — the cart lives in memory for this page
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseState(raw);
  }
  return cachedState;
}

function writeState(next: CartState, syncToServer = false): void {
  cachedState = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, cachedRaw);
  } catch {
    // storage blocked — keep the in-memory copy
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  if (syncToServer) {
    cartRevision += 1;
    if (authenticatedUserId) {
      void pushCartToServer(next.lines, sessionGeneration);
    }
  }
}

async function pushCartToServer(
  lines: CartLine[],
  generation = sessionGeneration,
): Promise<void> {
  if (!authenticatedUserId || generation !== sessionGeneration) return;
  const boundedLines = lines.slice(0, MAX_SERVER_SYNC_ITEMS);
  try {
    await fetch("/api/v1/storefront/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: boundedLines.map((line) => ({
          ...(line.offerItemId ? { offerItemId: line.offerItemId } : {}),
          productId: line.productId,
          variation: line.variation,
          quantity: line.quantity,
        })),
      }),
    });
  } catch {
    // Keep local cart state if server sync fails
  }
}

/**
 * Updates the active signed-in user for server cart sync. When signed in,
 * loads/provisions the customer's server cart via getOrCreateCustomer and
 * merges any server-stored items into the local store.
 */
export async function syncCartSession(userId: string | null): Promise<void> {
  if (!userId) {
    authenticatedUserId = null;
    initializedUserId = null;
    sessionGeneration += 1;
    removedOfferItemIdsDuringSync.clear();
    editedOfferItemIdsDuringSync.clear();
    if (readState().ownerUserId) {
      writeState(EMPTY_CART, false);
    }
    return;
  }
  if (authenticatedUserId === userId && initializedUserId === userId) {
    return;
  }
  if (authenticatedUserId !== userId) {
    authenticatedUserId = userId;
    initializedUserId = null;
    sessionGeneration += 1;
  }

  const generation = sessionGeneration;
  const startRevision = cartRevision;
  removedOfferItemIdsDuringSync = new Set<string>();
  editedOfferItemIdsDuringSync = new Set<string>();

  try {
    const response = await fetch("/api/v1/storefront/cart", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (generation !== sessionGeneration || !response.ok) return;
    const payload = (await response.json()) as ServerCartResponse;
    if (generation !== sessionGeneration) return;

    initializedUserId = userId;
    const serverItems = payload.data?.items ?? [];
    const rawCurrent = readState();
    const current =
      rawCurrent.ownerUserId && rawCurrent.ownerUserId !== userId
        ? EMPTY_CART
        : rawCurrent;

    if (serverItems.length === 0) {
      if (current.lines.some((line) => Boolean(line.offerItemId))) {
        await pushCartToServer(current.lines, generation);
      }
      if (current.ownerUserId !== userId) {
        writeState({ ...current, ownerUserId: userId }, false);
      }
      return;
    }

    const editedDuringFetch = cartRevision !== startRevision;
    const mergedLines = [...current.lines];
    const serverOfferIds = new Set(serverItems.map((item) => item.offerItemId));
    let changedFromServer = current.ownerUserId !== userId;

    for (const serverItem of serverItems) {
      if (
        editedDuringFetch &&
        removedOfferItemIdsDuringSync.has(serverItem.offerItemId)
      ) {
        continue;
      }
      const existingIndex = mergedLines.findIndex(
        (line) => line.offerItemId === serverItem.offerItemId,
      );
      const serverQty = clampQuantity(serverItem.quantity);
      // Lines restored from the server have no browser snapshot: build it from
      // the catalog data the server sends, so the cart can show them.
      const restored = serverItem.display
        ? restoredCartLine(serverItem.display)
        : null;
      if (existingIndex === -1) {
        const variation = restored?.variation ?? null;
        const preferredId = `${serverItem.productId}::${variation ?? ""}`;
        const idTaken = mergedLines.some((line) => line.lineId === preferredId);
        mergedLines.push({
          lineId: idTaken
            ? `${serverItem.productId}::${serverItem.offerItemId}`
            : preferredId,
          productId: serverItem.productId,
          offerItemId: serverItem.offerItemId,
          variation,
          quantity: serverQty,
          ...(restored ? { snapshot: restored.snapshot } : {}),
        });
        changedFromServer = true;
        continue;
      }
      if (restored && !mergedLines[existingIndex].snapshot) {
        mergedLines[existingIndex] = {
          ...mergedLines[existingIndex],
          variation: mergedLines[existingIndex].variation ?? restored.variation,
          snapshot: restored.snapshot,
        };
        changedFromServer = true;
      }
      if (
        !editedOfferItemIdsDuringSync.has(serverItem.offerItemId) &&
        mergedLines[existingIndex].quantity !== serverQty
      ) {
        mergedLines[existingIndex] = {
          ...mergedLines[existingIndex],
          quantity: serverQty,
        };
        changedFromServer = true;
      }
    }

    if (changedFromServer) {
      writeState(
        { ...current, lines: mergedLines, ownerUserId: userId },
        false,
      );
    }

    const hasLocalOnlyOfferItems = mergedLines.some(
      (line) =>
        Boolean(line.offerItemId) && !serverOfferIds.has(line.offerItemId!),
    );
    if (hasLocalOnlyOfferItems || editedDuringFetch) {
      await pushCartToServer(mergedLines, generation);
    }
  } catch {
    // Fallback to localStorage cart when offline
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange); // changes made in another tab
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
export function addToCart(
  productId: string,
  variation: string | null,
  quantity: number,
  offerItemId?: string,
  snapshot?: CartLineSnapshot,
): void {
  const state = readState();
  const lineId = `${productId}::${variation ?? ""}`;
  const existing = state.lines.find(
    (line) =>
      (offerItemId && line.offerItemId === offerItemId) ||
      line.lineId === lineId,
  );
  const editedOfferId = offerItemId ?? existing?.offerItemId;
  if (editedOfferId) {
    editedOfferItemIdsDuringSync.add(editedOfferId);
  }
  const lines = existing
    ? state.lines.map((line) =>
        line.lineId === existing.lineId
          ? {
              ...line,
              ...(offerItemId ? { offerItemId } : {}),
              ...(snapshot ? { snapshot } : {}),
              quantity: clampQuantity(line.quantity + quantity),
            }
          : line,
      )
    : [
        ...state.lines,
        {
          lineId,
          productId,
          ...(offerItemId ? { offerItemId } : {}),
          variation,
          quantity: clampQuantity(quantity),
          ...(snapshot ? { snapshot } : {}),
        },
      ];
  writeState({ ...state, lines }, true);
}

export function setLineQuantity(lineId: string, quantity: number): void {
  const state = readState();
  const target = state.lines.find((line) => line.lineId === lineId);
  if (target?.offerItemId) {
    editedOfferItemIdsDuringSync.add(target.offerItemId);
  }
  writeState(
    {
      ...state,
      lines: state.lines.map((line) =>
        line.lineId === lineId
          ? { ...line, quantity: clampQuantity(quantity) }
          : line,
      ),
    },
    true,
  );
}

export function removeLine(lineId: string): void {
  const state = readState();
  const target = state.lines.find((line) => line.lineId === lineId);
  if (target?.offerItemId) {
    removedOfferItemIdsDuringSync.add(target.offerItemId);
  }
  writeState(
    {
      ...state,
      lines: state.lines.filter((line) => line.lineId !== lineId),
    },
    true,
  );
}

export function setCartDiscount(
  code: string | null,
  appliedDiscount: DiscountResult | null = null,
): void {
  const state = readState();
  writeState({
    ...state,
    discountCode: code,
    appliedDiscount: code && appliedDiscount?.valid ? appliedDiscount : null,
  });
}

export function setCartDiscountCode(code: string | null): void {
  setCartDiscount(code, null);
}

export function clearCart(): void {
  writeState(EMPTY_CART, true);
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------
/** The stored cart, or `null` during server rendering and hydration (not read yet). */
export function useCart(): CartState | null {
  return useSyncExternalStore<CartState | null>(
    subscribe,
    readState,
    () => null,
  );
}

export interface CartSummary {
  items: CheckoutCartItem[];
  /** Sum of all quantities — the number on the header badge */
  itemCount: number;
  subtotal: number;
  discountCode: string | null;
  /** Result for `discountCode` against the current cart; null when no code is applied */
  discount: DiscountResult | null;
  /** Amount actually deducted (0 when there is no valid code) */
  discountAmount: number;
  shippingCost: number;
  /** VAT portion contained in `total` */
  vatAmount: number;
  total: number;
}

export function parseVariationPairs(variation?: string | null): VariantPair[] {
  if (!variation) return [];
  return variation
    .split(",")
    .map((part) => {
      const idx = part.indexOf(":");
      if (idx === -1) return { key: "Option", value: part.trim() };
      return {
        key: part.slice(0, idx).trim(),
        value: part.slice(idx + 1).trim(),
      };
    })
    .filter((p) => Boolean(p.key && p.value));
}

export function summariseCart(state: CartState, shippingCost = 0): CartSummary {
  const items: CheckoutCartItem[] = [];
  for (const line of state.lines) {
    const mock = getProductById(line.productId);
    // Mock products are read from the mock catalogue; catalog products from
    // the snapshot saved when they were added.
    const shown = mock
      ? {
          name: mock.name,
          sellerName: mock.sellerName,
          category: mock.category,
          price: mock.price,
          image: mock.images[0] ?? null,
        }
      : line.snapshot;
    if (!shown) continue; // unknown product without a snapshot
    const variants = parseVariationPairs(line.variation);
    items.push({
      itemId: line.lineId,
      productId: line.productId,
      ...(line.offerItemId ? { offerItemId: line.offerItemId } : {}),
      categoryId: shown.category,
      productName: shown.name,
      sellerName: shown.sellerName,
      thumbnailUrl: shown.image ?? "",
      variation: line.variation,
      variants: variants.length > 0 ? variants : null,
      unitPrice: shown.price,
      quantity: line.quantity,
      lineTotal: roundMoney(shown.price * line.quantity),
    });
  }

  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.lineTotal, 0),
  );
  let discount: DiscountResult | null = null;
  if (state.discountCode) {
    if (state.appliedDiscount && state.appliedDiscount.valid) {
      discount = state.appliedDiscount;
    } else {
      discount = evaluateDiscountCode(
        state.discountCode,
        subtotal,
        shippingCost,
      );
    }
  }
  const discountAmount = discount?.valid ? discount.discountTotal : 0;
  const total = roundMoney(
    Math.max(0, subtotal - discountAmount + shippingCost),
  );

  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    discountCode: state.discountCode,
    discount,
    discountAmount,
    shippingCost,
    vatAmount: includedVat(total),
    total,
  };
}

/** Cart items and totals, re-calculated whenever the cart changes; `null` until the cart has been read. */
export function useCartSummary(shippingCost = 0): CartSummary | null {
  const state = useCart();
  return useMemo(
    () => (state ? summariseCart(state, shippingCost) : null),
    [state, shippingCost],
  );
}
