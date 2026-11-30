'use client';

import { useParams } from 'next/navigation';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';

import {
  NavRail,
  toNavRailAthletes,
  type NavRailAthlete,
  type NavRailCurrent,
} from '@/components/layout/nav-rail';
import { NAV_RAIL_COPY } from '@/lib/constants';

/**
 * The nav rail's memory: the rail keeps its athletes through a switch between athletes.
 *
 * Plan: [td-nav-rail-memory](../../../../docs/plans/td-nav-rail-memory.md). The rail is rendered by
 * each page, so clicking an athlete in it unmounts it and streams `[profileId]/loading.tsx`. A
 * Suspense fallback has no data, so before this the rail's column stood empty for the length of the
 * switch (226 ms unthrottled, ~2 s on a slow link) and keyboard focus fell to `<body>`.
 *
 * 🔴 **Tab memory, and only that.** A module-scope value in this browser tab: no `sessionStorage`,
 * no cookie, no fetch, no prefetch. It holds exactly what the rail last rendered (`NavRailAthlete`:
 * public id, name, kind, projected at runtime by `toNavRailAthletes`), so the browser receives
 * nothing it was not already shown. It is gone when the tab closes.
 *
 * 🔴 **Written ONLY in an effect, never during render.** This module is long-lived on the server
 * too, so a write in render would be a store shared across requests, which is to say across
 * households. A discarded concurrent render must not write either. The server snapshot is `null`, so
 * a server render of the reader always draws the placeholder.
 *
 * ⚠️ **The trade-off.** For the length of a switch the rail shows the athletes as this tab last saw
 * them: an athlete renamed, archived or erased on another device shows its old row until the page
 * lands, and then the real rail replaces it. Memory that does not hold the athlete being opened is
 * provably stale (another household, or one added elsewhere), so the reader draws the placeholder
 * instead of inserting a row on landing.
 *
 * **Where it is forgotten:** `forgetRail()` from the sign-out button, before Clerk's `signOut()`,
 * and `ForgetRail` on the sign-in page, which every new session in a tab passes through (sign-out,
 * expiry, the proxy's redirect). Clerk redirects through Next's router, so this module survives a
 * sign-out; without these, the next household on a shared laptop would see the last one's athletes
 * during its first switch. A shell given an empty list (the last athlete archived) and the picker
 * (`/p`, every state) overwrite it.
 *
 * **Focus.** Enter on a rail link removes the focused node, and Next 16.4.6 leaves focus on `<body>`
 * (`layout-router.js`: "resetting focus on navigation is deferred"). So a module flag records whether
 * focus was last inside the rail, from DOCUMENT-level listeners installed once from an effect:
 * `focusin` sets it to whether the target is in the rail; a `focusout` from the rail to nowhere
 * (`relatedTarget` null) clears it unless the node it left was removed, which is checked a
 * microtask later. Document-level rather than on the `<nav>`, because the `<nav>` is replaced on
 * every switch and `NavRail` stays a server component with no ref to hand out; the rail is found by
 * its label, as `e2e/contexts.ts`'s `navRail` finds it. When the fallback's rail or the landed rail
 * mounts with focus on `<body>` and the flag set, focus moves to the rail's `aria-current` link with
 * `preventScroll`. A keyboard switch stays in the rail; focus that was anywhere else is never moved.
 *
 * The flag **expires**, as `lib/a11y/focus-handoff.ts`'s claims do, because a late mount must never
 * pull someone back from where they went: a restore clears it before calling `focus()` (one shot per
 * mount; the `focusin` that focus fires sets it again, because its target is in the rail, which is
 * what carries a keyboard switch from the fallback's rail to the landed one), and any `pointerdown`
 * clears it. A mouse switch therefore depends on the browser: Chrome focuses a link on mousedown,
 * AFTER `pointerdown`, so that `focusin` sets the flag again and the switch is restored (with no
 * `:focus-visible` ring, as for any focus after a pointer interaction); Safari and Firefox on macOS
 * do not focus a link on click, so a mouse or touch switch there leaves focus where the browser put
 * it. A click on the rail link that already has focus fires no `focusin`, so it is not restored
 * either.
 *
 * ⚠️ **The `cacheComponents` premise.** `useParams()` here is read inside a Suspense fallback. That
 * is free today; under `cacheComponents` a dynamic param not covered by `generateStaticParams`
 * suspends, and this fallback would escalate to `app/p/loading.tsx` (no rail). It is on
 * `docs/features/write-path.md`'s "turning on PPR or `cacheComponents`" re-check list.
 */

let remembered: readonly NavRailAthlete[] | null = null;
const listeners = new Set<() => void>();

function setRemembered(next: readonly NavRailAthlete[] | null) {
  remembered = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => remembered;
/** The server never holds memory: the reader's server render is always the placeholder. */
const getServerSnapshot = () => null;

let focusWasInRail = false;
let trackingFocus = false;

/** The rail's `<nav>`, found by its accessible name: the one selector the e2e uses too. */
function isRailNav(node: Element | null): boolean {
  return node?.getAttribute('aria-label') === NAV_RAIL_COPY.label;
}

function isInRail(target: EventTarget | null): boolean {
  return target instanceof Element && isRailNav(target.closest('nav'));
}

/** Idempotent, and never removed: the listeners live as long as the tab, as the memory does. */
function trackRailFocus() {
  if (trackingFocus) return;
  trackingFocus = true;
  document.addEventListener('focusin', (event) => {
    focusWasInRail = isInRail(event.target);
  });
  // A tap or click ends the keyboard hand-off. In Chrome a click on a rail link then focuses it,
  // and that `focusin` sets the flag again; see the docblock for the other browsers.
  document.addEventListener('pointerdown', () => {
    focusWasInRail = false;
  });
  document.addEventListener('focusout', (event) => {
    if (event.relatedTarget !== null || !isInRail(event.target)) return;
    const left = event.target as Element;
    // Focus left the rail for nowhere: a click on blank page or the window losing focus clears the
    // flag; the focused link being REMOVED (a switch) keeps it. React's commit removes the node
    // synchronously, so a microtask later the two are told apart by `isConnected`.
    queueMicrotask(() => {
      if (left.isConnected) focusWasInRail = false;
    });
  });
}

function restoreRailFocus() {
  if (!focusWasInRail || document.activeElement !== document.body) return;
  // One shot: cleared BEFORE `focus()`, whose `focusin` sets it again (the target is in the rail).
  // With no marked link to take focus (`/p/new`, the picker) it stays cleared.
  focusWasInRail = false;
  const nav = Array.from(document.querySelectorAll('nav')).find(isRailNav);
  nav?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true });
}

/** Clears the memory (and the focus flag). The sign-out button, the sign-in page and tests call it. */
export function forgetRail() {
  focusWasInRail = false;
  setRemembered(null);
}

/**
 * The writer, rendered by `AppShell` beside the real rail (and by the picker). Renders nothing.
 *
 * Deps `[athletes]` and **no cleanup**: a cleanup that forgets would empty the memory on exactly the
 * unmount the memory exists for, and `[]` would miss a rename that arrives by refresh.
 */
export function RememberRail({ athletes }: { athletes: readonly NavRailAthlete[] }) {
  useEffect(() => {
    setRemembered(toNavRailAthletes(athletes));
  }, [athletes]);

  // Mount only: the landed rail takes focus back from `<body>` after a keyboard switch.
  useEffect(() => {
    trackRailFocus();
    restoreRailFocus();
  }, []);

  return null;
}

/**
 * The reader, rendered by `AppShell`'s busy branch in place of the empty column: the real
 * `NavRail`, drawn from memory, or `placeholder` (the reserved, `aria-hidden` column) when there is
 * nothing trustworthy to draw.
 *
 * `current` is the fallback's own page when it knows it (`app/programs/loading.tsx` passes
 * `"programs"`); otherwise the `profileId` param marks the athlete being opened, and with neither
 * (`/p/new`) nothing is marked, matching the page that lands.
 */
export function RememberedRail({
  current,
  placeholder,
}: {
  current?: NavRailCurrent;
  placeholder: ReactNode;
}) {
  const athletes = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const raw = useParams<{ profileId?: string | string[] }>()?.profileId;
  // `[profileId]` is a single segment, so an array is not an id this rail could hold.
  const profileId = typeof raw === 'string' ? raw : undefined;
  const show =
    athletes !== null &&
    athletes.length > 0 &&
    (raw === undefined || athletes.some((athlete) => athlete.id === profileId));

  useEffect(() => {
    if (!show) return;
    trackRailFocus();
    restoreRailFocus();
  }, [show]);

  if (!show) return placeholder;
  return (
    <NavRail
      athletes={athletes}
      current={current ?? (profileId === undefined ? undefined : { athlete: profileId })}
    />
  );
}

/** Forgets on mount. The sign-in page renders it: every new session in a tab passes through there. */
export function ForgetRail() {
  useEffect(() => {
    forgetRail();
  }, []);
  return null;
}
