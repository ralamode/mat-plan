import { env } from './env';

/**
 * Clerk wiring facts, in one module (AUTH-1 1a).
 *
 * Three call sites must agree on "is Clerk configured": `proxy.ts` (compose `clerkMiddleware()`,
 * widen the CSP), `components/layout/clerk-root.tsx` (render `<ClerkProvider>`) and `app/sign-in/[[...rest]]/page.tsx`
 * (render Clerk's prebuilt sign-in, or the dark fallback). Three copies of `!!env.X && !!env.Y` is
 * how one of them ends up disagreeing with the other two, and the one that disagrees is either a
 * throw on every route or a sign-in page with no provider above it.
 *
 * Imports `./env`, which is `import 'server-only'` — so this module is server-side by construction,
 * which is correct: every consumer is the proxy or a Server Component.
 */

/**
 * 🔴 **1a ships DARK, and this predicate is what makes that a property of OUR code rather than a
 * vendor behaviour we hope for.** Both keys are optional in `lib/env.ts` by design: local dev, CI's
 * `next build` and un-wired previews legitimately run without them, and that is the state in
 * production until the maintainer configures an instance.
 *
 * Verified against the installed `@clerk/nextjs` (last re-read at 7.10.10), because the plan's "no
 * keys ⇒ dark, not open" could not be asserted without reading it — and one of its two failure
 * modes is real: `dist/esm/app-router/client/ClerkProvider.js:ClientClerkProvider` ends in
 * `errorThrower.throwMissingPublishableKeyError()`, and
 * `dist/esm/app-router/server/ClerkProvider.js` throws the same error when the keyless path is live
 * with no publishable key. Keyless is live when
 * `isDevelopmentEnvironment() && !isAutomatedEnvironment() && !KEYLESS_DISABLED`
 * (`dist/esm/utils/feature-flags.js`), i.e. on `pnpm dev`. So an unconditional `<ClerkProvider>`
 * with no keys would 500 EVERY route in development, including the two unauthenticated ones.
 *
 * Two independent mitigations, both in our code:
 *  1. this predicate — nothing Clerk renders or runs unless both keys are present; and
 *  2. `next.config.ts` pins `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED`, so Clerk's keyless
 *     auto-provisioning (`dist/esm/server/keyless-node.js` → `createAccountlessApplication`, which
 *     would create a LIVE Clerk application — a new processor relationship — from a `pnpm dev`) can
 *     never arm itself, in any `NODE_ENV`.
 */
export function clerkIsConfigured(): boolean {
  return Boolean(env.CLERK_SECRET_KEY && env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

/** The publishable key, or `undefined` when Clerk is not configured. */
export function clerkPublishableKey(): string | undefined {
  return clerkIsConfigured() ? env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY : undefined;
}

/**
 * The instance's Frontend API ORIGIN, derived from the publishable key — `https://<frontendApi>`, or
 * `null` for a missing/malformed key.
 *
 * This is what `proxy.ts:buildCsp` adds to `connect-src`, and it is derived rather than configured
 * for one reason: the origin is already inside the publishable key, so a second env var holding it
 * would be a copy that can drift from the key it describes. Deriving it also means the CSP is exact
 * for the development instance AND the production instance without a per-environment edit — and
 * exact is the whole point. **Never a wildcard here.**
 *
 * The key format is `pk_(test|live)_<unpadded base64 of "<frontendApi>$">`, mirroring
 * `@clerk/shared/keys.ts:parsePublishableKey` + `isPublishableKey` in the installed `@clerk/shared`
 * (re-read at 4.50.0). It is reimplemented rather than imported because `@clerk/shared` is a
 * TRANSITIVE dependency and `parsePublishableKey` is not re-exported by `@clerk/nextjs` or
 * `@clerk/nextjs/server` — reaching into a transitive's internals for six lines is the worse trade.
 * `clerk.test.ts` pins the decode against vendor-shaped keys, so a format change surfaces as a
 * failing test rather than a silently un-widened CSP.
 */
export function clerkFrontendApiOrigin(publishableKey: string | undefined): string | null {
  if (!publishableKey) return null;
  const parts = publishableKey.split('_');
  if (parts.length !== 3) return null;
  if (parts[0] !== 'pk' || (parts[1] !== 'test' && parts[1] !== 'live')) return null;
  let decoded: string;
  try {
    decoded = atob(parts[2]!);
  } catch {
    return null;
  }
  // The vendor's own validity rule: exactly one trailing `$`, and a dot in what precedes it.
  if (!decoded.endsWith('$')) return null;
  const host = decoded.slice(0, -1);
  if (host.includes('$') || !host.includes('.')) return null;
  // A host, not a URL: anything that could carry a scheme, port, path, credentials or whitespace is
  // refused rather than interpolated into a security header.
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(host)) return null;
  return `https://${host}`;
}

/**
 * 🔴 **The CSP origins Clerk needs, by EXACT ORIGIN — never a wildcard.** Read off the installed
 * `@clerk/nextjs`'s own `dist/esm/server/content-security-policy.js:DEFAULT_DIRECTIVES` (last
 * re-read at 7.10.10), which is the vendor's authoritative list for the version installed, then
 * narrowed to what THIS app actually uses. `proxy.ts:buildCsp` adds them only when
 * `clerkIsConfigured()`, and `proxy.test.ts` pins each one.
 *
 * ⚠️ **We deliberately do NOT adopt Clerk's own policy or its `contentSecurityPolicy` middleware
 * option.** Clerk's defaults include `script-src … 'unsafe-inline' https: http:`,
 * `style-src 'unsafe-inline'` and the wildcards `https://*.protect.clerk.com(:*)` — i.e. they would
 * replace this app's nonce'd `strict-dynamic` policy with a far weaker one. The directives Clerk
 * ships for Stripe (`js.stripe.com`, `*.js.stripe.com`, `hooks.stripe.com`, `api.stripe.com`) and
 * Google Maps (`maps.googleapis.com`) are for Clerk Billing and address autocomplete, neither of
 * which this app uses; `clerk-telemetry.com` is excluded because `next.config.ts` turns telemetry off
 * rather than allowing it.
 */

/** Clerk's image host — OAuth provider logos on the sign-in card, and user avatars later. */
export const CLERK_IMG_ORIGIN = 'https://img.clerk.com';

/**
 * ⚠️ **`CLERK_BOT_PROTECTION_ORIGIN` was deleted at AUTH-1 1d**, with the `frame-src` entry it fed.
 * It was `https://challenges.cloudflare.com`, for the Cloudflare Turnstile iframe Clerk's bot/abuse
 * protection renders — and the production instance has that **off** (`captcha_enabled: false`), so
 * the CSP named an origin nothing could render. `runbooks.md`'s rule: a dead source is "not left to
 * look like working protection".
 * 🔴 **If bot protection is ever switched on**, the widget falls through to `default-src 'self'` and
 * is blocked, which presents as a sign-in button that does nothing. Re-add both the origin and the
 * `frame-src` entry then — `proxy.ts` carries the same warning beside the directive's old home, and
 * `proxy.test.ts` asserts the absence in both states, so this is a deliberate edit, not a silent one.
 */

/**
 * The CSS layer Clerk's own stylesheet is confined to, passed to `<ClerkProvider appearance>` in
 * `components/layout/clerk-root.tsx`.
 *
 * 🔴 **`app/globals.css` must name this layer BETWEEN Tailwind's `base` and `components`, and the
 * position matters in both directions** — `@layer theme, base, clerk, components, utilities;`.
 * Layer priority is declaration order, so:
 *  - **above `base`**, or Tailwind's preflight (`margin: 0; padding: 0; border: 0` on `*`, inside
 *    `@layer base`) outranks every spacing rule Clerk ships and the card renders stripped;
 *  - **below `components`/`utilities`**, or Clerk's own CSS beats the `min-h-11` above.
 *
 * ⚠️ A bare `@layer clerk;` satisfies neither: it makes this the LOWEST layer, which is what shipped
 * from 1a until the card was measured on 2026-11-05. `lib/clerk.test.ts` pins the relative order and
 * was probed RED both ways; nothing else tests that file. The lit card renders only in the weekly
 * `signin-drift.yml` run against production, which checks Clerk's styles arrived.
 */
export const CLERK_CSS_LAYER = 'clerk';

/**
 * `<SignIn>`'s appearance. **One key, and only because the vendor misses an accessibility floor.**
 *
 * 🔴 **The decision, so nobody re-litigates it from a screenshot** _(maintainer, 2026-11-05)_. This
 * app does **not** restyle Clerk's card. An earlier pass stripped its shadow, fill and padding and
 * matched its button to this app's own; it worked and it was the wrong trade, because the thing that
 * actually makes the card look foreign is the "Secured by Clerk" mark, and removing **that** is a
 * paid-tier feature. Styling around a mark that stays buys a half-integrated component whose every
 * CDN build can break the arrangement, for no gain. The PAGE is sized to the card instead
 * (`app/sign-in/[[...rest]]/page.tsx`'s `max-w-[432px]` against its natural 400px).
 *
 * **Why `min-h-11` survives when nothing else does.** Measured 2026-11-05 with the `elements` map
 * emptied: Clerk's social button renders at **32px**. AGENTS.md requires ≥44px
 * (`MIN_TAP_TARGET_PX`), and this is the primary control on what `1d` makes the app's only door, used
 * by a parent on a phone on a gym floor. `elements` is the only lever — Clerk's `variables` expose
 * colours, fonts, radius and spacing, but no control height. ✅ 44.0px with the key.
 *
 * **The page's `<h1>` yields to Clerk's instead of hiding it.** With no overrides there are two
 * visible `<h1>`s — ours and Clerk's "Sign in to MatPlan". The earlier fix hid Clerk's with three
 * `header*` keys; the cheaper one is for the PAGE to render no heading while lit and let the card's
 * be the only one. Same outcome, three fewer overrides, and nothing of Clerk's is touched.
 *
 * ⚠️ `elements` values are CLASS-NAME STRINGS, never a `CSSObject`. `UserDefinedStyle = string |
 * CSSObject`, and a `CSSObject` becomes a runtime-injected style — the production policy is
 * `style-src 'self' 'nonce-…'` with no `'unsafe-inline'` (`proxy.ts:buildCsp`), so it would be
 * dropped **silently**. `lib/clerk.test.ts` asserts every value is a string.
 *
 * 🔴 **This pins our INPUT, not the rendered outcome.** clerk-js ships from a CDN at a floating major
 * and is absent from the lockfile (`docs/tech-debt.md`), so a build that changes the button's box
 * model is caught by nothing here. `e2e/signin.drift.ts` checks the RENDERED button weekly against
 * production (`signin-drift.yml`); the 32px reading is dated, not guarded.
 */
export const SIGN_IN_APPEARANCE = {
  elements: {
    socialButtonsBlockButton: 'min-h-11',
  },
} as const;
