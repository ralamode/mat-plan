import { mkdir } from 'node:fs/promises';

import { chromium, type ConsoleMessage, type Page } from '@playwright/test';

import { COOKIE_MAX_AGE, TZ_COOKIE_NAME } from '../lib/constants';

/**
 * Shared Playwright capture: navigate to a route and write a full-page PNG PER VIEWPORT to the
 * gitignored `.screenshots/` folder. ONE capture path, two callers — the plain `screenshot.ts`
 * (server already running) and `screenshot-ephemeral.ts` (boots its own throwaway server).
 *
 * 🔴 **This script no longer logs in, because `1d` deleted the thing it logged in with.** It used to
 * call `gateLogin` (the same `e2e/login.ts` helper the smoke used) and read `ACCESS_GATE_PASSWORD`.
 * There is no shared code any more, and a Google sign-in cannot be driven from a script, so a
 * SESSION-GATED route is now captured the only way left: the harness sets the bypass principal
 * (`E2E_SESSION_BYPASS_USER_ID`) before the server boots, so every request already arrives
 * authenticated and no in-browser login step exists. ⚠️ That means a capture of a session-gated
 * route is only possible under a harness that sets it — `screenshot.ts` against a plain `pnpm dev`
 * will shoot the signed-out redirect instead. That is a property of the bypass, not a bug here.
 *
 * ADAPTIVE-BY-DEFAULT (AGENTS.md UI rules): the kids use this primarily on phones and
 * tablets, so every capture is taken at mobile + tablet + desktop widths — the reviewer
 * sees the primary experience, not just desktop. Files are suffixed `-mobile`/`-tablet`/
 * `-desktop`.
 */

/** The widths every UI screenshot is captured at. Phone/tablet get touch + a mobile UA. */
const VIEWPORTS = [
  { suffix: 'mobile', width: 390, height: 844, touch: true }, // ~iPhone 14
  { suffix: 'tablet', width: 820, height: 1180, touch: true }, // ~iPad Air portrait
  { suffix: 'desktop', width: 1280, height: 900, touch: false },
] as const;

/**
 * The console levels that fail a capture (DX-14 item 2). A hydration mismatch, a CSP refusal and a
 * React key warning all surface here and nowhere else: the PNG looks fine, so a reviewer approving
 * from it cannot see them. `pageerror` (an uncaught exception) is collected alongside.
 */
const FAILING_CONSOLE_TYPES: ReadonlySet<ReturnType<ConsoleMessage['type']>> = new Set([
  'error',
  'warning',
]);

/** One console problem, tagged with the viewport it fired at. */
export type ConsoleProblem = { viewport: string; type: string; text: string };

/**
 * The failure message for a capture whose console was not clean, or `null` when it was. Pure, so
 * the wording is tested without a browser.
 */
export function consoleFailure(route: string, problems: readonly ConsoleProblem[]): string | null {
  if (problems.length === 0) return null;
  const lines = problems.map((p) => `  [${p.viewport}] ${p.type}: ${p.text}`);
  return (
    `capture of ${route} logged ${problems.length} console error(s)/warning(s):\n` +
    `${lines.join('\n')}\n` +
    'The PNGs were written, but a screen that warns is not evidence. Fix the cause; pass ' +
    '--allow-console only for a state that is meant to error, and say so in the PR.'
  );
}

/** Slugify a route into a stable screenshot filename (matches the pre-refactor script). */
export function routeSlug(route: string): string {
  return route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
}

/**
 * Capture `route` at every viewport in {@link VIEWPORTS}. Returns the written paths.
 * Each viewport is its own browser context (own login) so the mobile UA/touch flags
 * apply cleanly.
 */
export async function captureScreenshot(opts: {
  route: string;
  baseUrl: string;
  /** Filename stem (no extension). Defaults to a slug of the route. */
  name?: string;
  /**
   * IANA zone to emulate in the browser (V1-10). The app derives "today" — and therefore the day's
   * PROGRAM — from the device's local calendar date (V1-6c: `TimeZoneSync` reports the browser zone via
   * the `tz` cookie, and the RSC re-renders on it). Setting this captures a screen as it renders on a
   * chosen local day, which is the only way to shoot a weekday-conditional surface (the Mon/Wed/Fri
   * program card) without waiting for that weekday. Omitted → the host's zone. The throwaway-DB
   * capture (`screenshot-ephemeral.ts`) never omits it: it passes DEFAULT_TIME_ZONE, the zone its
   * seeders write "today" in.
   */
  timeZone?: string;
  /**
   * 🔴 **Capture the VIEWPORT, not the whole page.** Default is `fullPage`, which is right for a
   * scrolling screen and useless for a modal: a `position: fixed` overlay sits in the first
   * screenful of a capture that can run to 24,000px, so the thing under review is a sliver. Set for
   * the open-sheet states.
   */
  viewportOnly?: boolean;
  /**
   * Optional post-navigation interaction, run before the shot. Some states only exist AFTER a tap —
   * GAP-1 P1-1c's "Skipped checked" collapses the set rows, and a set marked sub-failure — and a
   * reviewer approving a UI change needs to see those, not just the pristine load. Runs once per
   * viewport (each gets a fresh context), so it must be idempotent from a clean page.
   */
  interact?: (page: Page) => Promise<void>;
  /**
   * Which theme to capture (UI-4). Emulates `prefers-color-scheme`, which is what the app's DEFAULT
   * `system` theme follows — so no storage seeding and no clicking the toggle is needed, and the shot
   * is of the theme a viewer with that device setting actually gets.
   *
   * Needed because every UI-3 candidate has to be reviewed in BOTH themes at three widths, and until
   * this existed there was no way to produce the dark half of that evidence at all.
   */
  colorScheme?: 'light' | 'dark';
  /**
   * Don't fail on console errors/warnings; print them instead. For a state that is MEANT to error
   * (an `error.tsx` boundary). Default: any error or warning fails the run, after the shots are written.
   */
  allowConsole?: boolean;
  /**
   * How long `goto` waits. `networkidle` by default (every route captured so far relies on it).
   * ⚠️ The program preview did not go idle under `next start` while its links prefetched fixture
   * ids (404s); #593 stopped that, and whether it now goes idle is unverified, so a capture there
   * still passes `load` and its interaction waits on elements instead (CAT-3 B2-ii).
   */
  waitUntil?: 'load' | 'networkidle';
}): Promise<string[]> {
  const name = opts.name ?? routeSlug(opts.route);
  await mkdir('.screenshots', { recursive: true });

  const browser = await chromium.launch();
  const paths: string[] = [];
  const problems: ConsoleProblem[] = [];
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        baseURL: opts.baseUrl,
        // WIDTH drives the layout (Tailwind breakpoints are width-based). touch + mobile
        // emulation on phone/tablet make it realistic (chromium-only, which we launch).
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.touch ? 2 : 1,
        isMobile: vp.touch,
        hasTouch: vp.touch,
        ...(opts.timeZone ? { timezoneId: opts.timeZone } : {}),
        ...(opts.colorScheme ? { colorScheme: opts.colorScheme } : {}),
      });
      if (opts.timeZone) {
        // Seed the `tz` cookie DIRECTLY, don't rely on `TimeZoneSync` writing it. `timezoneId` only
        // changes what the BROWSER reports; the RSC reads the cookie. A capture lands wherever the
        // route says — the picker (`APP_HOME_PATH`) doesn't render TimeZoneSync, so without this the
        // first paint uses DEFAULT_TIME_ZONE and
        // the correct day arrives only via a post-hydration `router.refresh()` — a race against
        // `networkidle` that, when lost, silently yields a screenshot of the WRONG WEEKDAY. That is the
        // one failure this flag exists to prevent, on the artifact a reviewer approves from.
        await context.addCookies([
          {
            name: TZ_COOKIE_NAME,
            value: opts.timeZone,
            url: opts.baseUrl,
            expires: Math.floor(Date.now() / 1000) + COOKIE_MAX_AGE,
            sameSite: 'Lax',
          },
        ]);
      }
      const page = await context.newPage();
      // Listen BEFORE navigating: a hydration warning fires during the first load.
      page.on('console', (msg) => {
        if (FAILING_CONSOLE_TYPES.has(msg.type())) {
          // `location().url` is the only place a 404 names WHAT failed to load.
          const at = msg.location().url;
          problems.push({
            viewport: vp.suffix,
            type: msg.type(),
            text: at ? `${msg.text()} (at ${at})` : msg.text(),
          });
        }
      });
      page.on('pageerror', (err) => {
        problems.push({ viewport: vp.suffix, type: 'pageerror', text: err.message });
      });
      // ⚠️ No per-route branch any more. The plan said to swap `isUngatedPath` for `isPublicPath`,
      // but once `gateLogin` goes the conditional has no body: there is nothing to do differently
      // for a public route, because nothing logs in. Every route is navigated the same way, and
      // whether the caller is authenticated is decided before the server boots.
      await page.goto(opts.route, { waitUntil: opts.waitUntil ?? 'networkidle' });
      if (opts.interact) await opts.interact(page);
      const path = `.screenshots/${name}-${vp.suffix}.png`;
      // `animations: 'disabled'` finishes CSS transitions first, so a state that ends on a tap (a
      // disclosure's chevron turning) is shot at rest, not mid-turn.
      await page.screenshot({ path, fullPage: !opts.viewportOnly, animations: 'disabled' });
      paths.push(path);
      console.log(`✓ ${vp.suffix} (${vp.width}px): ${path}`);
      await context.close();
    }
    const failure = consoleFailure(opts.route, problems);
    if (failure && opts.allowConsole) console.warn(`⚠️  --allow-console: ${failure}`);
    else if (failure) throw new Error(failure);
    return paths;
  } finally {
    await browser.close();
  }
}
