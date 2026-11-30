# The day page's workouts no longer run together: each is a band with its time in the heading

Tech debt ([plan](../plans/td-day-section-bands.md)), the fix the maintainer chose on 2026-11-30
for workouts that read as one list on a fast scroll.

- Each workout is a full-bleed band from a new `--band` token (`#f3f3f3` light, `#1b1b1b` dark),
  with a hairline above and below. It costs no width at 360px: it bleeds through the page's side
  gutter. From 640px it sits inside the gutter, rounded. Item cards are the page's colour on it.
- The heading's top line names the slot's label ("BEFORE PRACTICE") in full contrast and, on a
  two-program day, the program; the name below it is larger. A screen reader moving by heading
  hears "Before practice, Kids S&C, Morning habits"; the workout's region keeps its bare name.
- Below 640px the count and Collapse sit on their own line under the heading on every workout, so
  "1 not saved" arriving no longer wraps the heading and moves the rows under a thumb.
- "N not saved" sits on a small chip of the page's colour, as `destructive` text is under AA on the
  light band. Every text pair on the band passes 4.5:1 in both themes; under forced colours the
  band's border is drawn heavier.
- A tech-debt entry for a gap the plan's panel found: no focus indicator under forced colours,
  app-wide. The paid entry is deleted.
- [Day page guide](../features/day-page.md) invariant 27; [design.md](../design.md) → Tokens.
