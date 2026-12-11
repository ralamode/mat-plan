# The starter's copy can tell its program page which athlete to offer to put on it

Nothing a person sees changes yet. The one-shot note a page leaves for the program page it opens
(today, "Heavy A saved." after a workout's Save) can now also name an athlete, so that when the
starter's copy is wired, the copy's program page can offer to put the athlete who opened the starter
on it, without the athlete's id ever going in a URL.

- **2026-12-11** — `lib/arrival.ts`: `noteArrival` takes an optional `athletePublicId` (its third
  argument is now an options object, `{ athletePublicId?, now? }`), and `takeArrivalAthlete` takes it,
  apart from `takeArrival`'s message: neither take clears the other half, so the two readers may run
  in either order, and a new note replaces both. Same program, same `ARRIVAL_MS` freshness, taken
  once. `takeArrival` still returns its string. The id is untrusted: its reader matches it against
  the page's own candidates (Beta 1 crossing 2's fixture step; spec § Delta 7, decision 11).
