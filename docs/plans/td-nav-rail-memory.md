# The nav rail keeps its athletes through a switch between athletes

Tech debt: "The nav rail unmounts during a switch between athletes" (`docs/tech-debt.md`, added
2026-11-13). Maintainer's pick, 2026-11-30: "Fix it: client memory".

## Where this sits

- **Pillar:** the app shell (`UI-5`). **Milestone:** Beta 0, tech debt; a standalone fix, not a
  milestone step.
- **What it amends:** `UI-5`'s "no client boundary in the shell". The maintainer narrowed it on
  2026-11-30 to "no client boundary in the shell **except the rail's memory**". The amendment is
  recorded where the rule lives (§ Amendment), not by editing the old text away.
- _Roadmap alignment (2026-11-30): advances `UI-5`'s rail; gates nothing; checked against the private
  roadmap, nothing to add here._

## The defect, measured

At `lg`, clicking an athlete in the rail navigates `/p/A` → `/p/B`. The rail is rendered by the day
page, inside `[profileId]`'s `loading.tsx` boundary, so the switch shows `<AppShell busy>`. That
reserves the rail's column (no layout shift) but cannot render its links, because a Suspense
fallback has no data. Measured on `main` (a temporary Playwright probe, production build, 1280px,
clicking the second athlete; layout-shift entries via `PerformanceObserver`):

| Download       | Rail links absent | CLS |
| -------------- | ----------------- | --- |
| unthrottled    | 226 ms            | 0   |
| ~50 KB/s (CDP) | 276 ms            | 0   |
| 8 KB/s (CDP)   | 2,129 ms          | 0   |

## Options weighed (fact sheet against Next 16.4.6's own docs)

| Option                                                                                                                         | Verdict                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Client memory**: the real rail remembers its athletes in tab memory; the busy placeholder renders the same `NavRail` from it | **Chosen.** The only option that keeps the links on screen with no layout boundary, no prefetch and no new request. Needs the amendment.                                                                                   |
| `prefetch={true}` on the rail's links                                                                                          | Rejected. A full prefetch would serve ✓-dependent data for up to 5 min, which `write-path.md` → "revalidatePath is not optional" names as the case that breaks PERF-3; about 6–8 DB round trips per athlete per page view. |
| A layout at `app/p/` or a `@rail` parallel slot                                                                                | Rejected. Not refetched on soft navigation (the list goes stale), and `current` would need a client hook anyway.                                                                                                           |
| A layout at `app/p/[profileId]/`                                                                                               | Rejected. Keyed by the segment (remounts per athlete, unverified), and its uncached read blocks navigation without `cacheComponents`.                                                                                      |
| Removing `[profileId]/loading.tsx`                                                                                             | Rejected. The nearest fallback becomes `app/p/loading.tsx` (no rail), so the rail vanishes and the 32px column jump returns.                                                                                               |

## The change

**One new client module**, `apps/web/components/layout/nav-rail-memory.tsx` (`'use client'`):

- `let remembered: readonly ProfileDTO[] | null` in module scope. **Written only from an effect**
  (`RememberRail`, rendered beside the real `NavRail`), never during render, so a server render
  never writes it and no request can see another request's athletes.
- `RememberedRail({ current, placeholder })` reads it through `useSyncExternalStore`, with a server
  snapshot of `null`. During hydration of a streamed fallback it renders the placeholder, the same
  markup as the server sent, and fills on the client. On a client navigation it renders
  `<NavRail athletes={remembered} current={current ?? fromParams} />` at once. `fromParams` is
  `useParams().profileId`, because a loading file receives no params.
- Empty memory (a first hard load, a new tab): it renders today's inert placeholder, unchanged.
- Nothing is persisted, fetched or sent. The athletes are the same DTOs the RSC payload already
  delivered to this tab.

**Edits:**

- `app-shell.tsx`: the `showRail` branch also renders `<RememberRail athletes={athletes} />`. The
  busy branch renders `<RememberedRail placeholder={<the existing aria-hidden div />} />`. The grid,
  `<main>` and `PAGE_COLUMN_BOX_CLASS` are untouched (the day-section bands, #849, depend on that
  padding).
- `app/programs/loading.tsx` passes `current="programs"`; `app/p/[profileId]/loading.tsx` passes
  nothing (`useParams` supplies the athlete).
- `nav-rail.tsx` is unchanged in behaviour. It must stay importable into a client tree: no
  `server-only` import, which it has none of today. A test pins that.

**The trade-off, stated in the docblocks:** for the length of the switch the rail shows the athletes
as this tab last saw them. An athlete renamed or archived on another device shows its old row until
the page lands, then the real rail replaces it.

## Amendment

A dated note is added, never replacing the old text, at each place the rule is stated:
`app-shell.tsx` (decision 1), `nav-rail.tsx` ("A server component, deliberately"), and this plan's
parent, `docs/plans/ui-5-app-shell.md` (its `app-shell.tsx` file row). It reads:

> _Amended (maintainer, 2026-11-30):_ no client boundary in the shell **except the rail's memory**
> (`nav-rail-memory.tsx`), so the rail keeps its athletes through a switch between athletes.
> [td-nav-rail-memory](./td-nav-rail-memory.md).

No feature guide owns these files (`grep -l 'app-shell\|nav-rail' docs/features/*.md` is empty), so
the trade-off is recorded in the docblocks and in this plan.

## Acceptance

1. **The blink is gone:** the probe, re-run on this branch, shows the rail's links present on every
   sampled frame through a switch at all three downloads, and CLS stays 0.
2. **Tests that fail on the parent** (`nav-rail-memory.test.tsx`, Vitest + Testing Library):
   - after a `RememberRail` mount, a `RememberedRail` renders every athlete as a link, with the
     clicked athlete as `aria-current`;
   - with empty memory it renders the placeholder only;
   - its server render (`renderToString`) is the placeholder even with memory set, which is the
     hydration and cross-request guarantee.
3. **Landmarks:** while busy there is one `navigation` named "Primary", the same as on the page.
   `e2e/a11y.spec.ts` stays green.
4. **Bundle:** the bundle-size gate is green, and the PR states the added bytes.
5. **Phones:** below `lg` nothing renders; the rail and the placeholder are both `hidden lg:block`.

## Not doing

- No persistence (`sessionStorage`, cookies), no fetch, no prefetch change.
- No change to the grid, `<main>`, or any spacing constant.
- No pending state on the clicked link (`useLinkStatus`): the memory makes the rail itself the
  pending state.

## Review-response log

_To be filled by the panel (UX: one reviewer, three sub-lenses; engineering: architecture,
correctness, privacy)._
