# Comments that name a library version now name the installed one, each re-checked

Tech debt. Nothing on the screen changes, and no code runs differently: every change is a comment.

- Eight comments (and one `docs/tech-debt.md` entry) explained a behaviour by citing a library's
  source at a version that a dependency update has since replaced: Next 16.4.x, the Sentry bundler
  plugins 11.19.0, `@upstash/ratelimit` 2.2.0 and Playwright 1.65.1. A reader could not tell whether
  the behaviour still held.
- Each was re-read in the installed source (Next 16.5.0, `@sentry/bundler-plugins` 11.23.0,
  `@upstash/ratelimit` 2.2.4, Playwright 1.65.2), and every one still holds: Playwright starts its
  web servers in order and spreads each entry's `env` last; Sentry's build telemetry still defaults
  on; Upstash still answers a timeout with `{ success: true, reason: 'timeout' }`; Next still copies
  its `__NA` marker into a foreign `pushState`, still drops custom history state on a soft
  navigation, still leaves focus on `<body>` after a navigation, and still strips `next-router-prefetch`
  before the proxy runs but after the matcher has seen it.
- The version, and the line numbers where they moved, are updated. `sheet.tsx`'s `pushState` citation
  pointed at the router's own history write, not the patch; it now names the patch and the helper
  it calls.
- Not changed: plans and `docs/lessons.md` entries that record what was found at a version on a
  date, and the privacy inventory's Upstash retention row (also still true at 2.2.4), which belongs
  to the privacy docs' owner.
