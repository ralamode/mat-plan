# The bundle-size baseline is reset from main, with every route's growth since the last reset attributed

Tech debt. Nothing on the screen changes, and no code changes. The 8 KiB tolerance is unchanged
_(maintainer, 2026-12-07)_.

- Since #879's reset, `main` grew +7,455 B on `/design/program`, +4,811 B on `/p/[profileId]` and
  +1,504 B on `/`. #938's own growth on `/design/program` would take that row past the 8 KiB
  tolerance, so the baseline is reset from main before #938 merges, per
  `check-bundle-size.mjs` § Refreshing the baseline.
- Every PR merged since #879 is accounted for: each one's CI "Bundle size" measurement against main
  at its base, summed per route, comes to main's drift (CI run 47849238078 at `c168dd3d`) exactly.
  PRs whose build was skipped (docs and tooling) or measured within ±2 B contributed nothing:
  `/p/new` and `/settings` flip by 2 B between otherwise identical builds, and the flips net to 0.

## The reset, attributed (bytes, first-load uncompressed JS)

`Baseline` is #879's file. `main` is CI run 47849238078 (`c168dd3d`; #937 since then changes no
client code). Moves of 3 to 256 B (`NOISE_BYTES`) are summed as "smaller PRs"; ±2 B readings count
as none. Routes with identical numbers share a row. Every row adds up: baseline + drift = main. The
new baseline is this PR's own measurement, CI run 47865589362, which equals `main` on every row.

| Route                                                                               | Baseline (#879) |      main | Drift since #879, by PR                                                                                     |
| ----------------------------------------------------------------------------------- | --------------: | --------: | ----------------------------------------------------------------------------------------------------------- |
| `(lazy client chunks)`                                                              |          24,460 |    24,462 | +2: #913 +2                                                                                                 |
| `/` · `/_not-found` · `/privacy`                                                    |         528,876 |   530,380 | +1,504: #897 +1,249, 4 smaller PRs +255                                                                     |
| `/design/program`                                                                   |       1,120,729 | 1,128,184 | +7,455: #931 +3,266, #897 +1,257, #913 +503, #923 +455, #876 +430, #906 +424, #917 +373, 6 smaller PRs +747 |
| `/design/tokens`                                                                    |         767,469 |   769,217 | +1,748: #897 +1,239, 5 smaller PRs +509                                                                     |
| `/p`                                                                                |         744,572 |   747,289 | +2,717: #897 +1,240, #906 +962, 5 smaller PRs +515                                                          |
| `/p/[profileId]`                                                                    |       1,025,322 | 1,030,133 | +4,811: #897 +1,262, #906 +848, #913 +491, #923 +455, #876 +430, #887 +383, #917 +373, 5 smaller PRs +569   |
| `/p/[profileId]/edit`                                                               |         863,188 |   865,790 | +2,602: #897 +1,240, #906 +848, 5 smaller PRs +514                                                          |
| `/p/[profileId]/routine`                                                            |         860,891 |   863,493 | +2,602: #897 +1,240, #906 +848, 5 smaller PRs +514                                                          |
| `/p/new`                                                                            |         904,855 |   908,450 | +3,595: #897 +1,238, #906 +850, #923 +493, 8 smaller PRs +1,014                                             |
| `/programs`                                                                         |         902,929 |   906,522 | +3,593: #897 +1,236, #906 +848, #923 +493, 8 smaller PRs +1,016                                             |
| `/programs/[programId]`                                                             |         974,755 |   978,394 | +3,639: #897 +1,232, #906 +848, #923 +493, 8 smaller PRs +1,066                                             |
| `/programs/[programId]/workouts/[workoutId]` · `/programs/[programId]/workouts/new` |       1,003,917 | 1,007,552 | +3,635: #897 +1,258, #906 +848, #923 +493, 9 smaller PRs +1,036                                             |
| `/settings`                                                                         |         734,791 |   736,962 | +2,171: #897 +1,241, #906 +426, 5 smaller PRs +504                                                          |
| `/sign-in/[[...rest]]`                                                              |         722,263 |   724,442 | +2,179: #897 +1,247, #906 +424, 5 smaller PRs +508                                                          |

## Why each move over 256 B happened

- **#931, +3,266 B on `/design/program` only.** The shared due-date rule (`program/dueness.ts`, new)
  and the fixture builder it rewrote (`program/fixtures/build.ts`). `/design/program` builds its
  fixture worlds in the browser, which is why only that route carries them.
- **#897, +1,232 to +1,262 B on every route.** A dependency group bump. `next analyze` at #897
  (`8fff8418`) and at its parent (`4803b647`), compared module by module on `/`, `/p/[profileId]`
  and `/sign-in`, puts all of it in `tailwind-merge` 3.7.0 → 3.7.1 (+1,282 B, which `cn()` loads
  on every route), less about 30 B across `next`, `clsx` and Radix; `lucide-react` added 26 B on
  the day page; the `@sentry/nextjs` bump added nothing to the client. The analyzer's per-route
  totals moved by +1,249, +1,262 and +1,247 B, the same as CI's.
- **#876, #913, #923, +430 to +503 B on the program and day routes.** Contract shapes (zod schemas)
  added to `program/day-shapes.ts`, `program-shapes.ts` and `writes.ts`, on the routes whose client
  code imports those modules. Schemas no client parses still ship there: the tech-debt entry
  "FAM-1's action schemas are still client JavaScript in the root barrel" covers it. #913 also grew
  `lib/constants.ts` and `values.ts`, which every route loads (+128 to +247 B everywhere).
- **#906, +848 to +962 B on the day, athlete, program and new-athlete routes (`/p` +962), +424 B
  on `/design/program`, `/settings` and `/sign-in`.** The day-nav arrows at 200% text
  (`day-nav.tsx`) and the nav rail's remembered athletes (`nav-rail-memory.tsx`).
- **#887, +383 B on `/p/[profileId]`.** The day nav's Today link.
- **#917, +373 B on `/p/[profileId]` and `/design/program`, +25 B on `/p/new` and the program
  routes, −114 B on the rest.** The G1a screens' new lines; about 60 lines of copy moved out of
  `lib/constants.ts`, which every route loads, into copy modules only some routes import.

## Runs cited

- PR runs, one per mover: #896 47130711543, #887 47140734702, #876 47143708116, #897 47141984395,
  #906 47194351080, #900 47406999503, #913 47595387557, #915 47615541580, #923 47615598769,
  #926 47675824050, #931 47714776390. #877 has no run of its own here: it is #879's last run
  (46683459569) against the run #879 pasted (46672910171); see below. #935's run (47845765599) is
  cited as a zero check: 0 on every row.
- Main runs, where a PR run's base was never measured on main or its run was stale: 47136902001,
  47142094266, 47176783862 → 47179281359 (#897), 47196400863 (#906), 47413626154 (#900),
  47615373587 (#913), 47670169197 → 47672808525 (#917 and #923), 47733340970 (#931).
- #879's baseline was already 29 to 115 B stale when it merged: #877 landed between the run it
  pasted (46672910171) and its last run (46683459569). It stayed under `NOISE_BYTES`, so the step
  passed; it is counted above as #877.
- #917's last PR run (47595640745) built on its stacked branch, not on main, so its share is main's
  move across #917 and #923 (47670169197 → 47672808525) minus #923's own run.
