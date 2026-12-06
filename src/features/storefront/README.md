# Storefront

## Scope and status

Customer-facing shop navigation, product discovery, cart, checkout (`/checkout`), account profile (`/account/profile`), and shared auth pages (`/login`, `/signup`, `/register`).

- **Owned routes:**
  - **Shop (`src/app/(storefront)/`):** `/`, `/products`, `/products/[productId]`, `/cart`, `/checkout`, `/wishlist`, `/account/profile`, `/info/[slug]`, `/discount-preview`.
  - **Auth (`src/app/(auth)/`):** `/login`, `/signup`, `/register`.
- **Auth & workspaces:** Uses `signInWithEmail`, `signUpWithEmail`, and `safeReturnPath` from `@/features/admin-identity` (PR #40), redirects signed-in users away via `redirectIfAuthenticated` (PR #60), and reads live sessions with `authClient.useSession()`. `Header` fetches `GET /api/v1/storefront/workspaces` to show permission-scoped staff dashboard links; Storefront itself is customer-facing and defines no staff permissions.
- **Cart persistence:** Guest carts stay in `localStorage` (`cart-store.ts`). Signed-in carts sync via `CartSync` and `/api/v1/storefront/cart` (`GET`/`PUT`), provisioning `Customer` via `getOrCreateCustomer` on first use and persisting `Cart`/`CartItem` rows for active catalog `OfferItem`s.
- **Checkout & order persistence:** Signed-in checkout for active catalog `OfferItem`s persists `Order`, `OrderAddress`, `OrderLine`, `OrderDiscount`, `OrderDiscountAllocation`, and `Payment` (`status: "PENDING"`) via `POST /api/v1/storefront/orders`, re-validating discounts server-side with Marketing. Guest checkout and mock/sample items fall back to the client preview (`placeOrder` in `mock-api.ts`) because `Order.customerId` and `Order.cartId` are required.
- **Explicit boundaries:** Storefront does **not** approve payments, generate invoices, or trigger Logistics `POST /shipments`.

## Checkout workflow

1. **Step 1 — Customer & Addresses:** Signed-in or guest customer enters shipping/billing addresses (normalized with ISO 3166-1 alpha-2 country code).
2. **Step 2 — Delivery Options:** Storefront displays shipping options (**title, description, price**) for the customer to choose (from Logistics API once Issue #66 is exposed; currently `mock-api.ts`).
3. **Step 3 — Payment & Discounts:** Customer enters payment details (client-side preview) and optionally applies a discount code (validated via Marketing).
4. **Order Submission (`POST /api/v1/storefront/orders`) & Step 4 — Confirmation:**
   - For signed-in customers with catalog `OfferItem`s, Storefront re-validates discounts server-side with Marketing and persists `Order`, `OrderAddress`, `OrderLine`, `OrderDiscount`, `OrderDiscountAllocation`, and `Payment` (`status: "PENDING"`).
   - Storefront emits `order.placed` to Marketing and displays the confirmation screen.
   - **Downstream handoff (outside Storefront):** Accounting reviews/approves the `Payment` (`PENDING` → `CONFIRMED`), generates the `Invoice` / `InvoiceLine` rows, and triggers Logistics `POST /shipments`.

## Integration contract

- **Client-safe entry point:** `src/features/storefront/index.ts`
- **Server-only entry point:** `src/features/storefront/server/index.ts` (`server-only`; exports `redirectIfAuthenticated`, `getWorkspacesHandler`, `getCartHandler`, `syncCartHandler`, `placeOrderHandler`, `loadCustomerCart`, `syncCustomerCart`, `placeCustomerOrder`)
- **Shared assets:** `public/assets/` and `public/Layouts/`

| Endpoint                            | Auth     | Purpose                                                      | Responses (`Cache-Control: no-store`) |
| ----------------------------------- | -------- | ------------------------------------------------------------ | ------------------------------------- |
| `GET /api/v1/storefront/workspaces` | Optional | Returns permission-scoped staff dashboard links for `Header` | `200` (empty list if anonymous)       |
| `GET /api/v1/storefront/cart`       | Required | Loads the signed-in customer's active PostgreSQL cart        | `200`, `401`, `503`                   |
| `PUT /api/v1/storefront/cart`       | Required | Replaces active `CartItem` rows for valid `OfferItem`s       | `200`, `400`, `401`, `503`            |
| `POST /api/v1/storefront/orders`    | Required | Validates discounts and persists order + `PENDING` payment   | `200`, `400`, `401`, `503`            |

See the [feature guide](../../../docs/feature-guide.md) and [feature README template](../../../docs/templates/feature-readme.md) for conventions.

## Data and integrations

- **Database tables written:** `Cart`, `CartItem`, `Order`, `OrderAddress`, `OrderLine`, `OrderDiscount`, `OrderDiscountAllocation`, `Payment` (`status: "PENDING"`).
- **Database tables read:** `Offer`, `OfferItem`, `Product`, `ProductVariant`, `Category`, `Seller`, `ShippingMethod`, `Promotion`, `DiscountCode`.

| Team                         | Integration & expectations                                                                                                                                                                                                                     | Status                                                                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Admin & Identity**         | `readShopActor`, `getOrCreateCustomer`, `checkShopPermission`, Better Auth helpers                                                                                                                                                             | Integrated                                                                                                                             |
| **Search & Recommendations** | `GET /api/v1/recommendations/similar` on product detail (`NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=mock` is dev-only)                                                                                                                               | Integrated                                                                                                                             |
| **Marketing**                | Server discount validation (`validateDiscount`) and `order.placed` events (`POST /api/v1/marketing/events`)                                                                                                                                    | Validation integrated; events wired                                                                                                    |
| **Logistics**                | Checkout Step 2 only needs public `GET /api/v1/logistics/shipping/methods` (`code`, `title`/`name`, `description`, `price`); Storefront never calls `POST /shipments`                                                                          | Mocked in `mock-api.ts` ([Issue #66](https://github.com/rohit4242/shop-solution/issues/66))                                            |
| **Accounting**               | Storefront writes `Order` + `Payment` (`PENDING`); Accounting approves payment (`CONFIRMED`), creates `Invoice`/`InvoiceLine`, and triggers Logistics. Customer invoice read (`/account/orders/[orderId]` via `getInvoiceForOrder`) is planned | Shared-DB invoicing in [PR #65](https://github.com/rohit4242/shop-solution/pull/65); payment approval pending; invoice read unassigned |
| **Marketplace**              | Stock/availability validation and reservation on order placement                                                                                                                                                                               | Pending alignment                                                                                                                      |
| **CRM**                      | Header **Support** links to `/account/support`; customer order lookup (`GET /api/v1/customers/{customerId}/orders`) and delivery notifications belong to CRM                                                                                   | Pending alignment                                                                                                                      |

## Verification

```sh
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`src/features/storefront/tests/` covers `cart-service` and `order-service` unit tests with mocked dependencies.
