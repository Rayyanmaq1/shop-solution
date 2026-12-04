// Marketplace's developer docs under /docs/marketplace (same structure as the other teams' docs).
export const docsBase = "/docs/marketplace";
export const apiBase = "/api/v1/marketplace";

export type DocPage = {
  slug: string;
  title: string;
  group: string;
  method?: string;
  path?: string;
  /** Shown on the overview card of an API page. */
  summary?: string;
};

export const docPages: DocPage[] = [
  { slug: "", title: "Overview", group: "Getting started" },
  { slug: "quick-start", title: "Quick start", group: "Getting started" },
  {
    slug: "authentication",
    title: "Sign-in and access",
    group: "Getting started",
  },
  { slug: "sample-data", title: "Sample data", group: "Getting started" },
  {
    slug: "catalog",
    title: "Catalog feed",
    group: "Public API",
    method: "GET",
    path: `${apiBase}/catalog/offers`,
    summary:
      "Every public offer, page by page, with a way to fetch only changes.",
  },
  {
    slug: "product",
    title: "Product with offers",
    group: "Public API",
    method: "GET",
    path: `${apiBase}/products/{productId}`,
    summary: "One product and every shop that sells it, cheapest first.",
  },
  {
    slug: "offer",
    title: "Single offer",
    group: "Public API",
    method: "GET",
    path: `${apiBase}/offers/{offerId}`,
    summary: "One public offer with its variants, prices and availability.",
  },
  {
    slug: "categories",
    title: "Categories",
    group: "Public API",
    method: "GET",
    path: `${apiBase}/categories`,
    summary: "The shared shop categories.",
  },
  {
    slug: "shops",
    title: "Public shops",
    group: "Public API",
    method: "GET",
    path: `${apiBase}/sellers/{sellerId}`,
    summary: "A shop's public profile and its public offers.",
  },
  {
    slug: "seller-shop",
    title: "Open and edit a shop",
    group: "Seller API",
    method: "POST",
    path: `${apiBase}/sellers`,
    summary: "Register a shop, read your own shop and change its details.",
  },
  {
    slug: "listings",
    title: "List products",
    group: "Seller API",
    method: "POST",
    path: `${apiBase}/sellers/{sellerId}/offers`,
    summary: "Upload images, create products with variants and edit them.",
  },
  {
    slug: "sales",
    title: "Sales",
    group: "Seller API",
    method: "GET",
    path: `${apiBase}/sellers/{sellerId}/sales`,
    summary: "The order lines that bought a shop's products.",
  },
  {
    slug: "moderation",
    title: "Approve and reject",
    group: "Moderator API",
    method: "POST",
    path: `${apiBase}/offers/{offerId}/approve`,
    summary: "Review queues and decisions for shops and products.",
  },
  {
    slug: "offers-and-variants",
    title: "Offers and variants",
    group: "Concepts",
  },
  { slug: "statuses", title: "Statuses and visibility", group: "Concepts" },
  { slug: "money", title: "Money, IDs and dates", group: "Concepts" },
  { slug: "in-app", title: "Use it inside the app", group: "Integration" },
  {
    slug: "use-with-ai",
    title: "Use with your AI agent",
    group: "Integration",
  },
  { slug: "teams", title: "Team responsibilities", group: "Integration" },
  { slug: "errors", title: "Errors", group: "Reference" },
  { slug: "openapi", title: "OpenAPI", group: "Reference" },
];
