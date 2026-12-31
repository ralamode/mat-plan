import {
  E2E_SESSION_BYPASS_USER,
  MAX_ORDER_PROGRAMS,
  PROGRAM_REFUSAL,
  ROW_REFUSAL,
  type DayActions,
  VALUE_ORIGIN,
} from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The day page's writes (FAM-1 steps 12b, 12d's Change and 15c's Program order): the shared boundary matrices, then what they cannot
 * express: what the contract's schema refuses before anything is read, where `today` comes from,
 * what a success answers and revalidates, and that a refusal passes through with nothing
 * revalidated.
 *
 * ⚠️ **What this layer can prove, and what it cannot.** The DAL is mocked, so "one entry on replay",
 * "an older or a future day answers closed_day" and "an entry that is not this athlete's on that
 * day answers not_found" are proven where the writes are: lane E's `db:verify`
 * (`packages/db/scripts/verify/day.ts`). Here: the action hands the DAL exactly the parsed input
 * and the zone's today, and answers with the DAL's result, so each of those reaches the screen as
 * the writer gave it.
 */
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
// Throws like Next's, so a redirect misplaced inside a try cannot pass silently.
vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  RedirectType: { replace: 'replace', push: 'push' },
}));
vi.mock('@/lib/dal/session', () => ({
  sessionUserOrNull: vi.fn(async () => ({ userId: PRINCIPAL })),
}));
// A PARTIAL mock: `enterMutation` reads the real policies; only the check is replaced.
vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkMutationLimit: vi.fn(async () => ({ allowed: true, reason: 'ok' })),
}));
// The matrices require this mock (their wiring row names it). Since PERF-3 2a no action here calls
// it: each row write's DAL checks the athlete (`lib/dal/day/row-scope.ts`), and the rows below pin
// that the action never pre-reads one.
vi.mock('@/lib/dal/profiles', () => ({
  getProfileByPublicId: vi.fn(async () => ({ id: PROFILE_ID })),
}));
vi.mock('@/lib/active-timezone', () => ({ getActiveLocalDay: vi.fn(async () => TODAY) }));
vi.mock('@/lib/dal/day/day', () => ({
  logDayRow: vi.fn(async () => LOGGED),
  untickDayRow: vi.fn(async () => ({ ...LOGGED, hiddenAt: HIDDEN_AT })),
  retickDayRow: vi.fn(async () => LOGGED),
  amendDayRow: vi.fn(async () => LOGGED),
  addDayExtra: vi.fn(async () => EXTRA),
  removeDayExtra: vi.fn(async () => ({ ...EXTRA, hiddenAt: HIDDEN_AT })),
  restoreDayExtra: vi.fn(async () => EXTRA),
}));
// Program order (15c): the program DAL, and the one rule that revalidates after an assignment change.
vi.mock('@/lib/dal/program/writes', () => ({
  reorderHouseholdPrograms: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/lib/dal/program/revalidate', () => ({ refreshAssignment: vi.fn() }));

import { refresh, revalidatePath } from 'next/cache';

import { getActiveLocalDay } from '@/lib/active-timezone';
import {
  addDayExtra,
  amendDayRow,
  logDayRow,
  removeDayExtra,
  restoreDayExtra,
  retickDayRow,
  untickDayRow,
} from '@/lib/dal/day/day';
import { getProfileByPublicId } from '@/lib/dal/profiles';
import { refreshAssignment } from '@/lib/dal/program/revalidate';
import { reorderHouseholdPrograms } from '@/lib/dal/program/writes';
import { sessionUserOrNull } from '@/lib/dal/session';
import { checkMutationLimit, ROW_WRITE_RATE_LIMIT } from '@/lib/rate-limit';
import { describeActionMatrices, writer } from '@/test/action-matrix';

import {
  addExtraAction,
  amendRowAction,
  logRowAction,
  removeExtraAction,
  reorderProgramsAction,
  restoreExtraAction,
  retickRowAction,
  untickRowAction,
} from './row-actions';
import * as dayModule from '@/lib/dal/day/day';
import * as programWritesModule from '@/lib/dal/program/writes';
import * as actions from './row-actions';
import { ACTION_REGISTRY } from './row-actions.registry';

const PRINCIPAL = E2E_SESSION_BYPASS_USER;
const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const ENTRY_ID = '019826b4-0000-7000-8000-0000000000e1';
const HIDDEN_AT = '2026-11-17T18:30:00.000000Z';
// Far from the real clock: an action that computed its own today would hand the DAL another day.
const TODAY = '2031-03-04';
// The row's day differs from today, so an action that passed `day` as `today` is caught.
const YESTERDAY = '2031-03-03';
const LOGGED = { ok: true, entryPublicId: ENTRY_ID, values: { reps: 5, quantities: [] } } as const;
const EXTRA = { ok: true, entryPublicId: ENTRY_ID, sets: 3, amount: 10, unit: null } as const;
// `LOGGED` as a writer's replay answer: the same row, with a mutable `quantities` the writer's type takes.
const LOGGED_AGAIN = { ...LOGGED, values: { ...LOGGED.values, quantities: [] } };

const writeInput = () => ({
  clientId: '019826b4-0000-7000-8000-0000000000c1',
  profilePublicId: PROFILE_ID,
  day: YESTERDAY,
  workoutPublicId: '019826b4-0000-7000-8000-0000000000b1',
  prescriptionPublicId: '019826b4-0000-7000-8000-0000000000d1',
  set: 1,
  values: { reps: 5, quantities: [] },
});
const untickInput = () => ({
  profilePublicId: PROFILE_ID,
  day: YESTERDAY,
  entryPublicId: ENTRY_ID,
});
const retickInput = () => ({ ...untickInput(), hiddenAt: HIDDEN_AT });
// A Change names the entry, not the day: the writer reads the day from the entry (11c-i).
const amendInput = () => ({
  profilePublicId: PROFILE_ID,
  entryPublicId: ENTRY_ID,
  values: { reps: 6, quantities: [] },
  seenValues: { reps: 8, quantities: [] },
});

const addExtraInput = () => ({
  clientId: '019826b4-0000-7000-8000-0000000000c2',
  profilePublicId: PROFILE_ID,
  day: YESTERDAY,
  itemPublicId: '019826b4-0000-7000-8000-0000000000a3',
  sets: 3,
  amount: 10,
});
const distanceInput = () => ({ ...addExtraInput(), sets: 1, amount: 2, unit: 'mi' });
const NO_NUMBERS = { sets: undefined, amount: undefined };
// Remove and its Undo send the same four fields (`removeExtraSchema`, `restoreExtraSchema`).
const extraIdInput = () => ({
  ...untickInput(),
  clientId: '019826b4-0000-7000-8000-0000000000c3',
});

const PROGRAM_A = '019826b4-0000-7000-8000-0000000000a1';
const PROGRAM_B = '019826b4-0000-7000-8000-0000000000a2';
const orderInput = () => ({
  profilePublicId: PROFILE_ID,
  programPublicIds: [PROGRAM_B, PROGRAM_A],
});
const ORDER_NOT_FOUND = { ok: false, reason: PROGRAM_REFUSAL.not_found } as const;
const INVALID_ORDER = { ok: false, reason: PROGRAM_REFUSAL.invalid } as const;
const ROW_NOT_FOUND = { ok: false, reason: ROW_REFUSAL.not_found } as const;

beforeEach(() => vi.clearAllMocks());

/** The eight actions are the contract's members: each accepts the member's input and answers it. */
({
  logRow: logRowAction,
  untickRow: untickRowAction,
  retickRow: retickRowAction,
  amendRow: amendRowAction,
  reorderPrograms: reorderProgramsAction,
  addExtra: addExtraAction,
  removeExtra: removeExtraAction,
  restoreExtra: restoreExtraAction,
}) satisfies Pick<
  DayActions,
  | 'logRow'
  | 'untickRow'
  | 'retickRow'
  | 'amendRow'
  | 'reorderPrograms'
  | 'addExtra'
  | 'removeExtra'
  | 'restoreExtra'
>;

/**
 * 🔴 **The boundary matrices** (AGENTS.md → Backend / API PR rules): unauthenticated, rate-limited
 * under the ROW limit (each binding declares it, compared by identity), and a household scope miss,
 * answered byte for byte as the unauthenticated refusal, with nothing refreshed.
 *
 * ⚠️ **All eight are household-addressed**, the row writes since PERF-3 2a (`row-actions.registry.ts`). The four row
 * writes were profile-addressed, and the matrix's wrong-household rows mocked
 * `getProfileByPublicId` to `null`; the action no longer calls it, so those rows moved: the
 * household matrix drives each row write's DAL to `not_found` (its `scopeMiss`), the foreign-athlete
 * row below hands each one another household's athlete id, and the refusal itself (no writer call,
 * the miss reported) is proved in `lib/dal/day/day.test.ts`, `row-scope.test.ts` and
 * `row-actions.statements.test.ts`.
 */
describeActionMatrices({
  testFile: import.meta.url,
  registry: ACTION_REGISTRY,
  profileId: PROFILE_ID,
  principal: PRINCIPAL,
  module: actions,
  // The mocked modules this module's writers live in (DX-21: `action-pins.ts` → WRITER_FNS).
  writerModules: [dayModule, programWritesModule],
  bindings: {
    logRowAction: {
      fn: logRowAction,
      // A replay of a stored `clientId` answers as the first call did (`log-row.ts`'s `answerHolder`).
      writers: [writer(logDayRow, LOGGED_AGAIN)],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(logDayRow).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    untickRowAction: {
      fn: untickRowAction,
      writers: [writer(untickDayRow, { ...LOGGED_AGAIN, hiddenAt: HIDDEN_AT })],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(untickDayRow).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    retickRowAction: {
      fn: retickRowAction,
      writers: [writer(retickDayRow, LOGGED_AGAIN)],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(retickDayRow).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    amendRowAction: {
      fn: amendRowAction,
      writers: [writer(amendDayRow, LOGGED_AGAIN)],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(amendDayRow).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    addExtraAction: {
      fn: addExtraAction,
      // A replay answers as the first call did (`writers/day/extras.ts`).
      writers: [writer(addDayExtra, EXTRA)],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(addDayExtra).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    removeExtraAction: {
      fn: removeExtraAction,
      // A replay answers as the first call did (`writers/day/extras.ts`).
      writers: [writer(removeDayExtra, { ...EXTRA, hiddenAt: HIDDEN_AT })],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(removeDayExtra).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    restoreExtraAction: {
      fn: restoreExtraAction,
      // A replay answers as the first call did (`writers/day/extras.ts`).
      writers: [writer(restoreDayExtra, EXTRA)],
      invalid: {
        key: 'profilePublicId',
        value: 'x',
        answer: { ok: false, reason: ROW_REFUSAL.bad_value },
      },
      limit: ROW_WRITE_RATE_LIMIT,
      scopeMiss: () => vi.mocked(restoreDayExtra).mockResolvedValueOnce(ROW_NOT_FOUND),
    },
    // Household-addressed, under the DEFAULT limiter (no `limit`): a reorder is not a row write.
    reorderProgramsAction: {
      fn: reorderProgramsAction,
      writers: [writer(reorderHouseholdPrograms, { ok: true })],
      invalid: { key: 'profilePublicId', value: 'x', answer: INVALID_ORDER },
      scopeMiss: () => vi.mocked(reorderHouseholdPrograms).mockResolvedValueOnce(ORDER_NOT_FOUND),
    },
  },
  validBody: {
    logRowAction: writeInput,
    untickRowAction: untickInput,
    retickRowAction: retickInput,
    amendRowAction: amendInput,
    addExtraAction: addExtraInput,
    removeExtraAction: extraIdInput,
    restoreExtraAction: extraIdInput,
    reorderProgramsAction: orderInput,
  },
});

const DAL = [logDayRow, untickDayRow, retickDayRow, amendDayRow];

describe('the row actions (FAM-1 12b)', () => {
  it.each([
    ['a ✓ with no client id', () => logRowAction({ ...writeInput(), clientId: undefined })],
    ['a ✓ on set 0', () => logRowAction({ ...writeInput(), set: 0 })],
    [
      'a ✓ with a day that is not a day',
      () => logRowAction({ ...writeInput(), day: '2031-13-40' }),
    ],
    [
      'a ✓ with a negative number',
      () => logRowAction({ ...writeInput(), values: { reps: -1, quantities: [] } }),
    ],
    [
      'an un-tick of an entry id that is not a uuid',
      () => untickRowAction({ ...untickInput(), entryPublicId: 'x' }),
    ],
    ['a re-tick with no token', () => retickRowAction(untickInput())],
    [
      'a Change of an entry id that is not a uuid',
      () => amendRowAction({ ...amendInput(), entryPublicId: 'x' }),
    ],
    [
      'a Change with a negative number',
      () => amendRowAction({ ...amendInput(), values: { reps: -1, quantities: [] } }),
    ],
    [
      'a Change whose shown numbers are not a row’s',
      () => amendRowAction({ ...amendInput(), seenValues: { reps: -1, quantities: [] } }),
    ],
    ['a Change with no values', () => amendRowAction({ ...amendInput(), values: undefined })],
    ['not an object at all', () => logRowAction('a string')],
  ])('%s is bad_value, and nothing is read or written', async (_label, call) => {
    expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(getProfileByPublicId).not.toHaveBeenCalled();
    for (const dal of DAL) expect(dal).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  /**
   * 🔴 **Another household's athlete id** (`write-path.md` invariant 13). Moved at PERF-3 2a from
   * "`getProfileByPublicId` answers `null`", which the action no longer calls. What this layer
   * proves is the pass-through: no athlete is read here, the id reaches the DAL unchanged, and the
   * DAL's `not_found` leaves with the no-session refusal's bytes, nothing refreshed. That the DAL
   * refuses it without calling lane E's writer, and reports the miss, is `lib/dal/day/day.test.ts`
   * and `row-actions.statements.test.ts`; the predicate against two real households is
   * `db:verify`'s.
   */
  it.each([
    ['✓', logRowAction, logDayRow, writeInput],
    ['un-✓', untickRowAction, untickDayRow, untickInput],
    ['re-✓', retickRowAction, retickDayRow, retickInput],
    ['Change', amendRowAction, amendDayRow, amendInput],
  ] as const)(
    '🔴 %s for another household’s athlete: the DAL’s not_found passes through with no-session bytes, nothing refreshed',
    async (_label, action, dal, input) => {
      const FOREIGN_ATHLETE = '019826b4-0000-7000-8000-0000000000f1';
      vi.mocked(dal).mockResolvedValueOnce(ROW_NOT_FOUND);
      const foreign = await action({ ...input(), profilePublicId: FOREIGN_ATHLETE } as never);
      expect(vi.mocked(dal).mock.calls[0]![0]).toEqual({
        ...input(),
        profilePublicId: FOREIGN_ATHLETE,
      });
      expect(getProfileByPublicId).not.toHaveBeenCalled();
      vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
      const noSession = await action(input() as never);
      expect(foreign).toEqual(noSession);
      expect(JSON.stringify(foreign)).toBe(JSON.stringify(noSession));
      expect(refresh).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  // The shared matrices above assert `revalidatePath` only, so for these four they would pass
  // whatever `refresh()` did: the no-session and rate-limited refusals are pinned here (PERF-3).
  it.each([
    ['✓', () => logRowAction(writeInput())],
    ['un-✓', () => untickRowAction(untickInput())],
    ['re-✓', () => retickRowAction(retickInput())],
    ['Change', () => amendRowAction(amendInput())],
  ])('%s refused for no session or the limiter refreshes nothing', async (_label, call) => {
    vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
    expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.not_found });
    vi.mocked(checkMutationLimit).mockResolvedValueOnce({ allowed: false, reason: 'limited' });
    expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.retry });
    for (const dal of DAL) expect(dal).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('hands the DAL the parsed input and the zone’s today, read in the action', async () => {
    await logRowAction(writeInput());
    await untickRowAction(untickInput());
    await retickRowAction(retickInput());
    await amendRowAction(amendInput());
    expect(getActiveLocalDay).toHaveBeenCalledTimes(4);
    expect(vi.mocked(logDayRow).mock.calls[0]).toEqual([writeInput(), TODAY]);
    expect(vi.mocked(untickDayRow).mock.calls[0]).toEqual([untickInput(), TODAY]);
    expect(vi.mocked(retickDayRow).mock.calls[0]).toEqual([retickInput(), TODAY]);
    expect(vi.mocked(amendDayRow).mock.calls[0]).toEqual([amendInput(), TODAY]);
    // PERF-3 2a: the athlete is the DAL's to check, inside the one scope it resolves.
    expect(getProfileByPublicId).not.toHaveBeenCalled();
  });

  /**
   * Spec L3, "the client sends an origin" (Beta 1 G1 chunk 2a): an origin is the server's to work
   * out, so one the client sends, on the write or inside its values, never reaches the DAL. The
   * write schemas name no origin; this pins that a sent one is dropped, not passed on. What the
   * writer then stores is `db:verify`'s `verifyStoredOrigins`.
   */
  it('a ✓ or a Change that sends an origin reaches the DAL without it (L3)', async () => {
    const sent = { reps: { origin: VALUE_ORIGIN.copied, set: 1 }, quantities: [] };
    await logRowAction({
      ...writeInput(),
      origins: sent,
      values: { ...writeInput().values, origins: sent },
    });
    await amendRowAction({
      ...amendInput(),
      origins: sent,
      values: { ...amendInput().values, origins: sent },
    });
    expect(vi.mocked(logDayRow).mock.calls[0]).toEqual([writeInput(), TODAY]);
    expect(vi.mocked(amendDayRow).mock.calls[0]).toEqual([amendInput(), TODAY]);
    expect(JSON.stringify(vi.mocked(logDayRow).mock.calls[0]![0])).not.toContain('origin');
    expect(JSON.stringify(vi.mocked(amendDayRow).mock.calls[0]![0])).not.toContain('origin');
  });

  it('a success answers field by field and refreshes the page, never revalidatePath (PERF-3)', async () => {
    vi.mocked(logDayRow).mockResolvedValueOnce({ ...LOGGED, extra: 'never sent' } as never);
    expect(await logRowAction(writeInput())).toEqual(LOGGED);
    expect(await untickRowAction(untickInput())).toEqual({ ...LOGGED, hiddenAt: HIDDEN_AT });
    expect(await retickRowAction(retickInput())).toEqual(LOGGED);
    expect(await amendRowAction(amendInput())).toEqual(LOGGED);
    // `refresh()` keeps the router's prefetch cache; `revalidatePath` emptied it, and every link on
    // the day page was fetched again after each ✓ (measured on production, 2026-11-26).
    expect(refresh).toHaveBeenCalledTimes(4);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('a replay of a ✓ whose row was amended since keeps its `applied: false` (P79)', async () => {
    const replayed = { ...LOGGED_AGAIN, applied: false as const };
    vi.mocked(logDayRow).mockResolvedValueOnce(replayed);
    expect(await logRowAction(writeInput())).toStrictEqual(replayed);
    // Control: the first answer carries no `applied` key at all.
    expect(await logRowAction(writeInput())).not.toHaveProperty('applied');
  });

  it.each([
    ROW_REFUSAL.closed_day,
    ROW_REFUSAL.not_found,
    ROW_REFUSAL.not_scheduled,
    ROW_REFUSAL.own_hidden,
    ROW_REFUSAL.slot_taken,
    ROW_REFUSAL.program_changed,
  ])('the writer’s %s reaches the screen as it is, with nothing revalidated', async (reason) => {
    const refused = { ok: false, reason } as const;
    vi.mocked(logDayRow).mockResolvedValueOnce(refused);
    vi.mocked(untickDayRow).mockResolvedValueOnce(refused);
    vi.mocked(retickDayRow).mockResolvedValueOnce(refused);
    vi.mocked(amendDayRow).mockResolvedValueOnce(refused);
    expect(await logRowAction(writeInput())).toEqual(refused);
    expect(await untickRowAction(untickInput())).toEqual(refused);
    expect(await retickRowAction(retickInput())).toEqual(refused);
    expect(await amendRowAction(amendInput())).toEqual(refused);
    expect(refresh).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('a Change the writer refuses as bad_value (a number its type has no field for) is passed through, unrevalidated', async () => {
    // The schema cannot judge which fields a type has (`rowAmendSchema`'s docblock): the writer does,
    // and its answer reaches the screen unchanged.
    vi.mocked(amendDayRow).mockResolvedValueOnce({ ok: false, reason: ROW_REFUSAL.bad_value });
    expect(await amendRowAction(amendInput())).toEqual({
      ok: false,
      reason: ROW_REFUSAL.bad_value,
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

/**
 * The three extras writes (Beta 1 G1 chunk 2w 2w8): beside the shared matrices, what those cannot
 * express. What the writer decides (the item, the amount by type, the day, the program) is
 * `db:verify`'s (`packages/db/scripts/verify/extras.ts`).
 */
describe('the extras actions (Beta 1 K9)', () => {
  const EXTRAS = [
    ['add', addExtraAction, addDayExtra, addExtraInput, EXTRA],
    ['add a distance', addExtraAction, addDayExtra, distanceInput, { ...EXTRA, unit: 'mi' }],
    ['remove', removeExtraAction, removeDayExtra, extraIdInput, { ...EXTRA, hiddenAt: HIDDEN_AT }],
    ['restore', restoreExtraAction, restoreDayExtra, extraIdInput, EXTRA],
  ] as const;

  it.each([
    ['sets with no amount', () => addExtraAction({ ...addExtraInput(), amount: undefined })],
    ['an amount with no sets', () => addExtraAction({ ...addExtraInput(), sets: undefined })],
    ['an amount of 0', () => addExtraAction({ ...addExtraInput(), amount: 0 })],
    ['a unit with no amount', () => addExtraAction({ ...distanceInput(), ...NO_NUMBERS })],
    ['a weight unit', () => addExtraAction({ ...distanceInput(), unit: 'lb' })],
    ['a unit the app does not have', () => addExtraAction({ ...distanceInput(), unit: 'km' })],
    ['no client id', () => addExtraAction({ ...addExtraInput(), clientId: undefined })],
    ['a day that is not a day', () => addExtraAction({ ...addExtraInput(), day: '2031-13-40' })],
    ['a remove with no client id', () => removeExtraAction(untickInput())],
    ['a restore with no client id', () => restoreExtraAction(untickInput())],
    ['not an object at all', () => addExtraAction('a string')],
  ])('%s is bad_value, and nothing is read or written', async (_label, call) => {
    expect(await call()).toEqual({ ok: false, reason: ROW_REFUSAL.bad_value });
    for (const [, , dal] of EXTRAS) expect(dal).not.toHaveBeenCalled();
    expect(getActiveLocalDay).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each(EXTRAS)(
    '%s: hands the DAL the parsed input and the zone’s today, answers field by field, and refreshes once',
    async (_label, action, dal, input, answer) => {
      vi.mocked(dal).mockResolvedValueOnce({ ...answer, name: 'never sent' } as never);
      // An origin or a load the client sends is not the contract's: dropped, never passed on.
      const sent = { ...input(), origins: { reps: VALUE_ORIGIN.copied }, weight: 100 };
      expect(await action(sent)).toEqual(answer);
      expect(vi.mocked(dal).mock.calls).toEqual([[input(), TODAY]]);
      expect(getProfileByPublicId).not.toHaveBeenCalled();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it.each(EXTRAS)(
    '🔴 %s for another household’s athlete: the DAL’s not_found passes through with no-session bytes, nothing refreshed',
    async (_label, action, dal, input) => {
      const FOREIGN_ATHLETE = '019826b4-0000-7000-8000-0000000000f1';
      vi.mocked(dal).mockResolvedValueOnce(ROW_NOT_FOUND);
      const foreign = await action({ ...input(), profilePublicId: FOREIGN_ATHLETE });
      expect(vi.mocked(dal).mock.calls[0]![0]).toEqual({
        ...input(),
        profilePublicId: FOREIGN_ATHLETE,
      });
      vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
      const noSession = await action(input());
      expect(JSON.stringify(foreign)).toBe(JSON.stringify(noSession));
      vi.mocked(checkMutationLimit).mockResolvedValueOnce({ allowed: false, reason: 'limited' });
      expect(await action(input())).toEqual({ ok: false, reason: ROW_REFUSAL.retry });
      expect(dal).toHaveBeenCalledTimes(1);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it('a full day passes through as limit_reached, and the page is read again: another phone filled it', async () => {
    for (const [, action, dal, input] of EXTRAS) {
      vi.mocked(refresh).mockClear();
      vi.mocked(dal).mockResolvedValueOnce({ ok: false, reason: ROW_REFUSAL.limit_reached });
      expect(await action(input())).toEqual({ ok: false, reason: ROW_REFUSAL.limit_reached });
      expect(refresh).toHaveBeenCalledTimes(1);
    }
  });

  it.each([
    ROW_REFUSAL.closed_day,
    ROW_REFUSAL.not_scheduled,
    ROW_REFUSAL.bad_value,
    ROW_REFUSAL.slot_taken,
  ])('the writer’s %s reaches the screen as it is, with nothing refreshed', async (reason) => {
    for (const [, action, dal, input] of EXTRAS) {
      vi.mocked(dal).mockResolvedValueOnce({ ok: false, reason });
      expect(await action(input())).toEqual({ ok: false, reason });
    }
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('Program order (FAM-1 15c)', () => {
  /** Distinct lower-case uuids, as many as asked. */
  const distinctIds = (n: number) =>
    Array.from({ length: n }, (_, i) => `019826b4-0000-7000-8000-${String(i).padStart(12, '0')}`);

  it.each([
    ['no programs', () => reorderProgramsAction({ ...orderInput(), programPublicIds: [] })],
    [
      'a program twice',
      () => reorderProgramsAction({ ...orderInput(), programPublicIds: [PROGRAM_A, PROGRAM_A] }),
    ],
    [
      'an athlete id that is not a uuid',
      () => reorderProgramsAction({ ...orderInput(), profilePublicId: 'x' }),
    ],
    [
      `${MAX_ORDER_PROGRAMS + 1} distinct ids, one past the cap`,
      () =>
        reorderProgramsAction({
          ...orderInput(),
          programPublicIds: distinctIds(MAX_ORDER_PROGRAMS + 1),
        }),
    ],
    ['not an object at all', () => reorderProgramsAction('a string')],
  ])('%s is invalid, and the DAL is not called', async (_label, call) => {
    expect(await call()).toEqual({ ok: false, reason: PROGRAM_REFUSAL.invalid });
    expect(reorderHouseholdPrograms).not.toHaveBeenCalled();
    expect(getActiveLocalDay).not.toHaveBeenCalled();
    expect(refreshAssignment).not.toHaveBeenCalled();
  });

  it(`${MAX_ORDER_PROGRAMS} distinct ids reach the DAL: the cap is the schema's, not lower`, async () => {
    const order = { ...orderInput(), programPublicIds: distinctIds(MAX_ORDER_PROGRAMS) };
    expect(await reorderProgramsAction(order)).toEqual({ ok: true });
    expect(vi.mocked(reorderHouseholdPrograms).mock.calls).toEqual([[order, TODAY]]);
  });

  it('hands the DAL the parsed input and the zone’s today, read in the action, and resolves no athlete', async () => {
    await reorderProgramsAction(orderInput());
    expect(getActiveLocalDay).toHaveBeenCalledTimes(1);
    expect(vi.mocked(reorderHouseholdPrograms).mock.calls).toEqual([[orderInput(), TODAY]]);
    // Household-addressed: the writer is the one check of the athlete (`lockAthletes`).
    expect(getProfileByPublicId).not.toHaveBeenCalled();
  });

  it('a success answers { ok: true } alone and refreshes the assignment for the parsed, lower-cased athlete id', async () => {
    vi.mocked(reorderHouseholdPrograms).mockResolvedValueOnce({ ok: true, extra: 1 } as never);
    const shouted = {
      profilePublicId: PROFILE_ID.toUpperCase(),
      programPublicIds: [PROGRAM_B.toUpperCase(), PROGRAM_A],
    };
    expect(await reorderProgramsAction(shouted)).toEqual({ ok: true });
    expect(vi.mocked(reorderHouseholdPrograms).mock.calls).toEqual([[orderInput(), TODAY]]);
    expect(vi.mocked(refreshAssignment).mock.calls).toEqual([[[PROFILE_ID]]]);
  });

  it.each([PROGRAM_REFUSAL.invalid, PROGRAM_REFUSAL.not_found, PROGRAM_REFUSAL.retry])(
    'the writer’s %s reaches the screen as it is, with nothing revalidated',
    async (reason) => {
      vi.mocked(reorderHouseholdPrograms).mockResolvedValueOnce({ ok: false, reason });
      expect(await reorderProgramsAction(orderInput())).toEqual({ ok: false, reason });
      expect(refreshAssignment).not.toHaveBeenCalled();
    },
  );

  /**
   * 🔴 **Another household's athlete id** (`write-path.md` invariant 13; `mutating-actions.ts`). What
   * this layer proves is the pass-through: the id reaches the DAL unchanged, and the writer's
   * `not_found` leaves with the no-session refusal's bytes, nothing revalidated. The DAL is mocked,
   * so the refusal itself is not proved here: that is `verifyReorderPrograms`'s "another household’s
   * athlete" row (`packages/db/scripts/verify/program.ts`), where lane P's `lockAthletes` finds no
   * such athlete in A's scope.
   */
  it('🔴 the writer’s not_found for a foreign athlete id passes through with no-session bytes; the id reaches the DAL unchanged', async () => {
    const FOREIGN_ATHLETE = '019826b4-0000-7000-8000-0000000000f1';
    vi.mocked(reorderHouseholdPrograms).mockResolvedValueOnce(ORDER_NOT_FOUND);
    const foreign = await reorderProgramsAction({
      ...orderInput(),
      profilePublicId: FOREIGN_ATHLETE,
    });
    expect(vi.mocked(reorderHouseholdPrograms).mock.calls[0]![0]).toEqual({
      ...orderInput(),
      profilePublicId: FOREIGN_ATHLETE,
    });
    vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
    const noSession = await reorderProgramsAction(orderInput());
    expect(foreign).toEqual(noSession);
    expect(JSON.stringify(foreign)).toBe(JSON.stringify(noSession));
    expect(refreshAssignment).not.toHaveBeenCalled();
  });
});
