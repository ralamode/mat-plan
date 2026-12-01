# The client stops loading zod for five constants, and the bundle baseline is reset with its history

Maintainer's pick, 2026-11-30: "Trim now, 2 PRs". This is **PR A**. **PR B** (separately reviewed)
sets `"sideEffects": false` on `packages/shared`. PR B cannot do PR A's job on its own: `enums.ts`,
`profiles.ts`, `practice-shapes.ts` and `catalog-activity-types.ts` each make top-level `z.enum` and
`z.object` calls that are not pure-annotated. So any export a client uses from one of them keeps the
whole module, and zod with it.

## Where this sits

- **Pillar:** performance (the maintainer's "snappy UI" true north) and the bundle-size gate (`PERF-1`).
  **Release:** Beta 0, tech debt; a standalone fix, not a milestone step.
- **What triggered it:** `/p/[profileId]` reads +7.8 KiB against `.github/bundle-baseline.json`
  (budget ±8 KiB). The baseline was last set by #805, on 2026-11-20.
- _Roadmap alignment (2026-11-30): gates nothing; checked against the private roadmap, nothing to add
  here._

## What was measured

**Attribution:** every PR merged since #805, from CI's own "Bundle size" step. The PR runs build the
merge ref, and each contribution is taken against main at that run's base. They sum to main's drift
within 7 B. For `/p/[profileId]` (+8,018 B):

- **Growth:** #851 +6,305 · #857 +3,496 · #855 +1,902 · #845 +1,367 · #839 +750 · #837 +568 · #849 +428 ·
  #835 +284, plus a few under 200 B each (#818, #812, #795, #850, #798, #807).
- **Shrinks:** #828 −5,078 · #819 −1,431 · #833 −1,300.
- The baseline was already 164 B stale when #805 merged: #795 landed between its run and its merge.

**Module level:** local `next build --analyze` matches CI to within 7 B.

- #851 and #857 added only their own modules. On routes under a `loading.tsx`, Turbopack copies those
  modules into a second chunk, the loading file's own merged chunk, so they cost twice there. Filed as
  tech debt: "Modules under a `loading.tsx` are copied into a second first-load chunk".
- #855 is 1.9 KiB of logic.
- **Every route, `/` included, loads a 173 KB first-load chunk: zod 112,326 B + the shared barrel
  47,654 B + `lib/constants.ts` 11,480 B.**
  - **On every route:** `app/layout.tsx` → `components/theme/theme-provider.tsx` (client, for
    `THEME_STORAGE_KEY`) → `lib/constants.ts` → `@mat-plan/shared` (the barrel). Every barrel module
    the five values live in imports zod.
  - **A second path,** on `/`, `/privacy`, `/_not-found`, `error` and the shell: `site-footer.tsx` →
    `lib/constants.ts`.
  - **A third,** since #851: `nav-rail.tsx` (`PROFILE_KIND_LABELS`), through `RememberRail` and
    `ForgetRail`, on `/p` and `/sign-in`.
- `lib/life/life-activities.ts` (`ACTIVITY_TYPE_KEYS`) is reached from `lib/constants.ts`.
- **Nothing else** in the client code of `/`, `/privacy`, `/_not-found`, `/design/tokens`, `/p` or
  `/sign-in` reaches the barrel or zod at runtime (a static walk). So the expected shrink on those six
  is about 156 KiB (159,980 B), less what `catalog-seed.ts` adds back.

## The change

1. **Zod-free modules in `packages/shared`, each named for what it holds**, and an entry at a new
   subpath `@mat-plan/shared/values` (`packages/shared/package.json` → `exports`).

   **The modules:**
   - **`catalog-seed.ts`** (already zod-free) takes **the whole `ACTIVITY_TYPE_SEED_ROWS` literal**,
     every field, plus `ActivityTypeKey` and `ACTIVITY_TYPE_KEYS`. There is no separate key list: the
     DB seed (`packages/db/src/seed.ts`) and `db:verify` read these same rows. The rows keep
     `satisfies readonly ActivityTypeSeedRow[]` through `import type` from `./catalog-activity-types`;
     that type cycle is erased. `catalog-activity-types.ts` keeps `activityTypeSeedRowSchema` and
     re-exports. The hand-typed `CatalogActivityTypeSeed` becomes that imported type.
   - **`key-by-self.ts`** (new) holds `keyBySelf`, moved from `enums.ts`. `ACTIVITY_TYPE_KEYS` becomes
     `keyBySelf(ACTIVITY_TYPE_SEED_ROWS.map((r) => r.key))`, with no cast.
   - **`profile-kinds.ts`** (new) holds `PROFILE_KINDS`, `ProfileKind`, `PROFILE_KIND` and
     `PROFILE_KIND_LABELS`, together, as `PROFILE_KIND_LABELS`'s own docblock asks. `enums.ts` keeps
     `profileKindSchema` and re-exports.
   - **`values.ts`** is the subpath's entry. It defines the two scalars itself
     (`MAX_HOUSEHOLD_ATHLETES`, `PRACTICE_MINUTES_MIN` and `_MAX`), re-exported by `profiles.ts` and
     `practice-shapes.ts`, and re-exports the rest. Line 1 of its header states the invariant: imports
     no zod, enforced by the guard below.

   **Re-exports:** types go through `export type { … }`, because `isolatedModules` forbids re-exporting
   a type as a value. `values` is not added to the root barrel. Each value stays defined once
   (AGENTS.md → Constants), and the existing barrel exports are unchanged.

2. **The client paths import the subpath, and type imports use `import type`:**
   - `apps/web/lib/constants.ts`, `lib/life/life-activities.ts` and `components/layout/nav-rail.tsx`
     import the values from `@mat-plan/shared/values`;
   - any type they still need from the barrel comes through a clause-level `import type { … }`.
     An all-inline `import { type A }` is erased today only because `verbatimModuleSyntax` is off,
     and the guard counts it as a runtime edge.

   `lib/constants.ts`'s header ("only pure modules (`@mat-plan/shared`, …)") is corrected to name the
   subpath and point at the guard. The convention, in `values.ts`'s header: the subpath is used where it
   takes the barrel off a client path, and elsewhere the barrel is fine until PR B.

3. **The guard: `apps/web/test/client-routes-are-zod-free.test.ts`.**
   - **Shared walker:** a generic `runtimeClosure(roots, opts)` and `isRuntimeEdge` are lifted into
     `apps/web/test/import-graph.ts`, and `program-imports.test.ts`'s `dbClosure` is ported onto them,
     so there is one walker. `packages/shared`'s `reachedFrom` is not used, because it counts
     type-only imports by design.
   - **Roots:** the server files of the six routes (the layout chain, `loading`, `error`, `not-found`,
     `page`) and `components/layout/app-shell.tsx`.
   - **What it walks:** every runtime edge (`static`, `re-export`, `star`, `require`). From the first
     `'use client'` module onward, everything reached is client, including `packages/shared`. It stops
     at `'use server'` modules, which ship as references. A `dynamic` import in the client graph is a
     violation, and it fails closed on `blindSpots()`.
   - **The one rule:** no client-graph edge whose specifier matches `/^zod(\/|$)/`, or whose resolved
     path is zod's package. The message names the path and says "usually a value import from the
     `@mat-plan/shared` barrel; import it from `@mat-plan/shared/values` (types: `import type`)".
   - **Anti-vacuity:** the client seeds include `theme-provider.tsx`, `site-footer.tsx` and
     `nav-rail-memory.tsx`, and the closure contains `lib/constants.ts` and
     `packages/shared/src/values.ts`.
   - **Fixture cases,** permanent, through `importsOf(file, text)`: an inline `type` import, `star`,
     `re-export`, a relative deep path into `packages/shared/src/enums.ts`, a zod-carrying subpath, and
     `import()`.
   - **Pre-push:** it is listed in `test-changed.mjs`'s `REQUIRED_SCANNERS`, so `pnpm test:changed`
     selects it.
4. **One definition, pinned.** A test in `packages/shared` asserts, through `originsOf` on the barrel,
   that each of `MAX_HOUSEHOLD_ATHLETES`, `PRACTICE_MINUTES_MIN`/`MAX`, `PROFILE_KINDS`,
   `PROFILE_KIND_LABELS`, `ProfileKind`, `ACTIVITY_TYPE_KEYS` and `ActivityTypeKey` originates in its
   zod-free module. A re-declaration in a zod module, which a `toBe` test cannot see, then fails.
   _(As built: it lives in `apps/web/test/client-routes-are-zod-free.test.ts`, since `originsOf` is the
   web tests' helper, and reads the names from `originsOf` on `values.ts` rather than listing them:
   each name the subpath publishes has the same origin through the barrel, in a module that loads no
   zod.)_
5. **The baseline refresh, in two pushes:**
   1. The code push. The Bundle step goes red on the six shrinking rows ("re-baseline").
   2. Paste that run's `<details>` JSON into `.github/bundle-baseline.json` verbatim and push. It goes
      green.
   3. Re-run CI immediately before merge. If main moved, re-paste. A stale paste is how #805 shipped
      164 B stale.

   The script accepts any numbers within `NOISE_BYTES` (256 B) of the run, so the paste is the
   discipline, not the script. **Attribution:** the commit body and the changelog fragment carry the
   per-route, per-PR table (§ What was measured, plus this PR's shrink). `check-bundle-size.mjs`'s
   header gains:
   - a short, reusable "refreshing the baseline" paragraph: the method above, per-PR step deltas
     against each run's base, summed to main's drift, citing the run id;
   - a dated three-line summary of this refresh, which points to the commit.

6. **AGENTS.md → Constants** gains one clause: a value a client component imports by value lives in a
   zod-free `packages/shared` module, is imported from `@mat-plan/shared/values`, and is re-exported by
   its domain module. _(As built: AGENTS.md carries a one-line pointer to `values.ts`'s header, which
   holds the rule and its scope; the barrel's header carries the same pointer.)_

## Acceptance

- **The guard and the origins test fail on the parent,** naming the `theme-provider` → `constants` →
  barrel → zod path.
- **This PR's CI measurement:**
  - `/`, `/privacy`, `/_not-found`, `/design/tokens`, `/p` and `/sign-in` shrink by about 150 KiB
    each;
  - every other row moves by at most `NOISE_BYTES`. Anything larger is explained from
    `next build --analyze` before the paste, never absorbed by it.
- **Typecheck, the whole suite, the e2e, `db:verify` and the import pins all pass.**

## Not doing

- `"sideEffects": false`, which is PR B.
- Turbopack `minChunkSize`, the duplicate copies under `loading.tsx` (experimental): filed as tech
  debt for a maintainer call.
- Swapping page-level barrel imports (`athlete-list.tsx`, `rename-form.tsx`, `add-athlete-form.tsx`,
  `life-form.tsx` and about 35 more). Their routes still reach the barrel through other page code
  until PR B, so a swap here would buy nothing.
- `LIFE_ACTIVITIES`' label re-typing the seed row's label, and `SEED_ACTIVITY_TYPE_KEYS` duplicating
  two keys. Both are pre-existing and noted for later.

## Review-response log — three lenses, 2026-11-30 (before implementation)

Lenses: architecture, correctness and tests, reuse. Each finding was verified against the code before
it was accepted.

| #   | Lens(es)                         | Finding                                                                                                                                | Verdict                   | Where it landed                                                                                                                                                                                                         |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | architecture, correctness, reuse | Inline `import { type A }` reads as a runtime edge to the import-graph helper, so the guard would fail on this PR's own `constants.ts` | **accepted**              | clause `import type` on the client paths; the guard counts inline-only as runtime (correct under `verbatimModuleSyntax` too), with a fixture                                                                            |
| 2   | correctness                      | The guard could be fooled: `star`, `re-export`, deep paths, zod-carrying subpaths, `import()`                                          | **accepted**              | whole runtime closure; zod by specifier and resolved path; `dynamic` a violation; fail closed; permanent fixtures                                                                                                       |
| 3   | correctness, architecture        | It could pass vacuously, and its roots were hand-picked (it missed `/p`'s other clients)                                               | **accepted**              | roots are the six routes' server files plus the shell, with a client flag; anti-vacuity seed and closure checks                                                                                                         |
| 4   | architecture                     | One rule: forbid zod; the barrel rule is redundant                                                                                     | **accepted**              | the zod rule; the barrel is named in the message                                                                                                                                                                        |
| 5   | architecture, correctness        | The every-route path is `theme-provider.tsx`, not `site-footer.tsx`                                                                    | **accepted**              | § What was measured                                                                                                                                                                                                     |
| 6   | architecture, reuse, correctness | `ACTIVITY_TYPE_KEYS`: move the rows, not a key list, into the zod-free `catalog-seed.ts`                                               | **accepted**              | § The change 1                                                                                                                                                                                                          |
| 7   | reuse                            | `keyBySelf` re-rolled with a cast; keep `PROFILE_KIND` beside its list                                                                 | **accepted**              | `key-by-self.ts`, `profile-kinds.ts`                                                                                                                                                                                    |
| 8   | reuse                            | A `values.ts` grab-bag groups by kind, not responsibility                                                                              | **accepted**              | modules named for what they hold; `values.ts` is the entry plus two scalars                                                                                                                                             |
| 9   | reuse                            | The guard would be a third import walker                                                                                               | **accepted**              | `runtimeClosure` in `import-graph.ts`, `dbClosure` ported onto it                                                                                                                                                       |
| 10  | correctness                      | Nothing proves "defined once" for primitives that feed both the UI and server validation                                               | **accepted**              | the `originsOf` test                                                                                                                                                                                                    |
| 11  | correctness                      | The baseline procedure (two pushes) and the merge-ref race were unstated; "accepts no other source" was false                          | **accepted**              | § The change 5; the wording corrected                                                                                                                                                                                   |
| 12  | correctness                      | A paste would absorb a regrouping move on other rows silently                                                                          | **accepted**              | acceptance: at most `NOISE_BYTES`, or explained                                                                                                                                                                         |
| 13  | architecture, reuse, correctness | Pre-push would never select the guard                                                                                                  | **accepted**              | `REQUIRED_SCANNERS`                                                                                                                                                                                                     |
| 14  | architecture, reuse              | `constants.ts`' header becomes false; AGENTS.md's enum rule doesn't say where a client value goes                                      | **accepted**              | header corrected; AGENTS.md clause                                                                                                                                                                                      |
| 15  | architecture                     | Say why PR B cannot do this alone                                                                                                      | **accepted**              | the top of this plan                                                                                                                                                                                                    |
| 16  | architecture                     | The attribution belongs in the commit body, not the bundle check's header (a spec, not a ledger)                                       | **partly accepted**       | the full table goes in the commit body and changelog; the header gets a reusable method paragraph plus a dated three-line summary, because the maintainer asked for "the commit body and the guard header" (2026-11-30) |
| 17  | architecture                     | `values` names a file type, not a domain                                                                                               | **pushed back**           | it names the subpath's guarantee, plain to a reader; line 1 of its header states the invariant                                                                                                                          |
| 18  | reuse                            | Swap `athlete-list.tsx` too, or state the convention                                                                                   | **accepted (convention)** | `values.ts`' header; § Not doing lists the page-level swaps                                                                                                                                                             |
| 19  | reuse                            | Guard in `program-imports.test.ts` vs its own file                                                                                     | **its own file**          | it is not program-scoped and shouldn't ride `runImportPins`; `REQUIRED_SCANNERS` covers pre-push                                                                                                                        |
