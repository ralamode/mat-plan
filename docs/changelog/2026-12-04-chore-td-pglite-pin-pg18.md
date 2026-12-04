# The database proofs run on PostgreSQL 18 again, and Sentry's build telemetry is off

Tech debt. Nothing on the screen changes.

- PGlite goes back from 0.6.0 to 0.5.17 (`~0.5.17` in the catalog). 0.6.0 bundles PostgreSQL 19,
  so since #897 `db:verify`, the mutation proof and the case-table runner have been testing a
  Postgres major that nothing deployed runs; 0.5.17 is 18.7, the major the preview database
  measured. Dependabot now ignores PGlite 0.6 and later, and gives its 0.5 patches their own PR out
  of the weekly group, so the next Postgres major is a deliberate change. [tech-debt](../tech-debt.md) records the majors still in play and
  that production's has not been read.
- `withSentryConfig` sets `telemetry: false`. Sentry's bundler plugin defaults it to on and reports
  each production build's configuration to sentry.io: no user data, but not a call this app makes.
- Two stale supply-chain entries are removed. The `@vercel/cli-config>zod` override had met its own
  drop condition (cli-config now declares `zod: ^4.6.6`; the tree still resolves only 4.6.7). The
  `'@sentry/cli': false` build-script entry named a package no longer installed: the uploader is now
  the pure-JS `sentry` package, with no install script. The comments that cited it, in
  `next.config.ts`, `env.ts`, `service-setup.md` and tech-debt, now give the reasons that still hold.
- `lessons.md`'s day-navigation entry cites #907 rather than its branch name.
