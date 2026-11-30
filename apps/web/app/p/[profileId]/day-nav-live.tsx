'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { CLAIM_TTL_MS, isNowhere } from '@/lib/a11y/focus-handoff';

import { DAY_ARROW_ATTR, type DayArrowDirection } from './day-arrow';

/**
 * How long after a page turn the day is said. ⚠️ **Unmeasured.** It is an ORDERING margin behind
 * Next's assertive route alert, which fires in the commit that shows the new day; whether an engine
 * queues or drops a polite change spoken during that alert is the device check owed by the plan
 * (`docs/plans/td-day-route-announcer.md`). The only measured precedent is 60 ms, for a different
 * collision (`ANNOUNCE_AFTER_FOCUS_MS`).
 */
export const DAY_ANNOUNCE_DELAY_MS = 200;

/** The region is emptied this long after it speaks, so it is never a stale copy of the date line. */
export const DAY_ANNOUNCE_CLEAR_MS = 5_000;

/**
 * The day nav's live half (tech debt: "The route announcer sometimes says the athlete, not the
 * day"; plan `docs/plans/td-day-route-announcer.md`). Two jobs, one island, both keyed on a TURN:
 * the same mounted island seeing a different `day`.
 *
 * 1. **It says the day** (`title`, `dayTitle`'s line) `DAY_ANNOUNCE_DELAY_MS` after a turn, in a
 *    polite region. Next's own announcer reads `document.title`, which is streamed metadata, so on a
 *    slow render it says the athlete's `<h1>` or nothing. A double announcement when Next is right is
 *    accepted _(maintainer, 2026-11-26)_.
 * 2. **It keeps focus at a date bound.** The arrow pressed is a `<Link>`; at the bound it renders as
 *    a `<button aria-disabled>`, a different element, so focus falls to `<body>`. After a turn that
 *    an arrow press caused, focus moves to that SAME arrow _(maintainer, 2026-11-30: a repeat press
 *    is a no-op)_.
 *
 * **Why no remount breaks it:** a `?d=` turn does not remount the page subtree (the page segment's
 * key carries no search params), so this island keeps its refs across turns. A mount IS an arrival
 * (a full load, the picker, an athlete switch), and an arrival is silent: Next owns it.
 *
 * **Render is pure.** Every ref and timer is written in an effect: a `'use client'` module still
 * renders on the server, and a discarded transition render must not speak.
 *
 * **The press, not focus, is what is recorded.** A `click` on an arrow link (Enter, a tap, a
 * VoiceOver double-tap, a switch) is recorded with its direction and ELEMENT, and consumed by the turn
 * it causes. Safari does not focus a tapped link, so a `focusin` record would miss the tap.
 *
 * - 🔴 **Focus moves only when the pressed link is GONE** (`!isConnected`): replaced by the bound's
 *   button. Mid-range the link is kept; a keyboard user's focus is still on it, and moving it for a
 *   Safari tap (where focus is on `<body>` after every turn) would add a third utterance to every
 *   page turn on an iPhone (#855 review, P1).
 * - **Clicks Next's `Link` ignores are not recorded** (a modifier key, a non-primary button, another
 *   target, a download): they turn another tab, not this one, and a record of one would be consumed
 *   by a later Back or Forward.
 * - **It expires** on any later `pointerdown`, on `focusin` anywhere that is not a day arrow, and
 *   after `CLAIM_TTL_MS`: the expiry rules of `lib/a11y/focus-handoff.ts`, so a late turn never pulls
 *   someone back from where they went.
 */
export function DayNavLive({
  day,
  title,
  children,
}: {
  /** The viewed day. A change of it, in a mounted island, is a turn. */
  day: string;
  /** What to say for it: `dayTitle(day, today)`, computed on the server. */
  title: string;
  /** The `<nav>`. */
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const lastDay = useRef(day);
  const pressed = useRef<{ direction: DayArrowDirection; link: Element; at: number } | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTitle = useRef(title);
  const [said, setSaid] = useState<{ text: string; key: number }>({ text: '', key: 0 });

  // A title that changes with no turn (midnight: "Today" becomes "Yesterday") is not spoken, and a
  // held sentence is dropped rather than left beside a date line that now says something else.
  const [seen, setSeen] = useState({ day, title });
  if (seen.day !== day || seen.title !== title) {
    setSeen({ day, title });
    if (seen.day === day && said.text !== '') setSaid((s) => ({ text: '', key: s.key }));
  }

  // Record an arrow press; expire it on anything else the person does.
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest(`a[${DAY_ARROW_ATTR}]`) : null;
      const direction = link?.getAttribute(DAY_ARROW_ATTR);
      if (!link || (direction !== 'prev' && direction !== 'next')) return;
      // The clicks Next's `Link` leaves to the browser (`isModifiedEvent`): no turn in this tab.
      const target = link.getAttribute('target');
      const ignored =
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        (target !== null && target !== '_self') ||
        link.hasAttribute('download');
      pressed.current = ignored ? null : { direction, link, at: Date.now() };
    };
    const onPointerDown = () => {
      pressed.current = null;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (!(e.target instanceof Element && e.target.closest(`[${DAY_ARROW_ATTR}]`))) {
        pressed.current = null;
      }
    };
    node.addEventListener('click', onClick, true);
    // `pointerdown` precedes the press's own `click`, so it clears the previous press, never this one.
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      node.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, []);

  // The title the line will say. Declared BEFORE the turn's effect, so a turn reads its own day's
  // title; a title change alone is not a turn (`[day]` below), which is why it is a ref.
  useLayoutEffect(() => {
    latestTitle.current = title;
  }, [title]);

  // The turn: focus first (before paint), then the deferred line.
  useLayoutEffect(() => {
    if (lastDay.current === day) return;
    lastDay.current = day;

    const press = pressed.current;
    pressed.current = null;
    if (
      press &&
      !press.link.isConnected &&
      Date.now() - press.at <= CLAIM_TTL_MS &&
      isNowhere(document.activeElement, null)
    ) {
      const arrow = root.current?.querySelector<HTMLElement>(
        `[${DAY_ARROW_ATTR}="${press.direction}"]`,
      );
      arrow?.focus({ preventScroll: true });
    }

    // A newer turn runs this effect's cleanup first, so a superseded day is never said.
    const timer = setTimeout(() => {
      const text = latestTitle.current;
      setSaid((s) => ({ text, key: s.key + 1 }));
      if (clearTimer.current) clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(
        () => setSaid((s) => ({ text: '', key: s.key })),
        DAY_ANNOUNCE_CLEAR_MS,
      );
    }, DAY_ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [day]);

  useEffect(
    () => () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
    },
    [],
  );

  return (
    // `contents`: no box, so the `<nav>` stays the flex child the skeleton was measured against.
    <div ref={root} className="contents">
      {children}
      {/* Outside the `<nav>`: `dayLineText` (e2e/steps.ts) reads the day line inside it by text. */}
      <Announcer message={said.text} messageKey={said.key} />
    </div>
  );
}
