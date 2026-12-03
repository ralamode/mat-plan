# Every page loads less JavaScript: the bundler may now drop shared modules a page does not use

Tech debt, PR B of [the zod-free client plan](../plans/td-bundle-zod-free-client.md). Nothing on the
screen changes.

- `packages/shared/package.json` declares `"sideEffects": false`. A route that imports one value from
  the `@mat-plan/shared` barrel no longer ships every module the barrel re-exports, only the ones
  whose exports it uses.
- `/settings` stops loading zod (−158.6 KiB): its only shared value, `PROFILE_KIND_LABELS`, comes
  from a zod-free module since #862, and the barrel's zod modules are now dropped. No guard covers
  that route yet, so it is filed in [tech-debt](../tech-debt.md).
- The account and program pages drop 14 to 48 KiB of shared code they imported but never ran:
  movement search, the catalog, the program shapes.
- A guard, `packages/shared/src/side-effect-free.test.ts`, holds the package to what the flag
  promises. It fails on a module that does something when imported (a bare import, a top-level
  statement or `export default` of an expression, a static class member, a write to `globalThis`, a
  prototype or zod's registry), and pins the flag itself. A planted `globalThis` write fails it,
  naming the file and line.
- The bundle baseline is reset from this PR's CI measurement.

## The baseline reset (bytes, first-load uncompressed JS)

`Baseline` is #862's file. `main` is main before this PR (`5143bf90`). Its drift is #865 on every
row (CI run 46589028457) plus #875's +132 B on `/p/[profileId]` and `/design/program` (run
46668657484); #871 moved no row. `This PR` is CI run 46672910171, built on that main, and is now the
baseline. A local build of the same tree matched it to the byte.

| Route                                                                               | Baseline (#862) |      main | Drift (#865, #875) |  This PR |            | New baseline |
| ----------------------------------------------------------------------------------- | --------------: | --------: | -----------------: | -------: | ---------: | -----------: |
| `/settings`                                                                         |         895,218 |   897,177 |             +1,959 | −162,386 | −158.6 KiB |      734,791 |
| `/p/[profileId]/routine`                                                            |         907,855 |   909,858 |             +2,003 |  −48,967 |  −47.8 KiB |      860,891 |
| `/p/[profileId]/edit`                                                               |         908,037 |   910,043 |             +2,006 |  −46,855 |  −45.8 KiB |      863,188 |
| `/programs/[programId]`                                                             |         995,285 |   997,365 |             +2,080 |  −22,610 |  −22.1 KiB |      974,755 |
| `/programs`                                                                         |         923,459 |   925,495 |             +2,036 |  −22,566 |  −22.0 KiB |      902,929 |
| `/p/new`                                                                            |         925,374 |   927,399 |             +2,025 |  −22,544 |  −22.0 KiB |      904,855 |
| `/programs/[programId]/workouts/[workoutId]` · `/programs/[programId]/workouts/new` |       1,020,378 | 1,022,470 |             +2,092 |  −18,553 |  −18.1 KiB |    1,003,917 |
| `/design/program`                                                                   |       1,133,625 | 1,136,803 |             +3,178 |  −16,074 |  −15.7 KiB |    1,120,729 |
| `/p/[profileId]`                                                                    |       1,037,069 | 1,039,438 |             +2,369 |  −14,116 |  −13.8 KiB |    1,025,322 |
| `/design/tokens`                                                                    |         767,687 |   768,725 |             +1,038 |   −1,256 |   −1.2 KiB |      767,469 |
| `/sign-in/[[...rest]]`                                                              |         722,363 |   723,383 |             +1,020 |   −1,120 |   −1.1 KiB |      722,263 |
| `/p`                                                                                |         744,554 |   745,642 |             +1,088 |   −1,070 |   −1.0 KiB |      744,572 |
| `/` · `/_not-found` · `/privacy`                                                    |         529,094 |   529,833 |               +739 |     −957 |   −0.9 KiB |      528,876 |
| `(lazy client chunks)`                                                              |          24,490 |    24,590 |               +100 |     −130 |   −0.1 KiB |       24,460 |

## Where the bytes went (`next build --analyze`, before and after)

Per route, the client code the analyzer attributes to each source. The totals agree with the
measurement above to within 1 KiB.

| Route                                               |      zod |  `packages/shared` |   uuid | Next and app |
| --------------------------------------------------- | -------: | -----------------: | -----: | -----------: |
| `/settings`                                         | −112,408 |            −46,859 | −1,258 |         −984 |
| `/p/[profileId]/routine`                            |     −526 |            −46,141 | −1,258 |       −1,019 |
| `/p/[profileId]/edit`                               |     −526 |            −45,295 |     −1 |       −1,010 |
| `/p/new` · `/programs` · `/programs/[programId]`    |     −526 | −21,305 to −21,327 |     −1 | −624 to −712 |
| `/programs/…/workouts/*`                            |     −526 |            −17,012 |     −1 |         −948 |
| `/design/program`                                   |     −526 |            −14,383 |     −1 |       −1,133 |
| `/p/[profileId]`                                    |     −526 |            −12,579 |     −1 |         −977 |
| `/sign-in/[[...rest]]`                              |        0 |               −166 |      0 |         −934 |
| `/p`                                                |        0 |                −11 |      0 |       −1,036 |
| `/` · `/_not-found` · `/privacy` · `/design/tokens` |        0 |               −321 |      0 | −620 to −915 |

- **`packages/shared`:** the largest drops are `movement-search.ts` (6.8 KiB), `catalog-movements.ts`
  (5.4), `program/program-shapes.ts` (4.0), `program/pieces.ts` (3.5), `catalog/vocabulary.ts` (3.1)
  and `program/day-shapes.ts` (2.6), on every route that loads the barrel and uses none of them.
- **zod −526 B** on the routes that still need zod: inferred to be zod code only the dropped modules
  reached.
- **Next and app, −0.6 to −1.1 KiB on every route:** tens of bytes each, spread over Next's runtime
  files. Fewer modules mean shorter module ids and names after minification; no code is removed.
  Four app files grow by 10 to 44 B each for the same reason, and the server actions' client stubs
  by 150 to 215 B each.
