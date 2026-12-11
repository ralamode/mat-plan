# A browser test opens the practice row's Change on a 320px phone with 200% text

- **Who it affects:** people working on the day page; nothing on screen changes.
  - The practice row's Change uses the same editor as a weigh-in's, whose line was fixed for 320px
    with the browser's text at 200% in the last change, but no test had opened practice's at that
    size. Its unit, `min`, is wider than `lb`, and the row sits in a different section.
  - The new test logs a practice on a new athlete, opens Change at 320px with 200% text and the
    largest legal minutes, and checks that nothing spills past the section or the screen, the number
    fits its field with the unit beside it, the ✓ and ✕ move under the field with ✕ at the outer
    edge, every control is at least 44px tall, and axe reports nothing. It checks the line again at 390px,
    then that ✕ closes the editor and hands focus back to Change.
  - The test fails when the editor's narrow layout is removed, and passes with it.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L16 on the practice row's
  Change (R7c).
