# Keyboard focus is visible under forced colours

In Windows' high-contrast (forced colours) mode, most of the app showed no focus at all. The app
draws focus as a box-shadow ring on an `outline-none` control, and forced colours drop box-shadows.
Measured with Playwright's `forcedColors: 'active'` emulation, Tabbing through `/p`, the day page,
`/programs` and `/settings` at 390 and 1280px, **153 of 236 focus stops had no outline**. That
covered the shared focus class, the `Button` base and the ringed card links.

One rule in `apps/web/app/globals.css` now gives every `:focus-visible` a 3px outline in the theme's
`Highlight` colour, under forced colours only. It is unlayered, so it outranks Tailwind's
`outline-none`, and it changes nothing outside forced colours. A control whose input is `sr-only`
(the theme toggle on the profile picker, `/p`) clips that outline away with the input, so the rule also outlines
the element holding a focused `sr-only` child: the toggle's label.

Its offset comes from `--forced-focus-offset`, a registered, non-inheriting variable (default 2px).
The rows that would clip an outside outline set it to `-3px`: the nav rail and program rows
(`NAV_ROW_CLASS`), the workout list's Copy, and the movement picker's group toggles; the day page's
logged-number fields set `1px`, their usual offset, so the outline fits the 4px between two fields
(a guest edit in lane C's `row-parts.tsx`). `docs/design.md`
records that forced-colours focus belongs to this rule, and that a `forced-colors:` focus utility
does nothing.

`e2e/forced-colors-focus.spec.ts` checks one control of each treatment under forced colours (the
theme toggle's label among them), and that the ring-only controls keep no outline with forced
colours off. Two new tech-debt rows record
what the review found outside the change: the "current" markers, and the profile tiles' edge, under
forced colours.
