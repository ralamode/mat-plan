'use client';

import { Skeleton } from '@/components/ui/skeleton';

import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';

import {
  ATHLETES_LABEL_ID,
  NavRail,
  toNavRailAthletes,
  type NavRailAthlete,
  type NavRailCurrent,
} from '@/components/layout/nav-rail';
import { AthleteSwitcherLinks } from '@/components/day/athlete-switcher';
import {
  APP_HOME_PATH,
  ATHLETE_SWITCHER_LABEL,
  athleteEditPath,
  athletePath,
  NAV_RAIL_COPY,
} from '@/lib/constants';

/**
 * The nav rail's memory: the rail keeps its athletes through a switch between athletes.
 *
 * Plan: [td-nav-rail-memory](../../../../docs/plans/td-nav-rail-memory.md). The rail is rendered by
 * each page, so clicking an athlete in it unmounts it and streams `[profileId]/loading.tsx`. A
 * Suspense fallback has no data, so before this the rail's column stood empty for the length of the
 * switch (226 ms unthrottled, ~2 s on a slow link) and keyboard focus fell to `<body>`.
 *
 * **Two readers, one rule.** `RememberedRail` draws the rail; `RememberedSwitcher`
 * (`RememberedSwitcher` in `nav-rail-memory.tsx`) draws the day page's athlete switcher row in
 * `[profileId]/loading.tsx` below `lg`, so the row keeps its height and pills through the same
 * switch. Both trust the memory only through `useRememberedAthletes()`, and the switcher reads the
 * same rows (id and name): nothing new reaches the browser.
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
 * **Focus.** Enter on a rail link removes the focused node, and Next 16.5.0 leaves focus on `<body>`
 * (`layout-router.js:153-154`: "resetting focus on navigation is deferred"). So a module flag
 * records whether focus was last inside the rail, from DOCUMENT-level listeners installed once from
 * an effect:
 * `focusin` sets it to whether the target is in the rail; a `focusout` from the rail to nowhere
 * (`relatedTarget` null) clears it unless the node it left was removed, which is checked a
 * microtask later. Document-level rather than on the `<nav>`, because the `<nav>` is replaced on
 * every switch and `NavRail` stays a server component with no ref to hand out; the rail is found by
 * its label, as `e2e/contexts.ts`'s `navRail` finds it. When the fallback's rail or the landed rail
 * mounts with focus on `<body>` and the flag set, focus moves to the rail's `aria-current` link with
 * `preventScroll`. A keyboard switch stays in the rail; focus that was anywhere else is never moved.
 *
 * **The link, not only the nav.** The record (`lastNavFocus`) also holds the focused link's `href`,
 * and a restore goes to the link with that `href`, or to the `aria-current` one when the nav has no
 * such link. Focus on the marked link records no `href`, so browser Back lands on the athlete then
 * open, not the one left. In a plain switch the two are the same link. They differ when the person Tabs to another
 * name while the page loads: the landed page replaces that link too, and focus follows them, not
 * the athlete opened. The list then shows the link that takes focus rather than the marked row
 * (`placeRailList`), because `preventScroll` would leave it clipped.
 *
 * **Across the `lg` breakpoint.** A tablet rotated while the page loads hides the nav focus was in
 * (`display: none`), so a restore uses whichever nav is displayed: the recorded one first, else the
 * other. Chromium reports that hiding as a `focusout` to nowhere with the link still in the document,
 * as a blur is; the listener tells them apart by whether the nav is still displayed.
 *
 * **The switcher row too.** Below `lg` the same switch starts from the day page's switcher row
 * (`ATHLETE_SWITCHER_LABEL`), so the record says WHICH nav focus was in, and a restore goes back to
 * that nav: after a plain switch, to the pill of the athlete just opened, which a screen reader reads
 * with "current page", the landing cue the day page's title does not give. (Someone who moved to
 * another name during the load hears that name instead.) Unlike the rail's, it may scroll the page (see `restoreNavFocus`).
 * ⚠️ **Keyboard focus only**, as for the rail: a tap clears the flag, so a switch made with a touch
 * screen reader (VoiceOver, TalkBack) or switch control in tap mode is not restored unless the
 * activation moves DOM focus without a `pointerdown`, which no device check has shown
 * (`docs/tech-debt.md`). The fallback's row (`RememberedSwitcher`) is restored by the fallback's
 * rail mount (its own mount is a backstop), the landed row by the shell's `RememberRail` (the page
 * renders the row in the same commit). A fallback that cannot trust the memory draws neither nav,
 * so it restores nothing and the flag waits for the landed page.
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
 * **The athlete list's scroll offset.** From about nine athletes on a laptop the list scrolls
 * inside the rail, and every rail is a new `<ul>` at offset 0, so a parent who scrolled to athlete
 * 12 and clicked saw the list jump to the top twice (the fallback's rail, then the landed one). The tab remembers one
 * more number: the list's last `scrollTop`, recorded by a document-level capture `scroll` listener
 * installed with the focus listeners (`scroll` does not bubble; capture sees it). Each rail's mount
 * then `placeRailList()`s: the remembered offset, then the athlete row marked `aria-current`, if
 * any, brought into the list's view by the least scroll (`nearest`; a row taller than the list is
 * aligned by its top, where the name is). Only the LIST scrolls, by `scrollTop`: never
 * `scrollIntoView`, which would scroll the document too. In a LAYOUT effect, because a route change
 * runs passive effects after paint and the list would show at the top for a frame; the focus
 * restore stays passive, so the order is offset, row, then focus (`preventScroll`). Programs and
 * Settings mark no athlete row, so they only keep the offset: a sidebar does not move when one of
 * its links is clicked. A hard load has no offset; it reveals the marked row unless the parent
 * scrolled the server-rendered list before hydration. Below `lg` the rail is `display: none`, the
 * list's `clientHeight` is 0, and nothing is touched. `forgetRail()` forgets the offset too.
 *
 * ⚠️ **The `cacheComponents` premise.** `useParams()` here is read inside a Suspense fallback. That
 * is free today; under `cacheComponents` a dynamic param not covered by `generateStaticParams`
 * suspends, and so would `app/p/loading.tsx`, which reads the path (`FrameForRoute`): no fallback
 * at all, since nothing sits above it. It is on
 * `docs/features/write-path.md`'s "turning on PPR or `cacheComponents`" re-check list.
 * The switcher row's `usePathname()` (`RememberedSwitcher`) rests on the same premise.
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

/** The two athlete navs: the rail (from `lg`) and the day page's switcher row (below it). */
type FocusHome = 'rail' | 'switcher';
/**
 * Where keyboard focus last was in an athlete nav, or `null` for anywhere else: which nav, and the
 * focused link's `href` (`null` for the marked link, and for a node that is not a link: a restore
 * then goes to whichever link is marked). One record for both navs, so a
 * `focusin` in one replaces the other's, and clearing it clears both halves.
 */
let lastNavFocus: { nav: FocusHome; href: string | null } | null = null;
let tracking = false;
/** The athlete list's last `scrollTop` in this tab, or `null` before the list has scrolled. */
let listScrollTop: number | null = null;

/** Each nav's accessible name: the one selector the e2e uses too. */
const NAV_LABELS: Record<FocusHome, string> = {
  rail: NAV_RAIL_COPY.label,
  switcher: ATHLETE_SWITCHER_LABEL,
};

/** The mounted `<nav>` with that name. Each is drawn once at a time: the fallback's, or the page's. */
function findNav(home: FocusHome): HTMLElement | undefined {
  return Array.from(document.querySelectorAll('nav')).find(
    (nav) => nav.getAttribute('aria-label') === NAV_LABELS[home],
  );
}

/** The athlete nav `target` sits in, if any. */
function homeOf(target: EventTarget | null): FocusHome | null {
  if (!(target instanceof Element)) return null;
  const label = target.closest('nav')?.getAttribute('aria-label');
  if (label === NAV_LABELS.rail) return 'rail';
  if (label === NAV_LABELS.switcher) return 'switcher';
  return null;
}

/** Each nav carries its own breakpoint class, so its own `display` says whether it is shown. */
function isDisplayed(nav: Element | null | undefined): boolean {
  return nav != null && getComputedStyle(nav).display !== 'none';
}

/**
 * The link a restore would focus now, and the nav it is in; `null` when there is none, or when focus
 * is not on `<body>` (it is never taken from where the person has moved it). `placeRailList` reveals
 * this link and `restoreNavFocus` focuses it, so the two cannot disagree.
 */
function restoreTarget(): { nav: FocusHome; link: HTMLElement } | null {
  if (lastNavFocus === null || document.activeElement !== document.body) return null;
  const { nav: recorded, href } = lastNavFocus;
  const other: FocusHome = recorded === 'rail' ? 'switcher' : 'rail';
  const nav = [recorded, other].find((home) => isDisplayed(findNav(home)));
  if (nav === undefined) return null;
  const links = Array.from(findNav(nav)?.querySelectorAll<HTMLElement>('a') ?? []);
  const link =
    links.find((a) => href !== null && a.getAttribute('href') === href) ??
    links.find((a) => a.getAttribute('aria-current') === 'page');
  return link === undefined ? null : { nav, link };
}

function isInRail(target: EventTarget | null): boolean {
  return homeOf(target) === 'rail';
}

/** The rail's scrolling athlete list, found by the label id `NavRail` gives it. */
const RAIL_LIST_SELECTOR = `ul[aria-labelledby="${ATHLETES_LABEL_ID}"]`;

function isRailList(target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && target.matches(RAIL_LIST_SELECTOR) && isInRail(target);
}

/**
 * Puts the mounted rail's athlete list where the parent left it, then brings one athlete row into the
 * list's view: the one about to take focus, else the marked one. Scrolls the list only, never the document; see the docblock above.
 */
function placeRailList() {
  const list = findNav('rail')?.querySelector<HTMLElement>(RAIL_LIST_SELECTOR);
  if (!list || list.clientHeight === 0) return;
  if (listScrollTop !== null) list.scrollTop = listScrollTop;
  // A hard load: the parent scrolled the server-rendered list before hydration. Theirs wins.
  else if (list.scrollTop !== 0) return;
  // The athlete row only: on Programs and Settings the marked link sits in the list below.
  const focusing = restoreTarget()?.link;
  const row =
    focusing && list.contains(focusing)
      ? focusing
      : list.querySelector<HTMLElement>(':scope > li > [aria-current="page"]');
  if (!row) return;
  const box = list.getBoundingClientRect();
  const rowBox = row.getBoundingClientRect();
  if (rowBox.top < box.top || rowBox.height > box.height) {
    list.scrollTop -= box.top - rowBox.top;
  } else if (rowBox.bottom > box.bottom) {
    list.scrollTop += rowBox.bottom - box.bottom;
  }
}

/**
 * Installs the rail's document-level listeners: `focusin`, `pointerdown` and `focusout` for the
 * focus flag, and the capture `scroll` listener for the list's offset. Idempotent, and never
 * removed: the listeners live as long as the tab, as the memory does.
 */
function trackRail() {
  if (tracking) return;
  tracking = true;
  document.addEventListener('focusin', (event) => {
    const nav = homeOf(event.target);
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    // On the marked link the record is "the open athlete", not that one by name: after browser Back
    // the open athlete is another, and focus follows the mark.
    const marked = link?.getAttribute('aria-current') === 'page';
    lastNavFocus = nav && { nav, href: marked ? null : (link?.getAttribute('href') ?? null) };
  });
  // A tap or click ends the keyboard hand-off. In Chrome a click on a rail link then focuses it,
  // and that `focusin` sets the flag again; see the docblock for the other browsers.
  document.addEventListener('pointerdown', () => {
    lastNavFocus = null;
  });
  // `scroll` does not bubble, so the list's own scrolling is seen in the capture phase.
  document.addEventListener(
    'scroll',
    (event) => {
      if (isRailList(event.target)) listScrollTop = event.target.scrollTop;
    },
    { capture: true, passive: true },
  );
  document.addEventListener('focusout', (event) => {
    if (event.relatedTarget !== null || homeOf(event.target) === null) return;
    const left = event.target as Element;
    // Focus left the nav for nowhere: a click on blank page or the window losing focus clears the
    // record; the focused link being REMOVED (a switch) or its nav being HIDDEN (the viewport
    // crossed `lg`) keeps it. React's commit removes the node synchronously, so a microtask later
    // `isConnected` tells a removal from a blur, and the nav's `display` a hiding.
    queueMicrotask(() => {
      if (left.isConnected && isDisplayed(left.closest('nav'))) lastNavFocus = null;
    });
  });
}

/**
 * Puts focus back on the link it was last on in an athlete nav (`restoreTarget`), if it fell to
 * `<body>`. Called by every mount that can draw one: the fallback's rail and switcher row, and the
 * landed shell.
 */
function restoreNavFocus() {
  if (lastNavFocus === null || document.activeElement !== document.body) return;
  const target = restoreTarget();
  // One shot: cleared BEFORE `focus()`, whose `focusin` sets it again (the target is in the nav).
  // With no link to take focus it stays cleared.
  lastNavFocus = null;
  // The rail is sticky and scrolls its own list (`placeRailList`), so it must not scroll the page.
  // The switcher row sits in the page's flow: at 200% text its pills wrap and the marked one can
  // land below a short landscape screen's fold, so the browser scrolls it into view if it must.
  target?.link.focus(target.nav === 'rail' ? { preventScroll: true } : undefined);
}

/** Clears the memory (and the focus flag). The sign-out button, the sign-in page and tests call it. */
export function forgetRail() {
  lastNavFocus = null;
  listScrollTop = null;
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

  // Mount only, before paint: the landed rail's list keeps its place and shows the marked row.
  useLayoutEffect(() => {
    trackRail();
    placeRailList();
  }, []);

  // Mount only: the landed rail, or the landed switcher row, takes focus back from `<body>` after a
  // keyboard switch. The row is the page's own (a server component), in the same commit as this.
  useEffect(() => {
    restoreNavFocus();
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
  const memory = useRememberedAthletes();
  const show = memory !== null;

  useLayoutEffect(() => {
    if (!show) return;
    trackRail();
    placeRailList();
  }, [show]);

  useEffect(() => {
    if (show) restoreNavFocus();
  }, [show]);

  if (memory === null) return placeholder;
  const { athletes, profileId } = memory;
  return (
    <NavRail
      athletes={athletes}
      current={current ?? (profileId === undefined ? undefined : { athlete: profileId })}
    />
  );
}

/**
 * 🔴 **The one trust rule, for every reader** (the rail above, and the day page's switcher row,
 * `RememberedSwitcher` in `nav-rail-memory.tsx`): the remembered athletes, or `null` when there is
 * nothing trustworthy to draw.
 *
 * `null` when the memory is empty (a first load, after `forgetRail()`) or a remembered EMPTY list,
 * and when the `profileId` param names an athlete the memory does not hold (stale: another
 * household, or one added elsewhere). Off the `[profileId]` segment (`/programs`, `/p/new`) there is
 * no param to check and `profileId` is `undefined`; a reader that marks an athlete (the switcher)
 * treats that as `null` too.
 */
export function useRememberedAthletes(): {
  athletes: readonly NavRailAthlete[];
  profileId: string | undefined;
} | null {
  const athletes = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const raw = useParams<{ profileId?: string | string[] }>()?.profileId;
  if (athletes === null || athletes.length === 0) return null;
  if (raw === undefined) return { athletes, profileId: undefined };
  // `[profileId]` is a single segment, so an array is not an id this memory could hold.
  if (typeof raw !== 'string' || !athletes.some((athlete) => athlete.id === raw)) return null;
  return { athletes, profileId: raw };
}

/** Forgets on mount. The sign-in page renders it: every new session in a tab passes through there. */
export function ForgetRail() {
  useEffect(() => {
    forgetRail();
  }, []);
  return null;
}

/**
 * The day page's athlete switcher row, drawn from the rail's memory while `[profileId]/loading.tsx`
 * stands in for the page, or `placeholder` (the 44px guess) when it cannot be.
 *
 * Before this, the skeleton reserved one 44px bar for the row: at 390px the day nav jumped 52px on
 * every switch, down where the pills wrap to two rows and up for a household of one (no row at all).
 * The memory already holds the household's athletes for the rail, so the row is drawn from the same
 * rows, through the same trust rule (`useRememberedAthletes()`), with the same component the page
 * renders (`AthleteSwitcherLinks`): the pills, their wrapping and `aria-current` on the athlete being
 * opened match the page that lands. A tap on that marked pill does nothing while the page loads
 * (`inertCurrent`): it would only start the same request again.
 *
 * 🔴 **Only on the day page itself.** That `loading.tsx` is also the fallback for `/edit` and
 * `/routine`, which have no switcher row. `ShapeForRoute` (below) draws this component only on the
 * day page's path, and the same check here is a second line of defence: anywhere else it is the
 * placeholder. Off the `[profileId]` segment there is no athlete to mark, so that is the placeholder
 * too.
 *
 * 🔴 **Here, in the rail's module, not a sibling file.** As a sibling it was a second client
 * reference from `loading.tsx`, and the build gave that fallback its own chunk, duplicating this
 * module, the rail's markup and Next's link runtime: +13.7 KiB first load on `/p/[profileId]`,
 * `/edit` and `/routine` (CI's bundle gate). In this module it rides the chunk every shell route
 * already loads. The server snapshot is `null`, so a server render (a hard load) is always the
 * placeholder.
 */
export function RememberedSwitcher({ placeholder }: { placeholder: ReactNode }) {
  const memory = useRememberedAthletes();
  const pathname = usePathname();
  // The athlete marked in the row, or `undefined` when the placeholder stands in for it.
  const currentId =
    memory?.profileId !== undefined && onDayPage(pathname, memory.profileId)
      ? memory.profileId
      : undefined;

  // A backstop: in the busy shell the fallback's rail is drawn whenever this row is, and its mount
  // restores here first (`restoreNavFocus` reads which nav). This one covers a row drawn without it.
  useEffect(() => {
    if (currentId !== undefined) restoreNavFocus();
  }, [currentId]);

  if (memory === null || currentId === undefined) return placeholder;
  return (
    <AthleteSwitcherLinks
      athletes={memory.athletes.map((a) => ({ profilePublicId: a.id, name: a.name }))}
      currentId={currentId}
      hrefFor={athletePath}
      className="lg:hidden"
      inertCurrent
    />
  );
}

/**
 * The Today row's place in the day skeleton (`[profileId]/loading.tsx`), for a URL that names a
 * day.
 *
 * The page draws the Today link on its own row (L14, `[profileId]/day-nav.tsx`) whenever the day
 * shown is not today: 44px and its 8px gap. The skeleton drew today's shape, so a hard load of `?d=`
 * (a reload, a shared or bookmarked link) landed 52px taller than its fallback (104px at 200%
 * text). Whatever navigation shows it, the fallback reads the URL being opened, so it reserves the
 * row the page lands with. (Not observed on a page turn: ‹ with its request held kept the old day
 * on screen. A prefetched week-strip tap was not probed.)
 *
 * ⚠️ **A guess from the URL alone, made the way `page.tsx`'s `viewedDayParam` reads it:** exactly
 * one `d`. Not validated as a date: `isoDaySchema` is zod, and a client route stays zod-free
 * (`test/client-routes-are-zod-free.test.ts`). It cannot know today either: that needs the tz
 * cookie, which only routes and actions read. So a `?d=` that resolves to today (today's own date,
 * a malformed value, a day past the look-ahead horizon, a future day off a program) lands 52px
 * (more at larger text) SHORTER than this skeleton. The app's own links never write one; only a stale or hand-typed URL
 * does, and the page then moves up into reserved space, never down past a finger.
 *
 * 🔴 **Gated on the pathname**, as `RememberedSwitcher` is: the same fallback serves `/edit` and
 * `/routine`, which have no day nav (and `ShapeForRoute` draws neither component there).
 *
 * Sizes in rem, as the link's are, so the bar follows a larger root text size with it.
 *
 * 🔴 **Here, beside `RememberedSwitcher`, for its reason:** as a sibling file of `loading.tsx` it was
 * a second client reference, and the build gave it its own chunk: +13.6 KiB first load on
 * `/p/[profileId]`, `/edit` and `/routine`, measured; here, +848 B.
 */
export function DayNavTodayRowSkeleton() {
  const params = useParams<{ profileId?: string }>();
  const pathname = usePathname();
  const search = useSearchParams();
  if (params.profileId === undefined || !onDayPage(pathname, params.profileId)) return null;
  if (search.getAll('d').length !== 1) return null;
  return (
    <div className="flex justify-end">
      <Skeleton className="h-11 w-16" />
    </div>
  );
}

/** Whether `pathname` is the athlete's day page: the one check this module's three readers share. */
function onDayPage(pathname: string, profileId: string): boolean {
  return pathname === athletePath(profileId);
}

/**
 * Picks the athlete fallback's shape (`[profileId]/loading.tsx` → "One fallback, three shapes") by
 * the route being opened.
 *
 * The day page's shape only on the day page's own path, and Rename's only on Rename's. Any other
 * route under the athlete (the unlinked routine editor today, a new child route later) gets `other`,
 * a header-only shape: content that arrives below a reserved header moves nothing already on
 * screen, so it is never worse than no fallback, where the day page's shape would jump.
 *
 * The param and the pathname carry the same raw segment (an upper-case id included), so the two
 * compare exactly. A server render (a typed URL) reads the request's path, so the shape is right
 * before hydration too.
 *
 * 🔴 **Here, beside `RememberedSwitcher`, for its reason:** as a sibling file of `loading.tsx` it
 * was a second client reference and got its own chunk: +16.3 KiB first load on `/edit` and
 * `/routine`, +20.7 KiB on `/p/[profileId]` (CI's bundle gate, 2026-12-10).
 */
export function ShapeForRoute({
  day,
  rename,
  other,
}: {
  day: ReactNode;
  rename: ReactNode;
  other: ReactNode;
}) {
  const profileId = useParams<{ profileId?: string }>().profileId;
  const pathname = usePathname();
  if (profileId === undefined) return other;
  if (onDayPage(pathname, profileId)) return day;
  if (pathname === athleteEditPath(profileId)) return rename;
  return other;
}

/**
 * Picks `app/p/loading.tsx`'s frame by the route being opened: the picker's on `/p` itself, the
 * athlete's fallback (`[profileId]/loading.tsx`) everywhere else under it.
 *
 * Keyed on "the path is `/p`", not "the URL names an athlete", because the rule the frame follows is
 * `AppShell`'s: `/p` is the one authenticated page with no rail. `/p/new` names no athlete and has
 * a rail; `ShapeForRoute` gives it the header-only shape, with nothing marked.
 *
 * 🔴 **Why the outer file needs it.** `app/p/loading.tsx` is the boundary above the whole athlete
 * subtree, and Next does not always stream the nearer `[profileId]/loading.tsx` on a navigation
 * into an athlete. Which one it streams follows what the router has prefetched: at `lg`, where the
 * rail is visible on Household settings and its athlete links (the day pages) are prefetched, a
 * held Settings → Rename streamed the OUTER file in most runs (4 of 5, and 4 of 4 with the prefetches
 * allowed in an earlier set), the picker's skeleton with no rail, and the column jumped sideways by
 * the rail's width when Rename landed; with those day-page prefetches blocked, the same navigation
 * streamed the nearer one (production build, 2026-12-11). Below `lg` the rail is hidden and its
 * links are not prefetched, so the nearer file shows most of the time, but not always: at 820px it
 * streamed the outer one in 1 run of 5. So the outer file draws the athlete's frame itself on any
 * path but `/p`, and on an athlete's route the choice of file stops mattering. ⚠️ Not on `/p/new`:
 * its own `new/loading.tsx` draws the form's shape, the outer file only the header-only `other`
 * shape (with the rail, which is the part that moved the column).
 *
 * `usePathname`, as `ShapeForRoute` reads it: on a server render it is the request's path, so a
 * typed URL gets the right frame before hydration too.
 */
export function FrameForRoute({ athlete, picker }: { athlete: ReactNode; picker: ReactNode }) {
  return usePathname() === APP_HOME_PATH ? picker : athlete;
}
