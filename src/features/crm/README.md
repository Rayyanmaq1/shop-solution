# CRM

## Scope and status

Team CRM owns support questions/tickets, staff replies, internal customer notes,
received-event references and customer profile content. This shared-app port
covers the CRM contribution to exercise steps h/i and the local support screens.
Failed-purchase m/n remains blocked by the missing purchase-attempt owner contract.
This branch is an implementation for review, not a completed shared a-o story.

[Integration acceptance criteria](docs/integration-spec.md) ·
[Verification and blockers](docs/verification.md) · [OpenAPI](api/openapi.yaml) · [Changelog](api/CHANGELOG.md)

## Native authentication and ownership

CRM uses Admin & Identity's public `resolveShopCustomer` and
`checkShopPermission` server operations. The existing `/login` is the only login.
Identity resolves canonical `Customer.userId`; CRM does not create accounts,
Customer rows or identity bindings. An account without a binding sees a clear
unavailable-profile state. CRM never treats an email match as customer identity.

Customers can create and read questions and replies for their own trusted
Customer ID. Staff need live `tickets:read`, `tickets:write`, `tickets:reply` and
`customers:read` as applicable. Internal notes require `customer_notes:write`
for writes and `customers:read` for reads; they never appear in customer-visible
history. Reply/note authors come from the verified session. Grant/session changes
apply on the next operation; identity outages deny access.

Admin & Identity's `20261130120000_admin_identity_crm_ticket_permissions`
migration grants the three ticket permissions to `crm_staff`. CRM checks live
permissions, and Identity handles role assignment. The new read-only binding
export requires **Admin & Identity review** alongside the two approving reviews.

## Public server operations

Import from `@/features/crm/server`. Each operation accepts request `Headers`,
validates input and checks access internally; callers cannot supply an actor.

| Operation             | Arguments after headers                                                | Result / access                                                                 |
| --------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `searchCrmCustomers`  | `{ q, limit?, offset? }`                                               | Customer summaries; `customers:read`                                            |
| `getCrmCustomer`      | `customerId`                                                           | Canonical profile summary; own customer or `customers:read`                     |
| `createSupportTicket` | `customerId`, `{ kind, body, orderId }` or `{ kind, body, attemptId }` | Persisted ticket; own customer or `tickets:write`                               |
| `listCustomerTickets` | `customerId`, `{ limit?, offset? }`                                    | Oldest-first tickets; own customer or `tickets:read`                            |
| `getSupportTicket`    | `ticketId`                                                             | One ticket with customer scope check                                            |
| `createSupportReply`  | `ticketId`, `{ body }`                                                 | Persisted reply; `tickets:reply` only                                           |
| `listSupportReplies`  | `ticketId`, `{ limit?, offset? }`                                      | Oldest-first replies with customer scope check                                  |
| `listCustomerHistory` | `customerId`, `{ limit?, offset? }`                                    | Verified event references and support history; own customer or `customers:read` |
| `addCustomerNote`     | `customerId`, `{ body }`                                               | Internal note; `customer_notes:write` only                                      |
| `listCustomerNotes`   | `customerId`, `{ limit?, offset? }`                                    | Internal notes; `customers:read` only                                           |

Lists return arrays, paginated by `limit` (default 20, maximum 100) and `offset`
(default 0). JSON routes live under `/api/v1/crm` and use `{ data }` or
`{ error: { code, message } }`. Invalid input is 400; no session 401; denied access
403; missing records 404; invalid owner response 502; unavailable owner 503.
Custom writes require an exact same-origin `Origin`; responses are private/no-store.
See the machine-readable contract for exact fields and examples.

## Screens and setup

- `/crm`: staff search of existing canonical customer profiles.
- `/crm/customers/<customerId>`: questions, chronological history and internal notes.
- `/crm/tickets/<ticketId>`: question context, replies and staff reply form.
- `/account/support`: own questions and answers, using the trusted session binding.

Install using the repository's frozen lockfile. Apply migrations to the intended
local database with `pnpm db:deploy`. Use the existing shared signup/login. Customer
provisioning and staff assignment belong to Identity; do not grant roles through
public signup. A missing binding is not silently provisioned by CRM.

Set `CRM_STOREFRONT_API_URL` only to an explicitly configured order-owner API.
The current adapter follows the existing CRM proposal:
`GET /api/v1/customers/{customerId}/orders`, returning
`{ data: [{ orderId, customerId, placedAt, items, total }] }`.
[The proposed owner contract](api/storefront-proposal.yaml) is included for review.
It is not a claim that Storefront publishes that operation. Native shared checkout
is still UI-only; CRM does not read the Order table to bypass its missing service.
No configured/valid owner response means a visible failure, never an invented order.

Failed-purchase creation always returns 503 until a real owner operation can
verify the attempt and its customer. Logistics failed delivery attempts cannot
serve as purchase attempts. Existing positive persistence tests using owner stubs
must not be reported as shared m/n success.

## MCP

`/api/mcp/crm` exposes ten tools for customer search, tickets, replies, history
and internal notes. It uses the native Better Auth cookie and the same public
services as the UI/API. There are no actor, author or token tool arguments.
Credentials are captured per request, never kept in global model state. POST and
DELETE require the exact app `Origin`; external clients must send it explicitly.
Read/write annotations identify mutations. Tool failures return safe domain
errors. Native session and grant checks run again when each tool executes.

## Data and migration impact

CRM writes only `crm_support_ticket`, `crm_support_reply`, `crm_customer_note`
and `crm_received_event`. Tickets/notes reference canonical Customer records;
replies/notes reference canonical users. The new forward migration preserves
all earlier migrations and existing commerce/auth data. This is a fresh port;
no automatic migration of IDs or records from the separate CRM database occurs.

History includes only supported sale/shipment events whose order belongs to the
requested customer in the validated owner response. It sorts UTC timestamps then
stable source/record IDs. Event source/ID is unique. Event ingestion/authentication
with owners remains a handoff; no anonymous event writer is added by this port.
Internal notes are separate and never enter that history.

## Manual demo and submission

Use the [submission and demo runbook](docs/submission-and-demo.md) for the three
team deliverables, local test commands and the presentation sequence. With a
separate migrated `CRM_TEST_DATABASE_URL` and an existing build, `pnpm demo:crm`
starts the native shared app on3112 plus an explicitly labelled order fixture
on3113. Generated login credentials are stored in a private local file and
removed on Ctrl+C. Runtime CRM gains no provisioning or authentication bypass.
Use a different database from automated checks. `pnpm demo:crm --smoke` verifies
startup and native-session owning-API reads, then cleans up its own fixtures.

## Tests and reset

```sh
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
pnpm test:crm
```

For PostgreSQL/native-session browser checks, create a separate disposable
PostgreSQL database ending in `_test`, set `CRM_TEST_DATABASE_URL` privately, and
apply the migrations to that database with
`DATABASE_URL="$CRM_TEST_DATABASE_URL" pnpm db:deploy` for that command only, then
run `pnpm test:crm:e2e`. The runner starts a separate
CRM test server and explicit local order-owner fixture, then exercises actual
Better Auth sign-in and CRM APIs/screens. Test-only accounts, bindings and role
assignments are setup data, not a production provisioning mechanism. It does not
establish compatibility with a real Storefront API or the complete ERP story.

`pnpm test:crm:reset` clears only the four CRM tables in
`CRM_TEST_DATABASE_URL`. It rejects development/non-test targets and never resets
shared users, customers, orders, roles or migration history. Coordinate other
owners' resets separately. Do not run concurrent suites against this same database.

Affected consumers/reviewers: Admin & Identity (binding, grants, canonical FKs),
Storefront (customer support links, proposed order lookup), Logistics (event
handoff), shared schema maintainer and the two independent review groups.
