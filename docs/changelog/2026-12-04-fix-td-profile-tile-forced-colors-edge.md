# Home's athlete tiles keep their outline under forced colours

Tech debt; a fix that shows only under forced colours (Windows High Contrast). Nothing changes
otherwise.

- Each athlete's tile on Home drew its edge with a ring, a box-shadow, and forced colours drop
  shadows, so the tiles read as loose text. The avatar's filled circle was dropped the same way,
  leaving a bare initial beside the name.
- Both now get a 1px border under forced colours, which the system paints in its own colour: a
  card's weight, lighter than a day-page band's 2px and the logged tick's 4px.
- `e2e/forced-colors-focus.spec.ts` reads both widths: 1px under forced colours (0px before the
  fix) and 0px outside them.
- The UX review also found the theme toggle's selected option shows only as bold text under forced
  colours. It is added to the existing [tech-debt](../tech-debt.md) row for "current" markers rather
  than fixed here.
