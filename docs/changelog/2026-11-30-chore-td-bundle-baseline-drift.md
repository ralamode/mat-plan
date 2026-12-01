# Six of the lightest pages stop loading zod in the browser, and the bundle baseline is reset with its history

Tech debt ([plan](../plans/td-bundle-zod-free-client.md)). Nothing on the screen changes.

- Every route's first load carried zod and the `@mat-plan/shared` barrel, about 156 KiB
  uncompressed, for five constants: the theme provider in the root layout imports
  `apps/web/lib/constants.ts`, which took them from the barrel, and every barrel module they lived
  in makes top-level zod calls a bundler cannot drop. Those values now live in zod-free modules
  (`catalog-seed.ts`, `profile-kinds.ts`, `key-by-self.ts`, `values.ts`), are re-exported by their
  domain modules as before, and reach the client through a new subpath, `@mat-plan/shared/values`.
- A guard, `apps/web/test/client-routes-are-zod-free.test.ts`, walks the client code of `/`,
  `/privacy`, `/_not-found`, `/design/tokens`, `/p` and `/sign-in` and fails on any edge to zod,
  naming the import chain. It also pins that each moved value is defined once, in its zod-free
  module. It runs on pre-push (`test-changed.mjs`'s required scanners).
- `program-imports.test.ts` and the new guard share one import walker (`runtimeClosure`,
  `apps/web/test/import-graph.ts`).
- AGENTS.md → Constants: a value a client component imports by value lives in a zod-free module and
  is imported from `@mat-plan/shared/values`.
- The bundle baseline (`.github/bundle-baseline.json`) is reset from this PR's CI measurement, and
  `check-bundle-size.mjs`'s header records how to refresh it with its history.

<!-- TODO(td-bundle-zod-free-client): the per-route, per-PR attribution table and this PR's measured
shrink, filled in by the spawning session after CI measures. -->
