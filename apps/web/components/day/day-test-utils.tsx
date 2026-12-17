import {
  QUANTITY_SLOT,
  type DayActions,
  type DayPlan,
  type RowRefusal,
  type RowResult,
} from '@mat-plan/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Profiler, useState, type ProfilerOnRenderCallback } from 'react';
import { vi, type Mock } from 'vitest';

import { DAY_COPY } from './day-copy';
import { DayScreen } from './day-screen';

/**
 * The day screen's test harness, shared by its test files (FAM-1 lane C): mount the screen as the
 * preview route does, and find its parts by role and name. A test helper, never imported by
 * production code.
 *
 * ⚠️ **The fake is passed in, not imported here.** Only a test file (`*.test.ts(x)`) may import the
 * preview's fakes (the source scan in `app/design/program/fakes.test.ts`), and this file holds no
 * tests, so each test file hands `makeMount` the fake's factory.
 *
 * ⚠️ A test file that uses `mount` also mocks `next/navigation` (the screen's Reload calls
 * `useRouter`), with its own `refresh` spy.
 */

/**
 * What the preview's `createFakeDayActions` is: a plan and a setter in, every action out. A Beta 1
 * fixture's facts come as the optional seed (`pendingDaySeed`), whose type this file leaves to the
 * fake, so it imports nothing of the preview's (the source scan above).
 */
type FakeFactory<Seed> = (
  fixture: DayPlan,
  onChange?: (plan: DayPlan) => void,
  seed?: Seed,
) => { actions: Required<DayActions>; failNext(): void };

type Actions = Required<DayActions>;
/** Every action, as a spy over the fake (or over what `wrap` put in its place). */
export type Spies = { [K in keyof Actions]: Mock<Actions[K]> };

/**
 * The screen as the preview route mounts it: the fake's change comes back as new props. `wrap`
 * replaces any action, to answer what the fake never does (a rejection, a stale page, a write held
 * in flight). Every action is a spy, so a test can read what the screen sent.
 */
export function makeMount<Seed>(createFake: FakeFactory<Seed>) {
  return { mount, mountHeld, show };

  /**
   * The screen over the fake, with each row write (✓, un-tick, re-tick, Change) held in flight while
   * `hold.gate` is set, and answered `hold.refuse` instead of by the fake while that is set (read
   * when the write is answered). PERF-3's tests: what the screen shows between a tap and its answer.
   */
  function mountHeld(
    plan: DayPlan,
    onCommit?: () => void,
    options: { change?: boolean; copiesReps?: boolean } = {},
  ) {
    const hold: { gate: ReturnType<typeof held> | null; refuse: RowRefusal | null } = {
      gate: null,
      refuse: null,
    };
    const through =
      <I,>(write: (input: I) => Promise<RowResult>) =>
      (input: I) => {
        const answer = (): Promise<RowResult> =>
          hold.refuse ? Promise.resolve({ ok: false, reason: hold.refuse }) : write(input);
        return hold.gate ? hold.gate.after(answer) : answer();
      };
    const control = mount(plan, {
      wrap: (a) => ({
        logRow: through(a.logRow),
        untickRow: through(a.untickRow),
        retickRow: through(a.retickRow),
        amendRow: through(a.amendRow),
      }),
      onCommit,
      change: options.change,
      copiesReps: options.copiesReps,
    });
    return { control, hold };
  }

  function mount(
    fixture: DayPlan,
    options: {
      failNext?: boolean;
      /** The fake's seed (a Beta 1 fixture's facts), passed through to it. */
      seed?: Seed;
      wrap?: (actions: Actions) => Partial<DayActions>;
      /** Hand the screen `amendRow`, as the day page does since 12d: Change (13b-ii). */
      change?: boolean;
      /** The page's `copiesReps` (L4, chunk 3a § L1-2): an empty reps field copies the set before. */
      copiesReps?: boolean;
      /**
       * Called at every commit, after React has written the DOM and before the paint (a `Profiler`'s
       * `onRender`): a test reads the screen there to see a state no `act()` boundary shows.
       */
      onCommit?: () => void;
    } = {},
  ) {
    const control: { plan: DayPlan; setPlan: (plan: DayPlan) => void; actions: Spies } = {
      plan: fixture,
      setPlan: () => {},
      actions: undefined as unknown as Spies,
    };
    function Harness() {
      const [plan, setPlan] = useState(fixture);
      control.plan = plan;
      control.setPlan = setPlan;
      const [actions] = useState(() => {
        const fake = createFake(fixture, setPlan, options.seed);
        if (options.failNext) fake.failNext();
        const wrapped = { ...fake.actions, ...options.wrap?.(fake.actions) };
        // Every member the fake has, so a member added to `DayActions` is a spy with no edit here.
        control.actions = Object.fromEntries(
          Object.entries(wrapped).map(([name, action]) => [name, vi.fn(action)]),
        ) as Spies;
        // The screen gets what step 13's routes have: no Program order, and Change only when asked.
        const { logRow, untickRow, retickRow, amendRow } = control.actions;
        return options.change
          ? { logRow, untickRow, retickRow, amendRow }
          : { logRow, untickRow, retickRow };
      });
      return <DayScreen plan={plan} actions={actions} copiesReps={options.copiesReps} />;
    }
    const onRender: ProfilerOnRenderCallback | undefined = options.onCommit
      ? () => options.onCommit?.()
      : undefined;
    render(
      onRender ? (
        <Profiler id="day" onRender={onRender}>
          <Harness />
        </Profiler>
      ) : (
        <Harness />
      ),
    );
    return control;
  }

  /** A plan rendered once, with the fake's actions: for what the screen shows, not what it does. */
  function show(plan: DayPlan) {
    return render(<DayScreen plan={plan} actions={createFake(plan).actions} />);
  }
}

/** A workout's section, by its heading. */
export const workout = (name: string) => screen.getByRole('region', { name });

/**
 * A workout's heading row: the name column (with "Moved here from", chunk 3a L1-3), the count (or
 * "Done ✓"), "N not saved" and Collapse. Marked by the card, not found by the `h3`'s parent, which
 * is the name column.
 */
export const headingRow = (name: string) =>
  workout(name).querySelector('h3')!.closest<HTMLElement>('[data-workout-header]')!;

/** The item card (an `<li>`) named `itemName` within a workout. */
export function card(workoutName: string, itemName: string) {
  // An item in a superset carries its label first in the heading: "A1 Push press".
  const heading = within(workout(workoutName)).getByRole('heading', {
    level: 4,
    name: (name) =>
      name === itemName || (/^[A-Z]+\d+ /.test(name) && name.endsWith(` ${itemName}`)),
  });
  return heading.closest('li')!;
}
export const LOG_PREFIX = DAY_COPY.logLabel('');
export const isTick = (name: string) => name.startsWith(LOG_PREFIX);
export const tick = (el: HTMLElement) => within(el).getByRole('button', { name: isTick });
/** Change's "Not saved yet. Was …" line, matched on its own text (the ✓'s sr-only hint is a child). */
export const notSavedLine = (content: string) => content.startsWith(DAY_COPY.change.notSavedLead);
export const field = (el: HTMLElement) => within(el).getByRole<HTMLInputElement>('textbox');
export const status = () => screen.getByRole('status').textContent;

/**
 * The stamps the harness's taps carry (`event.timeStamp`). A ✓ ignores a tap within
 * `TICK_DOUBLE_TAP_MS` of the one before it (PERF-3 PR 3), so taps at stated times keep "a second
 * tap" and "a double tap" exact whatever the machine's load, as the builder's `tapClock` does. Each
 * `press` is a full second after the last unless a test states its own stamp (`taps.after`). jsdom
 * stamps a real event with `Date.now()`, so the clock never runs behind one.
 */
let tapStamp = 0;
export const taps = {
  /** A full second after the last tap: never a double tap. */
  next: () => (tapStamp = Math.max(tapStamp, Date.now()) + 1000),
  /** `ms` after the last tap. */
  after: (ms: number) => (tapStamp += ms),
};

/**
 * A tap in a browser's order: pointer-down (while the field still has focus), focus, click. The
 * click carries `at` as its `timeStamp` (`taps`).
 */
export async function press(button: HTMLElement, at: number = taps.next()) {
  await act(async () => {
    fireEvent.pointerDown(button);
    button.focus();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(click, 'timeStamp', { value: at });
    fireEvent(button, click);
  });
}

/** A write that stays in flight until the test resolves it. */
export function held() {
  let resolve!: () => void;
  const gate = new Promise<void>((r) => (resolve = r));
  return {
    resolve: () => act(async () => resolve()),
    after: <T,>(write: () => Promise<T>) => gate.then(write),
  };
}

export const lb = (value: number) => ({ slot: QUANTITY_SLOT.primary, unit: 'lb' as const, value });

/** The texts an element's `aria-describedby` points at, in order: what a screen reader adds. */
export function describedTexts(el: Element): string[] {
  return (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? `(missing #${id})`);
}

/**
 * Opens every part folded on arrival (FAM-1 12c-iii: a workout finished when the page mounts shows as
 * one line), then moves focus off "Collapse", so a test acts on the workout as it did before the
 * fold. Only for tests that act on a finished workout; the fold itself is `collapse.test.tsx`'s.
 */
export function openFolded() {
  for (const line of screen.queryAllByRole('button', { expanded: false })) {
    if (!line.getAttribute('aria-controls')) continue;
    act(() => {
      fireEvent.click(line);
    });
  }
  act(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
}
