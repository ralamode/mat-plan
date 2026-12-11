# Opening Rename shows a placeholder in Rename's shape, not the day page's

- **Who it affects:** a parent on a phone or tablet who opens an athlete's Rename screen from
  Household settings, or by a typed link, on a slow connection. (On a laptop a different
  placeholder shows from Settings, the athlete list's; that is unchanged and tracked separately.)
  - Before, the loading placeholder was the day page's: a switcher row, the day's two navigation
    rows, a notice and two sections. When Rename arrived, its name field and Save button took the
    place of bars of other heights, so the screen jumped under the parent's thumb.
  - Now the placeholder is Rename's own shape: the back link, the heading, the kind line, the name
    field and Save, each where the real one lands. The routine editor, and any other screen under an
    athlete, reserves only the back link and the heading, so nothing below them moves.
- **How:** Next shows the athlete's one loading screen whenever a navigation enters an athlete from
  elsewhere, so a separate loading file per screen never shows (checked on a production build). That
  loading screen now picks its shape from the address being opened. The day page's shape is
  unchanged.
- **Tests:** unit tests for each shape by address (Rename with and without the settings return
  link, an upper-case id, the routine editor, an unknown route, and the server render), seven of
  which fail on `main`. In the browser, Settings → Rename is held mid-load at 360 and 820px and
  every placeholder bar must sit where its field lands; it fails on `main`.
