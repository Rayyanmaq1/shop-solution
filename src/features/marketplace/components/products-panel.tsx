"use client";
import { useId } from "react";
import { ImageOff, Plus, Search } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import type { Offer } from "../types/marketplace";
import { formatMoney } from "../utils/money";
import {
  countByView,
  findProducts,
  isSoldOut,
  PRODUCT_VIEWS,
  stockSummary,
  type ProductView,
} from "../utils/seller-overview";
import { OFFER_STATUS, SoldOutBadge, StatusBadge } from "./status-badge";

export type ProductFilter = { view: ProductView; query: string };

const VIEW_LABEL: Record<ProductView, string> = {
  all: "All",
  active: "Live",
  pending: "In review",
  rejected: "Needs changes",
  "sold-out": "Sold out",
  blocked: "Blocked or removed",
};

export function ProductsPanel({
  offers,
  categories,
  canEdit,
  filter,
  onFilter,
  onAdd,
  onEdit,
}: {
  offers: Offer[];
  categories: Map<string, string>;
  canEdit: boolean;
  filter: ProductFilter;
  onFilter: (filter: ProductFilter) => void;
  onAdd: () => void;
  onEdit: (offer: Offer) => void;
}) {
  const searchId = useId();
  const counts = countByView(offers);
  const categoryName = (slug: string) => categories.get(slug) ?? slug;
  const shown = findProducts(offers, filter.view, filter.query, categoryName);
  // Only offer filters that have products, plus the one in use.
  const views = PRODUCT_VIEWS.filter(
    (view) => view === "all" || counts[view] > 0 || view === filter.view,
  );

  return (
    <section className="space-y-4" aria-labelledby="products-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="products-heading"
          tabIndex={-1}
          className="text-xl font-semibold outline-none"
        >
          Products
        </h2>
        {canEdit && (
          <Button className="min-h-11" onClick={onAdd}>
            <Plus aria-hidden="true" />
            Add product
          </Button>
        )}
      </div>

      {offers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-emphasis bg-card px-5 py-10 text-center">
          <p className="font-medium">No products yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canEdit
              ? "Add your first product. It goes live after a moderator approves it and your shop."
              : "Products can't be added while the shop is in this status."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter products by status"
              className="flex flex-wrap gap-2"
            >
              {views.map((view) => (
                <Button
                  key={view}
                  variant={filter.view === view ? "secondary" : "ghost"}
                  className="min-h-11 border border-transparent px-3 aria-pressed:border-border-emphasis"
                  aria-pressed={filter.view === view}
                  onClick={() => onFilter({ ...filter, view })}
                >
                  {VIEW_LABEL[view]}
                  <span className="font-normal text-muted-foreground tabular-nums">
                    {counts[view]}
                  </span>
                </Button>
              ))}
            </div>
            <div className="relative lg:w-72">
              <label htmlFor={searchId} className="sr-only">
                Search your products
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={searchId}
                type="search"
                placeholder="Search your products"
                className="h-11 bg-card pl-9"
                value={filter.query}
                onChange={(event) =>
                  onFilter({ ...filter, query: event.target.value })
                }
              />
            </div>
          </div>

          <p role="status" className="sr-only">
            {shown.length} of {offers.length} products shown
          </p>

          {shown.length === 0 ? (
            <div className="rounded-xl border bg-card px-5 py-8 text-center">
              <p className="font-medium">No products match</p>
              <Button
                variant="link"
                className="min-h-11"
                onClick={() => onFilter({ view: "all", query: "" })}
              >
                Show all products
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border bg-card">
              <div
                aria-hidden="true"
                className="hidden grid-cols-[4rem_minmax(0,1fr)_9rem_10rem_9rem_5rem] gap-4 border-b px-5 py-2.5 text-xs font-medium text-muted-foreground lg:grid"
              >
                <span className="col-span-2">Product</span>
                <span>Price</span>
                <span>Stock</span>
                <span>Status</span>
              </div>
              <ul className="divide-y">
                {shown.map((offer) => (
                  <ProductRow
                    key={offer.offerId}
                    offer={offer}
                    category={categoryName(offer.categorySlug)}
                    onEdit={
                      canEdit &&
                      offer.status !== "blocked" &&
                      offer.status !== "removed"
                        ? () => onEdit(offer)
                        : undefined
                    }
                  />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ProductRow({
  offer,
  category,
  onEdit,
}: {
  offer: Offer;
  category: string;
  onEdit?: () => void;
}) {
  const image = offer.images[0];
  const stock = stockSummary(offer);
  const price = formatMoney(offer.priceMinor, offer.currency);
  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-2 px-4 py-4 sm:px-5 lg:grid-cols-[4rem_minmax(0,1fr)_9rem_10rem_9rem_5rem] lg:items-center">
      <div className="row-span-4 size-16 overflow-hidden rounded-md border bg-muted lg:row-span-1">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- private until the offer is public
          <img
            src={image.imageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <ImageOff
            aria-hidden="true"
            className="m-5 size-5 text-muted-foreground"
          />
        )}
      </div>

      <div className="min-w-0">
        <h3 className="font-medium break-words">{offer.name}</h3>
        <p className="text-sm text-muted-foreground">
          {category}
          {offer.hasVariations &&
            ` · ${offer.items.length} ${offer.items.length === 1 ? "variant" : "variants"}`}
        </p>
        {offer.statusReason && (
          <p className="mt-1 text-sm break-words text-destructive">
            {offer.statusReason}
          </p>
        )}
      </div>

      <p className="text-sm tabular-nums">
        <span className="sr-only">Price: </span>
        {offer.maximumPriceMinor !== offer.priceMinor && "from "}
        {price}
      </p>

      <div className="text-sm tabular-nums">
        <p>
          {stock.available} available
          {stock.reserved > 0 && (
            <span className="text-muted-foreground">
              {" "}
              · {stock.reserved} reserved
            </span>
          )}
        </p>
        {stock.soldOutVariants > 0 &&
          stock.soldOutVariants < offer.items.length && (
            <p className="text-xs text-muted-foreground">
              {stock.soldOutVariants}{" "}
              {stock.soldOutVariants === 1 ? "variant" : "variants"} sold out
            </p>
          )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className="sr-only">Status: </span>
        <StatusBadge look={OFFER_STATUS[offer.status]} />
        {isSoldOut(offer) && <SoldOutBadge />}
      </div>

      {onEdit && (
        <Button
          variant="outline"
          className="col-span-2 min-h-11 sm:col-span-1 sm:col-start-2 sm:w-fit sm:px-6 lg:col-start-auto lg:px-4"
          aria-label={`Edit ${offer.name}`}
          onClick={onEdit}
        >
          Edit
        </Button>
      )}
    </li>
  );
}
