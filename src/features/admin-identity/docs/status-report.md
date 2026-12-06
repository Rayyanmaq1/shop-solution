# Status report: Admin & Identity, "The Finished, Tested ERP" week

As of 2026-11-30. Branch `feat/admin-identity/erp-week` in the fork `andreaspensenstadler/shop-solution`. Tracking spec: fork issue #5.

## Our part of the story

| Story part                                      | State           | Notes                                                                                                                                                                                                                           |
| ----------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a – log in once                                 | **works**       | One session is accepted by Admin & Identity (pages, `/api/v1/identity/*`) and Logistics. Storefront's shared `/login` page is merged; both browser tests of it pass.                                                            |
| Test accounts for b–o                           | **works**       | `customer@test.local` and `staff-<module>@test.local` for all eight modules, password from `IDENTITY_TEST_PASSWORD`; the customer has its `Customer` record.                                                                    |
| Staff permissions for b–o                       | **partly**      | `admin_identity_staff`, `marketplace_staff`, `crm_staff`, `accounting_staff` and `marketing_staff` hold their agreed permissions. Storefront, Search and Logistics have not named their permissions yet; their roles are empty. |
| Reset                                           | **works**       | `POST /api/v1/identity/reset`, `pnpm identity:reset`, `seedIdentity()`; test environments only. Not yet part of a shared class reset command: its owner is still open.                                                          |
| One login for modules outside the app           | **works**       | `GET /api/v1/identity/session`, `/check` and `/customer` (own `customerId`, for CRM), no shared secret. The old `erp_access_token` adapter stays until Marketing and Marketplace switch.                                        |
| Own account `/account`                          | **done**        | Not part of the story. Password change, other devices signed out, per-session sign-out.                                                                                                                                         |
| Contract                                        | **done**        | [`api/openapi.yaml`](../api/openapi.yaml) 1.1.0 with changelog; every database-test response is validated against it.                                                                                                           |
| Level 2/3 (shared suite, story a–o, agent runs) | **not started** | The shared class suite does not exist yet. Our login fixture is ready for it.                                                                                                                                                   |

## Tests actually run (2026-11-30, after merging upstream/main)

| Command                                                                          | Result                                                                                                                                                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                                                                      | 410 passed, 1 failed: `marketplace/tests/contract.test.ts` (fails on upstream/main too; Windows path separators in the Marketplace test, not Admin & Identity) |
| `ADMIN_IDENTITY_TEST_DATABASE_URL=<disposable> pnpm test admin-identity`         | 13 files, 113 tests passed                                                                                                                                     |
| `pnpm test:e2e identity-step-a identity-account` against a `NODE_ENV=test` build | 10 passed, including both tests of the shared `/login` page                                                                                                    |
| `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm docs:check`                   | pass                                                                                                                                                           |

How to run them: [README, "Run the Admin & Identity tests"](../README.md#run-the-admin--identity-tests).

## What blocks the rest

1. Permission names from Storefront, Search & Recommendations and Logistics.
2. A class decision on who owns the shared test suite and the shared reset command (levels 2 and 3).
3. Class confirmation of our row in `docs/constitution.md` and of the catalog owner (Admin & Identity does not take it).
