/**
 * Christmas lights across the top of every signed-in page, for the 2026 holidays. TEMPORARY.
 *
 * 🔴 **It switches itself off.** The server decides on every request (the root layout is
 * `force-dynamic`) and renders nothing at or after {@link CHRISTMAS_LIGHTS_END}, midnight
 * America/New_York at the end of 2026-12-27. So the season ends even if the removal PR is late. A tab left open
 * across midnight loses the lights on its next navigation or reload. There is no client timer, and
 * no kill switch beyond that: turning them off early is merging the removal PR, which needs a deploy
 * exactly as an environment flag would.
 *
 * The look is a static stylesheet in `public/seasonal/`, linked only while the season is on, so it is
 * not in the compiled CSS and nothing downloads it afterwards. React 19 hoists the `<link>` into
 * `<head>` (`precedence`). The element is empty and `aria-hidden`, ignores the pointer, and sits in the
 * page's top padding, so it changes no layout, focus order or tap target.
 *
 * Removal: delete this folder and `public/seasonal/`, and the two lines in `app-shell.tsx`.
 */

/** Midnight America/New_York (EST, UTC−5) at the end of 2026-12-27: the first instant the lights are off. */
export const CHRISTMAS_LIGHTS_END = Date.parse('2026-12-28T05:00:00.000Z');

/** The stylesheet's served path: `public/seasonal/christmas-2026.css`. */
export const CHRISTMAS_LIGHTS_HREF = '/seasonal/christmas-2026.css';

/** The one class the stylesheet styles. The test pins that the file still selects it. */
export const CHRISTMAS_LIGHTS_CLASS = 'xmas-lights';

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
    </>
  );
}
