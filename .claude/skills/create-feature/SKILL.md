---
name: create-feature
description: Implement or extend a shop feature using the agreed team boundaries and documented public contracts.
---

Read AGENTS.md, docs/feature-guide.md, and the target feature README.

1. Put a new read or write in `src/features/<feature>/server/actions/<verb>-<noun>.ts`. Import `db` from `@/server/db` there. Check the session or permission, then validate with Zod.
2. Keep `src/app` pages and route files thin. They call that action. Do not add a repository, service, query, or handler layer.
3. Import another feature only from its `index.ts` or `server/index.ts`.
4. File uploads go through UploadThing. Read docs/uploads.md.
5. A new column or table is a change to `prisma/schema.prisma`, then `pnpm db:migrate --name <what-changed>`. Commit the schema and the generated migration. Do not write SQL by hand.
6. Update the feature README when the public behavior changes. Add a test for the changed business rule, including one denied case.
7. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm docs:check`.
