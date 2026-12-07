"use client";

/**
 * Cart Page — ui-spec §3.4
 *
 * Client component: quantity updates, item removal, discount code and totals
 * all react immediately to the browser cart (src/lib/cart-store).
 *
 * Data sources (mock until the backend is connected):
 *   - Cart lines:     browser cart
 *   - Product data:   src/data/products (Marketplace)
 *   - Discount codes: src/lib/mock-api → validateDiscountCode (Marketing)
 *   - VAT rate:       src/lib/pricing (Accounting)
 */

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { isUnoptimizedImage } from "@/features/storefront/utils/image-src";
import DiscountCodeBox from "@/features/storefront/components/DiscountCodeBox";
import QuantityControl from "@/features/storefront/components/QuantityControl";
import CreditCardIcons from "@/features/storefront/components/CreditCardIcons";
import {
  removeLine,
  setLineQuantity,
  useCartSummary,
} from "@/features/storefront/utils/cart-store";
import { useMockSession } from "@/features/storefront/utils/mock-session";
import {
  VAT_PERCENT_LABEL,
  formatCurrency,
} from "@/features/storefront/utils/pricing";
import {
  ROUTES,
  loginWithReturn,
  productUrl,
} from "@/features/storefront/utils/routes";

// ---------------------------------------------------------------------------
// Sub-component: Loading skeleton (cart not read from the browser yet)
// ---------------------------------------------------------------------------
function CartSkeleton() {
  return (
    <div className="flex flex-col lg:flex-row gap-8" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your cart…
      </span>
      <div className="flex-1 flex flex-col gap-4">
        {[1, 2, 3].map((n) => (
          <div key={n} className="skeleton" style={{ height: "88px" }} />
        ))}
      </div>
      <div className="skeleton cart-summary" style={{ height: "260px" }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cart Page
// ---------------------------------------------------------------------------
export default function CartPage() {
  const summary = useCartSummary();
  const isLoggedIn = useMockSession(); // TODO: replace with Admin & Identity `isAuthenticated`
  const [removedMessage, setRemovedMessage] = useState("");

  // Roving focus state for WAI-ARIA Grid pattern (ui-spec §7):
  // row: 0 .. summary.items.length - 1
  // col: 0 = Product Link, 1 = Decrease (−), 2 = Increase (+), 3 = Remove (✕)
  const [focusedCoord, setFocusedCoord] = useState<{
    row: number;
    col: number;
  }>({ row: 0, col: 0 });
  const activeRow =
    summary && summary.items.length > 0
      ? Math.min(focusedCoord.row, summary.items.length - 1)
      : 0;

  const focusCell = (r: number, c: number) => {
    setFocusedCoord({ row: r, col: c });
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-cart-grid="${r}-${c}"]`,
      );
      el?.focus();
    });
  };

  const handleGridKeyDown = (
    e: React.KeyboardEvent,
    row: number,
    col: number,
  ) => {
    if (!summary || summary.items.length === 0) return;
    const maxRow = summary.items.length - 1;
    let nextRow = row;
    let nextCol = col;
    let handled = false;

    switch (e.key) {
      case "ArrowDown":
        if (nextRow < maxRow) {
          nextRow += 1;
          handled = true;
        }
        break;
      case "ArrowUp":
        if (nextRow > 0) {
          nextRow -= 1;
          handled = true;
        }
        break;
      case "ArrowRight":
        if (nextCol < 3) {
          nextCol += 1;
          handled = true;
        }
        break;
      case "ArrowLeft":
        if (nextCol > 0) {
          nextCol -= 1;
          handled = true;
        }
        break;
      default:
        break;
    }

    if (handled) {
      e.preventDefault();
      focusCell(nextRow, nextCol);
    }
  };

  const isCellFocused = (r: number, c: number) =>
    activeRow === r && focusedCoord.col === c;
  const getTabIndex = (r: number, c: number) => (isCellFocused(r, c) ? 0 : -1);

  const handleRemove = (
    itemId: string,
    productName: string,
    rowIndex: number,
  ) => {
    removeLine(itemId);
    setRemovedMessage(`${productName} was removed from your cart.`);
    const remainingCount = (summary?.items.length ?? 1) - 1;
    if (remainingCount > 0) {
      const nextRow = Math.min(rowIndex, remainingCount - 1);
      setFocusedCoord({ row: nextRow, col: 3 });
      setTimeout(() => {
        focusCell(nextRow, 3);
      }, 50);
    }
  };

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8">
      <h1
        className="text-2xl font-bold mb-6"
        style={{ color: "var(--color-text-main)" }}
      >
        Your Cart
      </h1>

      {/* Announces removals to screen readers */}
      <p className="sr-only" role="status">
        {removedMessage}
      </p>

      {summary === null ? (
        <CartSkeleton />
      ) : summary.items.length === 0 ? (
        /* ── Empty cart state ── */
        <div className="card flex flex-col items-center gap-4 p-10 text-center max-w-lg mx-auto">
          <div
            aria-hidden="true"
            className="w-14 h-14 flex items-center justify-center rounded-full"
            style={{
              background: "var(--color-primary-subtle)",
              color: "var(--color-primary)",
            }}
          >
            <svg
              className="w-7 h-7"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
              />
            </svg>
          </div>
          <div>
            <h2
              className="text-lg font-bold mb-1"
              style={{ color: "var(--color-text-main)" }}
            >
              Your cart is empty
            </h2>
            <p
              className="text-sm max-w-sm"
              style={{ color: "var(--color-text-muted)" }}
            >
              Looks like you haven&apos;t added anything yet. Browse our
              catalogue to find something you&apos;ll love.
            </p>
          </div>
          <Link href={ROUTES.catalogue} className="btn btn-primary mt-1">
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-8">
          {/* ── Left: cart items + discount code ── */}
          <div className="flex-1 flex flex-col gap-6" style={{ minWidth: 0 }}>
            <div className="card overflow-x-auto">
              <table
                role="grid"
                aria-label="Items in your cart"
                aria-rowcount={summary.items.length + 1}
                aria-colcount={6}
                className="w-full text-sm border-collapse"
              >
                <caption className="sr-only">Items in your cart</caption>
                <thead>
                  <tr
                    role="row"
                    aria-rowindex={1}
                    className="border-b text-left"
                    style={{ color: "var(--color-text-muted)" }}
                  >
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={1}
                      className="p-4 font-medium"
                    >
                      Product
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={2}
                      className="p-4 font-medium hidden md:table-cell"
                    >
                      Seller
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={3}
                      className="p-4 font-medium text-right hidden sm:table-cell"
                    >
                      Unit price
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={4}
                      className="p-4 font-medium text-center"
                    >
                      Quantity
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={5}
                      className="p-4 font-medium text-right"
                    >
                      Total
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      aria-colindex={6}
                      className="p-4 font-medium text-center"
                    >
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {summary.items.map((item, index) => (
                    <tr
                      key={item.itemId}
                      role="row"
                      aria-rowindex={index + 2}
                      className="border-b transition-colors hover:bg-slate-50/70"
                    >
                      {/* Thumbnail + name + variation */}
                      <td role="gridcell" aria-colindex={1} className="p-4">
                        <div className="flex items-center gap-3">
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
                                unoptimized={isUnoptimizedImage(
                                  item.thumbnailUrl,
                                )}
                              />
                            )}
                          </div>
                          <div>
                            <Link
                              href={productUrl(item.productId)}
                              className="font-semibold"
                              style={{ color: "var(--color-text-main)" }}
                              tabIndex={getTabIndex(index, 0)}
                              data-cart-grid={`${index}-0`}
                              onFocus={() =>
                                setFocusedCoord({ row: index, col: 0 })
                              }
                              onKeyDown={(e) => handleGridKeyDown(e, index, 0)}
                            >
                              {item.productName}
                            </Link>
                            {item.variants && item.variants.length > 0 ? (
                              <div className="flex flex-wrap gap-1 mt-1">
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
                                className="text-xs mt-1"
                                style={{ color: "var(--color-text-muted)" }}
                              >
                                {item.variation}
                              </p>
                            ) : null}
                            <p
                              className="text-xs mt-1 sm:hidden"
                              style={{ color: "var(--color-text-muted)" }}
                            >
                              {formatCurrency(item.unitPrice)} each
                            </p>
                          </div>
                        </div>
                      </td>
                      <td
                        role="gridcell"
                        aria-colindex={2}
                        className="p-4 hidden md:table-cell"
                        style={{ color: "var(--color-text-muted)" }}
                      >
                        {item.sellerName}
                      </td>
                      <td
                        role="gridcell"
                        aria-colindex={3}
                        className="p-4 text-right hidden sm:table-cell"
                      >
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td
                        role="gridcell"
                        aria-colindex={4}
                        className="p-4 text-center"
                      >
                        <QuantityControl
                          value={item.quantity}
                          onChange={(quantity) =>
                            setLineQuantity(item.itemId, quantity)
                          }
                          label={`Quantity for ${item.productName}`}
                          decreaseTabIndex={getTabIndex(index, 1)}
                          increaseTabIndex={getTabIndex(index, 2)}
                          inputTabIndex={-1}
                          decreaseDataAttr={`${index}-1`}
                          increaseDataAttr={`${index}-2`}
                          onDecreaseKeyDown={(e) =>
                            handleGridKeyDown(e, index, 1)
                          }
                          onIncreaseKeyDown={(e) =>
                            handleGridKeyDown(e, index, 2)
                          }
                          onDecreaseFocus={() =>
                            setFocusedCoord({ row: index, col: 1 })
                          }
                          onIncreaseFocus={() =>
                            setFocusedCoord({ row: index, col: 2 })
                          }
                        />
                      </td>
                      <td
                        role="gridcell"
                        aria-colindex={5}
                        className="p-4 text-right font-semibold"
                      >
                        {formatCurrency(item.lineTotal)}
                      </td>
                      <td
                        role="gridcell"
                        aria-colindex={6}
                        className="p-4 text-center"
                      >
                        <button
                          type="button"
                          aria-label={`Remove ${item.productName} from cart`}
                          tabIndex={getTabIndex(index, 3)}
                          data-cart-grid={`${index}-3`}
                          onFocus={() =>
                            setFocusedCoord({ row: index, col: 3 })
                          }
                          onKeyDown={(e) => handleGridKeyDown(e, index, 3)}
                          onClick={() =>
                            handleRemove(item.itemId, item.productName, index)
                          }
                          className="rounded-md px-3 py-2 text-base transition-colors hover:bg-red-50"
                          style={{ color: "var(--color-error)" }}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <DiscountCodeBox summary={summary} />
          </div>

          {/* ── Right: order summary ── */}
          <aside
            className="card cart-summary p-6 lg:sticky lg:top-6 lg:self-start"
            aria-labelledby="order-summary-heading"
          >
            <h2
              id="order-summary-heading"
              className="text-base font-bold mb-4"
              style={{ color: "var(--color-text-main)" }}
            >
              Order Summary
            </h2>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between">
                <dt style={{ color: "var(--color-text-muted)" }}>
                  Subtotal ({summary.itemCount}{" "}
                  {summary.itemCount === 1 ? "item" : "items"}){" "}
                  <span className="text-xs font-normal">
                    (incl. {VAT_PERCENT_LABEL} VAT)
                  </span>
                </dt>
                <dd className="font-medium">
                  {formatCurrency(summary.subtotal)}
                </dd>
              </div>
              {summary.discountAmount > 0 && (
                <div className="flex justify-between">
                  <dt style={{ color: "var(--color-text-muted)" }}>
                    Discount ({summary.discountCode})
                  </dt>
                  <dd
                    className="font-medium"
                    style={{ color: "var(--color-success)" }}
                  >
                    −{formatCurrency(summary.discountAmount)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt style={{ color: "var(--color-text-muted)" }}>
                  Included VAT ({VAT_PERCENT_LABEL})
                </dt>
                <dd style={{ color: "var(--color-text-muted)" }}>
                  {formatCurrency(summary.vatAmount)}
                </dd>
              </div>
              <div className="flex justify-between border-t pt-3 text-base font-bold">
                <dt>Total</dt>
                <dd style={{ color: "var(--color-primary)" }}>
                  {formatCurrency(summary.total)}
                </dd>
              </div>
            </dl>
            <p
              className="text-xs mt-2"
              style={{ color: "var(--color-text-muted)" }}
            >
              All item prices and subtotal include statutory {VAT_PERCENT_LABEL}{" "}
              VAT. Shipping is calculated at checkout.
            </p>

            <Link
              href={ROUTES.checkout}
              className="btn btn-primary w-full mt-4"
            >
              Proceed to checkout
            </Link>
            <Link
              href={ROUTES.catalogue}
              className="btn btn-secondary w-full mt-2"
            >
              Continue shopping
            </Link>

            {/* Optional login prompt — only for customers who are not signed in */}
            {isLoggedIn === false && (
              <p
                className="mt-3 text-xs text-center"
                style={{ color: "var(--color-text-muted)" }}
              >
                Have an account?{" "}
                <Link
                  href={loginWithReturn(ROUTES.cart)}
                  className="underline font-medium"
                >
                  Sign in
                </Link>{" "}
                for a faster checkout.
              </p>
            )}

            {/* Accepted payment methods */}
            <div
              className="flex flex-col items-center gap-2 mt-4 pt-4 border-t text-center"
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
          </aside>
        </div>
      )}
    </div>
  );
}
