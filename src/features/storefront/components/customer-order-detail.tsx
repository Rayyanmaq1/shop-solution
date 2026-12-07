/**
 * CustomerOrderDetail — one of the signed-in customer's orders: purchased
 * lines, totals, delivery and payment. Server component; data comes from
 * `getMyOrder`, which has already checked ownership.
 *
 * Every amount is the value stored on the order, line, discount, payment or
 * refund record. Nothing is recalculated here. Thumbnails are the current
 * catalog photo (Marketplace); the invoice panel only reflects what
 * Accounting has issued.
 */

import Link from "next/link";
import { Card } from "@/shared/components/ui/card";
import type {
  CustomerOrderDetail as CustomerOrderDetailData,
  CustomerOrderInvoice,
  CustomerOrderPayment,
  CustomerPaymentState,
} from "../types/customer-order";
import type { OrderDelivery } from "../types/order-delivery";
import {
  displayVariantLabel,
  formatCountry,
  formatDeliveryWindow,
  formatMinor,
  formatOrderDate,
  formatOrderDateTime,
  formatPaymentMethod,
  invoiceAvailabilityDisplay,
  orderStatusDisplay,
  paymentStatusDisplay,
  selectPrimaryPayment,
  summarizeDiscounts,
} from "../utils/order-display";
import { ROUTES } from "../utils/routes";
import { OrderShipmentStatus } from "./order-shipment-status";
import { OrderStatusBadge } from "./order-status-badge";
import { OrderThumbnail } from "./order-thumbnail";

function InvoicePanel({
  invoice,
  primaryPayment,
}: {
  invoice: CustomerOrderInvoice;
  primaryPayment: CustomerPaymentState | null;
}) {
  const display = invoiceAvailabilityDisplay(invoice, primaryPayment);
  return (
    <Card
      role="region"
      aria-labelledby="order-invoice"
      className="storefront-orders__panel storefront-orders__invoice"
    >
      <h2 id="order-invoice" className="storefront-orders__panel-title">
        Invoice
      </h2>
      <div className="storefront-orders__invoice-body">
        <p className="storefront-orders__invoice-title">{display.title}</p>
        {invoice.kind === "issued" ? (
          <p className="storefront-orders__meta">
            Issued{" "}
            <time dateTime={invoice.issuedAt}>
              {formatOrderDate(invoice.issuedAt)}
            </time>
          </p>
        ) : null}
        <p
          id="order-invoice-status"
          className="storefront-orders__meta"
          role={invoice.kind === "unavailable" ? "alert" : undefined}
        >
          {display.message}
        </p>
        {invoice.kind === "issued" ? (
          <button
            type="button"
            disabled
            aria-describedby="order-invoice-status"
            className="btn btn-secondary storefront-orders__action storefront-orders__invoice-action"
          >
            Download invoice (PDF)
          </button>
        ) : null}
      </div>
    </Card>
  );
}

function PaymentRecord({
  payment,
  attempt,
  money,
}: {
  payment: CustomerOrderPayment;
  /** Attempt number when the order has several, else null. */
  attempt: number | null;
  money: (minor: number) => string;
}) {
  return (
    <article className="storefront-orders__attempt">
      <header className="storefront-orders__attempt-head">
        <div className="storefront-orders__attempt-heading">
          {attempt !== null ? (
            <h3 className="storefront-orders__label">Attempt {attempt}</h3>
          ) : null}
          <p className="storefront-orders__method">
            {formatPaymentMethod(payment.method)}
          </p>
        </div>
        <OrderStatusBadge
          display={paymentStatusDisplay(payment)}
          srPrefix="Status:"
        />
      </header>
      <dl className="storefront-orders__facts">
        <div>
          <dt>Amount</dt>
          <dd className="storefront-orders__amount">
            {money(payment.amountMinor)}
          </dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>
            <time dateTime={payment.createdAt}>
              {formatOrderDateTime(payment.createdAt)}
            </time>
          </dd>
        </div>
        {payment.status === "CONFIRMED" && payment.confirmedAt ? (
          <div>
            <dt>Confirmed</dt>
            <dd>
              <time dateTime={payment.confirmedAt}>
                {formatOrderDateTime(payment.confirmedAt)}
              </time>
            </dd>
          </div>
        ) : null}
        {payment.refunds.map((refund, index) => (
          <div key={`${refund.recordedAt}-${index}`}>
            <dt>
              Refund on{" "}
              <time dateTime={refund.recordedAt}>
                {formatOrderDate(refund.recordedAt)}
              </time>
            </dt>
            <dd className="storefront-orders__amount">
              −{money(refund.amountMinor)}
            </dd>
          </div>
        ))}
        {payment.refunds.length > 1 ? (
          <div>
            <dt>Total refunded</dt>
            <dd className="storefront-orders__amount">
              −{money(payment.refundedMinor)}
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}

export function CustomerOrderDetail({
  order,
  invoice,
  delivery,
}: {
  order: CustomerOrderDetailData;
  invoice: CustomerOrderInvoice;
  delivery: OrderDelivery;
}) {
  const money = (minor: number) => formatMinor(minor, order.currency);
  const primaryPayment = selectPrimaryPayment(order.payments);
  const discounts = summarizeDiscounts(
    order.discounts,
    order.discountTotalMinor,
  );

  return (
    <div className="storefront-orders">
      <div>
        <Link href={ROUTES.orders} className="storefront-orders__back">
          <span aria-hidden="true">←</span> All orders
        </Link>
      </div>

      <header className="storefront-orders__header">
        <div>
          <h1 className="storefront-orders__title">Order {order.id}</h1>
          <p className="storefront-orders__meta">
            Placed{" "}
            <time dateTime={order.placedAt}>
              {formatOrderDateTime(order.placedAt)}
            </time>
          </p>
        </div>
        <div className="storefront-orders__row-status">
          <OrderStatusBadge
            display={orderStatusDisplay(order.status)}
            srPrefix="Order status:"
          />
          <OrderStatusBadge
            display={paymentStatusDisplay(primaryPayment)}
            srPrefix="Payment:"
          />
        </div>
      </header>

      <p className="storefront-orders__notice">
        This is a sandbox shop: no real payment is taken and nothing is shipped.
      </p>

      <div className="storefront-orders__detail-grid">
        <Card
          role="region"
          aria-labelledby="order-items"
          className="storefront-orders__panel storefront-orders__items"
        >
          <h2 id="order-items" className="storefront-orders__panel-title">
            Items
          </h2>
          <ul className="storefront-orders__lines">
            {order.lines.map((line) => (
              <li key={line.id} className="storefront-orders__line">
                <OrderThumbnail url={line.thumbnailUrl} />
                <div className="storefront-orders__line-main">
                  <p className="storefront-orders__line-name">
                    {line.productName}
                  </p>
                  {displayVariantLabel(line.variantLabel) ? (
                    <p className="storefront-orders__meta">
                      {displayVariantLabel(line.variantLabel)}
                    </p>
                  ) : null}
                  {line.sellerDisplayName ? (
                    <p className="storefront-orders__meta">
                      Sold by {line.sellerDisplayName}
                    </p>
                  ) : null}
                  <p className="storefront-orders__line-qty">
                    Qty {line.quantity}
                    <span aria-hidden="true"> · </span>
                    {money(line.unitPriceMinor)} each
                  </p>
                </div>
                <div className="storefront-orders__line-amounts">
                  <span className="storefront-orders__amount">
                    {money(line.totalMinor)}
                  </span>
                  {line.discountMinor > 0 ? (
                    <span className="storefront-orders__line-discount">
                      −{money(line.discountMinor)} discount
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <div className="storefront-orders__aside">
          <Card
            role="region"
            aria-labelledby="order-summary"
            className="storefront-orders__panel storefront-orders__summary"
          >
            <h2 id="order-summary" className="storefront-orders__panel-title">
              Order summary
            </h2>
            <dl className="storefront-orders__totals">
              <div>
                <dt>Items</dt>
                <dd>{money(order.itemsSubtotalMinor)}</dd>
              </div>
              {order.discountTotalMinor > 0 ? (
                <div>
                  <dt>Discounts</dt>
                  <dd>−{money(order.discountTotalMinor)}</dd>
                </div>
              ) : null}
              {order.discountTotalMinor > 0 && discounts.breakdownMatchesTotal
                ? discounts.breakdown.map((discount, index) => (
                    <div
                      key={`${index}-${discount.label}`}
                      className="storefront-orders__totals-sub"
                    >
                      <dt>
                        {discount.label}
                        {discount.reversedAt ? " (reversed)" : ""}
                      </dt>
                      <dd>−{money(discount.appliedMinor)}</dd>
                    </div>
                  ))
                : null}
              <div>
                <dt>Shipping</dt>
                <dd>
                  {order.shippingMinor === 0
                    ? "Free"
                    : money(order.shippingMinor)}
                </dd>
              </div>
              <div className="storefront-orders__vat">
                <dt>VAT included</dt>
                <dd>{money(order.taxTotalMinor)}</dd>
              </div>
              <div className="storefront-orders__grand-total">
                <dt>
                  Total{" "}
                  <span className="storefront-orders__currency">
                    {order.currency}
                  </span>
                </dt>
                <dd>{money(order.grandTotalMinor)}</dd>
              </div>
            </dl>
            <p className="storefront-orders__panel-note">
              Prices as charged at checkout, VAT included.
            </p>
            {discounts.hasReversed ? (
              <p className="storefront-orders__panel-note">
                A discount on this order was reversed after purchase. These
                amounts are what was charged at checkout; any money returned is
                shown under Payment as a refund.
              </p>
            ) : null}
          </Card>
          <InvoicePanel invoice={invoice} primaryPayment={primaryPayment} />
        </div>

        <Card
          role="region"
          aria-labelledby="order-delivery"
          className="storefront-orders__panel storefront-orders__delivery"
        >
          <h2 id="order-delivery" className="storefront-orders__panel-title">
            Delivery
          </h2>
          <div className="storefront-orders__delivery-body">
            <div>
              <h3 className="storefront-orders__label">Delivery address</h3>
              {order.deliveryAddress ? (
                <address className="storefront-orders__address">
                  {order.deliveryAddress.recipientName}
                  <br />
                  {order.deliveryAddress.street}
                  <br />
                  {order.deliveryAddress.postalCode}{" "}
                  {order.deliveryAddress.city}
                  <br />
                  {formatCountry(order.deliveryAddress.country)}
                </address>
              ) : (
                <p className="storefront-orders__meta">
                  No delivery address recorded.
                </p>
              )}
            </div>
            <div>
              <h3 className="storefront-orders__label">Shipping method</h3>
              <p className="storefront-orders__method">
                {order.shippingMethod.name}
              </p>
              <p className="storefront-orders__meta">
                Delivery in{" "}
                {formatDeliveryWindow(
                  order.shippingMethod.minDeliveryDays,
                  order.shippingMethod.maxDeliveryDays,
                )}
              </p>
            </div>
            <OrderShipmentStatus
              delivery={delivery}
              paymentStatus={primaryPayment?.status ?? null}
            />
          </div>
        </Card>

        <Card
          role="region"
          aria-labelledby="order-payment"
          className="storefront-orders__panel storefront-orders__payment"
        >
          <h2 id="order-payment" className="storefront-orders__panel-title">
            Payment
          </h2>
          {order.payments.length === 0 ? (
            <p className="storefront-orders__panel-note">
              No payment recorded.
            </p>
          ) : (
            <ol className="storefront-orders__payments">
              {order.payments.map((payment, index) => (
                <li key={`${payment.createdAt}-${index}`}>
                  <PaymentRecord
                    payment={payment}
                    attempt={
                      order.payments.length > 1
                        ? order.payments.length - index
                        : null
                    }
                    money={money}
                  />
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
