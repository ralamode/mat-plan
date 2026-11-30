# Plan: the day page's workouts get a stronger header and a band

Tech debt ([plan](../plans/td-day-section-bands.md)), the fix the maintainer approved on 2026-11-30
for workouts that run together on a fast scroll. The plan only; the code follows in the same PR
after PERF-3 PR 3 (#845) merges. The maintainer decided the panel's four questions on 2026-11-30: a `#f3f3f3` light band with "N not saved" on a chip, the program name inside the heading, cards on the page colour, and the count and Collapse on their own line below 640px.

- The time label moves inside the workout's heading, so a screen reader moving by heading hears
  "Before practice, Morning habits"; the region keeps the bare name, so the e2e locators stay.
- Each workout becomes a full-bleed band from a new `--band` token in light and dark, which costs no
  width at 360px; its text, focus ring and forced-colors border are pinned in the contrast tests.
- An entry in the tech-debt ledger for a gap the panel found: no focus indicator under forced
  colours, app-wide.
- Panelled by an a11y + UX lens and a correctness lens; the review-response log is in the plan.
