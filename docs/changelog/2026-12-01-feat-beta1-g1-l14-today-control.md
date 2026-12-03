# A "Today" link on the day nav takes you back to today (Beta 1, L14)

On any day but today, the day nav shows a **Today** link on its own row under the week strip, so
the arrows and the date line stay where they are. Its name for a screen reader is "Back to today,"
then the date.

After a press, focus moves to today's cell in the week strip. The cell is found inside the day nav,
because the nav rail and the athlete switcher also mark a current item. The cell's name already
says the day, so the island does not announce it again: on an iPhone, that would have been a third
announcement on every tap.

The arrows and the link share one class source in `day-nav.tsx`. `e2e/day-navigation.spec.ts`
checks the following:

- the arrows' boxes at 360 and 1280px;
- the link's tap target;
- focus after a keyboard press and after a tap, with no focus ring after a tap;
- the row at 200% text.

The plan, reviewed by seven lenses before any code, is
`docs/plans/beta1-g1-l14-today-control.md`.
