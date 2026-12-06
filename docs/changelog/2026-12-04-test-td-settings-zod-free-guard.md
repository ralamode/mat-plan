# The zod-free client guard now covers `/settings`

Tech debt; no change to what the app does or ships.

- `/settings` has loaded no zod in the browser since `packages/shared` declared
  `sideEffects: false` (2026-12-01), but only because the bundler drops the barrel modules its one
  shared value does not need. Nothing named it if that stopped: the bundle gate would have shown a
  ~156 KiB row to re-baseline, not the import that caused it.
- `app/settings/athlete-list.tsx` now takes `PROFILE_KIND_LABELS` from `@mat-plan/shared/values`,
  the zod-free subpath, instead of the barrel.
- `apps/web/test/client-routes-are-zod-free.test.ts` walks `/settings` (its `layout` and `page`) with
  the six routes it already covered. Run before the import moved, it fails and names the barrel
  import; after it, it passes, and nothing else in the route's client graph reaches zod.
- Closes the [tech-debt](../tech-debt.md) row.
