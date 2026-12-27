- **2026-12-23** — **A test checks that Home gives group setup a new attempt id on every load.** When setup answers
  that an attempt id is not usable, the page reloads so the next try carries a different one. Only the screen's half of that was
  tested; the page's half now is too (`apps/web/app/p/home-account-line.test.tsx`). Nothing on any page changes.
