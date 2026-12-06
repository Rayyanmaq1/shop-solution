# Live demo: story step a (Admin & Identity)

Step a: **the user logs in once, centrally.** Every module accepts the session; nobody signs in a second time during the whole story. Admin & Identity presents this step and hands over to the next team in the same browser session.

## Demo configuration

Whoever starts the app for the class demo sets these variables. They make every module accept the Admin & Identity test accounts, including the modules that still decide by email list instead of permission names. Use a disposable or demo database: the reset rewrites the test accounts.

```sh
# Shared app
DATABASE_URL=<demo database>
BETTER_AUTH_URL=<app origin, e.g. http://localhost:3000>
BETTER_AUTH_SECRET=<random, at least 32 characters>

# Admin & Identity: reset and test accounts (test environments only)
ENABLE_TEST_RESET=true
IDENTITY_TEST_PASSWORD=<shared with the class privately, never committed>

# Modules that decide by email until they use permission names
LOGISTICS_STAFF_EMAILS=staff-logistics@test.local
MARKETING_AUTH_MODE=local
MARKETING_MANAGER_EMAILS=staff-marketing@test.local
MARKETPLACE_MODERATOR_EMAILS=staff-marketplace@test.local
ACCOUNTING_STAFF_EMAILS=staff-accounting@test.local
```

Start with `pnpm dev`, or `pnpm build` and then `next start` with `NODE_ENV=test`. With `NODE_ENV=production` the reset is always off. `MARKETING_AUTH_MODE=local` is needed because Marketing's default mode uses the legacy `erp_access_token` adapter, which needs the separate Identity service. `ACCOUNTING_STAFF_EMAILS` takes effect once Accounting's invoice pages are merged.

## Test accounts

All accounts use `IDENTITY_TEST_PASSWORD`. The reset (`POST /api/v1/identity/reset`) restores them.

| Account                                   | Role                           | Accepted by (verified 2026-11-30 on `main`, demo configuration)                                      |
| ----------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `customer@test.local`                     | none (customer record)         | every module as a signed-in customer; no staff permission                                            |
| `staff-admin-identity@test.local`         | `admin_identity_staff`         | `/admin/users` (`roles:assign`)                                                                      |
| `staff-marketplace@test.local`            | `marketplace_staff`            | Marketplace moderation (`GET /api/v1/marketplace/sellers` 200)                                       |
| `staff-logistics@test.local`              | `logistics_staff`              | Logistics (`GET /api/v1/logistics/session` returns the user)                                         |
| `staff-marketing@test.local`              | `marketing_staff`              | `promotions:read`, `promotions:write`; Marketing promotions (`GET /api/v1/marketing/promotions` 200) |
| `staff-crm@test.local`                    | `crm_staff`                    | `tickets:read`, `tickets:write`, `tickets:reply`, `customers:read`                                   |
| `staff-accounting@test.local`             | `accounting_staff`             | `invoices:read`, `invoices:write`; Accounting's allowlist once its pages are merged                  |
| `staff-storefront@test.local`             | `storefront_staff`             | sign-in only: no permission names agreed yet                                                         |
| `staff-search-recommendations@test.local` | `search_recommendations_staff` | sign-in only: no permission names agreed yet                                                         |

Every other module's staff check answered 403 for these accounts, and the customer was refused every staff check.

## If the class wants one account for the whole story

The exercise says "one login at the start". If the class wants a single signed-in account for every actor (staff, seller, customer), no code change is needed:

1. Create the demo account on the shared `/signup` page, for example `demo@test.local`. The reset does not touch it, because it is not a test account.
2. Sign in as `staff-admin-identity@test.local`, open `/admin/users`, find the demo account and grant every `<module>_staff` role. Sign out.
3. Add the demo email to every list in the demo configuration (`LOGISTICS_STAFF_EMAILS`, `MARKETING_MANAGER_EMAILS`, `MARKETPLACE_MODERATOR_EMAILS`, `ACCOUNTING_STAFF_EMAILS`), separated by commas, and restart the app.
4. Every signed-in user may open a Marketplace shop, so the same account can also act as the seller in step d.

Use it only for the demo; grant and revoke are recorded in the audit log.

## Before the demo

1. Start the app with the demo configuration above.
2. Reset: run the shared class reset, or for identity alone `curl -X POST <app>/api/v1/identity/reset` (or `pnpm identity:reset`).
3. Have the fallback recording of this step ready.

## On stage (about 2 minutes)

1. Open the shop as a visitor and go to `/admin/users`: the app asks for the login (redirect to `/login?next=/admin/users`).
2. Optional error state: a wrong password shows an error and creates no session.
3. Sign in once on the shared login page (`staff-admin-identity@test.local` to show the back office, or the agreed story account).
4. Back on `/admin/users` without a second login: the account list with the test accounts and their `<module>_staff` roles.
5. Show that Admin & Identity accepts the same session over HTTP: `GET /api/v1/identity/session` and `GET /api/v1/identity/check?permission=roles:assign`.
6. Hand over to the next team in the same browser: no second login until step o.

## Rehearsal checklist

- [ ] Presenter for step a agreed in class
- [ ] Story account agreed (test accounts per actor, or one demo account)
- [x] Dry run from a reset on `main` with the demo configuration (2026-11-30)
- [x] Fallback recording made (2026-11-30)
- [ ] `IDENTITY_E2E=1 pnpm test:e2e identity-step-a` green against the demo app
