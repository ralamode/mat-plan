# Christmas lights across the top of every signed-in page, through December 27

- **Who it affects:** everyone signed in, on every page with the app's shell, the day page
  included, from this deploy until 2026-12-28 00:00 America/New_York (the end of December 27). Then they switch off by
  themselves.
- **What changed:** a strip of static garland and coloured bulbs sits in the empty space above each
  page's content. It is decoration only: hidden from screen readers, never takes a tap or click,
  moves no layout and does not animate. High-contrast (forced colours) mode and print leave it out.
  The look is a small stylesheet in `apps/web/public/seasonal/`, linked only while the season is on,
  so it is not in the compiled CSS and nothing downloads it afterwards.
- **How it ends:** the server decides on every request and renders nothing from 2026-12-28T05:00Z.
  A page loaded after that shows nothing. A tab already open across midnight keeps the strip until
  its next navigation to a fresh page or a reload (back/forward can show it from the router cache).
  A follow-up PR
  deletes the code (tracked in `docs/tech-debt.md`).
- **Test:** `christmas-lights.test.tsx` pins the end instant and the boundary on either side of it,
  the render on and off, and that the stylesheet selects only the strip, imports nothing, loads no
  URL, does not animate and turns off under forced colours.
- **Privacy:** none. No data is read or stored, and no third party is called.
- **Roadmap:** nothing moves; a temporary decoration, separate from the `UI-3`/`UI-4` theme work.
