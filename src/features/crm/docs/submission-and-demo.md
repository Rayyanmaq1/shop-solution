# CRM submission and demo runbook

Presentation: Tuesday, 2026-12-01. Work on local branch `feat/crm/erp-week` in
`/Users/noahmuller/Desktop/shop-solution`. This is an uncommitted review candidate;
there is no published PR, release or deployed link to submit yet.

## What to hand in

The exercise defines three **per-team** deliverables. For the CRM presenter,
prepare these files together with the implementation snapshot:

1. **Versioned API and changelog:** [OpenAPI 0.5.0](../api/openapi.yaml) and
   [changelog](../api/CHANGELOG.md). Both explicitly remain review candidates.
2. **Module tests and reproduction instructions:** [CRM README](../README.md),
   [CRM tests](../tests/), the service/auth/action tests next to their code and
   [native browser/API/MCP tests](../../../../tests/e2e/crm-support.spec.ts).
   Include the [verification report](verification.md) and commands below.
3. **Status report, at most one page:** [CRM status](status.md), explaining which
   steps work, which are blocked and why.

The ownership table, shared independent a-o tests and complete story, combined
results/agent report and live ERP demo are **joint class deliverables**. Do not
claim they are covered by the CRM snapshot. The exercise does not specify an
additional personal contribution log or require slides. Every team presents at
least one live step; slides alone do not satisfy the demo requirement.

## Test it yourself

Use the already prepared isolated local PostgreSQL container. Docker must be
running. The commands below do not select the normal development database:

```sh
cd /Users/noahmuller/Desktop/shop-solution
docker start crm-finished-erp-tests
export CRM_TEST_DATABASE_URL='postgresql://crm:crm@127.0.0.1:55432/shop_crm_integration_test'
```

If `pnpm` is not on your PATH, use `./node_modules/.bin/pnpm` in its place.

Keep the normal `DATABASE_URL` unchanged. The reset and browser-suite guards
refuse the development database and require a separate name ending in `_test`.
Apply migrations only to the isolated target for this one command:

```sh
DATABASE_URL="$CRM_TEST_DATABASE_URL" pnpm db:deploy
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:crm
pnpm format:check
```

The last verified full shared unit/policy run passed **477 tests in 49 files**.
That is not a CRM-only count. `pnpm test:crm` selects the CRM and related Identity
checks and reset/demo guards; the current selected run passed142tests in15files. Lint retains
three existing Storefront checkout warnings.

The browser suite starts its own production app on port 3110 and explicit order
fixture on 3111. It requires a built application. Generate a private temporary
build secret locally; never paste it into reports or commit it:

```sh
export BETTER_AUTH_URL='http://127.0.0.1:3110'
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
pnpm build --webpack
pnpm test:crm:e2e
```

Webpack is the verified fallback: default Turbopack fails locally at worker-port
binding. The existing Storefront downloads Google Fonts while building, so this
step needs network access. Next.js 16.4.2 reports a security advisory and may stop
once to display it; retain that result and repeat the unchanged build command if
instructed by the framework. A dependency upgrade is a separate reviewed task.

The last native browser/API/MCP suite passed **7/7** tests. To watch the browser:

```sh
pnpm test:crm:e2e --headed
```

For a slow step-through rehearsal, use `pnpm test:crm:e2e --headed --debug`.
The suite creates private temporary accounts, checks actual native Better Auth
cookies and PostgreSQL persistence, and cleans up its own accounts and CRM data
at the end. It does not leave usable manual-demo accounts behind. Screenshots
and videos are saved under git-ignored `test-results/crm/`; preserve copies before
rerunning because subsequent runs replace the evidence directory.

**Never run a reset or test suite against the running manual demo database.**
The browser suite uses `shop_crm_integration_test`; the manual demo below uses
`shop_crm_demo_test`. Keep those targets separate. Stop the manual demo with
Ctrl+C before rebuilding the shared application. `pnpm test:crm:reset` deletes
only CRM-owned records in the selected test database, never shared identities or
commerce records; when pointed at the demo database it also removes the questions
and replies you entered there.

## Manual rehearsal and five-minute presentation

Start the isolated manual demo with its **separate** database. Both disposable
databases have already been prepared on this machine:

```sh
CRM_TEST_DATABASE_URL='postgresql://crm:crm@127.0.0.1:55432/shop_crm_demo_test' pnpm demo:crm
```

This inline value applies to the demo command only. The exported test variable
remains `shop_crm_integration_test` for the browser tests. Do not export
`DATABASE_URL` to either test database for the whole shell session.

The launcher uses a separate app on **3112** and an explicitly labelled order
fixture on **3113**. It prepares disposable test data through native auth and
records generated credentials in a private file with mode `0600`. Read the
launcher’s output for that file location, the demo URLs and the exact fixture
order ID; do not guess an order ID or display the credential file on a projector.
The customer fixture is **Ada**. This is local demonstration setup, not a
production account-provisioning interface.

Use two separate browser profiles, or one normal browser and one private window:
**customer** and **staff**. Ordinary tabs share authentication cookies, and
localhost cookies can be shared across ports, so tabs or port changes alone do
not isolate accounts. Sign in once per user through the existing shared login;
CRM itself requests no second login.

Suggested order:

1. **0:00-0:30 — Set expectations.** Say: “This is the CRM contribution running
   inside the shared app with native authentication and real PostgreSQL. Order
   and shipment inputs are local fixtures. The full ERP story is not complete.”
   Show the API/status links briefly and identify your contribution to h/i.
2. **0:30-1:30 — Customer question (h).** In the customer browser, open
   `/account/support`. Enter the exact order ID from the launcher and a question
   such as “When will my M1 arrive?” Save and open the question. Reload to show
   persistence. Do not perform a checkout and describe its mock order as real.
3. **1:30-2:45 — Staff response and history (i).** In the separate staff browser,
   open `/crm`, find Ada, open the question and save a reply. Add an internal
   note through the customer workspace. Show the chronological sale, shipment,
   question and reply references; identify the first two as seeded fixture data.
4. **2:45-3:30 — Customer visibility and privacy.** Reload the customer view.
   Show the persisted staff reply and history, and explain that internal notes
   are restricted to staff and excluded from customer-visible history.
5. **3:30-4:00 — Error and boundary.** Submit a question with `unknown-order`:
   it must fail without a new record. Select a failed-purchase report and submit
   an unverified attempt reference: it must show the current unavailable error
   (503). Explain that this demonstrates safe failure, **not** successful m/n.
6. **4:00-5:00 — Run tests.** Stop the manual demo first. Run `pnpm test:crm`
   and `pnpm test:crm:e2e`, showing their actual results. Keep the full
   `pnpm test` output available as additional shared regression evidence.

Rehearse this once before presenting. Keep local screenshots/videos available
as fallback, but label them as CRM-only recordings. Existing per-browser WEBM
clips are not a complete course-wide a-o fallback film. The exercise’s shared
live demo must still start from a coordinated reset, cover l/m deliberately and
show the joint suite at the end.

## Current limitations to state clearly

1. **Orders and checkout:** shared checkout remains UI-only. CRM order validation
   uses an explicit proposal-shaped fixture in the local demo, not a verified
   real Storefront API or direct access to another feature’s Order table.
2. **Failed purchases:** no trusted purchase-attempt owner lookup exists.
   Failed-purchase creation intentionally returns 503, so real m/n is blocked.
   Logistics delivery failures are not failed purchases.
3. **History inputs:** sale/shipment events are seeded test data; actual owner
   event delivery and its authentication remain unverified.
4. **Identity and review:** canonical binding reads and ticket grants work in
   this branch but require Identity review. Production provisioning/staff-role
   assignment is not provided by CRM. Schema review and two approving reviews remain due.
5. **Shared evidence:** no complete a-o system suite, shared reset orchestration,
   full-story agent pass rate or complete live-demo recording is established.
   Earlier standalone-CRM agent runs are separate historical evidence and must
   not be labelled as Shared-App runs.
6. **Environment and release:** work is local/uncommitted and not deployed;
   Next.js 16.4.2 reports a security advisory, the verified build uses Webpack,
   and three pre-existing checkout lint warnings remain.
