'use client';

import type { ProgramActions, ProgramView } from '@mat-plan/shared';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { NAME_WRAP_CLASS, NAV_LINK_CLASS } from '@/lib/constants';

import { takeArrival, takeArrivalAthlete } from '@/lib/arrival';
import { BUILDER_COPY, usedByText } from './builder-text';
import { ProgramHeader } from './program-header';
import { PROGRAMS_PATH } from '@/lib/program-routes';
import { StatusActionButton, StatusLine, useStatusLine } from './status-line';
import { WeekEditor } from './week-editor/week-editor';
import { WhosOnIt } from './whos-on-it';
import { WORKOUTS_HEADING_ID, WorkoutsList } from './workouts-list';
import { BuilderLink } from './route-link';

/**
 * One program's page: who's on it, its workouts and its week (FAM-1 step 8a; plan §8 "Program
 * page"; the prototype's `vProgram`). Steps 10 and 10b grow it: the week editor, and the Copy and
 * Put-on dialogs with their buttons.
 *
 * **The screen is the page.** Its route is thin, so the screen renders the page's `<h1>`, its
 * top-level blocks and "← Programs", inside the shell's one `<main>`. It adds no landmark of its own.
 *
 * A client component because it holds the page's one status line: Rename, Take off and the week
 * editor all report there. **It is a bar pinned to the bottom of the screen** _(maintainer,
 * 2026-11-16)_, not a line under "Used by": on a phone the week sits about 650px below the top, and
 * a message about Thursday's ✕ landed off screen. It is mounted empty, so a message is announced,
 * and is one line tall from the first paint ("Changes save as you make them." until a message):
 * a bar that appeared, or blinked to nothing between messages, would cover what was just tapped.
 *
 * A member of `actions` that is `undefined` is an action the route has not wired yet: the screen
 * hides its control (plan §6).
 *
 * **Arriving from a workout's Save** (`arrival.ts`): focus goes to the Workouts heading, where the
 * saved workout is listed, and the bar says it was saved. Only if focus is on `<body>`, where the
 * editor's unmounted Save left it; a page opened any other way moves nothing.
 *
 * **Arriving from the starter's copy with an athlete** (Beta 1 crossing 2): the note's athlete is
 * kept for the page's life and handed to Put on, which matches it against its own candidates
 * (untrusted, `put-on-dialog.tsx`), through `useArrivedAthlete` below. A `null` take never clears it.
 *
 * **The bar can carry a button** (BETA1-G1 P2b: Move back after a move). The line is always the
 * bar's first child, so its live region never remounts when a button appears; below 20rem of bar
 * (200% text on a phone) the button stacks under the line. **The bar never covers the focused
 * control the parent can see:** its height is measured (`ResizeObserver`) into `--status-bar-h`, the
 * scroll margin of every focusable child outside the bar, and when it grows, `keepAboveBar` lifts
 * the focused control clear, unless the parent had scrolled it off screen below the bar. One too
 * tall to fit above the bar keeps its top on screen instead.
 */
export type ProgramScreenProps = {
  program: ProgramView;
  actions: ProgramActions;
};

/** Space kept between a focused control and the bar's top, and above one too tall to fit. */
const ABOVE_BAR_PX = 8;

/**
 * The "never under the bar" step that ends `holdUnderThumb` (`ui/use-attempt.ts`), for the focused
 * element after the bar grew. A control under the bar is lifted, including one the page pushed
 * there (a first move's re-read adds the row's "Moved" line above its Move a day before the bar
 * grows); one off screen below the bar is left alone, since the parent scrolled away from it (a
 * late line never pulls the page back to it). After a `reflow` (a new bar width: a zoom, a turned
 * phone) nothing says where they left it, so it is lifted wherever it fell. One too tall to fit above
 * the bar with 8px either side (an athlete's row at 200% text) is lifted only until its top is 8px
 * down the screen;
 * one whose top is already there or higher is not moved. Measured on the bar's
 * own box (`innerHeight` counts a scrollbar, and the bar is not stuck at the page's end). Not for
 * `<body>` (its bottom is the document's), a control in the bar (Move back itself), or one in a
 * dialog (a fixed overlay the page's scroll does not move).
 */
export function keepAboveBar(bar: HTMLElement, reflow: boolean) {
  const at = document.activeElement;
  if (!(at instanceof HTMLElement) || at === document.body) return;
  if (bar.contains(at) || at.closest('[role="dialog"]')) return;
  const r = at.getBoundingClientRect();
  const { top, bottom } = bar.getBoundingClientRect();
  if (!reflow && r.top >= bottom) return;
  if (r.bottom <= top) return;
  // As little as clears the bar, but never past the element's own top.
  const by = Math.min(r.top - ABOVE_BAR_PX, r.bottom - top + ABOVE_BAR_PX);
  if (by > 0) window.scrollBy(0, by);
}

/**
 * The athlete the starter's copy named for this program (`takeArrivalAthlete`), kept for this
 * screen's life, keyed by program. The note is per-document module state that exists only on the
 * client (the server's copy is empty), so it is read through `useSyncExternalStore`: `null` on the
 * server and at hydration, then taken once the store is subscribed. A second subscribe (StrictMode,
 * or a remount of the same store) takes `null` and keeps what it has. Untrusted: `PutOn` matches it.
 */
function useArrivedAthlete(programPublicId: string): string | null {
  const [kept] = useState(() => new Map<string, string>());
  const subscribe = useCallback(
    (changed: () => void) => {
      const athlete = takeArrivalAthlete(programPublicId);
      if (athlete) {
        kept.set(programPublicId, athlete);
        changed();
      }
      return () => {};
    },
    [kept, programPublicId],
  );
  return useSyncExternalStore(
    subscribe,
    () => kept.get(programPublicId) ?? null,
    () => null,
  );
}

export function ProgramScreen({ program, actions }: ProgramScreenProps) {
  const { status, report, seq } = useStatusLine();
  const barRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    const root = rootRef.current;
    if (!bar || !root || typeof ResizeObserver === 'undefined') return;
    // Set from script, never in the server's markup: the production CSP's `style-src` would block it.
    let last: { height: number; width: number } | null = null;
    const observer = new ResizeObserver(() => {
      const { height, width } = bar.getBoundingClientRect();
      root.style.setProperty('--status-bar-h', `${height}px`);
      // Only on a rise, never on the first measure: a bar that grew may now cover the focus. A new
      // width (a zoom, a turned phone) reflowed the whole page.
      if (last !== null && height > last.height) keepAboveBar(bar, width !== last.width);
      last = { height, width };
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const { programPublicId } = program;
  useEffect(() => {
    const said = takeArrival(programPublicId);
    if (!said) return;
    const at = document.activeElement;
    if (!at || at === document.body) document.getElementById(WORKOUTS_HEADING_ID)?.focus();
    report(said);
  }, [programPublicId, report]);
  const startedFrom = useArrivedAthlete(programPublicId);
  return (
    // Controls scroll clear of the status bar when focused near the bottom: its measured height,
    // and 7rem (a two-line message and the iPhone's home bar) until the first measure. Never the
    // bar's own (Move back): a margin on a control inside the sticky bar scrolls the page by a bar.
    <div
      ref={rootRef}
      className="flex flex-col gap-6 [&_:is(input,select,textarea,button,a):not([data-status-bar]_*)]:scroll-mb-[calc(var(--status-bar-h,7rem)+0.5rem)]"
    >
      <div className="flex flex-col gap-2">
        <BuilderLink href={PROGRAMS_PATH} className={NAV_LINK_CLASS}>
          {BUILDER_COPY.backToPrograms}
        </BuilderLink>
        <ProgramHeader
          programPublicId={program.programPublicId}
          name={program.name}
          renameProgram={actions.renameProgram}
          onStatus={report}
        />
        <p className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}>
          {usedByText(program.athletes.map((athlete) => athlete.name))}
        </p>
      </div>
      <WhosOnIt
        program={program}
        takeOff={actions.takeOff}
        putOn={actions.putOn}
        // Put on asks for days once Change days is wired (spec P1; board answer programs-pages-1).
        chooseDays={!!actions.changeDays}
        // Move a day shows once `moveWorkout` is wired (chunk 2w; the preview's fake has it).
        moveWorkout={actions.moveWorkout}
        startedFrom={startedFrom}
        onStatus={report}
        statusSeq={seq}
      />
      <WorkoutsList
        program={program}
        copyWorkout={actions.copyWorkout}
        putOnWired={!!actions.putOn}
        onStatus={report}
      />
      <WeekEditor program={program} saveWeek={actions.saveWeek} onStatus={report} barRef={barRef} />
      {/* The page's one status bar, in view wherever the change was made. */}
      <div
        ref={barRef}
        data-status-bar=""
        className="bg-background @container sticky bottom-0 border-t pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {/* Side by side while the bar holds 20rem; below it (200% text on a phone), the button
            stacks under the line, as `sheet-form-footer.tsx`'s two buttons do. */}
        <div className="flex items-center gap-3 @max-xs:flex-col @max-xs:items-stretch">
          <div className="min-w-0 grow basis-0 @max-xs:basis-auto">
            {status.message ? null : (
              <p className="text-muted-foreground px-3 py-2 text-sm">{BUILDER_COPY.savesAsYouGo}</p>
            )}
            <StatusLine status={status} className="flex flex-col" />
          </div>
          {status.action ? (
            <StatusActionButton key={status.action.key} action={status.action} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
