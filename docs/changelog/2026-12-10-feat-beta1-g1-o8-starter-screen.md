# The starter — the read-only starter screen, on the preview route

The real starter screen replaces its stand-in. It shows on the preview route only; no live page
mounts it until the integration PR, after the starter's writer and its confirmed definition land.

- **2026-12-10** — **BETA1-G1 O-8: "Try the starter" opens a read-only page of the starter program
  (O2), with one action, "Make an editable copy"** ([plan](../plans/beta1-g1-5a-onboarding-and-ops.md)
  → § O-8). The page says who wrote it ("Drafted with AI help; every rep checked by a person."), that
  no set goes to failure, and that a starter carries no weights.
  - Each workout shows its name, how many items it holds and the weekdays it is on, in the program
    page's own words. The per-item lines the plan described need the items, which the frozen program
    read does not carry, so the screen shows what the contract holds rather than widen it.
  - Each result has one next step. A first copy opens the copy's program page, which says it was
    copied and moves focus there. A household that already has a copy (a second
    tap, another phone) is told "You already have a copy", and "Open your copy" takes the button's
    place, focused, so the next step is where the thumb already is. The household's program limit
    and a copy that did not land each show a line the screen reader announces. One tap sends one
    request, and a retry reuses the same attempt id, so a lost response never makes a second copy.
  - The screen never says nobody is put on the copy: that line waits until the starter's writer is
    confirmed to assign nobody.
  - Lane O's a11y spec now also scans the starter's tapped states, in light and dark, at 200% text
    and 360px.
- **Bundle baseline refreshed** (`.github/bundle-baseline.json`, pasted from CI run 48670523333 on
  this PR's merge with main 2e4a9a2f). The drift since #990's paste, from each PR's own "Bundle size"
  run:

  | Route                                                        | Change   | From                                         |
  | ------------------------------------------------------------ | -------- | -------------------------------------------- |
  | every route                                                  | +200 B   | #998 (narrow-screen margins, weigh-in hooks) |
  | `/p/[profileId]`                                             | +639 B   | #998                                         |
  | `/design/program`                                            | +6.0 KiB | #1004 (Move back)                            |
  | `/design/program`                                            | +2.8 KiB | this PR (the starter screen)                 |
  | `/programs/[programId]`                                      | +6.0 KiB | #1004                                        |
  | `/programs/[programId]/workouts/[workoutId]`, `workouts/new` | +953 B   | #1004                                        |

  #997 and #1007 moved no row. On `/design/program`, #1004's run (+6,189 B) and this PR's run before
  the merge (+2,823 B) sum to within 23 B of the measured +8,989 B.
