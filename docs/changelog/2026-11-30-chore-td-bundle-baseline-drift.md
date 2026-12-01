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
- AGENTS.md → Constants and the barrel's header point to `packages/shared/src/values.ts`'s header,
  which holds the rule for values a client imports and where it applies.
- The bundle baseline (`.github/bundle-baseline.json`) is reset from this PR's CI measurement, and
  `check-bundle-size.mjs`'s header records how to refresh it with its history.

## The baseline reset, attributed (bytes, first-load uncompressed JS)

`Baseline` is #805's file; `main` is main before this PR (CI run 46542246570, `4b147a4b`); `this PR`
is CI run 46568535926, now the baseline. The drift column sums the per-PR deltas from each merged
PR's own CI "Bundle size" step, against main at that run's base. PRs under 500 B on a route are
summed as "smaller PRs"; "noise" is the 7 to 9 B by which main's measured drift differs from the
per-PR sum. Routes with identical numbers share a row. Every row adds up exactly: baseline + drift
= main, and main + this PR = new baseline.

| Route                                                                               | Baseline (#805) |      main | Drift since #805, by PR                                                                                                                                  |  This PR | New baseline |
| ----------------------------------------------------------------------------------- | --------------: | --------: | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------: | -----------: |
| `(lazy client chunks)`                                                              |          24,586 |    24,490 | −96: #812 +4, #819 −100                                                                                                                                  |        0 |       24,490 |
| `/` · `/privacy` · `/_not-found`                                                    |         695,714 |   688,929 | −6,785: #828 −5,078, #833 −1,300, #819 −1,051, 12 smaller PRs +637, noise +7                                                                             | −159,835 |      529,094 |
| `/design/tokens`                                                                    |         934,385 |   927,522 | −6,863: #828 −5,078, #819 −1,314, #833 −1,300, 13 smaller PRs +822, noise +7                                                                             | −159,835 |      767,687 |
| `/p`                                                                                |         901,655 |   904,389 | +2,734: #851 +6,341, #857 +3,394, #828 −5,078, #819 −1,331, #833 −1,300, 11 smaller PRs +701, noise +7                                                   | −159,835 |      744,554 |
| `/sign-in/[[...rest]]`                                                              |         884,246 |   882,198 | −2,048: #851 +3,208, #857 +1,709, #828 −5,078, #833 −1,300, #819 −1,280, 11 smaller PRs +686, noise +7                                                   | −159,835 |      722,363 |
| `/p/[profileId]`                                                                    |       1,028,574 | 1,036,592 | +8,018: #851 +6,305, #857 +3,496, #855 +1,902, #845 +1,367, #839 +750, #837 +568, #828 −5,078, #819 −1,431, #833 −1,300, 10 smaller PRs +1,432, noise +7 |     +477 |    1,037,069 |
| `/p/[profileId]/edit`                                                               |         904,022 |   907,560 | +3,538: #851 +6,312, #857 +3,508, #795 +883, #828 −5,078, #819 −1,346, #833 −1,300, 10 smaller PRs +552, noise +7                                        |     +477 |      908,037 |
| `/p/[profileId]/routine`                                                            |         904,031 |   907,378 | +3,347: #851 +6,312, #857 +3,508, #798 +590, #828 −5,078, #819 −1,343, #833 −1,300, 10 smaller PRs +651, noise +7                                        |     +477 |      907,855 |
| `/p/new`                                                                            |         922,205 |   924,897 | +2,692: #851 +6,305, #857 +3,394, #828 −5,078, #819 −1,365, #833 −1,300, 15 smaller PRs +727, noise +9                                                   |     +477 |      925,374 |
| `/settings`                                                                         |         896,677 |   894,741 | −1,936: #851 +3,208, #857 +1,823, #828 −5,078, #819 −1,315, #833 −1,300, 15 smaller PRs +717, noise +9                                                   |     +477 |      895,218 |
| `/programs`                                                                         |         920,539 |   922,982 | +2,443: #851 +6,094, #857 +3,394, #828 −5,078, #819 −1,376, #833 −1,300, 11 smaller PRs +702, noise +7                                                   |     +477 |      923,459 |
| `/programs/[programId]`                                                             |         992,370 |   994,808 | +2,438: #851 +6,094, #857 +3,394, #828 −5,078, #819 −1,420, #833 −1,300, 11 smaller PRs +741, noise +7                                                   |     +477 |      995,285 |
| `/programs/[programId]/workouts/[workoutId]` · `/programs/[programId]/workouts/new` |       1,017,625 | 1,019,901 | +2,276: #851 +6,094, #857 +3,394, #828 −5,078, #833 −1,572, #819 −1,178, 11 smaller PRs +609, noise +7                                                   |     +477 |    1,020,378 |
| `/design/program`                                                                   |       1,133,868 | 1,133,148 | −720: #851 +3,104, #845 +1,367, #839 +831, #857 +692, #837 +568, #828 −5,078, #833 −1,807, #819 −1,426, 9 smaller PRs +1,022, noise +7                   |     +477 |    1,133,625 |

- **This PR's +477 B** on the routes that still load the barrel was explained from
  `next build --analyze` before the paste: the new zod-free modules' wrappers (`values.ts` +238,
  `profile-kinds.ts` +261, `key-by-self.ts` +82), partly offset by the barrel (−193) and `enums.ts` (−86),
  and ±140 B of minifier mangling in zod. It is not a duplicated module.
- The baseline was 164 B stale when #805 merged: #795 landed between its run and its merge.
