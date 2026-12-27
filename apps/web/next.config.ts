import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

/**
 * Next.js's OWN telemetry is off, for the reason Clerk's and Sentry's are below. By default
 * `next build`, `next dev` and `next upgrade` POST an install id, a salted project hash (of the git
 * remote, when there is one), machine details and feature-usage events to `telemetry.nextjs.org`.
 * No app-user data, but an SDK deciding on its own what to send to a vendor is the trade this file
 * declines.
 *
 * It is a process variable, not an `env` entry: `env` is inlined into the bundles and never
 * reaches Next's own collector. Setting it HERE covers CI, every Vercel build and every `pnpm dev`
 * with no variable to remember per environment, because Next evaluates this file before it starts
 * the collector. Read in the installed `next` (16.5.2): `build/index.js` loads this config
 * (`:505`) before `new Telemetry` (`:563`), which reads the variable in its constructor. Under
 * `next dev` the server child loads it before its own `new Telemetry`
 * (`server/lib/router-server.js:165`) and sends the value to the CLI parent with its ready message
 * (`server/lib/start-server.js:585`); the parent creates its collector only after that message
 * (`cli/next-dev.js:155-160`). Next's upgrade menu (`experimental.agentUpgrade`, on by default) builds
 * one in the parent too, from the value the child sends with it (`server/lib/router-server.js:199`,
 * `build/index.js:576`, `lib/upgrade/prompt-output.js:185-191`). Any non-empty value disables it
 * (`telemetry/storage.js:315`).
 *
 * ⚠️ Two commands do not load this file, so this line does not reach them.
 * `pnpm exec next telemetry status` reports only the shell's own setting, and sends nothing.
 * `next internal agent-feedback-instructions` (`cli/internal/agent-feedback-instructions.js:58`)
 * runs only for `experimental.agentFeedback`, which is off by default and unset here; re-read this
 * before turning it on. A scheduled `next upgrade` skips it too (`cli/next-upgrade.js:206-208`);
 * nothing here runs one.
 *
 * ⚠️ Under `next dev`, editing a `.env*` file reloads the environment without this line
 * (`server/lib/router-utils/setup-dev-bundler.js:705-708`). Harmless in 16.5.2 for the
 * collectors already built, which keep their value. Not for the upgrade menu's, whose value is read
 * only once Next's security lookup answers: an edit before then can leave the parent's collectors on
 * (the menu's, and the one built when dev stops).
 * Re-read the line numbers above on a Next bump.
 */
process.env.NEXT_TELEMETRY_DISABLED = '1';

/**
 * AUTH-1 1a — Clerk's two opt-outs, pinned HERE rather than left to an environment variable.
 *
 * `next.config.ts`'s `env` is inlined at build time into both bundles, so these hold for every build,
 * every `next dev`, CI, and every preview — the runbook's requirement was *disable it in code, not
 * only by env*, and an env var that has to be remembered in five places is the thing that gets
 * forgotten in the sixth. Both names are read off the installed `@clerk/nextjs`
 * (`dist/esm/server/constants.js`, last re-read at 7.10.10), and both are `NEXT_PUBLIC_` because
 * Clerk reads them in the browser as well as on the server — neither carries a secret.
 *
 * - **Telemetry.** `@clerk/nextjs` ships an anonymous collector that POSTs to
 *   `clerk-telemetry.com`. This app holds minors' health data in a public repo; an SDK deciding on
 *   its own what to send to a vendor endpoint is not a trade this project makes, and keeping it off
 *   is also what keeps `clerk-telemetry.com` out of the CSP's `connect-src`
 *   (`proxy.ts:buildCsp`) and out of `docs/privacy/data-inventory.md` § 7.
 * - **Keyless.** With no publishable key in development, Clerk's keyless path
 *   (`dist/esm/server/keyless-node.js` → `createAccountlessApplication`) would PROVISION A LIVE CLERK
 *   APPLICATION from a developer's machine — a new processor relationship created by a `pnpm dev`,
 *   writing keys to disk. 1a ships dark on purpose; "dark" must not mean "quietly signed up".
 *   `lib/clerk.ts` independently refuses to render `<ClerkProvider>` without both keys, so this is
 *   the second of two locks rather than the only one.
 */
const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_CLERK_KEYLESS_DISABLED: '1',
  },
};

/**
 * Sentry build-time wiring (V1-14a).
 *
 * SOURCE MAPS ARE DELIBERATELY DISABLED. Uploading them would make a production build depend on an
 * auth token and a network call to Sentry. (Sentry's uploader now ships as the pure-JS `sentry`
 * package, with no install script, so the old `@sentry/cli` binary download no longer applies.)
 *
 * The trade-off, stated plainly: Sentry stack frames will be minified. For a three-user app that is a
 * legibility cost, not a correctness one. To reverse it, flip `sourcemaps.disable` here and add
 * SENTRY_AUTH_TOKEN/ORG/PROJECT.
 *
 * Consequence worth knowing: with upload disabled, the DSN is the ONLY credential Sentry needs.
 *
 * BUILD TELEMETRY IS OFF, for the reason Clerk's is above. Sentry's bundler plugin defaults
 * `telemetry` to true (`@sentry/bundler-plugins` 11.26.0, `core/options-mapping.js:16`) and, after
 * each production compile, reports the build's configuration to sentry.io. It carries no user data,
 * but an SDK deciding on its own what to send to a vendor is the trade this file already declines.
 *
 * THE ROUTE MANIFEST IS OFF. Sentry can inject a list of this app's routes and match request paths
 * against it to name events. In `@sentry/nextjs` 11.26.0 only browser code reads the list, and this
 * app ships no browser SDK. From 11.27.0 the server reads it too, to name proxy runs, and keeps up to
 * 1,000 request paths it looked up in memory (`common/utils/parameterization.js`), which here hold
 * athletes' public ids. Without the list, a proxy run is named `middleware GET`, with no path, and no
 * other server name changes.
 *
 * ⚠️ Adding a browser SDK (`instrumentation-client.*`) reopens this: without the list, browser events
 * can be named by the raw path, and turning the list on for the browser brings the server's copy back
 * (11.27.0 has no setting for one side). `sentry-config.test.ts` fails if that file appears.
 */
export default withSentryConfig(nextConfig, {
  sourcemaps: { disable: true },
  telemetry: false,
  routeManifestInjection: false,
  // Nothing to authenticate against without an upload, so these stay unset on purpose.
  silent: true,
  // No `tunnelRoute`: the front-end SDK isn't shipped (the CSP's `connect-src 'self'` would block its
  // ingest POST outright — see the plan's Out of scope), so there is nothing to tunnel.
  //
  // No `disableLogger` either: it is deprecated in favour of `webpack.treeshake.removeDebugLogging`,
  // which this project cannot use — it builds with TURBOPACK. Setting it only emits a deprecation
  // warning on every build for no effect.
});
