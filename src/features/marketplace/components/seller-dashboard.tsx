"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";
import type {
  Category,
  Offer,
  SaleLine,
  SellerAccount,
} from "../types/marketplace";
import { api, errorText } from "../utils/api-client";
import { AttentionList } from "./attention-list";
import { Notice } from "./form-parts";
import { ProductForm } from "./product-form";
import { ProductsPanel, type ProductFilter } from "./products-panel";
import { SalesPanel } from "./sales-panel";
import { ShopPanel } from "./shop-panel";
import { SHOP_STATUS, StatusBadge } from "./status-badge";

/** What each shop status means for the seller. Active needs no explanation. */
const SHOP_MESSAGE: Partial<Record<SellerAccount["status"], string>> = {
  pending:
    "A moderator is checking your shop. You can already add products. They go live once both the shop and the product are approved.",
  suspended:
    "Your shop is suspended. Customers can't see your products, and you can't make changes.",
  terminated:
    "This shop is closed. Customers can't see your products, and you can't make changes.",
};

const NO_FILTER: ProductFilter = { view: "all", query: "" };

export function SellerDashboard({
  seller: initialSeller,
  notice,
}: {
  seller: SellerAccount;
  notice?: string | null;
}) {
  const [seller, setSeller] = useState(initialSeller);
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [sales, setSales] = useState<SaleLine[] | null>(null);
  const [categories, setCategories] = useState<Map<string, string>>(new Map());
  const [offersError, setOffersError] = useState<string | null>(null);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(notice ?? null);
  const [tab, setTab] = useState("products");
  const [filter, setFilter] = useState(NO_FILTER);
  const [editing, setEditing] = useState<Offer | "new" | null>(null);
  const returning = useRef(false);

  const { sellerId } = seller;
  const loadOffers = useCallback(async () => {
    const result = await api<Offer[]>("GET", `/offers?sellerId=${sellerId}`);
    if (result.ok) setOffers(result.data);
    setOffersError(result.ok ? null : errorText(result));
  }, [sellerId]);
  const loadSales = useCallback(async () => {
    const result = await api<SaleLine[]>("GET", `/sellers/${sellerId}/sales`);
    if (result.ok) setSales(result.data);
    setSalesError(result.ok ? null : errorText(result));
  }, [sellerId]);

  // Products and sales load on their own, so one failing does not hide the other.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the requests answer
    void loadOffers();
    void loadSales();
    void api<Category[]>("GET", "/categories").then((result) => {
      if (result.ok)
        setCategories(new Map(result.data.map((c) => [c.slug, c.name])));
    });
  }, [loadOffers, loadSales]);

  // After the editor closes, put keyboard focus back on the product list.
  useEffect(() => {
    if (editing !== null || !returning.current) return;
    returning.current = false;
    document.getElementById("products-heading")?.focus();
  }, [editing]);

  const canEdit = seller.status === "pending" || seller.status === "active";

  function openEditor(target: Offer | "new") {
    setStatus(null);
    setEditing(target);
  }
  function closeEditor() {
    returning.current = true;
    setTab("products");
    setEditing(null);
  }

  if (editing !== null)
    return (
      <ProductEditor
        key={editing === "new" ? "new" : editing.offerId}
        sellerId={sellerId}
        offer={editing === "new" ? undefined : editing}
        onClose={closeEditor}
        onSaved={(offer, message) => {
          setOffers((list) => [
            offer,
            ...(list ?? []).filter((o) => o.offerId !== offer.offerId),
          ]);
          setFilter(NO_FILTER);
          setStatus(message);
          closeEditor();
        }}
      />
    );

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 text-3xl font-semibold tracking-tight break-words">
            {seller.displayName}
          </h1>
          <p>
            <span className="sr-only">Shop status: </span>
            <StatusBadge look={SHOP_STATUS[seller.status]} />
          </p>
        </div>
        {SHOP_MESSAGE[seller.status] && (
          <p className="max-w-2xl text-muted-foreground">
            {SHOP_MESSAGE[seller.status]}
            {seller.statusReason && ` Reason: ${seller.statusReason}`}
          </p>
        )}
      </header>
      <Notice status={status} />

      {offers !== null && canEdit && (
        <AttentionList
          offers={offers}
          shopActive={seller.status === "active"}
          onEdit={openEditor}
        />
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Your shop">
          {[
            ["products", "Products"],
            ["sales", "Sales"],
            ["shop", "Shop details"],
          ].map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="min-h-11">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="products" className="mt-6">
          {offersError ? (
            <div className="space-y-3 rounded-xl border bg-card p-5">
              <Notice error={offersError} />
              <Button
                variant="outline"
                className="min-h-11"
                onClick={loadOffers}
              >
                Try again
              </Button>
            </div>
          ) : offers === null ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading products …
            </p>
          ) : (
            <ProductsPanel
              offers={offers}
              categories={categories}
              canEdit={canEdit}
              filter={filter}
              onFilter={setFilter}
              onAdd={() => openEditor("new")}
              onEdit={openEditor}
            />
          )}
        </TabsContent>
        <TabsContent value="sales" className="mt-6">
          <SalesPanel sales={sales} error={salesError} onRetry={loadSales} />
        </TabsContent>
        <TabsContent value="shop" className="mt-6">
          <ShopPanel seller={seller} canEdit={canEdit} onSaved={setSeller} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Adding or editing a product takes the whole screen. */
function ProductEditor({
  sellerId,
  offer,
  onClose,
  onSaved,
}: {
  sellerId: string;
  offer?: Offer;
  onClose: () => void;
  onSaved: (offer: Offer, message: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-3">
        <Button
          variant="link"
          className="min-h-11 px-0"
          onClick={onClose}
          aria-label="Back to products without saving"
        >
          <ArrowLeft aria-hidden="true" />
          Back to products
        </Button>
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl font-semibold tracking-tight break-words outline-none"
        >
          {offer ? `Edit ${offer.name}` : "Add a product"}
        </h1>
        {offer?.status === "rejected" && (
          <div className="rounded-md border border-destructive bg-card p-4 text-sm">
            <p className="font-medium text-destructive">Changes needed</p>
            <p className="mt-1 break-words">
              {offer.statusReason ?? "A moderator asked for changes."} Saving a
              change sends the product back to review.
            </p>
          </div>
        )}
        {offer?.status === "active" && (
          <p className="max-w-2xl text-sm text-muted-foreground">
            You can change price and stock without a new review. Other changes
            hide the product until a moderator approves it again.
          </p>
        )}
      </header>
      <ProductForm
        sellerId={sellerId}
        offer={offer}
        submitLabel={offer ? "Save changes" : "Submit for review"}
        onCancel={onClose}
        onSaved={(saved) => onSaved(saved.offer, saved.message)}
      />
    </div>
  );
}
