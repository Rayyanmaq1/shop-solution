"use client";
import { PackageX, TriangleAlert } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import type { Offer } from "../types/marketplace";
import { attentionItems } from "../utils/seller-overview";

const MAX_SHOWN = 4;

/** Products the seller has to do something about, each with its next step. */
export function AttentionList({
  offers,
  shopActive,
  onEdit,
}: {
  offers: Offer[];
  /** Without an active shop nothing is on sale, so sold-out products can wait. */
  shopActive: boolean;
  onEdit: (offer: Offer) => void;
}) {
  const items = attentionItems(offers).filter(
    (item) => shopActive || item.kind === "needs-changes",
  );
  if (items.length === 0) return null;
  const hidden = items.length - MAX_SHOWN;
  return (
    <section
      aria-labelledby="attention-heading"
      className="rounded-xl border border-border-emphasis bg-card"
    >
      <h2
        id="attention-heading"
        className="border-b px-4 py-3 font-semibold sm:px-5"
      >
        Needs your attention{" "}
        <span className="font-normal text-muted-foreground tabular-nums">
          ({items.length})
        </span>
      </h2>
      <ul className="divide-y">
        {items.slice(0, MAX_SHOWN).map(({ offer, kind }) => {
          const rejected = kind === "needs-changes";
          const Icon = rejected ? TriangleAlert : PackageX;
          return (
            <li
              key={offer.offerId}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
            >
              <div className="flex min-w-0 flex-1 gap-3">
                <Icon
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-destructive"
                />
                <div className="min-w-0">
                  <p className="font-medium break-words">{offer.name}</p>
                  <p className="text-sm break-words text-muted-foreground">
                    {rejected
                      ? (offer.statusReason ?? "A moderator asked for changes.")
                      : "Sold out. Customers can see it but can't buy it."}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => onEdit(offer)}
                aria-label={`${rejected ? "Fix" : "Update stock of"} ${offer.name}`}
              >
                {rejected ? "Fix product" : "Update stock"}
              </Button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
          {hidden} more. Use the filters under Products to see them all.
        </p>
      )}
    </section>
  );
}
