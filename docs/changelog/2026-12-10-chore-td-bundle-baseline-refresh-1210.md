# The bundle-size baseline is reset from main, with every route's growth since the last reset attributed

Tech debt. Nothing on the screen changes, and no code changes. The 8 KiB tolerance is unchanged.

- Since #962's paste, `main` grew +6,692 B on `/design/program`, +3,270 B on `/programs/[programId]`
  and +867 to +909 B on every other route. The starter screen's own growth (#983, about 2.8 KiB on
  `/design/program`) would take that row past the 8 KiB tolerance, so the baseline is reset from
  main first, per `check-bundle-size.mjs` § Refreshing the baseline.
- Every PR merged since #962 is accounted for: each one's CI "Bundle size" measurement against the
  baseline at its base, summed per route, comes to main's drift exactly. #975, #977, #979 and #982
  skipped the build (docs only); #976 and #968 measured 0 on every row; #984 adds nothing on top of
  #978 and #981; #989 adds 45 B on `/design/program` only.
- While this PR waited, #987 pasted a full baseline from its own run, which carried the drift below
  along with its own growth. #988, #992, #986, #1000 and #999 then merged on top of it, so the
  baseline here is this PR's run on `main` at `b9ee9df2` (48660464528), pasted verbatim. Steps 2 to
  4 are attributed below the first.

## Step 1: #962's paste to `main` at `c2de20dc` (bytes, first-load uncompressed JS)

`Baseline` is #962's file. `main` is #989's last PR run (48619105224), built on `b68c788b` plus
#989, which is `main` at `c2de20dc`. Every row adds up: baseline + drift = main. The new baseline
was that measurement at first, and #984's run (48613586623) equals it on every row but
`/design/program`. Step 2 carries it forward to the baseline this PR pastes.

| Route                                                                               | Baseline (#962) |      main | Drift since #962, by PR                    |
| ----------------------------------------------------------------------------------- | --------------: | --------: | ------------------------------------------ |
| `(lazy client chunks)`                                                              |          24,460 |    24,460 | 0                                          |
| `/` · `/_not-found` · `/privacy`                                                    |         530,497 |   531,364 | +867: #978 +867                            |
| `/design/program`                                                                   |       1,160,828 | 1,167,520 | +6,692: #978 +4,244, #981 +2,403, #989 +45 |
| `/design/tokens`                                                                    |         769,334 |   770,201 | +867: #978 +867                            |
| `/p`                                                                                |         747,406 |   748,273 | +867: #978 +867                            |
| `/p/[profileId]`                                                                    |       1,017,035 | 1,017,902 | +867: #978 +867                            |
| `/p/[profileId]/edit`                                                               |         865,907 |   866,774 | +867: #978 +867                            |
| `/p/[profileId]/routine`                                                            |         863,610 |   864,477 | +867: #978 +867                            |
| `/p/new`                                                                            |         908,919 |   909,828 | +909: #978 +867, #981 +42                  |
| `/programs`                                                                         |         906,969 |   907,878 | +909: #978 +867, #981 +42                  |
| `/programs/[programId]`                                                             |         978,841 |   982,111 | +3,270: #981 +2,403, #978 +867             |
| `/programs/[programId]/workouts/[workoutId]` · `/programs/[programId]/workouts/new` |       1,007,999 | 1,008,908 | +909: #978 +867, #981 +42                  |
| `/settings`                                                                         |         737,079 |   737,946 | +867: #978 +867                            |
| `/sign-in/[[...rest]]`                                                              |         724,559 |   725,426 | +867: #978 +867                            |

## Step 2: `c2de20dc` to `main` at `26e2a618`

`c2de20dc` is step 1's `main` column. `26e2a618` is this PR's run 48648656424 (`main` plus this
PR's docs and comment). Each PR's figure is its run's measured bytes minus the `c2de20dc` column
(its base holds step 1 and no other client change; the runs' own delta columns compare with older
baseline files). Every row adds up exactly:

| Route                                                                               | `c2de20dc` | `26e2a618` | Drift, by PR                                |
| ----------------------------------------------------------------------------------- | ---------: | ---------: | ------------------------------------------- |
| `(lazy client chunks)`                                                              |     24,460 |     24,460 | 0                                           |
| `/` · `/_not-found` · `/privacy`                                                    |    531,364 |    532,295 | +931: #992 +931                             |
| `/design/program`                                                                   |  1,167,520 |  1,180,768 | +13,248: #987 +12,332, #992 +569, #988 +347 |
| `/design/tokens`                                                                    |    770,201 |    770,770 | +569: #992 +569                             |
| `/p`                                                                                |    748,273 |    749,204 | +931: #992 +931                             |
| `/p/[profileId]`                                                                    |  1,017,902 |  1,018,914 | +1,012: #992 +569, #988 +347, #987 +96      |
| `/p/[profileId]/edit`                                                               |    866,774 |    867,343 | +569: #992 +569                             |
| `/p/[profileId]/routine`                                                            |    864,477 |    865,046 | +569: #992 +569                             |
| `/p/new`                                                                            |    909,828 |    910,855 | +1,027: #992 +931, #987 +96                 |
| `/programs`                                                                         |    907,878 |    908,905 | +1,027: #992 +931, #987 +96                 |
| `/programs/[programId]`                                                             |    982,111 |    995,012 | +12,901: #987 +12,332, #992 +569            |
| `/programs/[programId]/workouts/[workoutId]` · `/programs/[programId]/workouts/new` |  1,008,908 |  1,009,573 | +665: #992 +569, #987 +96                   |
| `/settings`                                                                         |    737,946 |    738,515 | +569: #992 +569                             |
| `/sign-in/[[...rest]]`                                                              |    725,426 |    726,357 | +931: #992 +931                             |

- **#987, +12,332 B on `/design/program` and `/programs/[programId]`.** The Move day sheet and its
  model, on the program page that opens it and the preview that renders it; +96 B on five more
  routes, through a chunk they share. #987 pasted its own run; its paste predated #989's +45 B
  on `/design/program`, which is why its run read +45 B against itself.
- **#992, +569 B on every route, +931 B on seven.** The polite live region now in the root layout
  accounts for the 569 B every route carries; the other 362 B on seven routes is the rest of the
  same change, as #992's own run measured it, not split further. A needed a11y fix, inside the
  tolerance.
- **#988, +347 B on `/p/[profileId]` and `/design/program`.** A set un-ticked earlier keeps its
  numbers after a reload, on the day page and the preview that renders it.
- #980 (comments only), #985 (docs), #991 (e2e only) and #993 (docs and mutation numbers) do not
  reach the bundle.
- Runs: #987 48631901418, #988 48624639789, #992 48630321751 (each on a base that holds step 1).

## Step 3: `26e2a618` to `main` at `60437257`

`26e2a618` is step 2's last column. `60437257` is this PR's run 48656013415, pasted verbatim. Only
two rows moved; every other row is byte-identical to step 2.

| Route             | `26e2a618` | `60437257` | Drift, by PR                      |
| ----------------- | ---------: | ---------: | --------------------------------- |
| `/p/[profileId]`  |  1,018,914 |  1,023,094 | +4,180: #986 +2,326, #1000 +1,854 |
| `/design/program` |  1,180,768 |  1,182,736 | +1,968: #1000 +1,968              |

- **#986, +2,326 B on `/p/[profileId]`.** The note that asks before saving a weigh-in more than 8%
  from the last one, on the day page. Its run 48648558191 (base `26e2a618`) also read -2 B on
  `/p/new` and `/settings`, build noise that this PR's run does not show.
- **#1000, +1,854 B on `/p/[profileId]` and +1,968 B on `/design/program`.** The day page says where
  a moved workout went, on the day page and the preview that renders it. Its run 48652776081 (base
  `9241aa76`, which holds #986 and #994) minus #986's run gives these figures.
- #994 (the privacy notice's text, rendered on the server; its run 48632796031 equals step 1's
  `main` on every row) and #995 (the restore tool, outside the app) do not reach the bundle.

## Step 4: `60437257` to `main` at `b9ee9df2`

`b9ee9df2` is this PR's run 48660464528, pasted verbatim. Every moved row is #999's alone. Its
other 15 rows equal #999's own run 48653235293 byte for byte; `/design/program` and `/p/[profileId]`
differ by exactly #1000's +1,968 and +1,854 B, which #999's base `9241aa76` lacks. Against #986's
run, #999's figures read 2 B higher on `/p/new` and `/settings`, the build noise step 3 records.

| Route                                                                                                       | Drift, by PR |
| ----------------------------------------------------------------------------------------------------------- | ------------ |
| `/p` · `/p/new` · `/p/[profileId]` and its `edit` and `routine` · `/programs` and every `/programs/…` route | +1,402: #999 |
| `/design/program` · `/settings` · `/sign-in/[[...rest]]`                                                    | +701: #999   |
| `/` · `/_not-found` · `/privacy` · `/design/tokens` · `(lazy client chunks)`                                | 0            |

- **#999, +701 to +1,402 B.** The athlete side list keeps its scroll position when you switch
  athlete (`nav-rail-memory.tsx`, `nav-rail.tsx`), on the routes that load it.
- After this run, `main` took #1001 (the privacy notice's server-rendered text, and one onboarding
  copy string 19 characters (23 B) longer) and #1002 (e2e only). The string is far inside the guard's
  256 B noise allowance, so the paste is not re-measured for it; this PR's run on its final head
  confirms the paste within that allowance.

## Why each step 1 move over 256 B happened

- **#978, +867 B on every route.** 838 B of it is the sign-in page's copy object, `SIGN_IN_COPY` in
  `lib/constants.ts`. The setup screen is the first client component to read it, for one link label
  (`privacyLink`), so the bundler kept the whole object in that module's client copy, and that
  module rides in the chunk every route loads (the root layout's `ThemeProvider` imports
  `THEME_STORAGE_KEY` from it). Measured: a local production build of `main` (its 16 routes equal
  #984's CI run 48613586623 row for row), and the same build with the setup screen using the label's
  literal instead, which shrank every route by 838 B (`/design/program` by 833 B). The other 29 B
  are small `lib/constants.ts` values the setup screen also reads. No route needs the object in
  client JS: `/sign-in` renders it on the server, and the setup screen (shown only by
  `/design/program`'s preview) reads one 20-character label. So **the 838 B is avoidable on every
  route**, not growth the feature needed. It is pasted rather than held, so the next screen is not
  blocked; the Tech-Debt (Beta 1) row "Every route loads the sign-in page's copy (838 B) because the
  setup screen reads one link label from SIGN_IN_COPY in lib/constants.ts" moves the object to its
  own module, which shrinks those routes again (inside the tolerance, so with no refresh of its
  own).
- **#978, +3,377 B more on `/design/program`.** The household setup screen itself (its form, results
  and privacy lines), which the design preview renders.
- **#981, +2,403 B on `/design/program` and `/programs/[programId]`.** The Put-on dialog's weekday
  choice (`put-on-dialog.tsx`, `days-label-fields.tsx`) and its copy (`move-copy.ts`), on the
  program page that opens it.

## Runs cited

- PR runs: #978 48605755658, #981 48605046597, #989 48619105224, #984 48613586623, #968 48600326827,
  #976 48436769531 (0 on every row); #975 48418836361, #977 48599940691, #979 48601936230 and #982
  48608918217 skipped the build.
- #978 and #981 ran on the same base (`aee14b47`) and touch disjoint rows except the shared +867 B,
  which only #978 carries; #984's run, on a base holding both, equals their sum on every row. #989
  (`setup-screen.tsx`'s retry focus) ran on `b68c788b`, so its +45 B is its own.
