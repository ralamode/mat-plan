'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { LOADING_LABEL } from '@/lib/constants';

/**
 * "Loading…", said to a screen reader while a page is slow to arrive: one region in the root layout,
 * and a status line each Suspense fallback renders.
 *
 * ## Why the region is not in the fallback
 *
 * A live region announces a CHANGE to text it already held (`announcer.tsx`, rule 1). A fallback
 * mounts with its text in it, so the `sr-only` "Loading…" every `loading.tsx` drew was never read,
 * and it sat inside `<main aria-busy>`, which some screen readers keep quiet until the page lands.
 * So the region lives in `app/layout.tsx`, outside every Suspense boundary and outside `main`: it is
 * mounted, empty, on every page, and a fallback that stays up changes its text.
 *
 * ## Why there is a delay
 *
 * Most switches are quick: the rail and the switcher are drawn from memory and the page lands in a
 * moment. Saying "Loading…" first would add a word to every switch that tells the listener nothing,
 * and a polite "Loading…" queued just before the page lands is read AFTER Next's route announcer
 * (an assertive alert), so the person hears a load start once it has finished. A second is the usual
 * point below which no progress feedback is owed, and about as long as VoiceOver takes to read the
 * name of the link just tapped. A fallback still showing after {@link LOADING_ANNOUNCE_DELAY_MS} is a
 * slow load, the one a person would otherwise hear as silence.
 *
 * ## What it does not do: say the page has arrived
 *
 * Next's route announcer reads the new title only when it CHANGES, and the day page's title is the
 * day, never the athlete's name (`app/p/[profileId]/page.tsx`, D8). So after a slow switch between two
 * athletes on the same day the person hears "Loading…" and then nothing. No "Loaded" line here: it
 * would double Next's announcement on every route whose title does change. The landing cue is focus
 * on the switched-to athlete, which the rail and the phone's switcher row restore after a KEYBOARD
 * switch (`nav-rail-memory.tsx`), unless the person moved to another name while it loaded. A touch screen reader's switch is not shown to get it
 * (`docs/tech-debt.md` → "A switch made with a touch screen reader or switch control may land with no cue…").
 *
 * ## Not on a full page load
 *
 * There the region and the fallback arrive in one document, and the screen reader reads the new
 * page itself (Next's announcer skips the first load for the same reason). A fallback that mounts
 * while the document is still being parsed is that case, and registers nothing. ⚠️ Mostly a
 * backstop: a streamed fallback is a pending boundary React leaves dehydrated, so its effect seldom
 * runs on a full load at all. The check holds the line if that ever changes.
 *
 * ⚠️ **The region goes back to `''` when the last fallback leaves.** An empty region is not read,
 * and it must be empty before the next slow load, or "Loading…" → "Loading…" is no change and is
 * silent.
 */

/** How long a fallback shows before it is announced. A fast load stays silent. */
export const LOADING_ANNOUNCE_DELAY_MS = 1000;

/** The fallbacks that have been up past the delay. A count, so two never clear each other. */
let slowFallbacks = 0;
const listeners = new Set<() => void>();

function setSlowFallbacks(next: number) {
  slowFallbacks = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isLoading = () => slowFallbacks > 0;
/** The server never renders a fallback that has waited: the region starts empty. */
const isLoadingOnServer = () => false;

/** The one region, rendered by the root layout. */
export function LoadingAnnouncer() {
  const loading = useSyncExternalStore(subscribe, isLoading, isLoadingOnServer);
  return <Announcer message={loading ? LOADING_LABEL : ''} />;
}

/**
 * What a `loading.tsx` renders where it said "Loading…": the same `sr-only` text, for a reader who
 * moves through the skeleton, and the announcement once the fallback has shown for the delay.
 */
export function LoadingStatus() {
  useEffect(() => {
    if (document.readyState === 'loading') return;
    let counted = false;
    const timer = setTimeout(() => {
      counted = true;
      setSlowFallbacks(slowFallbacks + 1);
    }, LOADING_ANNOUNCE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      if (counted) setSlowFallbacks(slowFallbacks - 1);
    };
  }, []);
  return <span className="sr-only">{LOADING_LABEL}</span>;
}
