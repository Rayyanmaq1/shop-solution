"use client";
import { Ban, CircleCheck, Clock } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/cn";
import type { OrderStatus, SaleLine } from "../types/marketplace";
import { formatDate, formatMoney } from "../utils/money";
import { salesSummary } from "../utils/seller-overview";
import { Badge } from "./status-badge";

const ORDER_STATUS: Record<OrderStatus, string> = {
  placed: "Placed",
  cancelled: "Cancelled",
  completed: "Completed",
};

/** `sales` is null while loading; `error` is set when loading failed. */
export function SalesPanel({
  sales,
  error,
  onRetry,
}: {
  sales: SaleLine[] | null;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <section className="space-y-4" aria-labelledby="sales-heading">
      <div className="space-y-1">
        <h2 id="sales-heading" className="text-xl font-semibold">
          Sales
        </h2>
        <p className="text-sm text-muted-foreground">
          Prices are what the customer paid. Commission and payouts are not
          included.
        </p>
      </div>
      {error ? (
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
          <Button variant="outline" className="min-h-11" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : sales === null ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading sales …
        </p>
      ) : sales.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-emphasis bg-card px-5 py-10 text-center">
          <p className="font-medium">No sales yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Orders for your products appear here.
          </p>
        </div>
      ) : (
        <SalesList sales={sales} />
      )}
    </section>
  );
}

const COLUMNS =
  "lg:grid-cols-[minmax(0,1fr)_8rem_7rem_4rem_7rem_7rem_11rem] lg:items-center";

function SalesList({ sales }: { sales: SaleLine[] }) {
  const summary = salesSummary(sales);
  const currency = sales[0].currency;
  return (
    <>
      <p className="tabular-nums">
        <strong className="text-lg font-semibold">
          {formatMoney(summary.totalMinor, currency)}
        </strong>{" "}
        from {summary.lines} order {summary.lines === 1 ? "line" : "lines"}
        <span className="text-muted-foreground">
          , without cancelled orders
          {summary.unpaidMinor > 0 &&
            `. ${formatMoney(summary.unpaidMinor, currency)} of this is not paid yet`}
          .
        </span>
      </p>
      <div className="rounded-xl border bg-card">
        <div
          aria-hidden="true"
          className={cn(
            "hidden gap-4 border-b px-5 py-2.5 text-xs font-medium text-muted-foreground lg:grid",
            COLUMNS,
          )}
        >
          <span>Product</span>
          <span>Order</span>
          <span>Date</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit price</span>
          <span className="text-right">Total</span>
          <span>Status</span>
        </div>
        <ul className="divide-y">
          {sales.map((line) => (
            <SaleRow key={line.orderLineId} line={line} />
          ))}
        </ul>
      </div>
    </>
  );
}

/** A label that the column headings replace on wide screens. */
const Field = ({ children }: { children: string }) => (
  <span className="text-muted-foreground lg:sr-only">{children}: </span>
);

function SaleRow({ line }: { line: SaleLine }) {
  const cancelled = line.orderStatus === "cancelled";
  return (
    <li
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-1.5 px-4 py-4 text-sm sm:px-5 lg:gap-4",
        COLUMNS,
      )}
    >
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <h3 className="text-base font-medium break-words lg:text-sm">
          {line.productName}
        </h3>
        {line.variantLabel && (
          <p className="text-muted-foreground">{line.variantLabel}</p>
        )}
      </div>
      <p className="break-all">
        <Field>Order</Field>
        {line.orderId}
      </p>
      <p className="tabular-nums">
        <Field>Date</Field>
        <time dateTime={line.placedAt}>{formatDate(line.placedAt)}</time>
      </p>
      <p className="tabular-nums lg:text-right">
        <Field>Qty</Field>
        {line.quantity}
      </p>
      <p className="tabular-nums lg:text-right">
        <Field>Unit price</Field>
        {formatMoney(line.unitPriceMinor, line.currency)}
      </p>
      <p
        className={cn(
          "font-medium tabular-nums lg:text-right",
          cancelled && "text-muted-foreground line-through",
        )}
      >
        <Field>Total</Field>
        {formatMoney(line.totalMinor, line.currency)}
      </p>
      <div className="col-span-2 flex flex-wrap gap-1.5 lg:col-span-1">
        <span className="sr-only">Status: </span>
        <Badge icon={cancelled ? Ban : undefined}>
          {ORDER_STATUS[line.orderStatus]}
        </Badge>
        {(line.paid || !cancelled) && (
          <Badge
            icon={line.paid ? CircleCheck : Clock}
            tone={line.paid ? "good" : "neutral"}
          >
            {line.paid ? "Paid" : "Not paid"}
          </Badge>
        )}
      </div>
    </li>
  );
}
