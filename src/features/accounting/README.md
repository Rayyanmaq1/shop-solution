# Accounting

## Scope and status

Owned by the Accounting team (Mamoun Mourad, Youssef Mohamed, Mohamed Aqel): invoices with German VAT for every paid order, shown to Accounting staff. Accounting never moves real money. See the [team directory](../../../docs/team-ownership.md).

Storefront owns checkout, orders and payments; Accounting owns invoices. Storefront creates no invoice: it saves the order and its `CONFIRMED` payment in the shared database, and Accounting builds the one binding invoice from those rows and stores it in the shared `Invoice` and `InvoiceLine` tables (story steps f, k and o).

| Part                     | Where                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shared Next.js app       | Invoice workspace [`/accounting/invoices`](../../app/accounting/invoices/page.tsx), developer docs [`/docs/accounting`](../../app/docs/accounting/page.tsx), routes `/api/v1/accounting/...`. Code in this folder. |
| Contract                 | [contract/openapi.yaml](contract/openapi.yaml) **2.0.0**, also served at `/docs/accounting/openapi.yaml`.                                                                                                          |
| Data                     | The shared database: Accounting writes `Invoice` and `InvoiceLine` and reads the order rows (see "Data and integrations").                                                                                         |
| Agent work (weeks 4 – 8) | A separate Python service with the MCP server and agents in [api/](api/README.md) (contract [api/stufe4/openapi.yaml](api/stufe4/openapi.yaml) 0.5.0, in memory). The shop does not depend on it.                  |

Decided by Accounting:

- one invoice per paid order, number `INV-` plus the order number (`O-123456` → `INV-123456`);
- the invoice is binding: VAT per line on the line total after its stored discount, rounded half up; shipping is its own 19 % line; the invoice must equal the amount paid, otherwise nothing is written and the order is listed for the order owner;
- discounts are taken as stored (`OrderDiscountAllocation.amountMinor`), never recalculated.

Still open, outside Accounting:

- Storefront calling `invoiceOrder(order.id)` after checkout, and computing `OrderLine.taxMinor` / `Order.taxTotalMinor` per line after the discount (today the invoice shows a note when they differ);
- the seller's commission rate (`Seller.commissionBasisPoints`, Marketplace PR #55) and commission columns, before invoices can show seller payouts again;
- who resets every module for the story, and the shared test suite.

## Run locally

1. Start the shared database (`docker compose up -d`) and apply the migrations (`pnpm db:deploy`).
2. `pnpm dev`, sign in with an account that has the `accountant` role (Admin & Identity's test account `staff-accounting@test.local`), or set `ACCOUNTING_DEMO_MODE="true"` locally, and open `/accounting/invoices`.
3. Place an order in the shop. Its invoice appears in the workspace.

| Variable                       | Purpose                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                 | The shared database (invoices live there).                                                       |
| `ENABLE_TEST_RESET`            | `true` enables `POST /api/v1/accounting/reset` (shared with Admin & Identity; never production). |
| `ACCOUNTING_DEMO_MODE`         | `true` opens the workspace without a login, locally. Ignored when `NODE_ENV` is `production`.    |
| `ACCOUNTING_TEST_DATABASE_URL` | Disposable local database for the story tests (`tests/story.db.test.ts`).                        |

## Public contract

[contract/openapi.yaml](contract/openapi.yaml). Money is int cents with VAT included.

| Interface                                                                  | Who uses it                     | What it does                                                                                                       |
| -------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `invoiceOrder(orderId)` from `@/features/accounting/server`                | Storefront, after checkout      | Creates the invoice from the stored order; returns the existing one on a second call.                              |
| `POST /api/v1/accounting/invoices` `{ "orderId" }`                         | Accounting staff, tools         | The same over HTTP: 201 new, 200 existing, 409 not paid, 422 amounts do not add up.                                |
| `getInvoiceForOrder(orderId)`, `GET /api/v1/accounting/invoices?orderId=`  | Storefront's order page, step o | The invoice of one order; 404 / empty list = none (step l).                                                        |
| `getInvoice("INV-…")`, `GET /api/v1/accounting/invoices/{invoiceId}`       | CRM, Storefront                 | Lines, payments with reference, shipment status, checkout's VAT.                                                   |
| `listInvoices({ customerId, paymentStatus })`                              | CRM, Analytics                  | Invoice summaries.                                                                                                 |
| `invoicePaidOrders()`                                                      | the invoice workspace           | Safety net: invoices every paid order without an invoice; lists the ones that cannot be invoiced, with the reason. |
| `POST /api/v1/accounting/reset`                                            | story reset, tests              | Deletes every invoice; only with `ENABLE_TEST_RESET=true`, never in production.                                    |
| `includedVatMinor`, `invoiceNumberFor`, types from `@/features/accounting` | Storefront                      | Client-safe: the VAT rule and the invoice number.                                                                  |

**Authorization.** The workspace and routes use Admin & Identity's `checkShopPermission`: viewing needs `invoices:read`, creating needs `invoices:write`. Staff get both through the `accountant` role (granted on `/admin/users`, see the [permission catalogue](../admin-identity/README.md#permission-catalogue)); customers never hold them. `invoiceOrder` is a server function for Storefront's own server code.

**Errors.** The shared envelope `{ "error": { "code", "message", "fieldErrors"? } }`.

| HTTP      | Code                                                        | When                                                          |
| --------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| 422       | `DISCOUNT_NOT_ALLOCATED`, `TOTAL_MISMATCH`, `INVALID_ORDER` | The stored order does not add up; nothing is written          |
| 422       | `VALIDATION_ERROR`                                          | Invalid request                                               |
| 409       | `NOT_PAID`                                                  | No confirmed payment for the order's total yet                |
| 404       | `NOT_FOUND`                                                 | Unknown order or invoice; the reset outside test environments |
| 401 / 403 | `UNAUTHENTICATED` / `FORBIDDEN`                             | Not signed in, or without `invoices:read` / `invoices:write`  |
| 503       | `ACCOUNTING_UNAVAILABLE`, `IDENTITY_UNAVAILABLE`            | The database or the login check cannot be reached             |

## Data and integrations

Accounting writes only `Invoice` and `InvoiceLine` ([canonical shop schema](../../../prisma/schema.prisma)); no schema change.

| Invoice                                                                                                            | Built from                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `Invoice` (`number`, `netMinor`, `taxMinor`, `grossMinor`), one per order                                          | `Order` (`id`, `currency`, `shippingMinor`, `discountTotalMinor`, `grandTotalMinor`)                                                        |
| one `InvoiceLine` per order line (`orderLineId`, `description`, `quantity`, `taxRateBasisPoints`, net, VAT, gross) | `OrderLine` (`productName`, `variantLabel`, `quantity`, `unitPriceMinor`, `taxRateBasisPoints`) minus `OrderDiscountAllocation.amountMinor` |
| shipping line (`orderLineId` null, 19 %)                                                                           | `Order.shippingMinor` minus `OrderDiscount.shippingMinor`, `ShippingMethod.name`                                                            |
| payment status and references (shown)                                                                              | `Payment` with status `CONFIRMED`, minus `Refund`                                                                                           |
| shipment status (shown)                                                                                            | `Shipment.status` (Logistics)                                                                                                               |
| checkout's VAT (shown when different)                                                                              | `Order.taxTotalMinor`                                                                                                                       |

| Depends on       | For                                           |
| ---------------- | --------------------------------------------- |
| Storefront       | The saved order and its confirmed payment     |
| Marketing        | The stored discount allocations, via checkout |
| Admin & Identity | Sessions and the `invoices:*` permissions     |
| Logistics        | The shipment status                           |

Consumers are Storefront, CRM and Analytics (invoice reads).

## Verification

| Command                                                        | Covers                                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm test` (`src/features/accounting/tests/`)                 | VAT rules and story numbers, the invoice service with a fake database, the routes, the permission check |
| `ACCOUNTING_TEST_DATABASE_URL=<local db> pnpm test accounting` | Story steps f, k, l, o and the story in order from a reset, against PostgreSQL (`story.db.test.ts`)     |
| `pnpm lint`, `pnpm typecheck`                                  | The Next.js part                                                                                        |
| `python -m pytest` (from `api/`; not in CI)                    | The separate Python service used for the agent work                                                     |

Known limits:

- no seller payouts on invoices until the shared schema stores the commission;
- credit notes for returns exist only in the Python service, not yet in the shared database.
