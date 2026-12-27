import {
  PROGRAM_REFUSAL,
  ROW_REFUSAL,
  TRANSPORT_REFUSALS,
  type ProgramResult,
  type RowResult,
} from '@mat-plan/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

// The three boundaries every action test repeats, from one module (Beta 1 chunk 0, PR 6).
const boundaries = await vi.hoisted(() => import('@/test/action-boundaries'));
vi.mock('next/cache', () => boundaries.nextCache());
vi.mock('next/navigation', () => boundaries.nextNavigation());
vi.mock('@/lib/dal/session', () => ({
  sessionUserOrNull: vi.fn(async () => ({ userId: PRINCIPAL })),
}));
vi.mock('@/lib/rate-limit', (importOriginal) => boundaries.rateLimit(importOriginal));
vi.mock('@/lib/dal/profiles', () => ({
  getProfileByPublicId: vi.fn(async () => ({ id: PROFILE_ID })),
}));

import { revalidatePath } from 'next/cache';

import type { ActionState } from '@/app/p/[profileId]/action-state';
import { ACTION_SCOPE, type ActionRegistry } from '@/app/p/[profileId]/mutating-actions';
import { enterMutation } from '@/app/p/mutation-entry';
import { NO_PROFILE_LOG } from '@/lib/constants';
import { getProfileByPublicId } from '@/lib/dal/profiles';
import { sessionUserOrNull } from '@/lib/dal/session';
import { checkMutationLimit, ROW_WRITE_RATE_LIMIT } from '@/lib/rate-limit';

import {
  assertRefusesInvalidBody,
  assertReplayAnswersAlike,
  describeMatrixRows,
  writer,
  type BodyRowContext,
  type WriterSet,
} from './action-matrix';

/**
 * 🔴 **The matrices drive an action that speaks the FAM-1 contract** (contract change C7).
 *
 * Until C7 the matrix called every action as `(state, formData)` and compared `{ ok, error }`. The
 * first real contract actions (the program builder's, the day page's row writes) take one typed
 * input and resolve a `ProgramResult` or a `RowResult`, so they could not have run the mandatory
 * unauth, rate-limit and wrong-owner rows at all.
 *
 * No such action exists yet, and a `'use server'` fixture would be a real public endpoint. So the
 * three actions below are plain functions in this file that enter through the **real**
 * `enterMutation` (its dependencies are mocked, as in every module's own test) and are driven by
 * `describeMatrixRows`, the same rows `describeActionMatrices` registers for a module. One is
 * profile-addressed and resolves a `RowResult` under the row-write limit, one is
 * household-addressed and resolves a `ProgramResult`, and one is a form action, so a module that
 * holds both envelopes is covered too.
 *
 * ⚠️ What this cannot show is the three checks that tie the rows to a module on disk; those run in
 * every real module's test and are unchanged.
 */
const PRINCIPAL = 'user_wellShapedButNotTheFixture00';
const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const PROGRAM_ID = '019826b4-0000-7000-8000-0000000000a1';
const ENTRY_ID = '019826b4-0000-7000-8000-0000000000e1';

/** The writers, standing in for a module's mocked DAL. `false` is "no household, or not yours". */
const writeRow = vi.fn(async (_profileId: string, _value: number) => ENTRY_ID);
const renameProgram = vi.fn(async (_programId: string, _name: string): Promise<boolean> => true);
const saveNote = vi.fn(async (_profileId: string, _note: string) => undefined);

/** Profile-addressed, a `RowResult`, counted against the row-write limit. */
async function logRowAction(input: { profilePublicId: string; value: number }): Promise<RowResult> {
  const entry = await enterMutation(TRANSPORT_REFUSALS, ROW_WRITE_RATE_LIMIT);
  if (!entry.ok) return entry;
  if (!Number.isFinite(input.value)) return { ok: false, reason: ROW_REFUSAL.bad_value };
  const profile = await getProfileByPublicId(input.profilePublicId);
  if (!profile) return { ok: false, reason: ROW_REFUSAL.not_found };
  const entryPublicId = await writeRow(input.profilePublicId, input.value);
  revalidatePath(`/p/${input.profilePublicId}`);
  return { ok: true, entryPublicId, values: { quantities: [] } };
}

/** Household-addressed (it names a program, not a profile), a `ProgramResult`, the default limit. */
async function renameProgramAction(input: {
  programPublicId: string;
  name: string;
}): Promise<ProgramResult> {
  const entry = await enterMutation(TRANSPORT_REFUSALS);
  if (!entry.ok) return entry;
  if (!input.name.trim()) return { ok: false, reason: PROGRAM_REFUSAL.invalid };
  const renamed = await renameProgram(input.programPublicId, input.name);
  if (!renamed) return { ok: false, reason: PROGRAM_REFUSAL.not_found };
  revalidatePath('/programs');
  return { ok: true };
}

/** A form action beside them: one registry may hold both envelopes. */
async function saveNoteAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const entry = await enterMutation(NO_PROFILE_LOG);
  if (!entry.ok) return entry;
  const profileId = String(formData.get('profileId') ?? '');
  const note = String(formData.get('note') ?? '');
  if (!note) return { ok: false, error: 'Write a note.' };
  const profile = await getProfileByPublicId(profileId);
  if (!profile) return { ok: false, error: NO_PROFILE_LOG };
  await saveNote(profileId, note);
  revalidatePath(`/p/${profileId}`);
  return { ok: true, error: null };
}

const REGISTRY = {
  logRowAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.profile },
  renameProgramAction: { refusal: TRANSPORT_REFUSALS, scope: ACTION_SCOPE.household },
  saveNoteAction: { refusal: NO_PROFILE_LOG, scope: ACTION_SCOPE.profile },
} as const satisfies ActionRegistry;

const rowInput = () => ({ profilePublicId: PROFILE_ID, value: 30 });
const renameInput = () => ({ programPublicId: PROGRAM_ID, name: 'Strength' });
const noteBody = () => {
  const fd = new FormData();
  fd.append('profileId', PROFILE_ID);
  fd.append('note', 'felt strong');
  return fd;
};

beforeEach(() => vi.clearAllMocks());

describeMatrixRows(
  {
    registry: REGISTRY,
    profileId: PROFILE_ID,
    principal: PRINCIPAL,
    bindings: {
      logRowAction: {
        fn: logRowAction,
        writers: [writer(writeRow, ENTRY_ID)],
        invalid: {
          key: 'value',
          value: Number.NaN,
          answer: { ok: false, reason: ROW_REFUSAL.bad_value },
        },
        limit: ROW_WRITE_RATE_LIMIT,
      },
      renameProgramAction: {
        fn: renameProgramAction,
        writers: [writer(renameProgram, true)],
        invalid: {
          key: 'name',
          value: ' ',
          answer: { ok: false, reason: PROGRAM_REFUSAL.invalid },
        },
        scopeMiss: () => renameProgram.mockResolvedValueOnce(false),
      },
      saveNoteAction: {
        fn: saveNoteAction,
        writers: [writer(saveNote)],
        invalid: { key: 'note', value: undefined, answer: { ok: false, error: 'Write a note.' } },
      },
    },
    validBody: {
      logRowAction: rowInput,
      renameProgramAction: renameInput,
      saveNoteAction: noteBody,
    },
  },
  'actions that speak the FAM-1 contract (defined in this test)',
  () => {},
  // No fixture body carries a clientId, so every writer is pinned and none is replayed here; the
  // replay row's own fixtures are below.
  async () => ({
    pinned: [writeRow, renameProgram, saveNote],
    moduleMocks: [writeRow, renameProgram, saveNote],
  }),
);

/**
 * 🔴 **The two DX-21 rows can fail** (the bad body, and the replay). Each fixture below breaks ONE
 * thing a real action could get wrong, and the row is run on it directly and must throw. The last
 * one is the shape a real module has, and must pass: its writer's module also holds a read, which
 * runs after zod and with no `clientId`.
 *
 * The stand-in writer module: `logSet` is its pinned writer, `readLastSet` a read beside it.
 */
const logSet = vi.fn(
  async (_input: { profilePublicId: string; clientId: string; reps: number }) => ({
    entryPublicId: ENTRY_ID,
    existed: false,
  }),
);
const readLastSet = vi.fn(async (_profilePublicId: string) => 5);
const SET_WRITERS: WriterSet = { pinned: [logSet], moduleMocks: [logSet, readLastSet] };

const setInputSchema = z.object({
  profilePublicId: z.string().min(1),
  clientId: z.string().min(1),
  reps: z.number().int().positive(),
});
const CLIENT_ID = '019826b4-0000-7000-8000-0000000000c1';
const setInput = () => ({ profilePublicId: PROFILE_ID, clientId: CLIENT_ID, reps: 5 });
const BAD_VALUE: RowResult = { ok: false, reason: ROW_REFUSAL.bad_value };

/**
 * Enter, parse, resolve the profile, then the writer: the order the rows require. `mint` re-mints the
 * clientId; `refuseReplay` turns the writer's `existed: true` into a different answer.
 */
async function parseThenWrite(
  input: unknown,
  broken: { mint?: true; refuseReplay?: true } = {},
): Promise<RowResult> {
  const entry = await enterMutation(TRANSPORT_REFUSALS);
  if (!entry.ok) return entry;
  const parsed = setInputSchema.safeParse(input);
  if (!parsed.success) return BAD_VALUE;
  if (!(await getProfileByPublicId(parsed.data.profilePublicId))) {
    return { ok: false, reason: ROW_REFUSAL.not_found };
  }
  await readLastSet(parsed.data.profilePublicId);
  const clientId = broken.mint ? crypto.randomUUID() : parsed.data.clientId;
  const written = await logSet({ ...parsed.data, clientId });
  if (broken.refuseReplay && written.existed) return { ok: false, reason: ROW_REFUSAL.slot_taken };
  return { ok: true, entryPublicId: written.entryPublicId, values: { quantities: [] } };
}

/** Household-addressed, so the bad-body row's first failure is the writer module's, not the lookup. */
async function noParseAction(input: unknown): Promise<RowResult> {
  const entry = await enterMutation(TRANSPORT_REFUSALS);
  if (!entry.ok) return entry;
  const written = await logSet(input as z.infer<typeof setInputSchema>);
  return { ok: true, entryPublicId: written.entryPublicId, values: { quantities: [] } };
}

async function readBeforeParseAction(input: unknown): Promise<RowResult> {
  const entry = await enterMutation(TRANSPORT_REFUSALS);
  if (!entry.ok) return entry;
  await readLastSet(PROFILE_ID);
  const parsed = setInputSchema.safeParse(input);
  if (!parsed.success) return BAD_VALUE;
  const written = await logSet(parsed.data);
  return { ok: true, entryPublicId: written.entryPublicId, values: { quantities: [] } };
}

/** The context the two rows are handed for one fixture, with `reps` as the key zod refuses. */
const fixture = (
  action: (input: unknown) => Promise<RowResult>,
  scope: BodyRowContext['scope'] = ACTION_SCOPE.profile,
): BodyRowContext => ({
  name: action.name,
  action: (body) => action(body),
  binding: {
    fn: action,
    writers: [writer(logSet, { entryPublicId: ENTRY_ID, existed: true })],
    invalid: { key: 'reps', value: 'many', answer: BAD_VALUE },
  },
  validBody: setInput,
  scope,
  writers: SET_WRITERS,
});

describe('the bad-body and replay rows fail an action that gets either wrong (DX-21)', () => {
  it('a bad body that reaches a writer, because nothing parsed it', async () => {
    await expect(
      assertRefusesInvalidBody(fixture(noParseAction, ACTION_SCOPE.household)),
    ).rejects.toThrow(/nothing in a writer's module runs before zod/);
    expect(logSet).toHaveBeenCalled();
  });

  it('a writer module read before the parse, even though the parse then refuses', async () => {
    await expect(
      assertRefusesInvalidBody(fixture(readBeforeParseAction, ACTION_SCOPE.household)),
    ).rejects.toThrow(/nothing in a writer's module runs before zod/);
    expect(logSet).not.toHaveBeenCalled();
  });

  it('a clientId minted afresh instead of the body’s', async () => {
    await expect(
      assertReplayAnswersAlike(fixture((input) => parseThenWrite(input, { mint: true }))),
    ).rejects.toThrow(/the writer's clientId is the body's/);
  });

  it('a replay answered differently from the first call', async () => {
    await expect(
      assertReplayAnswersAlike(fixture((input) => parseThenWrite(input, { refuseReplay: true }))),
    ).rejects.toThrow(/the replay answers like the first call/);
  });

  it('passes an action that parses first, and reads its writer’s module after, without a clientId', async () => {
    const ok = fixture((input) => parseThenWrite(input));
    await assertRefusesInvalidBody(ok);
    await assertReplayAnswersAlike(ok);
    expect(readLastSet).toHaveBeenCalledTimes(1);
    expect(readLastSet).toHaveBeenCalledWith(PROFILE_ID);
  });
});

/**
 * The rows above assert through the registry. These say the same three answers in literals, once,
 * so the words themselves are pinned where an action author reads them.
 */
describe('what a contract action answers before its own work', () => {
  it('no session: `not_found`, in the contract envelope, and nothing was read or written', async () => {
    vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
    expect(await logRowAction(rowInput())).toEqual({ ok: false, reason: 'not_found' });
    expect(checkMutationLimit).not.toHaveBeenCalled();
    expect(getProfileByPublicId).not.toHaveBeenCalled();
    expect(writeRow).not.toHaveBeenCalled();
  });

  it('over the limit: `retry`, and nothing was read or written', async () => {
    vi.mocked(checkMutationLimit).mockResolvedValueOnce({ allowed: false, reason: 'limited' });
    expect(await renameProgramAction(renameInput())).toEqual({ ok: false, reason: 'retry' });
    expect(renameProgram).not.toHaveBeenCalled();
  });

  it('a profile from another household: the same bytes as no session', async () => {
    vi.mocked(getProfileByPublicId).mockResolvedValueOnce(null);
    const foreign = await logRowAction(rowInput());
    vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
    expect(foreign).toEqual(await logRowAction(rowInput()));
    expect(writeRow).not.toHaveBeenCalled();
  });

  it('a bad input is the action’s own answer, after the entry: it still costs a limiter call', async () => {
    expect(await logRowAction({ profilePublicId: PROFILE_ID, value: Number.NaN })).toEqual({
      ok: false,
      reason: 'bad_value',
    });
    expect(checkMutationLimit).toHaveBeenCalledTimes(1);
    expect(writeRow).not.toHaveBeenCalled();
  });
});
