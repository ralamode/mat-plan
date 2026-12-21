# One rule builds every link to a day

- **Who it affects:** no one using the app; every link goes where it went before. It is for whoever
  next changes the address of a day's page.
- **What changed:** the day page built a link to a day in two places. `dayHref`
  (`apps/web/components/day/day-href.ts`) made the moved workout's "Go to {day}" link, and the day
  nav (`apps/web/app/p/[profileId]/day-nav.tsx`) repeated the same rule for its arrows, week strip
  and Today link. The day nav now calls `dayHref`, so the rule (today is the bare path, any other day
  is `?d=`) is written once.
- **Tests:** `dayHref` has its own test for both cases, and the day nav's test now checks where the
  arrows and the week strip go. Before, only the browser tests checked the arrows, and nothing
  checked the strip.
