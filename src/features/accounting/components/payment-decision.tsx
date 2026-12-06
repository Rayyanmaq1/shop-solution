"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  decidePayment,
  retryShipment,
  type DecisionState,
} from "../server/actions/payment-actions";
import { formatMinor } from "../utils/money";

const idle: DecisionState = { kind: "idle" };

export type PaymentRow = {
  orderId: string;
  currency: string;
  grandTotalMinor: number;
  amountMinor: number;
  provider: string;
  providerReference: string | null;
};

function Result({ state }: { state: DecisionState }) {
  return (
    <>
      <p role="status" className="text-sm">
        {state.kind === "done" && (
          <>
            {state.message}{" "}
            {state.invoiceId && (
              <Link
                href={`/accounting/invoices?invoice=${encodeURIComponent(state.invoiceId)}`}
                className="rounded-sm text-link underline underline-offset-4"
              >
                Open invoice
              </Link>
            )}
          </>
        )}
      </p>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
    </>
  );
}

/**
 * The orders whose payment waits for Accounting, each with Approve / Reject. One action
 * state for the whole list, so the result stays visible after the decided row is gone.
 */
export function PaymentsToApprove({
  payments,
  mayWrite,
}: {
  payments: PaymentRow[];
  mayWrite: boolean;
}) {
  const [state, action, pending] = useActionState(decidePayment, idle);
  return (
    <div className="grid gap-4">
      <Result state={state} />
      {payments.length === 0 ? (
        <p className="text-muted-foreground">
          No payment is waiting for approval.
        </p>
      ) : (
        <ul className="grid gap-4">
          {payments.map((payment) => (
            <li
              key={payment.orderId}
              className="grid gap-3 border-b pb-4 last:border-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="grid gap-1 text-sm">
                <span>
                  Order{" "}
                  <span className="font-mono font-medium">
                    {payment.orderId}
                  </span>{" "}
                  ·{" "}
                  <span className="font-medium tabular-nums">
                    {formatMinor(payment.grandTotalMinor, payment.currency)}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  Payment {formatMinor(payment.amountMinor, payment.currency)}{" "}
                  via {payment.provider}
                  {payment.providerReference && (
                    <>
                      {" "}
                      · reference{" "}
                      <span className="font-mono">
                        {payment.providerReference}
                      </span>
                    </>
                  )}
                </span>
              </div>
              {mayWrite ? (
                <form action={action} className="flex flex-wrap gap-2">
                  <input type="hidden" name="orderId" value={payment.orderId} />
                  <Button
                    type="submit"
                    name="intent"
                    value="approve"
                    disabled={pending}
                    className="min-h-11"
                    aria-label={`Approve the payment of order ${payment.orderId}`}
                  >
                    Approve
                  </Button>
                  <Button
                    type="submit"
                    name="intent"
                    value="reject"
                    variant="outline"
                    disabled={pending}
                    className="min-h-11"
                    aria-label={`Reject the payment of order ${payment.orderId}`}
                  >
                    Reject
                  </Button>
                </form>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Approving needs invoices:write.
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Request shipment again" for an approved order Logistics has not confirmed. */
export function RetryShipment({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(retryShipment, idle);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <div>
        <Button
          type="submit"
          variant="outline"
          disabled={pending}
          className="min-h-11"
        >
          {pending ? "Requesting…" : "Request shipment from Logistics"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}
