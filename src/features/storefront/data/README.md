# Storefront data, mocks, and integration status

Products and categories are **not linked to Marketplace yet** — product listings, product detail pages, and homepage banners still use the local mock files below. Meanwhile, **Better Auth** (`/login`, `/signup`), **Search & Recommendations** (`GET /api/v1/recommendations/similar`), **Marketing** discount validation, **signed-in Cart DB persistence** (`/api/v1/storefront/cart`), and **signed-in Order persistence** (`/api/v1/storefront/orders`) are wired.

## Where things live

| What                                                        | File                                                                  | Stands for                                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Products and categories                                     | `src/features/storefront/data/products/mockProducts.ts`               | Marketplace `GET /products`, `GET /products/{productId}` (still mocked)               |
| Homepage banners                                            | `src/features/storefront/data/banners/mockBanners.ts`                 | Marketing `banners[]`                                                                 |
| Discount code rules                                         | `src/features/storefront/data/discounts/mockDiscountCodes.ts`         | Rules owned by Marketing (fallback when Marketing API is unavailable)                 |
| Saved addresses, shipping methods                           | `src/features/storefront/data/checkout/mockCheckoutData.ts`           | CRM profile, Logistics `shippingInfo`                                                 |
| Homepage categories, incl. simulated call                   | `src/features/storefront/data/categories/catalogueCategories.ts`      | Marketplace categories (derived from the mock catalogue)                              |
| Circular category selector preview names (development only) | `src/features/storefront/data/categories/shortcutPreview.ts`          | Fills the ten-item row until Marketplace provides real categories                     |
| Related products (fallback when Search API is mocked/empty) | `src/features/storefront/data/recommendations/mockRecommendations.ts` | Search & Recommendations `GET /api/v1/recommendations/similar`                        |
| Checkout & order API helpers                                | `src/features/storefront/utils/mock-api.ts`                           | Calls `/api/v1/storefront/orders` when signed in; simulates guest/sample checkout     |
| Cart state & DB sync                                        | `src/features/storefront/utils/cart-store.ts`                         | Browser `localStorage` (`storefront.cart`) + `/api/v1/storefront/cart` when signed in |
| Live auth session                                           | `src/features/admin-identity/auth-client.ts`                          | Better Auth session (`authClient.useSession()`)                                       |
| VAT rate and price formatting                               | `src/features/storefront/utils/pricing.ts`                            | Accounting `vatRate` (19% VAT included)                                               |

Product images are local files in `public/assets/images/products/` (photos from Unsplash).

## Behaviour

- **Cart**: stores product id, optional `offerItemId`, variation, and quantity. Names and prices are read from the product catalogue each time, and signed-in carts with `offerItemId` sync to PostgreSQL (`Cart` / `CartItem`).
- **Prices** include 19% VAT. The VAT line shows the portion contained in the total.
- **Login**: handled by Better Auth (`/login`, `/signup`). Checkout still pre-fills `mockLoggedInCustomer` saved addresses/cards until `CustomerAddress` is wired.
- **Out of stock**: product `P-6` (Instant Camera) cannot be added to the cart.
- **Simulated delays**: shipping options 0.5 s; guest/sample fallback checkout 0.9 s.
- **Orders**: signed-in checkout for active catalog `OfferItem`s persists `Order`, `OrderAddress`, `OrderLine`, and `Payment` rows in PostgreSQL (`O-xxxxxx`); guest checkout and sample-only items fall back to client-side `O-xxxxxx` preview numbers.

## Discount codes

A code only applies after it has been entered and submitted, in the cart or in
checkout Step 3. The applied code is shared between both pages.

| Code          | Result                                                                       |
| ------------- | ---------------------------------------------------------------------------- |
| `WELCOME10`   | €10.00 off                                                                   |
| `SPRING20`    | 20% off the subtotal                                                         |
| `FREESHIP`    | Deducts the cost of the selected shipping method                             |
| `MIN150`      | €15.00 off for a subtotal of €150 or more, otherwise `min_order_not_reached` |
| `EXPIRED5`    | `code_expired`                                                               |
| `INACTIVE`    | `code_inactive`                                                              |
| `COMINGSOON`  | `code_not_started`                                                           |
| anything else | `code_not_found`                                                             |

## Forcing loading, empty and error states

Add `?simulate=<scenario>` to the page URL. The parameter is read when the
simulated call is made, so it must be present on the page where the call happens.

| URL                                      | State shown                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `/products?simulate=empty`               | Catalogue: "No products available at the moment."                                     |
| `/products?simulate=error`               | Catalogue: "Could not load products. Please try again later."                         |
| `/cart?simulate=discount-error`          | Discount code: "Could not validate discount code. Please try again."                  |
| `/checkout?simulate=discount-error`      | Same, in checkout Step 3                                                              |
| `/checkout?simulate=shipping-error`      | Step 2: shipping options unavailable, with "Try again"                                |
| `/checkout?simulate=shipping-empty`      | Step 2: no shipping options                                                           |
| `/checkout?simulate=order-error`         | Step 3: "We could not place your order. Please try again."                            |
| `/checkout?simulate=order-unavailable`   | Step 3: "Order service is currently unavailable. Please try again later."             |
| `/?simulate=categories-loading`          | Circular category selector: skeleton circles (stays loading)                          |
| `/?simulate=categories-empty`            | Circular category selector: no real categories (development previews still show)      |
| `/?simulate=categories-error`            | Circular category selector: "Couldn’t load categories." — "Try again" then loads them |
| `/products/P-1?simulate=related-loading` | Related Products: loading skeleton (stays loading)                                    |
| `/products/P-1?simulate=related-empty`   | Related Products: "No related products are available for this item yet."              |
| `/products/P-1?simulate=related-error`   | Related Products: "Related products could not be loaded right now." with "Try again"  |

## Homepage categories

`loadCategories()` in `src/services/categories.ts` supplies the categories for
the circular category selector (below the promotional cards) and the header
navigation; components receive the `CategorySummary` model from
`src/types/category.ts` and nothing else.

- **Now:** categories come from the mock catalogue (`src/data/categories`), in
  development and production alike, because the whole catalogue is still the
  Marketplace stand-in. The selector therefore links exactly the catalogue's
  categories to the existing filter `/products?category=<name>`. No sample
  categories exist beyond the catalogue. `imageUrl` stays in the model for
  later use.
- **Marketplace:** add its client in `src/services/`, map its categories to
  `CategorySummary` (key = Marketplace category ID, href = catalogue URL for
  that ID) and return it from `loadCategories()` without a mock fallback.
  Do this together with replacing the mock product catalogue, so the selector
  and catalogue filtering keep using the same data.

### Preview categories and Sale

- **Preview categories** in the circular selector (Beauty, Accessories, …)
  come from `loadShortcutPreviews()` and exist **only in development**, so the
  row can be reviewed with the approved ten entries. They are muted,
  non-clickable, have no products or IDs, and are not part of the production
  bundle. Delete `shortcutPreview.ts` once Marketplace categories arrive.
- **Sale** (header navigation, "Sale%") comes from `loadSaleNavigation()` in
  `src/services/sale.ts`. It is a navigation action owned by Marketing, not a
  category. No sale page or Marketing contract exists yet, so it is shown as
  a non-clickable placeholder. When Marketing is connected, that service
  returns the destination and the header shows Sale% as a link.

## Related products

The Related Products section on the product page reads from
`loadRelatedProducts()` in `src/features/storefront/server/services/related-products.ts`.

It calls Search & Recommendations
(`GET /api/v1/recommendations/similar`) with the catalog product id. That
service ranks other active offers in the same category from the shared shop
database. A sample page id is matched to the one catalog product with the
same name. An unknown product or an empty category shows the empty state.

Set `NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=mock` and restart to force the fixed
preview list while designing the section. That list is marked with a
**Preview data** badge. Production builds always call the API.

Logging in from the checkout gate returns to `/checkout` without the
parameter. To test a checkout scenario as a signed-in customer, log in first
and then open the URL.

## Replacing a mock

Keep the function and hook names and replace the bodies:
`validateDiscountCode`, `fetchShippingMethods` and `placeOrder` in
`src/lib/mock-api.ts`; `getProductById` and the product list in
`src/data/products`; `useCart` and the cart actions in `src/lib/cart-store.ts`;
`useMockSession` in `src/lib/mock-session.ts`.
