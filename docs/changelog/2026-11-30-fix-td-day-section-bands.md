# Plan: the day page's workouts get a stronger header and a band

Tech debt ([plan](../plans/td-day-section-bands.md)), the fix the maintainer approved on 2026-11-30
for workouts that run together on a fast scroll. The plan only; the code follows in the same PR
after PERF-3 PR 3 (#845) merges and the maintainer answers the plan's three open questions (the light band's grey, where a two-program day's program name goes, the card surface in dark).

- The time label moves inside the workout's heading, so a screen reader moving by heading hears
  "Before practice, Morning habits"; the region keeps the bare name, so the e2e locators stay.
- Each workout becomes a full-bleed band from a new `--band` token in light and dark, which costs no
  width at 360px; its text, focus ring and forced-colors border are pinned in the contrast tests.
- Panelled by an a11y + UX lens and a correctness lens; the review-response log is in the plan.
