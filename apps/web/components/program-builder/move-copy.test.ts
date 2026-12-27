import { addDays, MOVE_AHEAD_DAYS, MOVE_WORKOUT_REFUSALS } from '@mat-plan/shared';
import { describe, expect, it } from 'vitest';

import {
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
      backOnText({ ...who, from, to }),
      backElsewhereText({ ...who, to }, false),
      backElsewhereText({ ...who, to }, true),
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
        line({ ...who, to, kept: `set for ${from}` }),
      ),
    ];
    for (const line of lines) expect(line).not.toMatch(/\bon (today|tomorrow)\b/);
  });

  // Contract pins: the words the row asked for, written out once.
  it('a Move back home that is not due there any more', () => {
    expect(
      MOVE_BACK_REFUSAL_COPY.not_scheduled({ ...who, to: 'today', kept: 'set for tomorrow' }),
    ).toBe(
      'Heavy B isn’t due today any more, so Athlete One’s Heavy B stays set for tomorrow. Use Move a day to pick another day.',
    );
  });

  it('Move back’s success, and an ok that had nothing to do', () => {
    expect(backOnText({ ...who, from: 'tomorrow', to: 'today' })).toBe(
      'Athlete One’s Heavy B is back today, not tomorrow.',
    );
    expect(backElsewhereText({ ...who, to: 'Tue, Nov 17' }, false)).toBe(
      'Athlete One’s Heavy B is already back on Tue, Nov 17. It was moved back somewhere else.',
    );
    // After a move home the button said "Move to …": no "back", as the retry line.
    expect(backElsewhereText({ ...who, to: 'tomorrow' }, true)).toBe(
      'Athlete One’s Heavy B is already tomorrow. It was moved somewhere else.',
    );
  });
});

// A missed workout moved on, then moved back, goes to a day before today; "is back yesterday" and
// "set for yesterday" would not read.
describe('a move’s lines when a day is yesterday', () => {
  const to = 'yesterday' as const;

  it('Move back’s success, an ok that had nothing to do, and a refusal', () => {
    expect(backOnText({ ...who, from: 'today', to })).toBe(
      'Athlete One’s Heavy B was moved back to yesterday.',
    );
    expect(backElsewhereText({ ...who, to }, false)).toBe(
      'Athlete One’s Heavy B was already moved back to yesterday.',
    );
    expect(backElsewhereText({ ...who, to }, true)).toBe(
      'Athlete One’s Heavy B was already moved to yesterday.',
    );
    expect(MOVE_BACK_REFUSAL_COPY.not_scheduled({ ...who, to, kept: 'set for today' })).toBe(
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
    expect(onlyThisText(YESTERDAY, TODAY, who.name)).toBe(
      'Only yesterday’s workout moves. Athlete One’s other Fridays stay as they are.',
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
