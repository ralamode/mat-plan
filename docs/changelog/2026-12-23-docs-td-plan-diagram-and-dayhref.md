# Two plans brought in line with main: a diagram that parses, and a helper that already exists

- The movement picker plan's order diagram did not render: its dotted link to the sign-in work
  carried a label Mermaid could not read. The label is now quoted, and the diagram parses.
- The program history plan (not built yet) still said to add `dayHref` to `lib/constants.ts` and
  switch the day nav to it. #1136 did both on 2026-12-18 and put the helper in
  `apps/web/components/day/day-href.ts`. The plan now imports that helper, drops the day nav row,
  and marks review finding E11, which chose the old home, as superseded.
- Docs only. No product code changed.
