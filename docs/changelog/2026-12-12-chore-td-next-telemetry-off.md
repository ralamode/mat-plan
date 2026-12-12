# Next.js's own build and dev telemetry is turned off

- **Who it affects:** people working on the code, and what leaves CI and Vercel during a build.
  Nothing changes in the app, and no app-user data was ever in it.
  - Before, unless a machine had opted out itself, every `next build` (CI, each Vercel build, a
    local screenshot or e2e build) and every `next dev` sent Next.js's anonymous telemetry to
    `telemetry.nextjs.org`: an install id, a salted project hash (of the git remote, when there is
    one), machine details and feature-usage events. Clerk's and Sentry's build telemetry were
    already off; Next's own collector was the one left on.
  - Now `apps/web/next.config.ts` sets `NEXT_TELEMETRY_DISABLED` before Next starts its collector, so
    one line covers every environment with nothing to set per environment. Checked with a probe that
    records every request to the endpoint: a build sent 9 and `next dev` 4 without the line, and
    both sent none with it.
