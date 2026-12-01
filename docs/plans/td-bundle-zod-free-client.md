# The client stops loading zod for five constants, and the bundle baseline is reset with its history

Maintainer's pick, 2026-11-30: "Trim now, 2 PRs". This is **PR A**. **PR B** (separately reviewed) sets
`"sideEffects": false` on `packages/shared`.

## Where this sits

- **Pillar:** performance (the maintainer's "snappy UI" true north) and the bundle-size gate (`PERF-1`).
  **Release:** Beta 0, tech debt; a standalone fix, not a milestone step.
- **What triggered it:** `/p/[profileId]` reads +7.8 KiB against `.github/bundle-baseline.json`
  (budget ±8 KiB). The baseline was last set by #805, on 2026-11-20.
- _Roadmap alignment (2026-11-30): gates nothing; checked against the private roadmap, nothing to add
  here._

## What was measured

**Attribution:** every PR merged since #805, from CI's own "Bundle size" step. The PR runs build the
merge ref, and the contributions are taken against main at each run's base. They sum to main's drift
within 7 B. For `/p/[profileId]` (+8,018 B):

- **Growth:** #851 +6,305 · #857 +3,496 · #855 +1,902 · #845 +1,367 · #839 +750 · #837 +568 · #849 +428 ·
  #835 +284, plus a few under 200 B each (#818, #812, #795, #850, #798, #807).
- **Shrinks:** #828 −5,078 · #819 −1,431 · #833 −1,300.
- The baseline was already 164 B stale when #805 merged: #795 landed between its run and its merge.

**Module level:** local `next build --analyze` matches CI to within 7 B.

- #851 and #857 added only their own modules. On routes under a `loading.tsx`, Turbopack copies those
  modules into a second chunk, the loading file's own merged chunk (`minChunkSize` 50 KB), so they
  cost twice there.
- #855 is 1.9 KiB of logic.
- **Every route, `/` included, loads a 173 KB first-load chunk: zod 112,326 B + the shared barrel
  47,654 B + `lib/constants.ts` 11,480 B.** The path is the root layout's client `site-footer.tsx` →
  `lib/constants.ts` (and `lib/life/life-activities.ts`) → `@mat-plan/shared` (the barrel). Every
  barrel module those values live in imports zod.
- Since #851, `nav-rail.tsx` (`PROFILE_KIND_LABELS`) is a second such path, through `RememberRail` and
  `ForgetRail`, on `/p` and `/sign-in`.

## The change

1. **A zod-free values module in `packages/shared`**, exported at a new subpath `@mat-plan/shared/values`
   (`packages/shared/package.json` → `exports`). It holds the definitions of:
   - `MAX_HOUSEHOLD_ATHLETES`;
   - `PRACTICE_MINUTES_MIN` and `PRACTICE_MINUTES_MAX`;
   - `PROFILE_KINDS` and `PROFILE_KIND_LABELS`;
   - `ACTIVITY_TYPE_KEYS`, with the seed data it is derived from (the activity-type keys), so the keys
     are not re-typed.

   Their current modules **import from it and re-export**, so the barrel's exports are unchanged and
   each value is defined once (AGENTS.md → Constants). The values module imports nothing that imports
   zod: only types, erased under `isolatedModules`, and other zod-free modules.

2. **The client paths import the subpath:** `apps/web/lib/constants.ts`, `apps/web/lib/life/life-activities.ts`
   and `apps/web/components/layout/nav-rail.tsx`. Type-only imports from the barrel stay; they are
   erased.
3. **A guard, so zod cannot come back silently:** a Vitest import-graph test, built on the existing
   `apps/web/test/import-graph.ts` helper. It walks the static imports from the root layout's client
   modules (`site-footer.tsx`, plus every `'use client'` module the root layout and `app/page.tsx`
   reach) and from `nav-rail-memory.tsx`. It fails on any edge to the `@mat-plan/shared` barrel or to
   `zod`, naming the path it took. Type-only imports are excluded, as `program-imports.test.ts` already
   excludes them. A mutation proof: a value import from the barrel added to `constants.ts` turns it red.
4. **The baseline refresh.** `.github/bundle-baseline.json` is pasted from this PR's measured CI JSON;
   the guard accepts no other source. Every row is attributed: the commit body and a dated block in
   `check-bundle-size.mjs`'s header list, per route, the drift since #805 by PR, and this PR's shrink.

## Acceptance

- **The guard fails on the parent:** on main's `lib/constants.ts` it names the barrel edge.
- **This PR's own CI measurement:** `/`, `/privacy`, `/_not-found`, `/design/tokens`, `/p` and `/sign-in`
  each shrink by roughly 160 KB. Shell and day routes are unchanged within noise; their page code still
  imports the barrel, which is PR B's ground.
- **Typecheck, the whole suite, the e2e and `db:verify`** (shared changed) all pass. The import pins
  pass too.

## Not doing

- `"sideEffects": false`, which is PR B.
- Turbopack `minChunkSize`, the duplicate copies under `loading.tsx` (experimental). Filed as tech debt
  for a maintainer call.
- Moving the page-level barrel imports (rename-form, athlete-list, the day components) to zod-free
  modules. PR B's tree-shaking is the cheaper route to those.

## Review-response log

_To be filled by the engineering panel (architecture, correctness and tests, reuse)._
