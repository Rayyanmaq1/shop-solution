# CRM integration into the shared ERP

Status: local implementation authorized on `feat/crm/erp-week`; affected-owner review and two approving reviews remain required. This ports the existing CRM exercise contribution, not missing checkout/inventory implementations.

## Scope and boundaries

- Use the shared Better Auth session through Admin & Identity's public server entry point. No second login, external JWT cookie or parallel authentication service.
- Use canonical Customer IDs. Identity exposes a minimal read-only user/customer binding. CRM never provisions User or Customer rows. CRM reads its customer profile content; orders and shipments remain behind owner interfaces.
- Use the ticket permissions (`tickets:read`, `tickets:write`, `tickets:reply`) that Admin & Identity grants to `crm_staff`, alongside `customer_notes:write`. The read-only binding export requires Identity review before merge.
- Port support questions/replies, internal customer notes, deterministic customer history, thin JSON routes and staff/customer screens into `src/features/crm/`. Expose public operations from server/index.ts and client-safe UI from index.ts.
- Keep order validation behind the existing proposed Storefront HTTP adapter with explicit configuration. No canonical Order table access in CRM. With no verified purchase-attempt operation, failed-purchase creation returns 503 without persistence. Do not invent orders or attempts.
- Add only CRM-owned tables in a forward migration, with canonical customer and actor references where appropriate. Preserve existing migrations and all other feature behavior.
- Provide isolated PostgreSQL checks, CRM-only reset, native-session UI evidence and honest run instructions. No full a-o success claim, merge, push or deployment.

## Acceptance criteria

1. Native Better Auth sign-in works for CRM pages, actions and JSON APIs; unauthenticated requests return 401 (pages redirect to the existing login), authority failures return 503, revoked sessions and grants deny the next request. Actor IDs come from the authority, never the caller.
2. Staff use live ticket/customer/note permissions. A customer can create/read only their own questions and replies through their trusted binding; customers cannot write staff replies or internal notes, enumerate other customers or view their support/history. Missing customer binding does not create a row.
3. Valid order questions and staff replies persist in PostgreSQL, reload through the owning API and keep canonical customer/order/author IDs. Strict server Zod rejects malformed/extra fields and invalid pagination. Unknown/foreign orders fail without records; missing/unavailable owner services fail visibly. Failed purchase validation remains closed with 503.
4. Customer history combines verified sale/shipment event references with questions/replies, ordered by timestamp and a stable tie-breaker, never another customer's events. Event identity is unique; internal notes are excluded from customer-visible history.
5. Staff can find canonical customer profiles, create questions, read context, reply, keep internal notes and inspect history at `/crm`. Customers can access their own support at `/account/support`. Shared UI/tokens, labelled keyboard-operable forms and announced errors are required. Retain entered data after failures.
6. Custom JSON writes verify same origin; sensitive responses are no-store. Routes/actions/pages consume only CRM public entry points. Native login routes and other feature interfaces remain intact.
7. The CRM reset targets only a separate `_test` database, deletes only CRM-owned rows, and is repeatable without removing users, customers, orders, roles or migration history. Tests distinguish mocked owner interfaces from real native-session/database evidence.
8. Port CRM MCP tools to `/api/mcp/crm`, using the same authenticated services and request-local credentials. Tool inputs never accept actor IDs or tokens; writes keep origin protection.
9. Update CRM OpenAPI, README, migration impact, verification and remaining external blockers; run docs:check, lint, typecheck, test, format:check and build and report actual outcomes.

## Isolated manual demonstration

A local `demo:crm` launcher may prepare disposable customer/staff accounts,
canonical customer binding and staff-role fixtures in a separately migrated
`CRM_TEST_DATABASE_URL` ending in `_test`. This is explicitly test setup, never
a public provisioning operation. The launcher uses native Better Auth signup
and login, a private generated secret, loopback app3112 and a clearly labelled
order-owner fixture3113. It seeds only CRM sale/shipment test-event references;
no actual order, stock or invoice is claimed. It never enables failed-purchase
validation. Credentials must be stored privately outside the repository, never
printed or included in deliverables. Shutdown deletes only identities and CRM
records created by that launcher. A smoke mode must verify native customer/staff
sign-in and owning CRM reads before graceful cleanup. Do not run other suites
against the same demo database concurrently.
