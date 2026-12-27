// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A plain anchor: a click is only a click here; the TURN is the rerender with a new `day`, which is
// what a `?d=` navigation is to this island (the page subtree is not remounted).
vi.mock('next/link', () => ({
  default: ({
    href,
    prefetch: _prefetch,
    ...rest
  }: ComponentProps<'a'> & { prefetch?: boolean }) => (
    <a
      href={String(href)}
      {...rest}
      onClick={(e) => {
        e.preventDefault();
        rest.onClick?.(e);
      }}
    />
  ),
}));

import { addDays } from '@mat-plan/shared';

import { DayNav, dayTitle } from './day-nav';
import { DAY_ARROW_ATTR, DAY_NAV_COPY, DAY_TODAY_COPY } from './day-arrow';
import { CLAIM_TTL_MS } from '@/lib/a11y/focus-handoff';
import { athletePath } from '@/lib/constants';

import { DAY_ANNOUNCE_CLEAR_MS, DAY_ANNOUNCE_DELAY_MS } from './day-nav-live';

const TODAY = '2026-11-30';
const FLOOR = '2026-11-01';
const PROFILE = '01982b00-0000-7000-8000-000000000001';

const nav = (day: string, today = TODAY) => (
  <DayNav profileId={PROFILE} day={day} today={today} floor={FLOOR} />
);
const region = () => screen.getByRole('status');
const arrow = (direction: 'prev' | 'next') =>
  document.querySelector<HTMLElement>(`[${DAY_ARROW_ATTR}="${direction}"]`)!;
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** Press an arrow as a keyboard user does: it holds focus, then is activated. */
function press(direction: 'prev' | 'next') {
  const a = arrow(direction);
  a.focus();
  fireEvent.click(a);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the day is said after a page turn', () => {
  it('is silent on arrival', () => {
    // Kills: the mount path writing the region.
    render(nav(addDays(TODAY, -1)));
    advance(DAY_ANNOUNCE_DELAY_MS * 5);
    expect(region().textContent).toBe('');
  });

  it('says the new day after the delay, not before it, and empties itself later', () => {
    // Kills: a 0 ms delay; a region that holds its sentence for good.
    const { rerender } = render(nav(TODAY));
    rerender(nav(addDays(TODAY, -1)));
    advance(DAY_ANNOUNCE_DELAY_MS - 1);
    expect(region().textContent).toBe('');
    advance(1);
    expect(region().textContent).toBe(dayTitle(addDays(TODAY, -1), TODAY));
    advance(DAY_ANNOUNCE_CLEAR_MS);
    expect(region().textContent).toBe('');
  });

  it('never says a day that a newer turn replaced', () => {
    // Kills: a missing clearTimeout. At D2's fire time nothing is written; then only D3 is.
    const { rerender } = render(nav(TODAY));
    rerender(nav(addDays(TODAY, -1)));
    advance(DAY_ANNOUNCE_DELAY_MS - 1);
    rerender(nav(addDays(TODAY, -2)));
    advance(1);
    expect(region().textContent).toBe('');
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(addDays(TODAY, -2), TODAY));
  });

  it('does not speak when only the title changes, and drops a sentence it held', () => {
    // Kills: speaking on any title change. Midnight: the same viewed day, a new `today`.
    const day = addDays(TODAY, -1);
    const { rerender } = render(nav(TODAY));
    rerender(nav(day));
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(day, TODAY));
    rerender(nav(day, addDays(TODAY, 1)));
    expect(region().textContent).toBe('');
    advance(DAY_ANNOUNCE_DELAY_MS * 5);
    expect(region().textContent).toBe('');
  });

  it('says the same day again as a new node, so it is read again', () => {
    // Kills: the same string written with no new key (a live region does not re-read it).
    const { rerender } = render(nav(TODAY));
    const b = addDays(TODAY, -1);
    rerender(nav(b));
    advance(DAY_ANNOUNCE_DELAY_MS);
    const first = region().firstChild;
    rerender(nav(TODAY));
    rerender(nav(b));
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(b, TODAY));
    expect(region().firstChild).not.toBe(first);
  });

  it('is silent when a different athlete arrives (a remount)', () => {
    // Kills: memory that outlives the island (module state).
    const { unmount } = render(nav(TODAY));
    unmount();
    render(nav(addDays(TODAY, -3)));
    advance(DAY_ANNOUNCE_DELAY_MS * 5);
    expect(region().textContent).toBe('');
  });
});

describe('focus stays on the arrow pressed at a date bound', () => {
  it('after several presses of › that keep the link, the bound arrow takes focus', () => {
    // Kills: a record stamped with the day it was made on (the panel's two-press case).
    const { rerender } = render(nav(addDays(TODAY, -2)));
    press('next');
    rerender(nav(addDays(TODAY, -1)));
    expect(document.activeElement).toBe(arrow('next')); // the same <a>, kept
    fireEvent.click(arrow('next'));
    rerender(nav(TODAY)); // › is now the bound: a different element

    const bound = arrow('next');
    expect(bound.tagName).toBe('BUTTON');
    expect(document.activeElement).toBe(bound);
  });

  it('the bound arrow is announced as unavailable, holds focus, and stays out of the Tab order', () => {
    render(nav(TODAY));
    const bound = arrow('next');
    expect(bound.getAttribute('aria-disabled')).toBe('true');
    expect(bound.hasAttribute('disabled')).toBe(false);
    expect(bound.tabIndex).toBe(-1);
  });

  it('a tap after the press cancels the move', () => {
    // Kills: no expiry. The person moved on; a late turn must not pull them back.
    const { rerender } = render(nav(addDays(TODAY, -1)));
    press('next');
    fireEvent.pointerDown(document.body);
    (document.activeElement as HTMLElement).blur();
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
  });

  it('does not move focus that is somewhere else', () => {
    // Kills: skipping the "focus is nowhere" check.
    const { rerender } = render(nav(addDays(TODAY, -1)));
    press('next');
    arrow('prev').focus(); // another day arrow: the press is not expired, but focus is not lost
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(arrow('prev'));
  });

  it('a Safari tap mid-range moves nothing: the link is kept, so focus is left where it is', () => {
    // Kills: moving focus on every turn (#855 review, P1). Safari does not focus a tapped link, so
    // focus is on <body> after the turn even though the pressed link still exists.
    const { rerender } = render(nav(addDays(TODAY, -2)));
    fireEvent.click(arrow('next'));
    rerender(nav(addDays(TODAY, -1)));
    expect(document.activeElement).toBe(document.body);
  });

  it('a Safari tap INTO the bound still lands on the bound arrow', () => {
    const { rerender } = render(nav(addDays(TODAY, -1)));
    fireEvent.click(arrow('next'));
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(arrow('next'));
  });

  it('a modified click is not recorded: it turns another tab, and a later turn here moves nothing', () => {
    // Kills: recording the clicks Next's Link ignores (a Cmd-click's record consumed by Back).
    const { rerender } = render(nav(addDays(TODAY, -1)));
    fireEvent.click(arrow('next'), { metaKey: true });
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
  });

  it('a press expires after the claim TTL', () => {
    // Kills: a record with no lifetime.
    const { rerender } = render(nav(addDays(TODAY, -1)));
    press('next');
    (document.activeElement as HTMLElement).blur();
    advance(CLAIM_TTL_MS + 1);
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
  });

  it('focus moving elsewhere cancels the move', () => {
    // Kills: the `focusin` expiry doing nothing.
    const outside = (day: string) => (
      <div>
        <button type="button">elsewhere</button>
        {nav(day)}
      </div>
    );
    const { rerender } = render(outside(addDays(TODAY, -1)));
    press('next');
    screen.getByText('elsewhere').focus();
    (document.activeElement as HTMLElement).blur();
    rerender(outside(TODAY));
    expect(document.activeElement).toBe(document.body);
  });

  it('a press is consumed by the turn it caused, not saved for a later one', () => {
    // Kills: keeping the record after a turn.
    const { rerender } = render(nav(addDays(TODAY, -2)));
    press('next');
    rerender(nav(addDays(TODAY, -1)));
    (document.activeElement as HTMLElement).blur();
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
  });

  it('a strip turn moves nothing', () => {
    // No arrow was pressed, so nothing is recorded, whatever happens to focus.
    const { rerender } = render(nav(addDays(TODAY, -1)));
    (document.activeElement as HTMLElement | null)?.blur();
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
  });
});

describe('where the arrows and the strip go', () => {
  it('names every day but today in the address, and opens today on the bare path', () => {
    const yesterday = addDays(TODAY, -1);
    render(nav(yesterday));
    expect(arrow('prev').getAttribute('href')).toBe(
      `${athletePath(PROFILE)}?d=${addDays(TODAY, -2)}`,
    );
    expect(arrow('next').getAttribute('href')).toBe(athletePath(PROFILE));
    // TODAY is a Monday, so the strip of the week before holds yesterday (Sunday) and not today.
    const cells = within(screen.getByRole('list')).getAllByRole('link');
    expect(cells.map((a) => a.getAttribute('href'))).toEqual(
      Array.from({ length: 7 }, (_, i) => `${athletePath(PROFILE)}?d=${addDays(TODAY, i - 7)}`),
    );
  });
});

describe('the Today link (L14)', () => {
  const YESTERDAY = addDays(TODAY, -1);
  const todayLink = () => screen.queryByRole('link', { name: DAY_TODAY_COPY.label(TODAY) });
  const todayCell = () => screen.getByRole('link', { name: DAY_NAV_COPY.todayCell(TODAY) });

  it('is on every day but today, reads "Today", and goes to today with no ?d=', () => {
    // Kills: rendering it on today; a `?d=` href (a page left open past midnight must land on the
    // real today); losing the visible word from the name (WCAG 2.5.3).
    const { rerender } = render(nav(YESTERDAY));
    expect(todayLink()?.textContent).toBe(DAY_TODAY_COPY.text);
    expect(todayLink()?.getAttribute('href')).toBe(athletePath(PROFILE));
    // Its own row AFTER the strip: Tab order ‹, ›, the days, Today; never between arrows and strip.
    const strip = screen.getByRole('list');
    expect(
      strip.compareDocumentPosition(todayLink()!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(strip.contains(todayLink()!)).toBe(false);
    // The visible word is in the name (WCAG 2.5.3), pinned on the copy itself.
    expect(DAY_TODAY_COPY.label(TODAY).toLowerCase()).toContain(DAY_TODAY_COPY.text.toLowerCase());
    rerender(nav(addDays(TODAY, 2))); // a look-ahead day
    expect(todayLink()).not.toBeNull();
    rerender(nav(TODAY));
    expect(todayLink()).toBeNull();
  });

  it("a keyboard press lands on today's cell, and the day is not said a second time", () => {
    // Kills: focus left on <body> after the link goes; the polite line said over the cell's name
    // (three utterances on every Today tap with Next's route alert).
    const { rerender } = render(nav(YESTERDAY));
    todayLink()!.focus();
    fireEvent.click(todayLink()!);
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(todayCell());
    advance(DAY_ANNOUNCE_DELAY_MS * 5);
    expect(region().textContent).toBe('');
  });

  it('a Today press drops a day still held in the region, so it never says the wrong day', () => {
    // Kills: the quiet path returning before the held sentence is cleared. ‹ says "Yesterday · …"
    // and holds it for DAY_ANNOUNCE_CLEAR_MS; Today pressed inside that window must not leave it
    // beside a page that shows today.
    const { rerender } = render(nav(addDays(TODAY, -2)));
    rerender(nav(YESTERDAY));
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(YESTERDAY, TODAY));
    todayLink()!.focus();
    fireEvent.click(todayLink()!);
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(todayCell());
    expect(region().textContent).toBe('');
  });

  it("finds today's cell inside the day nav, not another nav's current item", () => {
    // Kills: a document-wide query. The rail and the athlete switcher come first in the document
    // (`aria-current="page"`), and the movement picker marks its current option `true`.
    const page = (day: string) => (
      <>
        <nav aria-label="Athletes">
          <ul>
            <li>
              <a href="#athlete" aria-current="true">
                Athlete
              </a>
            </li>
          </ul>
        </nav>
        {nav(day)}
      </>
    );
    const { rerender } = render(page(YESTERDAY));
    todayLink()!.focus();
    fireEvent.click(todayLink()!);
    rerender(page(TODAY));
    expect(document.activeElement).toBe(todayCell());
  });

  it("across midnight: a Today press lands on the NEW today's cell, from a link with no ?d=", () => {
    // ChatGPT's P2-02 on #887: the server's today, not a fixed date, is the oracle. The link is the
    // bare athlete URL, so a press just before midnight resolves to the next day on the server.
    const NEXT = addDays(TODAY, 1);
    const { rerender } = render(nav(YESTERDAY));
    expect(todayLink()!.getAttribute('href')).toBe(athletePath(PROFILE));
    todayLink()!.focus();
    fireEvent.click(todayLink()!);
    rerender(nav(NEXT, NEXT));
    expect(document.activeElement).toBe(
      screen.getByRole('link', { name: DAY_NAV_COPY.todayCell(NEXT) }),
    );
    advance(DAY_ANNOUNCE_DELAY_MS * 5);
    expect(region().textContent).toBe('');
  });

  it("a Safari tap (nothing focused) also lands on today's cell", () => {
    const { rerender } = render(nav(YESTERDAY));
    fireEvent.click(todayLink()!);
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(todayCell());
  });

  it('a modified click on Today is not recorded, so the turn moves nothing and says the day', () => {
    // Kills: the widened match skipping the ignored-click rules.
    const { rerender } = render(nav(YESTERDAY));
    fireEvent.click(todayLink()!, { metaKey: true });
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(document.body);
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(TODAY, TODAY));
  });

  it('a bound arrow still takes focus AND says the day: only Today is quiet', () => {
    // Kills: the quiet flag leaking to the arrows (accepted double announcement, 2026-11-26).
    const { rerender } = render(nav(YESTERDAY));
    press('next');
    rerender(nav(TODAY));
    expect(document.activeElement).toBe(arrow('next'));
    advance(DAY_ANNOUNCE_DELAY_MS);
    expect(region().textContent).toBe(dayTitle(TODAY, TODAY));
  });
});
