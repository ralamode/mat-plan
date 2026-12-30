import { addDays, MOVE_AHEAD_DAYS, MOVE_WORKOUT_REFUSALS } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import {
  alreadyMovedText,
  backElsewhereText,
  backOnText,
  MOVE_BACK_REFUSAL_COPY,
  MOVE_REFUSAL_COPY,
  moveBackFailedText,
  keptDaySaid,
  moveDaySaid,
  onlyThisText,
  movedLineText,
  movedText,
  moveLeadText,
  moveToLabel,
  moveToName,
  onDaySaid,
  staysOnText,
} from './move-copy';

// A Saturday, so the window's two Saturdays are today and a week on.
const TODAY = '2026-11-14';
const TOMORROW = addDays(TODAY, 1);
const YESTERDAY = addDays(TODAY, -1);
const who = { name: 'Athlete One', workout: 'Heavy B' };

describe('the days in a move’s lines', () => {
  it('"on" only before a date: never "on today"', () => {
    expect(onDaySaid(moveDaySaid(TODAY, TODAY))).toBe('today');
    expect(onDaySaid(moveDaySaid(TOMORROW, TODAY))).toBe('tomorrow');
    expect(onDaySaid(moveDaySaid('2026-11-17', TODAY))).toBe('on Tue, Nov 17');
  });

  it('every line said with today and tomorrow reads without "on today" or "on tomorrow"', () => {
    const [to, from] = ['today', 'tomorrow'] as const;
    const lines = [
      backOnText({ ...who, from, to, past: false }),
      backElsewhereText({ ...who, to, past: false }, false),
      backElsewhereText({ ...who, to, past: false }, true),
      movedLineText({ ...who, from, to }),
      moveLeadText(who.name, who.workout, to, from),
      staysOnText(['Family'], TODAY, TODAY),
      movedText(
        { workout: who.workout, fromDay: TODAY, toDay: TODAY, firstDueDay: TODAY, today: TODAY },
        true,
      ),
      movedText(
        { workout: who.workout, fromDay: TOMORROW, toDay: TODAY, firstDueDay: TODAY, today: TODAY },
        false,
      ),
      ...MOVE_WORKOUT_REFUSALS.map(
        (r) => MOVE_REFUSAL_COPY[r]({ ...who, to, kept: `set for ${from}`, home: false }).line,
      ),
      ...Object.values(MOVE_BACK_REFUSAL_COPY).map((line) =>
        line({ ...who, to, past: false, kept: `set for ${from}` }),
      ),
    ];
    for (const line of lines) expect(line).not.toMatch(/\bon (today|tomorrow)\b/);
  });

  // Contract pins: the words the row asked for, written out once.
  it('a Move back home that is not due there any more', () => {
    expect(
      MOVE_BACK_REFUSAL_COPY.not_scheduled({
        ...who,
        to: 'today',
        past: false,
        kept: 'set for tomorrow',
      }),
    ).toBe(
      'Heavy B isn’t due today any more, so Athlete One’s Heavy B stays set for tomorrow. Use Move a day to pick another day.',
    );
  });

  it('Move back’s success, and an ok that had nothing to do', () => {
    expect(backOnText({ ...who, from: 'tomorrow', to: 'today', past: false })).toBe(
      'Athlete One’s Heavy B is back today, not tomorrow.',
    );
    // Never who moved it: this phone's own move, landing after Cancel, answers the same way.
    expect(backElsewhereText({ ...who, to: 'Tue, Nov 17', past: false }, false)).toBe(
      'Athlete One’s Heavy B is already back on Tue, Nov 17. Nothing changed.',
    );
    // After a move home the button said "Move to …": no "back", as the retry line.
    expect(backElsewhereText({ ...who, to: 'tomorrow', past: false }, true)).toBe(
      'Athlete One’s Heavy B is already set for tomorrow. Nothing changed.',
    );
  });
});

// A missed workout moved on, then moved back, goes to a day before today; "is back yesterday" and
// "set for yesterday" would not read.
describe('a move’s lines when a day is yesterday', () => {
  const to = 'yesterday' as const;
  const past = true;

  it('Move back’s success, an ok that had nothing to do, and a refusal', () => {
    expect(backOnText({ ...who, from: 'today', to, past })).toBe(
      'Athlete One’s Heavy B was moved back to yesterday.',
    );
    expect(backElsewhereText({ ...who, to, past }, false)).toBe(
      'Athlete One’s Heavy B was already moved back to yesterday. Nothing changed.',
    );
    expect(backElsewhereText({ ...who, to, past }, true)).toBe(
      'Athlete One’s Heavy B was already moved to yesterday. Nothing changed.',
    );
    expect(MOVE_BACK_REFUSAL_COPY.not_scheduled({ ...who, to, past, kept: 'set for today' })).toBe(
      'Heavy B is no longer planned for yesterday, so Athlete One’s Heavy B stays set for today. Use Move a day to pick another day.',
    );
  });

  it('the sheet’s lines, opened from yesterday’s card', () => {
    const moved = { workout: who.workout, firstDueDay: YESTERDAY, today: TODAY };
    expect(movedText({ ...moved, fromDay: TODAY, toDay: YESTERDAY }, false)).toBe(
      'Heavy B was moved back to yesterday.',
    );
    expect(movedText({ ...moved, fromDay: YESTERDAY, toDay: YESTERDAY }, false)).toBe(
      'Heavy B was already set for yesterday. Nothing changed.',
    );
    expect(staysOnText(['Stretching'], YESTERDAY, TODAY)).toBe('Stretching stays on yesterday.');
    expect(
      MOVE_REFUSAL_COPY.started({
        ...who,
        to: 'today',
        kept: keptDaySaid(YESTERDAY, TODAY),
        home: false,
      }).line,
    ).toBe('Heavy B has been started, so it stays on yesterday. Nothing was moved.');
    expect(onlyThisText(YESTERDAY, TODAY, who.name, who.workout)).toBe(
      'Only yesterday’s Heavy B moves. Athlete One’s other Fridays stay as they are.',
    );
  });
});

// The day page's rule (`DAY_COPY.moveLine`): every day before today has the past words, not only
// yesterday. The days are compared as ISO days; a said date cannot tell past from coming.
describe('a move’s lines when a day is two or more days back', () => {
  const TWO_BACK = addDays(TODAY, -2);
  const to = moveDaySaid(TWO_BACK, TODAY);
  const past = TWO_BACK < TODAY;

  it('says them as the day page does: "was moved back to", never "is back on … , not today"', () => {
    expect(to).toBe('Thu, Nov 12');
    expect(backOnText({ ...who, from: 'today', to, past })).toBe(
      'Athlete One’s Heavy B was moved back to Thu, Nov 12.',
    );
    expect(backElsewhereText({ ...who, to, past }, false)).toBe(
      'Athlete One’s Heavy B was already moved back to Thu, Nov 12. Nothing changed.',
    );
    expect(backElsewhereText({ ...who, to, past }, true)).toBe(
      'Athlete One’s Heavy B was already moved to Thu, Nov 12. Nothing changed.',
    );
    const refused = { ...who, to, past, kept: 'set for today' };
    expect(MOVE_BACK_REFUSAL_COPY.not_scheduled(refused)).toBe(
      'Heavy B is no longer planned for Thu, Nov 12, so Athlete One’s Heavy B stays set for today. Use Move a day to pick another day.',
    );
    expect(
      movedText(
        {
          workout: who.workout,
          fromDay: TODAY,
          toDay: TWO_BACK,
          firstDueDay: TWO_BACK,
          today: TODAY,
        },
        false,
      ),
    ).toBe('Heavy B was moved back to Thu, Nov 12.');
  });

  it('a coming date keeps "is back on"', () => {
    const ahead = { ...who, to: moveDaySaid('2026-11-17', TODAY), past: false };
    expect(backOnText({ ...ahead, from: 'today' })).toBe(
      'Athlete One’s Heavy B is back on Tue, Nov 17, not today.',
    );
    expect(MOVE_BACK_REFUSAL_COPY.already_on_day({ ...ahead, kept: 'set for today' })).toBe(
      'Tue, Nov 17 already has another Heavy B, so Athlete One’s Heavy B stays set for today.',
    );
  });

  it('a day that already has the workout: "another", so it never reads as the move having worked', () => {
    const refused = { ...who, to: 'today', past: false, kept: 'set for tomorrow' } as const;
    expect(MOVE_BACK_REFUSAL_COPY.already_on_day(refused)).toBe(
      'Today already has another Heavy B, so Athlete One’s Heavy B stays set for tomorrow.',
    );
  });
});

// A program can put two workouts on one day; only the picked one moves, so the line names it.
describe('the sheet names the workout that moves', () => {
  it('"today’s Heavy B", but "Heavy B on Tue, Nov 17": no possessive on a date', () => {
    expect(onlyThisText(TODAY, TODAY, who.name, 'Heavy B')).toBe(
      'Only today’s Heavy B moves. Athlete One’s other Saturdays stay as they are.',
    );
    expect(onlyThisText(TOMORROW, TODAY, who.name, 'Heavy B')).toBe(
      'Only tomorrow’s Heavy B moves. Athlete One’s other Sundays stay as they are.',
    );
    expect(onlyThisText('2026-11-17', TODAY, who.name, 'Heavy B')).toBe(
      'Only Heavy B on Tue, Nov 17 moves. Athlete One’s other Tuesdays stay as they are.',
    );
    expect(alreadyMovedText('Heavy B', TODAY, '2026-11-17', TODAY)).toBe(
      'This is Heavy B from today, already moved to Tue, Nov 17.',
    );
  });
});

describe('Move back’s retry alert', () => {
  it('names whose and where; after a move home, "to", not "back to"', () => {
    expect(moveBackFailedText({ ...who, to: 'today' }, false)).toBe(
      'Couldn’t move Athlete One’s Heavy B back to today. Check the connection and try again.',
    );
    expect(moveBackFailedText({ ...who, to: 'tomorrow' }, true)).toBe(
      'Couldn’t move Athlete One’s Heavy B to tomorrow. Check the connection and try again.',
    );
  });

  it('held behind a dialog: where the button is, in one sentence', () => {
    expect(moveBackFailedText({ ...who, to: 'today' }, false, 'Move back')).toBe(
      'Couldn’t move Athlete One’s Heavy B back to today. Try again with Move back, at the bottom of the screen.',
    );
  });
});

describe('the "Move to" button after a move home', () => {
  it('says the line’s own word, else the weekday', () => {
    expect(moveToLabel(TODAY, TODAY)).toBe('Move to today');
    expect(moveToLabel(TOMORROW, TODAY)).toBe('Move to tomorrow');
    expect(moveToLabel(YESTERDAY, TODAY)).toBe('Move to yesterday');
    expect(moveToLabel('2026-11-17', TODAY)).toBe('Move to Tue');
  });

  it('a guard past the move window: today’s weekday a week on takes the date', () => {
    expect(addDays(TODAY, 7)).toBe('2026-11-21');
    expect(moveToLabel('2026-11-21', TODAY)).toBe('Move to Sat, Nov 21');
  });

  it('its visible label starts its accessible name on every day a move can reach (WCAG 2.5.3)', () => {
    for (let i = -1; i <= MOVE_AHEAD_DAYS; i++) {
      const day = addDays(TODAY, i);
      const label = moveToLabel(day, TODAY);
      expect(moveToName(moveDaySaid(day, TODAY), who).startsWith(label)).toBe(true);
    }
  });
});
