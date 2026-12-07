import { describe, expect, it } from 'vitest';

import { MONDAY_FIRST, type Weekday } from '../day';
import {
  activeMove,
  occurrencesOn,
  regularlyDueOn,
  type ScheduleFacts,
  workoutDueOn,
} from './dueness';
import { fixtureIds } from './fixtures/ids';
import { dayPlanSchema } from './day-shapes';
import { occurrencesSchema, programViewSchema } from './program-shapes';
import {
  applyChangeDays,
  applyMove,
  canMoveBack,
  changeDaysFrom,
  decideChangeDays,
  decideMove,
  moveHorizonRefusal,
  scheduleKeys,
} from './schedule-rules';
import type { MoveWorkout } from './writes';

/**
 * The move and Change days rules from facts, never from flags (chunk 0 plan,
 * `beta1-g1-chunk-0-refresh-pr-8.md` → § Tests and their controls). Every vector starts from one
 * world and changes facts (assignments, weekday rows, move rows, sets, today); a refusal is never
 * stood in for by a boolean. A precedence vector carries its control: the same facts with the
 * earlier condition taken away answer the later word, so a vector whose second condition never held
 * fails.
 *
 * The world, today Wednesday 2026-12-09: program A (W, X, V) and program B (Y, U), the athlete on
 * both since well before. A's week: Mon W V · Tue X · Wed W · Thu X · Fri W V · Sat X · Sun X. The
 * athlete trains A Monday to Saturday (no Sunday row, so X is not due on Sunday) and B every day. B's
 * week: Mon Y · Tue Y · Sat U.
 */

const TODAY = '2026-12-09';
const MON = '2026-12-07';
const TUE = '2026-12-08';
const THU = '2026-12-10';
const FRI = '2026-12-11';
const SAT = '2026-12-12';
const SUN = '2026-12-13';
const NEXT_MON = '2026-12-14';
const LAST_AHEAD = '2026-12-15'; // today + MOVE_AHEAD_DAYS
const PAST_AHEAD = '2026-12-16';
const OLD_MON = '2026-11-30'; // nine days back: past MISSED_MOVE_WINDOW_DAYS
const SINCE = '2026-11-01';

const A = fixtureIds.program('p911');
const B = fixtureIds.program('p912');
const W = fixtureIds.workout('w911');
const X = fixtureIds.workout('w912');
const V = fixtureIds.workout('w913');
const Y = fixtureIds.workout('w914');
const U = fixtureIds.workout('w915');
const PROFILE = fixtureIds.athlete('a1');
const programOf = (w: string) => (w === Y || w === U ? B : A);

type Week = Record<Weekday, string[]>;
const weekOf = (days: Partial<Week>): Week => ({
  0: [],
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
  6: [],
  ...days,
});
const rows = (assignmentId: string, days: readonly Weekday[], from = SINCE) =>
  days.map((weekday) => ({ assignmentId, weekday, from, lastDay: null }));

type Draft = {
  -readonly [K in keyof ScheduleFacts]: ScheduleFacts[K] extends ReadonlyArray<infer T>
    ? T[]
    : ScheduleFacts[K];
};

function world(change: (facts: Draft) => void = () => {}): ScheduleFacts {
  const facts: Draft = {
    archived: false,
    programs: [
      {
        programPublicId: A,
        name: 'Program A',
        live: true,
        order: 0,
        workouts: [
          { workoutPublicId: W, name: 'W' },
          { workoutPublicId: X, name: 'X' },
          { workoutPublicId: V, name: 'V' },
        ],
        week: weekOf({ 0: [X], 1: [W, V], 2: [X], 3: [W], 4: [X], 5: [W, V], 6: [X] }),
      },
      {
        programPublicId: B,
        name: 'Program B',
        live: true,
        order: 1,
        workouts: [
          { workoutPublicId: Y, name: 'Y' },
          { workoutPublicId: U, name: 'U' },
        ],
        week: weekOf({ 1: [Y], 2: [Y], 6: [U] }),
      },
    ],
    assignments: [
      { assignmentId: 'a', programPublicId: A, from: SINCE, lastDay: null },
      { assignmentId: 'b', programPublicId: B, from: SINCE, lastDay: null },
    ],
    weekdays: [...rows('a', [1, 2, 3, 4, 5, 6]), ...rows('b', [0, 1, 2, 3, 4, 5, 6])],
    moves: [],
    sets: [],
  };
  change(facts);
  return facts;
}

/** Program A's week with one weekday replaced: a `saveWeek`. */
function editWeek(facts: ScheduleFacts, weekday: Weekday, ids: string[]): ScheduleFacts {
  return {
    ...facts,
    programs: facts.programs.map((p) =>
      p.programPublicId === A ? { ...p, week: { ...p.week, [weekday]: ids } } : p,
    ),
  };
}

const logged = (facts: ScheduleFacts, w: string, day: string): ScheduleFacts => ({
  ...facts,
  sets: [...facts.sets, { programPublicId: programOf(w), workoutPublicId: w, day }],
});

let minted = 0;
const newId = () => `00000000-0000-7000-8000-${String(++minted).padStart(12, '0')}`;

/** One move request through the rule, and the facts after its write (unchanged when none). */
function send(
  facts: ScheduleFacts,
  w: string,
  firstDueDay: string,
  toDay: string,
  options: { clientId?: string; reason?: MoveWorkout['reason']; today?: string } = {},
) {
  const input: MoveWorkout = {
    clientId: options.clientId ?? newId(),
    profilePublicId: PROFILE,
    workoutPublicId: w,
    firstDueDay,
    toDay,
    ...(options.reason ? { reason: options.reason } : {}),
  };
  const decision = decideMove(facts, programOf(w), input, options.today ?? TODAY);
  const after = decision.write ? applyMove(facts, decision.write) : facts;
  return { ...decision, clientId: input.clientId, facts: after };
}

/** A sequence of moves that must each succeed, threaded through one set of facts. */
function moved(facts: ScheduleFacts, ...steps: Array<[string, string, string]>): ScheduleFacts {
  return steps.reduce((f, [w, firstDueDay, toDay]) => {
    const r = send(f, w, firstDueDay, toDay);
    expect(r.result, `${w} ${firstDueDay} → ${toDay}`).toEqual({
      ok: true,
      fromDay: expect.any(String),
      toDay,
    });
    return r.facts;
  }, facts);
}

const ok = (fromDay: string, toDay: string) => ({ ok: true, fromDay, toDay });
const no = (reason: string) => ({ ok: false, reason });
const activeOf = (facts: ScheduleFacts, w: string, firstDueDay: string) =>
  facts.moves.find(
    (m) =>
      m.workoutPublicId === w &&
      m.firstDueDay === firstDueDay &&
      !m.supersededByChangeId &&
      !m.clearedByClientId,
  );

describe('decideMove: a first move, and what it writes', () => {
  it('inserts one active row from the first due day, and the occurrence is due on its new day only', () => {
    const r = send(world(), W, FRI, SAT, { reason: 'travel' });
    expect(r.result).toEqual(ok(FRI, SAT));
    expect(r.write).toEqual({
      kind: 'move',
      supersedes: null,
      insert: {
        assignmentId: 'a',
        workoutPublicId: W,
        firstDueDay: FRI,
        fromDay: FRI,
        toDay: SAT,
        reason: 'travel',
        clientId: r.clientId,
      },
    });
    expect(workoutDueOn(r.facts, W, SAT)).toBe(true);
    expect(workoutDueOn(r.facts, W, FRI)).toBe(false);
  });

  it('a move to the day the occurrence is on writes nothing and succeeds, even with a set logged (step 7)', () => {
    const r = send(logged(world(), W, TODAY), W, TODAY, TODAY);
    expect(r.result).toEqual(ok(TODAY, TODAY));
    expect(r.write).toBeUndefined();
  });

  it('RG02: moved twice, one row is active and one superseded, and the cap counts one', () => {
    const f = moved(world(), [W, FRI, SAT], [W, FRI, SUN]);
    expect(f.moves).toHaveLength(2);
    expect(f.moves.filter((m) => !m.supersededByChangeId)).toHaveLength(1);
    expect(f.moves[0]!.supersededByChangeId).toBe(f.moves[1]!.clientId);
    // One more onto Sunday fits (two with W's), a third does not.
    const full = moved(f, [V, FRI, SUN]);
    expect(send(full, Y, TUE, SUN).result).toEqual(no('limit_reached'));
  });
});

describe('decideMove: the order (PROGRAM_REFUSALS’ docblock, steps 4 to 8)', () => {
  it('step 5: a firstDueDay or toDay past the horizon is `invalid`; the last day inside it is not', () => {
    expect(send(world(), W, FRI, PAST_AHEAD).result).toEqual(no('invalid'));
    expect(send(world(), X, PAST_AHEAD, PAST_AHEAD).result).toEqual(no('invalid'));
    // The firstDueDay arm alone: the 16th is a Wednesday, so W is due there, and the toDay is inside.
    expect(send(world(), W, PAST_AHEAD, LAST_AHEAD).result).toEqual(no('invalid'));
    expect(send(world(), W, FRI, LAST_AHEAD).result).toEqual(ok(FRI, LAST_AHEAD));
    expect(
      moveHorizonRefusal({ workoutPublicId: W, firstDueDay: FRI, toDay: LAST_AHEAD }, TODAY),
    ).toBeUndefined();
  });

  it('step 5 follows the replay: a retry whose today is a day earlier answers its receipt, a new move `invalid`', () => {
    const first = send(world(), W, FRI, LAST_AHEAD);
    expect(first.result).toEqual(ok(FRI, LAST_AHEAD));
    const retry = send(first.facts, W, FRI, LAST_AHEAD, { clientId: first.clientId, today: TUE });
    expect(retry.result).toEqual(ok(FRI, LAST_AHEAD));
    expect(retry.write).toBeUndefined();
    // Control: the same request with a new id is judged, from the earlier today.
    expect(send(first.facts, W, FRI, LAST_AHEAD, { today: TUE }).result).toEqual(no('invalid'));
    // A move to the day it is on stored nothing, so its retry across the day change is new.
    const noop = send(world(), X, LAST_AHEAD, LAST_AHEAD);
    expect(noop.result).toEqual(ok(LAST_AHEAD, LAST_AHEAD));
    expect(
      send(world(), X, LAST_AHEAD, LAST_AHEAD, { clientId: noop.clientId, today: TUE }).result,
    ).toEqual(no('invalid'));
  });

  it('`invalid` (the horizon) comes before `started`', () => {
    const f = logged(world(), W, TODAY);
    expect(send(f, W, TODAY, PAST_AHEAD).result).toEqual(no('invalid'));
    expect(send(f, W, TODAY, THU).result).toEqual(no('started'));
  });

  it('step 6: a firstDueDay W is not due on, with no move row, is `not_found`, never the no-op', () => {
    expect(send(world(), W, THU, THU).result).toEqual(no('not_found'));
    expect(send(world(), W, THU, SAT).result).toEqual(no('not_found'));
    // Control: a day W is due on.
    expect(send(world(), W, FRI, FRI).result).toEqual(ok(FRI, FRI));
  });

  it('step 6: with an active move row the occurrence exists whatever the week now says', () => {
    const f = editWeek(moved(world(), [W, FRI, SAT]), 5, [V]);
    expect(send(f, W, FRI, SUN).result).toEqual(ok(SAT, SUN));
    // RG45: home is gone, so a move home is `not_scheduled`, never `not_found`.
    const home = send(f, W, FRI, FRI);
    expect(home.result).toEqual(no('not_scheduled'));
    expect(home.write).toBeUndefined();
  });

  it('after the athlete is archived or the workout hidden, a retry answers its receipt and a new move `not_found`', () => {
    const first = send(world(), W, FRI, SAT);
    const archived = { ...first.facts, archived: true };
    const hidden = {
      ...first.facts,
      programs: first.facts.programs.map((p) =>
        p.programPublicId === A
          ? { ...p, workouts: p.workouts.filter((w) => w.workoutPublicId !== W) }
          : p,
      ),
    };
    for (const facts of [archived, hidden]) {
      expect(send(facts, W, FRI, SAT, { clientId: first.clientId }).result).toEqual(ok(FRI, SAT));
      // A new move, even with the active row in place.
      expect(send(facts, W, FRI, SUN).result).toEqual(no('not_found'));
      expect(send(facts, W, FRI, FRI).result).toEqual(no('not_found'));
    }
  });
});

describe('RG47: refusal precedence, each pair with its control', () => {
  // An occurrence first due nine days back, moved (while it could be) to a later past day.
  const stale = world((f) => {
    f.moves.push({
      assignmentId: 'a',
      workoutPublicId: W,
      firstDueDay: OLD_MON,
      fromDay: OLD_MON,
      toDay: '2026-12-02',
      clientId: newId(),
    });
  });

  it('`started` before `out_of_window`', () => {
    expect(send(logged(stale, W, '2026-12-02'), W, OLD_MON, THU).result).toEqual(no('started'));
    expect(send(stale, W, OLD_MON, THU).result).toEqual(no('out_of_window'));
  });

  it('`out_of_window` before `past_day`', () => {
    expect(send(stale, W, OLD_MON, TUE).result).toEqual(no('out_of_window'));
    // Control: an occurrence inside the window, to the same past day.
    expect(send(world(), W, MON, TUE).result).toEqual(no('past_day'));
  });

  it('`started` before `limit_reached`', () => {
    const full = moved(world(), [V, MON, THU], [Y, TUE, THU]);
    expect(send(logged(full, W, TODAY), W, TODAY, THU).result).toEqual(no('started'));
    expect(send(full, W, TODAY, THU).result).toEqual(no('limit_reached'));
  });

  it('`already_on_day` before `limit_reached`', () => {
    const full = moved(world(), [V, MON, THU], [Y, TUE, THU]);
    expect(send(full, X, TUE, THU).result).toEqual(no('already_on_day'));
    // Control: the week no longer has X on Thursday.
    expect(send(editWeek(full, 4, []), X, TUE, THU).result).toEqual(no('limit_reached'));
  });

  it('for a move home, `not_scheduled` before `already_on_day`', () => {
    // W's Friday moves to Saturday, the week takes W off Friday, and today's W moves to Friday.
    const f = moved(editWeek(moved(world(), [W, FRI, SAT]), 5, [V]), [W, TODAY, FRI]);
    expect(send(f, W, FRI, FRI).result).toEqual(no('not_scheduled'));
    // Control: the week has W on Friday again; home is regularly due, and today's W is there.
    expect(send(editWeek(f, 5, [W, V]), W, FRI, FRI).result).toEqual(no('already_on_day'));
  });
});

describe('the replay (step 4), as sequences on one set of facts', () => {
  it('RG22: a move and a superseded move answer their receipt; the active row is unchanged', () => {
    const first = send(world(), W, FRI, SAT);
    const again = send(first.facts, W, FRI, SAT, { clientId: first.clientId });
    expect(again.result).toEqual(ok(FRI, SAT));
    expect(again.write).toBeUndefined();
    const later = moved(first.facts, [W, FRI, SUN]);
    const replay = send(later, W, FRI, SAT, { clientId: first.clientId });
    expect(replay.result).toEqual(ok(FRI, SAT));
    expect(replay.write).toBeUndefined();
    expect(activeOf(later, W, FRI)!.toDay).toBe(SUN);
    // Control: the same request with a new id is judged: from Sunday back to Saturday.
    const fresh = send(later, W, FRI, SAT);
    expect(fresh.result).toEqual(ok(SUN, SAT));
    expect(fresh.write?.kind).toBe('move');
  });

  it('RG23 and P24: moved twice then home; the move home’s replay rebuilds fromDay from the chain’s last row', () => {
    const one = send(world(), W, FRI, SAT, { reason: 'rest' });
    const two = send(one.facts, W, FRI, SUN, { reason: 'travel' });
    const home = send(two.facts, W, FRI, FRI);
    expect(home.result).toEqual(ok(SUN, FRI));
    expect(home.write).toEqual({
      kind: 'home',
      clientId: home.clientId,
      clears: [one.clientId, two.clientId],
    });
    expect(home.facts.moves.every((m) => m.clearedByClientId === home.clientId)).toBe(true);
    // A move home leaves no reason on any cleared row.
    expect(home.facts.moves.some((m) => 'reason' in m)).toBe(false);
    expect(workoutDueOn(home.facts, W, FRI)).toBe(true);
    expect(send(home.facts, W, FRI, FRI, { clientId: home.clientId }).result).toEqual(ok(SUN, FRI));
    for (const earlier of [two, one]) {
      const replay = send(home.facts, W, FRI, SAT, { clientId: earlier.clientId });
      expect(replay.result).toEqual(no('moved_home'));
      expect(replay.write).toBeUndefined();
    }
  });

  it('RG40: a lost move retried after another device moved it home answers `moved_home`', () => {
    const lost = send(world(), W, FRI, SAT);
    const home = send(lost.facts, W, FRI, FRI);
    const retry = send(home.facts, W, FRI, SAT, { clientId: lost.clientId });
    expect(retry.result).toEqual(no('moved_home'));
    expect(retry.write).toBeUndefined();
    expect(workoutDueOn(home.facts, W, FRI)).toBe(true);
  });

  it('RG43: a move home H, a new move Z, H retried; a second move home H2 marks only Z', () => {
    const h = send(moved(world(), [W, FRI, SAT]), W, FRI, FRI);
    const z = send(h.facts, W, FRI, SUN);
    const retry = send(z.facts, W, FRI, FRI, { clientId: h.clientId });
    expect(retry.result).toEqual(ok(SAT, FRI));
    expect(retry.write).toBeUndefined();
    expect(activeOf(z.facts, W, FRI)?.clientId).toBe(z.clientId);
    // A week edit since does not change H's answer: it is read by its id, never by what is due.
    expect(send(editWeek(z.facts, 5, [V]), W, FRI, FRI, { clientId: h.clientId }).result).toEqual(
      ok(SAT, FRI),
    );
    const h2 = send(z.facts, W, FRI, FRI);
    expect(h2.write).toEqual({ kind: 'home', clientId: h2.clientId, clears: [z.clientId] });
    expect(h2.facts.moves.filter((m) => m.clearedByClientId === h.clientId)).toHaveLength(1);
    expect(send(h2.facts, W, FRI, FRI, { clientId: h.clientId }).result).toEqual(ok(SAT, FRI));
  });

  it('RG46 (a): a no-op move retried after a newer move is a new request, and its own stamp is then recognised', () => {
    const there = moved(world(), [X, THU, SUN]);
    const noop = send(there, X, THU, SUN);
    expect(noop.write).toBeUndefined();
    const newer = send(there, X, THU, NEXT_MON);
    const retry = send(newer.facts, X, THU, SUN, { clientId: noop.clientId });
    expect(retry.result).toEqual(ok(NEXT_MON, SUN));
    expect(retry.write).toMatchObject({ kind: 'move', supersedes: newer.clientId });
    expect(send(retry.facts, X, THU, SUN, { clientId: noop.clientId }).result).toEqual(
      ok(NEXT_MON, SUN),
    );
  });

  it('RG46 (c): a move home that found W home, retried after a new move, clears it', () => {
    const noop = send(world(), W, FRI, FRI);
    expect(noop.write).toBeUndefined();
    const newer = send(world(), W, FRI, SAT);
    const retry = send(newer.facts, W, FRI, FRI, { clientId: noop.clientId });
    expect(retry.write).toEqual({
      kind: 'home',
      clientId: noop.clientId,
      clears: [newer.clientId],
    });
    expect(send(retry.facts, W, FRI, FRI, { clientId: noop.clientId }).result).toEqual(
      ok(SAT, FRI),
    );
  });
});

describe('P2’s words, by the register', () => {
  it('RG03: Move back from T2 to T1 supersedes; with T1 since full it is `limit_reached` and nothing moves', () => {
    const f = moved(world(), [W, FRI, SAT]);
    const t2 = send(f, W, FRI, SUN, { reason: 'travel' });
    const back = send(t2.facts, W, FRI, SAT);
    expect(back.result).toEqual(ok(SUN, SAT));
    const chain = back.facts.moves.filter((m) => m.workoutPublicId === W);
    expect(chain.map((m) => [m.fromDay, m.toDay, !!m.supersededByChangeId])).toEqual([
      [FRI, SAT, true],
      [SAT, SUN, true],
      [SUN, SAT, false],
    ]);
    expect(chain[1]!.reason).toBe('travel');
    expect(chain[2]).not.toHaveProperty('reason');
    const full = moved(t2.facts, [V, FRI, SAT], [Y, TUE, SAT]);
    const refused = send(full, W, FRI, SAT);
    expect(refused.result).toEqual(no('limit_reached'));
    expect(refused.write).toBeUndefined();
  });

  it('the cap counts active rows across programs; a superseded or cleared row is not counted', () => {
    const full = moved(world(), [V, FRI, SUN], [Y, TUE, SUN]);
    expect(send(full, W, FRI, SUN).result).toEqual(no('limit_reached'));
    expect(send(moved(full, [V, FRI, SAT]), W, FRI, SUN).result).toEqual(ok(FRI, SUN));
    expect(send(moved(full, [V, FRI, FRI]), W, FRI, SUN).result).toEqual(ok(FRI, SUN));
  });

  it('an active row onto a day whose workout is then hidden still counts', () => {
    const onto = moved(world(), [V, FRI, SUN]);
    const hidden = {
      ...onto,
      programs: onto.programs.map((p) =>
        p.programPublicId === A
          ? { ...p, workouts: p.workouts.filter((w) => w.workoutPublicId !== V) }
          : p,
      ),
    };
    const full = moved(hidden, [Y, TUE, SUN]);
    expect(send(full, W, FRI, SUN).result).toEqual(no('limit_reached'));
  });

  it('RG19: a logged destination stands after the week and the weekdays drop it', () => {
    let f = logged(moved(world(), [V, MON, TODAY]), V, TODAY);
    f = editWeek(f, 1, [W]);
    const change = decideChangeDays(f, A, { weekdays: [1, 2, 4, 5, 6] }, TODAY);
    expect(change.result).toEqual({ ok: true, added: [], dropped: [3], from: THU });
    f = applyChangeDays(f, change.write!);
    expect(workoutDueOn(f, V, TODAY)).toBe(true);
    // Due there through the move alone: the week never had V on Wednesday.
    expect(regularlyDueOn(f, V, TODAY)).toBe(false);
    expect(send(f, V, MON, THU).result).toEqual(no('started'));
  });

  it('RG38: a set on the destination, live or un-ticked, answers `started` to Move back and to a move', () => {
    // The facts hold an un-ticked set as they hold a live one, so one vector stands for both.
    const f = logged(moved(world(), [V, FRI, TODAY]), V, TODAY);
    for (const toDay of [FRI, SAT]) {
      const r = send(f, V, FRI, toDay);
      expect(r.result).toEqual(no('started'));
      expect(r.write).toBeUndefined();
    }
  });

  it('RG44: a missed workout moved to today goes home, past the window it is `out_of_window`, elsewhere `past_day`', () => {
    const f = world((d) => {
      // Two other workouts already moved onto Monday.
      d.moves.push(
        {
          assignmentId: 'a',
          workoutPublicId: X,
          firstDueDay: TUE,
          fromDay: TUE,
          toDay: MON,
          clientId: newId(),
        },
        {
          assignmentId: 'b',
          workoutPublicId: U,
          firstDueDay: '2026-12-05',
          fromDay: '2026-12-05',
          toDay: MON,
          clientId: newId(),
        },
      );
    });
    const away = moved(f, [V, MON, TODAY]);
    const home = send(away, V, MON, MON);
    expect(home.result).toEqual(ok(TODAY, MON));
    expect(workoutDueOn(home.facts, V, MON)).toBe(true);
    expect(home.facts.moves.filter((m) => m.toDay === MON && !m.clearedByClientId)).toHaveLength(2);
    expect(send(away, V, MON, TUE).result).toEqual(no('past_day'));
    const stale = world((d) => {
      d.moves.push({
        assignmentId: 'a',
        workoutPublicId: V,
        firstDueDay: OLD_MON,
        fromDay: OLD_MON,
        toDay: TUE,
        clientId: newId(),
      });
    });
    expect(send(stale, V, OLD_MON, OLD_MON).result).toEqual(no('out_of_window'));
  });

  it('RG45: Move back to a home the week or the weekdays no longer hold is `not_scheduled`', () => {
    const ahead = editWeek(moved(world(), [W, FRI, SAT]), 5, [V]);
    expect(send(ahead, W, FRI, FRI).result).toEqual(no('not_scheduled'));
    expect(activeOf(ahead, W, FRI)!.toDay).toBe(SAT);
    // The athlete's weekdays, not the week: Friday dropped from today.
    const ahead2 = moved(world(), [W, FRI, SAT]);
    const dropFri = decideChangeDays(ahead2, A, { weekdays: [1, 2, 3, 4, 6] }, TODAY);
    expect(send(applyChangeDays(ahead2, dropFri.write!), W, FRI, FRI).result).toEqual(
      no('not_scheduled'),
    );
    const missed = editWeek(moved(world(), [V, MON, TODAY]), 1, [W]);
    expect(send(missed, V, MON, MON).result).toEqual(no('not_scheduled'));
  });

  it('the occurrence’s assignment bounds the move: taken off three days ago and put on again today', () => {
    const f = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, lastDay: '2026-12-06' };
      d.assignments.push({ assignmentId: 'a2', programPublicId: A, from: TODAY, lastDay: null });
      d.weekdays.push(...rows('a2', [1, 2, 3, 4, 5, 6], TODAY));
    });
    expect(send(f, W, '2026-12-04', TODAY).result).toEqual(no('not_scheduled'));
    expect(send(f, W, TODAY, THU).result).toEqual(ok(TODAY, THU));
  });
});

describe('the two rulings (2026-12-05)', () => {
  it('a move to a day before the athlete’s start, or after their last day, is `not_scheduled`', () => {
    const starts = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, from: THU };
      d.weekdays.splice(0, 6, ...rows('a', [1, 2, 3, 4, 5, 6], THU));
    });
    expect(send(starts, X, THU, TODAY).result).toEqual(no('not_scheduled'));
    expect(send(starts, X, THU, SUN).result).toEqual(ok(THU, SUN));
    const ends = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, lastDay: FRI };
    });
    expect(send(ends, W, TODAY, SAT).result).toEqual(no('not_scheduled'));
    expect(send(ends, W, TODAY, THU).result).toEqual(ok(TODAY, THU));
  });

  it('a Change days with a set logged today applies from tomorrow, the set live or un-ticked', () => {
    expect(changeDaysFrom(world(), A, TODAY)?.from).toBe(TODAY);
    expect(changeDaysFrom(logged(world(), W, TODAY), A, TODAY)?.from).toBe(THU);
    // Another program's set does not count.
    expect(changeDaysFrom(logged(world(), Y, TODAY), A, TODAY)?.from).toBe(TODAY);
  });
});

describe('canMoveBack: what decideMove would answer about the move’s fromDay', () => {
  const flagOf = (facts: ScheduleFacts, w: string, firstDueDay: string) => {
    const move = activeOf(facts, w, firstDueDay)!;
    const flag = canMoveBack(facts, move, TODAY);
    // Control: a new request for that Move back gives the same verdict.
    expect(
      send(facts, w, firstDueDay, move.fromDay).result.ok,
      `${w} back to ${move.fromDay}`,
    ).toBe(flag);
    return flag;
  };

  it('present for P28’s chained move and for RG44’s missed workout', () => {
    expect(flagOf(moved(world(), [W, FRI, SAT], [W, FRI, SUN]), W, FRI)).toBe(true);
    expect(flagOf(moved(world(), [V, MON, TODAY]), V, MON)).toBe(true);
  });

  it('absent after RG45’s week edit, onto RG03’s full T1, past the window, and for an archived athlete', () => {
    expect(flagOf(editWeek(moved(world(), [W, FRI, SAT]), 5, [V]), W, FRI)).toBe(false);
    expect(
      flagOf(moved(world(), [W, FRI, SAT], [W, FRI, SUN], [V, FRI, SAT], [Y, TUE, SAT]), W, FRI),
    ).toBe(false);
    const stale = world((d) => {
      d.moves.push({
        assignmentId: 'a',
        workoutPublicId: V,
        firstDueDay: OLD_MON,
        fromDay: OLD_MON,
        toDay: TUE,
        clientId: newId(),
      });
    });
    expect(flagOf(stale, V, OLD_MON)).toBe(false);
    expect(flagOf({ ...moved(world(), [W, FRI, SAT]), archived: true }, W, FRI)).toBe(false);
  });

  it('false when the fromDay is outside the occurrence’s assignment', () => {
    const f = moved(world(), [X, THU, NEXT_MON], [X, THU, SUN]);
    expect(flagOf(f, X, THU)).toBe(true);
    const takenOff = {
      ...f,
      assignments: f.assignments.map((a) => (a.assignmentId === 'a' ? { ...a, lastDay: SUN } : a)),
    };
    expect(flagOf(takenOff, X, THU)).toBe(false);
  });

  it('a replayed, superseded move answers its receipt; the re-read’s flag is the active move’s', () => {
    const first = send(world(), W, FRI, SAT);
    const later = moved(first.facts, [W, FRI, SUN]);
    expect(send(later, W, FRI, SAT, { clientId: first.clientId }).result).toEqual(ok(FRI, SAT));
    expect(scheduleKeys(later, TODAY, SUN).moved).toEqual({
      [W]: { fromDay: SAT, toDay: SUN, firstDueDay: FRI, canMoveBack: true },
    });
  });
});

describe('Change days (P57)', () => {
  const weekdaysOf = (facts: ScheduleFacts, weekday: Weekday) =>
    facts.weekdays.filter((r) => r.assignmentId === 'a' && r.weekday === weekday);

  it('starts no earlier than the athlete’s start, and is `undefined` off the program', () => {
    const later = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, from: SAT };
    });
    expect(changeDaysFrom(later, A, TODAY)?.from).toBe(SAT);
    const off = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, lastDay: TUE };
    });
    expect(changeDaysFrom(off, A, TODAY)).toBeUndefined();
    expect(decideChangeDays(off, A, { weekdays: [1] }, TODAY).result).toEqual(no('not_found'));
    expect(
      decideChangeDays({ ...world(), archived: true }, A, { weekdays: [1] }, TODAY).result,
    ).toEqual(no('not_found'));
  });

  it('the set in effect is the no-op success, and writes nothing', () => {
    const r = decideChangeDays(world(), A, { weekdays: [6, 5, 4, 3, 2, 1] }, TODAY);
    expect(r).toEqual({ result: { ok: true, added: [], dropped: [], from: TODAY } });
  });

  it('Monday dropped, added back the same day, then dropped again: the same-day row is soft-deleted', () => {
    const drop = (f: ScheduleFacts, today: string, weekdays: Weekday[]) => {
      const r = decideChangeDays(f, A, { weekdays }, today);
      return applyChangeDays(f, r.write!);
    };
    let f = drop(world(), TODAY, [2, 3, 4, 5, 6]);
    expect(weekdaysOf(f, 1)).toEqual([
      { assignmentId: 'a', weekday: 1, from: SINCE, lastDay: TUE },
    ]);
    f = drop(f, TODAY, [1, 2, 3, 4, 5, 6]);
    expect(weekdaysOf(f, 1)).toHaveLength(2);
    f = drop(f, TODAY, [2, 3, 4, 5, 6]);
    expect(weekdaysOf(f, 1)).toEqual([
      { assignmentId: 'a', weekday: 1, from: SINCE, lastDay: TUE },
    ]);
  });

  it('across days: only the open row is closed, the closed one keeps its last day, and none overlap', () => {
    const change = (f: ScheduleFacts, today: string, weekdays: Weekday[]) =>
      applyChangeDays(f, decideChangeDays(f, A, { weekdays }, today).write!);
    let f = change(world(), TODAY, [2, 3, 4, 5, 6]);
    f = change(f, THU, [1, 2, 3, 4, 5, 6]);
    f = change(f, FRI, [2, 3, 4, 5, 6]);
    expect(weekdaysOf(f, 1)).toEqual([
      { assignmentId: 'a', weekday: 1, from: SINCE, lastDay: TUE },
      { assignmentId: 'a', weekday: 1, from: THU, lastDay: THU },
    ]);
  });

  it('RG09 with today logged: a weekday added (from tomorrow) and dropped the same day is soft-deleted', () => {
    const f = logged(world(), W, TODAY);
    const add = decideChangeDays(f, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(add.result).toEqual({ ok: true, added: [0], dropped: [], from: THU });
    const added = applyChangeDays(f, add.write!);
    const drop = decideChangeDays(added, A, { weekdays: [1, 2, 3, 4, 5, 6] }, TODAY);
    expect(drop.result).toEqual({ ok: true, added: [], dropped: [0], from: THU });
    expect(weekdaysOf(applyChangeDays(added, drop.write!), 0)).toEqual([]);
  });

  it('`already_on_day` when an added weekday makes a moved workout regularly due on its destination', () => {
    const f = moved(world(), [X, THU, SUN]);
    const r = decideChangeDays(f, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(r).toEqual({ result: no('already_on_day') });
    // Control: a change that leaves Sunday alone.
    expect(decideChangeDays(f, A, { weekdays: [1, 2, 3, 4, 5] }, TODAY).write).toBeDefined();
  });

  it('a week edit that already made it due is not refused: a move, a saveWeek, then an unrelated Change days', () => {
    const f = editWeek(moved(world(), [W, FRI, SAT]), 6, [X, W]);
    const r = decideChangeDays(f, A, { weekdays: [1, 3, 4, 5, 6] }, TODAY);
    expect(r.result).toEqual({ ok: true, added: [], dropped: [2], from: TODAY });
    // P28: W regularly due on Saturday and moved in there is listed once, as the moved one, and
    // the keys read it so: one W on Saturday in the occurrences, and `moved` is that move.
    const keys = scheduleKeys(f, TODAY, SAT);
    expect(keys.occurrences.filter((o) => o.workoutPublicId === W && o.onDay === SAT)).toEqual([
      expect.objectContaining({ firstDueDay: FRI, fromDay: FRI }),
    ]);
    expect(keys.moved?.[W]).toMatchObject({ fromDay: FRI, toDay: SAT, firstDueDay: FRI });
    expect(occurrencesOn(f, SAT).filter((o) => o.workoutPublicId === W)).toEqual([
      expect.objectContaining({ firstDueDay: FRI, move: expect.objectContaining({ toDay: SAT }) }),
    ]);
  });

  it('added and dropped are Monday first, whatever order is sent', () => {
    const tueWed = world((d) => {
      d.weekdays = [...rows('a', [2, 3]), ...rows('b', [0, 1, 2, 3, 4, 5, 6])];
    });
    const r = decideChangeDays(tueWed, A, { weekdays: [0, 3, 2, 1] }, TODAY);
    expect(r.result).toEqual({ ok: true, added: [1, 0], dropped: [], from: TODAY });
    const back = decideChangeDays(world(), A, { weekdays: [0, 6] }, TODAY);
    expect(back.result).toEqual({ ok: true, added: [0], dropped: [1, 2, 3, 4, 5], from: TODAY });
  });
});

describe('scheduleKeys: the G1 keys, derived once', () => {
  it('a day’s moved and movedAway, each with its flag; movedAway in the order the day lists them at home', () => {
    // V and W both leave Friday; then the week takes W off Friday, so W sorts after V.
    let f = moved(world(), [W, FRI, SUN], [V, FRI, SAT]);
    expect(scheduleKeys(f, TODAY, FRI).movedAway?.map((e) => e.workoutPublicId)).toEqual([W, V]);
    f = editWeek(f, 5, [V]);
    const keys = scheduleKeys(f, TODAY, FRI);
    expect(keys.movedAway).toEqual([
      {
        programPublicId: A,
        workoutPublicId: V,
        name: 'V',
        fromDay: FRI,
        toDay: SAT,
        firstDueDay: FRI,
        canMoveBack: true,
      },
      {
        programPublicId: A,
        workoutPublicId: W,
        name: 'W',
        fromDay: FRI,
        toDay: SUN,
        firstDueDay: FRI,
      },
    ]);
    expect(keys.moved).toEqual({});
    expect(scheduleKeys(f, TODAY, SAT).moved).toEqual({
      [V]: { fromDay: FRI, toDay: SAT, firstDueDay: FRI, canMoveBack: true },
    });
  });

  it('occurrences carry canMoveBack on moved ones only, and parse as the read', () => {
    const f = moved(world(), [W, FRI, SAT]);
    const { occurrences } = scheduleKeys(f, TODAY);
    expect(occurrencesSchema.parse(occurrences)).toEqual(occurrences);
    const w = occurrences.find((o) => o.workoutPublicId === W && o.firstDueDay === FRI);
    expect(w).toMatchObject({ onDay: SAT, fromDay: FRI, canMoveBack: true });
    expect(occurrences.filter((o) => o.canMoveBack)).toHaveLength(1);
  });

  it('days: per program, the weekdays in effect from the day a change would take effect', () => {
    expect(scheduleKeys(world(), TODAY).days).toEqual({
      [A]: { weekdays: [1, 2, 3, 4, 5, 6], from: TODAY },
      [B]: { weekdays: [...MONDAY_FIRST], from: TODAY },
    });
    expect(scheduleKeys(logged(world(), W, TODAY), TODAY).days[A]?.from).toBe(THU);
    expect(scheduleKeys({ ...world(), archived: true }, TODAY)).toEqual({
      occurrences: [],
      days: {},
    });
  });

  it('applyMove leaves the facts it was given unchanged', () => {
    const before = world();
    const frozen = JSON.stringify(before);
    send(before, W, FRI, SAT);
    expect(JSON.stringify(before)).toBe(frozen);
    expect(
      activeMove(before, { assignmentId: 'a', workoutPublicId: W, firstDueDay: FRI }),
    ).toBeUndefined();
  });
});

describe('review fixes (#941): assignments that end and start again, and a day behind', () => {
  /** Assignment `a` ended on `lastDay`; `a2` of the same program from `from`, Monday to Saturday. */
  const reassigned = (facts: ScheduleFacts, lastDay: string, from: string): ScheduleFacts => ({
    ...facts,
    assignments: [
      ...facts.assignments.map((a) => (a.assignmentId === 'a' ? { ...a, lastDay } : a)),
      { assignmentId: 'a2', programPublicId: A, from, lastDay: null },
    ],
    weekdays: [...facts.weekdays, ...rows('a2', [1, 2, 3, 4, 5, 6], from)],
  });

  it('a row of an ended assignment never takes over the new assignment’s occurrence', () => {
    const first = send(world(), W, FRI, SAT, { today: MON });
    const f = reassigned(first.facts, TUE, TODAY);
    expect(occurrencesOn(f, FRI).find((o) => o.workoutPublicId === W)).toMatchObject({
      assignmentId: 'a2',
      onDay: FRI,
    });
    expect(send(f, W, FRI, SUN).result).toEqual(ok(FRI, SUN));
    const toSat = send(f, W, FRI, SAT);
    expect(toSat.result).toEqual(ok(FRI, SAT));
    expect(toSat.write).toMatchObject({ kind: 'move', supersedes: null });
    // The day lists W at home, so no "Moved to" for it, and the old row offers no Move back.
    expect(scheduleKeys(f, TODAY, FRI).movedAway).toEqual([]);
    expect(canMoveBack(f, activeOf(f, W, FRI)!, TODAY)).toBe(false);
    // The new assignment's move then reads the same in `moved` and `occurrences`, whatever the
    // rows' order.
    const again = toSat.facts;
    for (const facts of [again, { ...again, moves: [...again.moves].reverse() }]) {
      const keys = scheduleKeys(facts, TODAY, SAT);
      expect(keys.moved?.[W]).toMatchObject({ canMoveBack: true });
      expect(
        keys.occurrences.find((o) => o.workoutPublicId === W && o.onDay === SAT),
      ).toMatchObject({ canMoveBack: true });
    }
  });

  it('a leftover row that still lands is not listed under the new occurrence’s key', () => {
    // Today's pull of Friday's V, then Take off today, then Put on from Thursday; read on Thursday.
    const pulled = send(world(), V, FRI, TODAY);
    const f = reassigned(pulled.facts, TODAY, THU);
    const keys = scheduleKeys(f, THU);
    expect(occurrencesSchema.safeParse(keys.occurrences).success).toBe(true);
    expect(
      keys.occurrences.filter((o) => o.workoutPublicId === V && o.firstDueDay === FRI),
    ).toEqual([expect.objectContaining({ onDay: FRI })]);
    // A request with that key names the new assignment's Friday occurrence, the one listed.
    const r = send(f, V, FRI, SAT, { today: THU });
    expect(r.write).toMatchObject({ kind: 'move', insert: { assignmentId: 'a2', fromDay: FRI } });
  });

  it('a move home’s bound: the old chain cannot be named once a new assignment covers home', () => {
    const first = send(world(), W, FRI, SAT);
    const f = reassigned(first.facts, TODAY, THU);
    const home = send(f, W, FRI, FRI);
    expect(home.result).toEqual(ok(FRI, FRI));
    expect(home.write).toBeUndefined();
    expect(f.moves.every((m) => m.clearedByClientId === undefined)).toBe(true);
    expect(canMoveBack(f, activeOf(f, W, FRI)!, TODAY)).toBe(false);
  });

  it('a row whose assignment ended before its first due day still names its occurrence, inside its bounds', () => {
    // Friday's W pulled to Thursday, then Take off with Thursday the last day.
    const first = send(world(), W, FRI, THU);
    const f = {
      ...first.facts,
      assignments: first.facts.assignments.map((a) =>
        a.assignmentId === 'a' ? { ...a, lastDay: THU } : a,
      ),
    };
    expect(workoutDueOn(f, W, THU)).toBe(true);
    expect(send(f, W, FRI, SAT).result).toEqual(no('not_scheduled'));
    expect(send(f, W, FRI, FRI).result).toEqual(no('not_scheduled'));
    expect(send(f, W, FRI, THU).result).toEqual(ok(THU, THU));
  });

  it('a removed start’s rows answer only their own workout’s replay, and never fill the cap', () => {
    const starts = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, from: THU };
      d.weekdays.splice(0, 6, ...rows('a', [1, 2, 3, 4, 5, 6], THU));
    });
    const w = send(starts, W, FRI, SAT);
    const v = send(w.facts, V, FRI, SAT);
    const removed = {
      ...v.facts,
      assignments: v.facts.assignments.filter((a) => a.assignmentId !== 'a'),
      weekdays: v.facts.weekdays.filter((r) => r.assignmentId !== 'a'),
    };
    // Program B's Y onto Saturday: the two rows count nowhere.
    expect(send(removed, Y, TUE, SAT).result).toEqual(ok(TUE, SAT));
    // W's id sent for another program's workout (a client reusing it) is judged, not answered.
    expect(send(removed, Y, TUE, SAT, { clientId: w.clientId }).result).toEqual(ok(TUE, SAT));
    // Sent for another workout of W's program, it is W's receipt with no write, as it is while
    // the assignment is held: never a second row carrying W's id.
    const reused = send(removed, X, THU, SUN, { clientId: w.clientId });
    expect(reused.result).toEqual(ok(FRI, SAT));
    expect(reused.write).toBeUndefined();
    expect(send(w.facts, X, THU, SUN, { clientId: w.clientId }).result).toEqual(ok(FRI, SAT));
  });

  it('a move of a start since removed still answers its receipt', () => {
    const starts = world((d) => {
      d.assignments[0] = { ...d.assignments[0]!, from: THU };
      d.weekdays.splice(0, 6, ...rows('a', [1, 2, 3, 4, 5, 6], THU));
    });
    const first = send(starts, W, FRI, SAT);
    expect(first.result).toEqual(ok(FRI, SAT));
    // Take off removes the start (a soft delete): its assignment and weekday rows leave the facts.
    const removed = {
      ...first.facts,
      assignments: first.facts.assignments.filter((a) => a.assignmentId !== 'a'),
      weekdays: first.facts.weekdays.filter((r) => r.assignmentId !== 'a'),
    };
    const retry = send(removed, W, FRI, SAT, { clientId: first.clientId });
    expect(retry.result).toEqual(ok(FRI, SAT));
    expect(retry.write).toBeUndefined();
    expect(send(removed, W, FRI, SAT).result).toEqual(no('not_found'));
  });

  it('Change days from a device a day behind never opens a second row of a weekday', () => {
    // Device A, its today Thursday with a set logged, adds Sunday from Friday.
    const f = logged(world(), W, THU);
    const add = decideChangeDays(f, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, THU);
    expect(add.result).toEqual({ ok: true, added: [0], dropped: [], from: FRI });
    const added = applyChangeDays(f, add.write!);
    const sundays = (facts: ScheduleFacts) =>
      facts.weekdays.filter((r) => r.assignmentId === 'a' && r.weekday === 0);
    // Device B, its today Wednesday, sends the same seven days: Sunday from Wednesday, replacing.
    const same = decideChangeDays(added, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(same.result).toEqual({ ok: true, added: [0], dropped: [], from: TODAY });
    expect(sundays(applyChangeDays(added, same.write!))).toEqual([
      { assignmentId: 'a', weekday: 0, from: TODAY, lastDay: null },
    ]);
    // Or saves the set its sheet showed: no change, and the row still to come stays.
    const without = decideChangeDays(added, A, { weekdays: [1, 2, 3, 4, 5, 6] }, TODAY);
    expect(without).toEqual({ result: { ok: true, added: [], dropped: [], from: TODAY } });
  });

  it('an unchanged save from a device a day behind is the no-op, after another device dropped a weekday from later', () => {
    // Device A, its today Thursday with a set logged, drops Monday from Friday.
    const f = logged(world(), W, THU);
    const drop = decideChangeDays(f, A, { weekdays: [2, 3, 4, 5, 6] }, THU);
    const dropped = applyChangeDays(f, drop.write!);
    // Device B, its today Wednesday, saves the set its sheet showed: Monday to Saturday (P57).
    const same = decideChangeDays(dropped, A, { weekdays: [1, 2, 3, 4, 5, 6] }, TODAY);
    expect(same).toEqual({ result: { ok: true, added: [], dropped: [], from: TODAY } });
    // ...also after A moved Friday's W onto next Monday, no longer due: not `already_on_day`.
    const onMon = send(dropped, W, FRI, NEXT_MON, { today: THU });
    expect(onMon.result).toEqual(ok(FRI, NEXT_MON));
    expect(decideChangeDays(onMon.facts, A, { weekdays: [1, 2, 3, 4, 5, 6] }, TODAY)).toEqual({
      result: { ok: true, added: [], dropped: [], from: TODAY },
    });
    // A changed save that sends Monday puts it back from Wednesday: Monday runs on.
    const changed = decideChangeDays(dropped, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(changed.result).toEqual({ ok: true, added: [1, 0], dropped: [], from: TODAY });
    const after = applyChangeDays(dropped, changed.write!);
    expect(regularlyDueOn(after, W, NEXT_MON)).toBe(true);
    expect(after.weekdays.filter((r) => r.assignmentId === 'a' && r.weekday === 1)).toEqual([
      { assignmentId: 'a', weekday: 1, from: SINCE, lastDay: TUE },
      { assignmentId: 'a', weekday: 1, from: TODAY, lastDay: null },
    ]);
  });

  it('a changed save from a device a day behind keeps a weekday another device paused and resumed later', () => {
    // Device A dropped Friday for this week only: Friday's rows end Thursday and resume Saturday.
    const f = world((d) => {
      const i = d.weekdays.findIndex((r) => r.assignmentId === 'a' && r.weekday === 5);
      d.weekdays.splice(
        i,
        1,
        { assignmentId: 'a', weekday: 5, from: SINCE, lastDay: THU },
        { assignmentId: 'a', weekday: 5, from: SAT, lastDay: null },
      );
    });
    // Device B, its today Wednesday, adds Sunday and sends Friday as its sheet showed it.
    const r = decideChangeDays(f, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(r.result).toEqual({ ok: true, added: [0], dropped: [], from: TODAY });
    expect(regularlyDueOn(applyChangeDays(f, r.write!), W, FRI)).toBe(false);
  });

  it('`already_on_day` reads only moves that land: a row of an ended assignment does not', () => {
    const first = send(world(), X, THU, SUN, { today: MON });
    const f = reassigned(first.facts, TUE, TODAY);
    const r = decideChangeDays(f, A, { weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY);
    expect(r.result).toEqual({ ok: true, added: [0], dropped: [], from: TODAY });
    expect(r.write?.assignmentId).toBe('a2');
  });

  it('a hidden program has no days and answers `not_found`; so does a start that ends today, logged today', () => {
    const hidden = {
      ...world(),
      programs: world().programs.map((p) => (p.programPublicId === A ? { ...p, live: false } : p)),
    };
    expect(decideChangeDays(hidden, A, { weekdays: [1] }, TODAY).result).toEqual(no('not_found'));
    expect(scheduleKeys(hidden, TODAY).days).not.toHaveProperty(A);
    const endsToday = logged(
      world((d) => {
        d.assignments[0] = { ...d.assignments[0]!, lastDay: TODAY };
      }),
      W,
      TODAY,
    );
    expect(changeDaysFrom(endsToday, A, TODAY)).toBeUndefined();
    expect(scheduleKeys(endsToday, TODAY).days).not.toHaveProperty(A);
  });

  it('movedAway: a program no longer on the day sorts after one that is', () => {
    const f0 = moved(world(), [Y, NEXT_MON, THU], [W, NEXT_MON, SAT]);
    const f = {
      ...f0,
      assignments: f0.assignments.map((a) => (a.assignmentId === 'b' ? { ...a, lastDay: THU } : a)),
    };
    expect(scheduleKeys(f, TODAY, NEXT_MON).movedAway?.map((e) => e.workoutPublicId)).toEqual([
      W,
      Y,
    ]);
  });

  it('moved, movedAway and days parse as the read schemas', () => {
    const f = moved(world(), [W, FRI, SAT], [V, FRI, SUN]);
    const onFri = scheduleKeys(f, TODAY, FRI);
    expect(dayPlanSchema.shape.movedAway.parse(onFri.movedAway)).toEqual(onFri.movedAway);
    const moveShape = dayPlanSchema.shape.workouts.element.shape.moved;
    const onSat = scheduleKeys(f, TODAY, SAT).moved![W];
    expect(moveShape.parse(onSat)).toEqual(onSat);
    const daysShape = programViewSchema.shape.athletes.element.shape.days;
    for (const days of Object.values(onFri.days)) expect(daysShape.parse(days)).toEqual(days);
  });
});
