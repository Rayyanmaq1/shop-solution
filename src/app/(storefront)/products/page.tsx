/**
 * Product Catalogue — Journey 1 (browse a category, click a product card)
 *
 * Route: /products            all products
 *        /products?category=  one category
 *
 * Data source: mock catalogue in src/data/products
 * (stand-in for Marketplace → GET /products).
 * `?simulate=empty` and `?simulate=error` show the Empty / Error states (ui-spec §5).
 */

import type { Metadata } from "next";
import Link from "next/link";
import ProductCard from "@/features/storefront/components/ProductCard";
import {
  mockProducts,
  productCategories,
  getProductsByCategory,
} from "@/features/storefront/data/products";
import { searchCatalog } from "@/features/storefront/server/services/catalog-search";
import { ROUTES, categoryUrl } from "@/features/storefront/utils/routes";
import { shopSearch } from "@/features/storefront/utils/shop-search";

export const metadata: Metadata = {
  title: "Products | ERP Storefront",
  description: "Browse all products of the ERP Storefront.",
};

function FilterLink({
  href,
  label,
  isActive,
}: {
  href: string;
  label: string;
  isActive: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={`btn ${isActive ? "btn-primary" : "btn-secondary"}`}
    >
      {label}
    </Link>
  );
}

export default async function ProductsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { category, simulate, q } = await props.searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const activeCategory =
    query.length === 0 &&
    typeof category === "string" &&
    productCategories.includes(category)
      ? category
      : null;

  const catalog = query.length > 0 ? await searchCatalog(query) : null;
  const shopMatches = query.length > 0 ? shopSearch(mockProducts, query) : null;
  const catalogItems =
    catalog?.status === "ok" && catalog.items.length > 0 ? catalog.items : null;
  const hasError =
    simulate === "error" ||
    (catalog?.status === "error" && (shopMatches?.length ?? 0) === 0);
  const products = hasError
    ? []
    : catalogItems
      ? catalogItems
      : shopMatches
        ? shopMatches
        : simulate === "empty"
          ? []
          : activeCategory
            ? getProductsByCategory(activeCategory)
            : mockProducts;

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-8 flex flex-col gap-6">
      <nav
        aria-label="Breadcrumb"
        className="text-sm"
        style={{ color: "var(--color-text-muted)" }}
      >
        <ol className="flex items-center gap-2">
          <li>
            <Link href={ROUTES.home}>Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" style={{ color: "var(--color-text-main)" }}>
            Products
          </li>
        </ol>
      </nav>

      <h1
        className="text-2xl font-bold"
        style={{ color: "var(--color-text-main)" }}
      >
        Products
      </h1>

      <nav aria-label="Filter by category">
        <ul className="flex flex-wrap gap-2">
          <li>
            <FilterLink
              href={ROUTES.catalogue}
              label="All"
              isActive={activeCategory === null}
            />
          </li>
          {productCategories.map((name) => (
            <li key={name}>
              <FilterLink
                href={categoryUrl(name)}
                label={name}
                isActive={activeCategory === name}
              />
            </li>
          ))}
        </ul>
      </nav>

      <section
        aria-labelledby="results-heading"
        className="flex flex-col gap-4"
      >
        <h2
          id="results-heading"
          className="text-lg font-semibold"
          style={{ color: "var(--color-text-main)" }}
        >
          {query.length > 0
            ? `Results for “${query}”`
            : (activeCategory ?? "All products")}
          {!hasError && (
            <span
              className="font-normal"
              style={{ color: "var(--color-text-muted)" }}
            >
              {" "}
              ({products.length})
            </span>
          )}
        </h2>

        {hasError ? (
          <p
            role="alert"
            className="card p-6 text-sm"
            style={{ color: "var(--color-error)" }}
          >
            Could not load products. Please try again later.
          </p>
        ) : products.length === 0 ? (
          <p
            className="card p-6 text-sm"
            style={{ color: "var(--color-text-muted)" }}
          >
            {query.length > 0
              ? `No products matched “${query}”.`
              : "No products available at the moment."}
          </p>
        ) : (
          <ul className="product-grid">
            {products.map((product) => (
              <li
                key={"offerId" in product ? product.offerId : product.productId}
              >
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
