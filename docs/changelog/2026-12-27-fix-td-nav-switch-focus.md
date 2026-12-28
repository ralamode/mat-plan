- **2026-12-27** — **Tech debt: keyboard focus stays where you moved it while another athlete's page
  loads** ([tech-debt](../tech-debt.md)). Two cases on the lists of athletes' names (the side menu on
  a laptop, the row of names on a phone or tablet):
  - Pressing Tab to another name while the page loaded was undone when the page arrived: focus
    jumped back to the athlete being opened. Now it stays on the name you moved to, and a long side
    menu keeps that name in view.
  - Rotating a tablet while the page loaded, so that one list replaces the other, left focus at the
    top of the page. Now it goes to the same athlete in the list that is showing.
  - **Code:** `components/layout/nav-rail-memory.tsx` records the focused link as well as its list,
    and restores to whichever list is displayed. Tests in `nav-rail-memory.test.tsx` and
    `e2e/a11y.spec.ts`. Browser checks are Chromium only.
