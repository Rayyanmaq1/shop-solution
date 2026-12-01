# Search & Recommendations API contract

The implemented developer reference is `/docs/search-recommendations`, and the downloadable machine-readable contract is `/docs/search-recommendations/openapi.json`. Start with `pnpm dev` and open http://localhost:3000/docs/search-recommendations.

## Agreement status

Marketplace's latest message confirms its proposed product/article and offer ownership, one offer per product, offer moderation and embedded product fields in GET /offers?updatedSince. Its final envelope, authentication, pagination and update semantics are not supplied. Admin acknowledgment and consumer review are pending. No repository-wide ownership change or live integration is implied.

This supersedes earlier endpoint proposals. Older review notes are kept under [exercises/session-4-context-package](exercises/session-4-context-package/README.md).

## Incoming data

Search calls `listDiscoveryOffers` on Marketplace's public server entry. Records use offerId/productId/sellerId strings; name/description strings; `category` is the category slug; attributes are a string dictionary; imageUrls are absolute HTTP(S) URLs; priceMinor is a nonnegative safe integer; currency is EUR; availability is in_stock/out_of_stock; status is active/pending/rejected/blocked/removed; updatedAt is ISO with a timezone. Offer IDs must be unique. The same product may have more than one offer. Maximum 10,000 records. Only active public offers are returned by the public APIs. Price includes VAT and excludes Marketing discounts. A row that is not EUR, or that otherwise fails this schema, is skipped.

Also-bought reads qualifying orders: status is not cancelled, and the order has a confirmed payment. Each group is `{purchaseId: order id, productIds: string[]}`. Product ids come from the order line's offer item. No customer data is read. An empty group list is valid.

## Outgoing APIs

All methods GET and no-store. Public operations need no session. Storefront product detail calls similar-products on this app unless `SEARCH_RECOMMENDATIONS_API_URL` is set.

| Path                                | Query                                                                                   | Data response                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------- |
| /api/v1/search                      | q, category, sellerId, availability, minPriceMinor, maxPriceMinor, sort, page, pageSize | items, total, page, pageSize                  |
| /api/v1/search/facets               | same filters, without sort/page/pageSize                                                | categories, sellers, availability, priceRange |
| /api/v1/search/autocomplete         | q, category, availability, limit                                                        | suggestions: productId/name                   |
| /api/v1/recommendations/similar     | productId, availability, limit                                                          | items                                         |
| /api/v1/recommendations/also-bought | productId, availability, limit                                                          | items                                         |

Public item: offerId, productId, sellerId, name, category, imageUrls, priceMinor, currency, availability. Envelope `{data: ...}`. No score, status, purchase or user data is returned.

Query limit 200 chars/20 terms; autocomplete minimum 2 chars. Default page 1/pageSize 20 (max100), autocomplete limit5 (max10), recommendation limit5 (max20). Sort relevance/price_asc/price_desc/name_asc. Price bounds inclusive; nonnegative safe integer digits only; min<=max. Optional filters absent include all public matching products, including out-of-stock. Unknown and repeated query keys are invalid.

Errors `{error:{code,message}}`: 400 INVALID_INPUT, 404 PRODUCT_NOT_FOUND, 503 CATALOG_UNAVAILABLE/RECOMMENDATION_DATA_UNAVAILABLE, 500 INTERNAL_ERROR. No matches returns 200 empty; provider failures never masquerade as empty results.

## Moderation search in 1.1.0

`GET /api/v1/search?scope=moderation` calls `checkShopPermission(request.headers, "offers:approve")` on every request. The actor comes from the Better Auth session. Items add `status` and include matching active, pending, rejected, and blocked offers. Removed offers never appear. Omitted scope and `scope=public` use the public response and do not check a permission.

| HTTP status | Moderation error                                                               |
| ----------- | ------------------------------------------------------------------------------ |
| 401         | `UNAUTHENTICATED` for a missing or expired session                             |
| 403         | `FORBIDDEN` for a signed-in account without `offers:approve`                   |
| 503         | `IDENTITY_UNAVAILABLE` when the session or permission read cannot be completed |

Public MCP search stays on the public scope. The playground access code does not grant moderation search.

For the local Admin panel, start Search with `SEARCH_ENABLE_LOCAL_ADMIN_CORS=true pnpm dev --port 3006`. When enabled, Search sends credentialed CORS headers only to `SEARCH_ADMIN_UI_ORIGIN`, which defaults to `http://localhost:8000` when unset or blank. Set it to a bare HTTP(S) origin. An invalid value grants no CORS access. The flag is off by default.

The panel uses `credentials: "include"`. Use `localhost` for both browser URLs in the demo so the browser can send Identity's host-only cookie. Search contacts Identity at `ADMIN_IDENTITY_API_URL`, which independently defaults to `http://localhost:8000` when unset or blank. Set `SEARCH_API_BASE_URL=http://localhost:3006` when running MCP against the demo port.

## Examples and source of truth

```sh
curl 'http://localhost:3000/api/v1/search?q=wireless'
curl 'http://localhost:3000/api/v1/search/facets?q=wireless'
curl 'http://localhost:3000/api/v1/search/autocomplete?q=wire'
curl 'http://localhost:3000/api/v1/recommendations/similar?productId=prd_1'
curl 'http://localhost:3000/api/v1/recommendations/also-bought?productId=prd_1'
```

Zod schemas: `src/features/search-recommendations/schemas/contracts.ts`. Inferred types: `types/discovery.ts`. Endpoint descriptions, examples and parameter metadata: `docs/endpoints.ts` inside the feature. OpenAPI derives validation schemas from Zod. Documentation tests compare example JSON against actual API responses and validate empty response shapes.

Web docs provide full response examples, error tables, ranking, disjunctive facets, data flow, and team dependencies. Example product ids such as `prd_1` illustrate the query shape; a live catalog uses Marketplace ids. Ranking tests still use the in-memory fixture. Two external-group approvals and affected-owner reviews are still required before merge.
