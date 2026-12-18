/**
 * Christmas lights across the top of every signed-in page, and snow falling over it, for the 2026
 * holidays. TEMPORARY.
 *
 * 🔴 **It switches itself off.** The server decides on every request (the root layout is
 * `force-dynamic`) and renders nothing at or after {@link CHRISTMAS_LIGHTS_END}, midnight
 * America/New_York at the end of 2026-12-27. So the season ends even if the removal PR is late. A page
 * loaded after that shows nothing. A tab already open across midnight keeps the strip until its next
 * server render (a navigation to a fresh page, or a reload); back/forward and a prefetched loading
 * view can show it briefly from the router cache, and React leaves the hoisted `<link>` in `<head>`
 * until a reload (harmless: it styles only the strip). There is no client timer, and
 * no kill switch beyond that: turning them off early is merging the removal PR, which needs a deploy
 * exactly as an environment flag would.
 *
 * The look is a static stylesheet in `public/seasonal/`, linked only while the season is on, so it is
 * not in the compiled CSS and nothing downloads it afterwards. React 19 hoists the `<link>` into
 * `<head>` (`precedence`). Both elements are empty and `aria-hidden`, and ignore the pointer: the
 * strip sits in the page's top padding, so it changes no layout; the snow is a fixed layer over the
 * page and under an open sheet, so it changes no focus order or tap target.
 *
 * Removal: delete this folder and `public/seasonal/`, and in `app-shell.tsx` the import and the
 * commented `<ChristmasLights>` block.
 */

/** Midnight America/New_York (EST, UTC−5) at the end of 2026-12-27: the first instant the lights are off. */
export const CHRISTMAS_LIGHTS_END = Date.parse('2026-12-28T05:00:00.000Z');

/** The stylesheet's served path: `public/seasonal/christmas-2026.css`. */
export const CHRISTMAS_LIGHTS_HREF = '/seasonal/christmas-2026.css';

/** The two classes the stylesheet styles. The test pins that the file selects these and nothing else. */
export const CHRISTMAS_LIGHTS_CLASS = 'xmas-lights';
export const CHRISTMAS_SNOW_CLASS = 'xmas-snow';

/**
 * Are the lights on at `now` (epoch ms, default: this request's clock)? Off for anything that is not
 * a finite time. The clock is read here, not in the component, the `lib/date.ts` pattern.
 */
export function christmasLightsOn(now: number = Date.now()): boolean {
  return Number.isFinite(now) && now < CHRISTMAS_LIGHTS_END;
}

/**
 * The strip, or nothing once the season is over.
 *
 * @param besideRail the shell is drawing its nav-rail column, so at `lg` the strip starts after it.
 */
export function ChristmasLights({
  besideRail,
  on = christmasLightsOn(),
}: {
  besideRail: boolean;
  /** For tests only; the shell never passes it. */
  on?: boolean;
}) {
  if (!on) return null;
  return (
    <>
      <link rel="stylesheet" href={CHRISTMAS_LIGHTS_HREF} precedence="default" />
      <div
        aria-hidden="true"
        className={CHRISTMAS_LIGHTS_CLASS}
        data-beside-rail={besideRail || undefined}
      />
      {/* Continuous snow, no stop control: the maintainer's call for this family-only release
          (2026-12-17). Fixed, behind every tap; off under reduced motion (the stylesheet). */}
      <div aria-hidden="true" className={CHRISTMAS_SNOW_CLASS} />
    </>
  );
}
