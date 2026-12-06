---
name: review-feature
description: Review a shop feature change for architecture boundaries, integration contracts and business behavior.
---

Read AGENTS.md, the diff, and the affected feature README. Do not edit code as part of the review.

Check that new reads and writes live in `server/actions/<verb>-<noun>.ts`, use `db` from `@/server/db`, validate with Zod, and authorize on the server. Pages stay thin. Cross-feature imports use `index.ts` or `server/index.ts`. Uploads use UploadThing.

Report concrete findings with file locations. Say which checks ran.
