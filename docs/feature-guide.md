# Feature structure and worked example

Read this alongside architecture.md, coding-conventions.md and tech-stack.md. The example below describes future implementation, not existing shipment endpoints or tables.

## Repository map

```text
src/
├── app/                         # Routing and page composition
│   ├── (storefront)/            # Route group; absent from URL
│   ├── (auth)/                  # Login routes when implemented
│   ├── admin/                   # /admin routes
│   ├── seller/                  # /seller routes
│   └── api/
│       ├── auth/[...all]/       # Better Auth handler (implemented)
│       ├── health/              # Liveness endpoint (implemented)
│       └── v1/                  # Future versioned business JSON API
├── features/                    # Ten team-owned business areas
│   └── logistics/
│       ├── components/          # shipment-status.tsx
│       ├── hooks/               # use-shipment-tracking.ts (if needed)
│       ├── schemas/             # create-shipment.schema.ts
│       ├── types/               # shipment.ts
│       ├── utils/               # format-tracking-number.ts
│       ├── server/
│       │   ├── actions/         # get-shipment.ts, create-shipment.ts
│       │   └── index.ts         # Public server API; server-only
│       ├── tests/               # shipment-service.test.ts
│       ├── index.ts             # Public client-safe exports
│       └── README.md            # Owner, scope, contracts and owned data
├── shared/
│   ├── components/ui/           # shadcn Button, Input, Label, Card
│   ├── hooks/                   # Reusable browser behavior
│   ├── schemas/                 # Technical schemas such as pagination
│   ├── utils/                   # cn and other pure utilities
│   ├── types/                   # Technical cross-cutting types
│   └── config/                  # Public configuration without secrets
└── server/                      # Shared runtime infrastructure
    ├── auth.ts                  # Better Auth instance
    └── db.ts                    # Prisma client
```

All ten features use the same folder convention. Add a folder when its first file needs a home. Do not create an empty layer to fill the tree.

A read or write is a server action in `server/actions/<verb>-<noun>.ts`. `get-shipment.ts` exports `getShipment`. The file imports `db` from `@/server/db`, checks the session or permission, and validates input with Zod. Do not add a repository, service, query, or handler file for new code. Older features may still have those folders; leave them until that team changes the code.

## Naming and imports

```tsx
// components/shipment-status.tsx
export function ShipmentStatus() {
  /* render feature UI */
}
```

```ts
// Allowed: a consumer uses the public server interface.
import { getShipment } from "@/features/logistics/server";
// Allowed: inside Logistics, use local implementation files.
import { shipmentSchema } from "../../schemas/shipment.schema";
// Disallowed from another feature:
// import { getShipment } from "@/features/logistics/server/actions/get-shipment";
```

Use kebab-case files, PascalCase components/types and camelCase functions. Reserve index.ts for public exports. Public client entry points must not re-export Prisma, secrets or server APIs. Import shared UI as `@/shared/components/ui/button`; feature-specific UI belongs in the feature.

## Zod example

```ts
import { z } from "zod";

export const createShipmentSchema = z.object({
  orderId: z.string().min(1).max(128),
  shippingMethod: z.enum(["standard", "express"]),
});
export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
```

TypeScript helps developers at compile time; Zod checks actual runtime data. Validate browser/API input on the server. The allowed values here are illustrative and need a team contract.

## Request flow

```text
Browser → page or route handler
        → server action in server/actions/<verb>-<noun>.ts
        → session and permission checks
        → Zod validation
        → db (Prisma) → PostgreSQL
```

For example, `create-shipment.ts` reads the Better Auth session, parses input with Zod, checks that this user may fulfill this order, and writes with `db`. A route file under `src/app/api/v1` only calls that action. The route returns 201 with `{ data: shipment }`. Unauthenticated access is 401; denied access is 403. Never trust a browser-supplied user ID or role.

A hidden button does not authorize the operation. The action checks ownership or the staff permission. A server-rendered page calls `getShipment` directly. It does not fetch this app's own HTTP endpoint. Use a transaction when one action writes several rows. Call another feature's server function instead of writing its tables.

## Testing and PR example

A shipment service test should show that a customer cannot create staff-only shipments and that an unready order is rejected without persistence. Add a success case and cover retry/idempotency behavior when carrier integration is introduced. Test the rules rather than reproducing method internals.

Use a branch such as `feat/logistics/create-shipment`. In the PR, describe the action and public contract, schema/migration changes, affected teams, and actual test results. Two people approve it. They may be on the same team or on different teams. See the [contribution guide](contribution-guide.md).

## Feature README checklist

Before exposing a feature API, record its owning team, operations, input/output types, authorization rules, domain errors, tables it owns, dependencies and verification commands. Record breaking changes with affected consumers in the same PR.

Start with the [feature README template](templates/feature-readme.md) and follow the [documentation checklist](README.md#where-teams-put-their-docs).
