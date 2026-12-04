# Status report: Marketplace, "The Finished, Tested ERP" week

As of 2026-12-05, on the latest `main`. Contract: [`api/openapi.yaml`](../api/openapi.yaml) **3.1.0**, with changelog. The shared login on `/seller`, contract 3.1.0 and the story tests are in a draft pull request, not merged or deployed.

## Story steps

The full step table is not in this repository. The steps below come from other teams' documents; check them against the exercise.

| Step                    | Marketplace's part                                                    | State                                                                                                            |
| ----------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| a: log in once          | Sellers use the shared `/login` and session                           | **Works locally.** The deployed `/seller` still shows its own form; it uses the same accounts.                   |
| d: seller               | Open a shop, list M1 and batteries, get approved, appear publicly     | **Works locally. Blocked on Vercel:** image upload returns 500, and each listing needs an image.                 |
| f: buy M1 and a 4-pack  | Give checkout the prices and stock; show the seller the sale          | **Our part works.** Full step does not: checkout creates no orders. The sales test creates its own order.        |
| k: buy M1 at a discount | Provide M1's product ID and price (59.90 EUR); Marketing discounts it | **Our part works.** Not tested together with Marketing or checkout.                                              |
| l: too many items       | Show available stock (`onHand − held`); protect held units            | **Our part works.** Full step does not: nothing reserves stock at checkout. The test sets the held units itself. |

We found no Marketplace task for the other steps in the repository. Search and Storefront's product page read Marketplace data. This report does not test them together.

## Level 1 tests (run on 2026-12-05)

| Tests                             | Result                           |
| --------------------------------- | -------------------------------- |
| Marketplace, without a database   | 143 passed, 1 skipped (database) |
| Marketplace, with a test database | **144 passed, 0 skipped**        |

The database story test uses the real API handlers, login and PostgreSQL. It checks each Marketplace response against the contract, and covers missing login (401), someone else's shop (403), a seller trying to approve an offer (403), and unapproved offers (404). [How to run the tests](../README.md#level-1-tests).

## What does not work yet, and why

1. **Image upload on Vercel.** Listing images are saved to local disk, which Vercel does not support. This is the likely cause; the server log has not been checked. The class chose UploadThing, and Marketplace still has to move to it.
2. **Orders and stock reservation.** Checkout is only a preview, and its stock changes have no agreed owner. This blocks f, k and l from start to finish.
3. **Code for the 4-pack.** Accounting expects `pack-4`, but Marketplace generates codes such as `v_532d49329993`. The teams need to agree on one. Battery prices are also still Accounting's proposal.
4. **Moderator access.** Marketplace still uses an email list, not `sellers:verify` and `offers:approve`. The `marketplace_staff` role alone gives no access.
5. **Reset and shared tests.** Marketplace has no reset operation. Levels 2 and 3 have not been run.
