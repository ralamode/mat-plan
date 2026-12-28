import assert from 'node:assert/strict';

import {
  addDays,
  HOUSEHOLD_ROLE,
  LOOK_AHEAD_DAYS,
  MISSED_MOVE_WINDOW_DAYS,
  type MoveWorkoutResult,
  newId,
  PROGRAM_REFUSAL,
  ROW_REFUSAL,
  type RowRefusal,
  WEEKDAYS,
} from '@mat-plan/shared';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { decideMove } from '@mat-plan/shared/program/schedule-rules';
import { and, asc, eq, sql } from 'drizzle-orm';

import { schema } from '../../src/client';
import { resolveDayPlan } from '../../src/queries/day/day-plan';
import { scheduleFacts } from '../../src/queries/program/schedule-facts';
import { amendRow } from '../../src/writers/day/amend-row';
import { untickRow } from '../../src/writers/day/log-row';
import { moveWorkout, putOn, takeOff } from '../../src/writers/program';
import { SCHEDULE_HISTORY_HOURS } from '../../src/writers/program/purge-schedule';
import {
  expectOk,
  PROGRAM_ROW_FIXTURE_DAY as DAY,
  programRowFixture,
  type ProgramRowFixture,
  type Settled,
  settle,
} from './day';
import { asDb, asTx, lockTimeoutSetBy, rolledBack, type VerifyTx } from './harness';

/**
 * **Move day** (Beta 1 G1 chunk 2w, 2w6; spec P2 to P4, K6, K14): the writer, the ✓ that follows it,
 * the 48-hour purge every schedule write ends with, and the facts they and the pages judge by. What a
 * move may do is `decideMove`'s, proved in `packages/shared`; here is what the database stores, whose
 * rows it reads, and what it leaves alone. Two writes at once are `../concurrency/moves.ts`.
 *
 * The fixture is the row writer's (`programRowFixture`): W1 is due on Monday and Sunday, W2 on Monday,
 * and the athlete trains every weekday. Every proof runs in its own transaction, rolled back.
 */
export async function verifyMoveWorkout(): Promise<void> {
  await verifyMoveStores();
  await verifyMoveHome();
  await verifyWhoseMove();
  await verifyRetryOutlivesTheWorkout();
  await verifyStartedStays();
  await verifyRowsFollowMoves();
  await verifyScheduleHistoryPurged();
  await verifyFactsAreBounded();
  await verifyFactsStayInTheHousehold();
  await verifyPagesJudgeByToday();
}

const T = 'G1 2w6';
const WEDNESDAY = addDays(DAY, 2);
const THURSDAY = addDays(DAY, 3);
const LOGIN = 'user_verify_2w6';

type MoveInput = {
  clientId?: string;
  profilePublicId?: string;
  workoutPublicId?: string;
  firstDueDay?: string;
  toDay: string;
  reason?: string;
};

/** A move in H's scope with defaults: the athlete's W2, due on the proof day, by a login of nobody. */
function mover(tx: VerifyTx, f: ProgramRowFixture) {
  return (
    input: MoveInput,
    { today = DAY, scope = f.H_SCOPE, clerkUserId = LOGIN } = {},
  ): Promise<MoveWorkoutResult | { threw: string }> =>
    moveWorkout(
      asTx(tx),
      scope,
      {
        clientId: newId(),
        profilePublicId: f.athlete.publicId,
        workoutPublicId: f.w2.publicId,
        firstDueDay: DAY,
        ...input,
      },
      { today, movedBy: { clerkUserId } },
    ).catch((error: unknown) => ({ threw: String(error) }));
}

const moved = (fromDay: string, toDay: string) => ({ ok: true, fromDay, toDay });
const refused = (reason: string) => ({ ok: false, reason });

/** Every move row, oldest first, with whether each stamp is set. */
async function rows(tx: VerifyTx) {
  const m = schema.workoutMoves;
  const all = await tx.select().from(m).orderBy(asc(m.id));
  return all.map((r) => ({
    changeId: r.changeId,
    profileId: r.profileId,
    assignmentId: r.assignmentId,
    workoutId: r.workoutId,
    firstDueDay: r.firstDueDay,
    fromDay: r.fromDay,
    toDay: r.toDay,
    reason: r.reason,
    movedBy: r.movedBy,
    superseded: r.supersededAt !== null,
    supersededByChangeId: r.supersededByChangeId,
    cleared: r.clearedAt !== null,
    clearedByClientId: r.clearedByClientId,
  }));
}

async function member(tx: VerifyTx, householdId: number, clerkUserId: string, deleted = false) {
  const [row] = await tx
    .insert(schema.householdMembers)
    .values({
      publicId: newId(),
      householdId,
      clerkUserId,
      role: HOUSEHOLD_ROLE.owner,
      deletedAt: deleted ? new Date() : null,
    })
    .returning({ id: schema.householdMembers.id });
  return row!.id;
}

async function householdOf(tx: VerifyTx, profileId: number) {
  const [row] = await tx
    .select({ householdId: schema.profiles.householdId })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, profileId));
  return row!.householdId!;
}

/** A move row planted by hand: an age or an owner the writer never makes. */
async function plantMove(
  tx: VerifyTx,
  f: ProgramRowFixture,
  over: Partial<typeof schema.workoutMoves.$inferInsert> & { firstDueDay: string; toDay: string },
) {
  const changeId = newId();
  await tx.insert(schema.workoutMoves).values({
    changeId,
    profileId: f.athlete.id,
    assignmentId: f.athleteOnBlock,
    workoutId: f.w2.id,
    fromDay: over.firstDueDay,
    ...over,
  });
  return changeId;
}

async function verifyMoveStores(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const move = mover(tx, f);
    const by = await member(tx, await householdOf(tx, f.athlete.id), LOGIN);
    const first = newId();
    const { set, result } = await lockTimeoutSetBy(tx, () =>
      move({ clientId: first.toUpperCase(), toDay: WEDNESDAY, reason: 'rest' }),
    );
    assert.deepEqual(result, moved(DAY, WEDNESDAY), `${T}: a move answers its two days`);
    assert.ok(set, `${T}: a move bounds its lock waits (lock_timeout)`);
    const firstRow = {
      changeId: first,
      profileId: f.athlete.id,
      assignmentId: f.athleteOnBlock,
      workoutId: f.w2.id,
      firstDueDay: DAY,
      fromDay: DAY,
      toDay: WEDNESDAY,
      reason: 'rest',
      movedBy: by,
      superseded: false,
      supersededByChangeId: null,
      cleared: false,
      clearedByClientId: null,
    };
    assert.deepEqual(
      await rows(tx),
      [firstRow],
      `${T}: a move stores one row, with the login's membership`,
    );
    assert.deepEqual(
      await move({ clientId: first, toDay: WEDNESDAY, reason: 'rest' }),
      moved(DAY, WEDNESDAY),
      `${T}: a retried move answers the same receipt`,
    );
    assert.deepEqual(await rows(tx), [firstRow], `${T}: a retried move writes nothing`);

    const second = newId();
    assert.deepEqual(
      await move({ clientId: second, toDay: THURSDAY }),
      moved(WEDNESDAY, THURSDAY),
      `${T}: a second move leaves from where the workout is`,
    );
    assert.deepEqual(
      await rows(tx),
      [
        { ...firstRow, superseded: true, supersededByChangeId: second },
        { ...firstRow, changeId: second, fromDay: WEDNESDAY, toDay: THURSDAY, reason: null },
      ],
      `${T}: a second move marks the first superseded and stores its own`,
    );

    const before = await rows(tx);
    assert.deepEqual(
      await move({ toDay: THURSDAY }),
      moved(THURSDAY, THURSDAY),
      `${T}: a move to the day it is on succeeds`,
    );
    for (const bad of [
      { toDay: 'Thursday' },
      { toDay: THURSDAY, workoutPublicId: '7' },
      { toDay: WEDNESDAY, reason: 'tired' },
    ]) {
      assert.deepEqual(
        await move(bad),
        refused(PROGRAM_REFUSAL.invalid),
        `${T}: a body of the wrong shape is invalid`,
      );
    }
    assert.deepEqual(await rows(tx), before, `${T}: a no-op and a refused body write nothing`);
    assert.ok(
      'threw' in (await move({ toDay: WEDNESDAY }, { today: 'today' })),
      `${T}: a today that is no day throws`,
    );
  });

  // Who moved it is this household's live member of that login, or nobody.
  for (const [what, plant] of [
    ['no member', async () => {}],
    [
      'a member of another household',
      async (tx: VerifyTx, f: ProgramRowFixture) =>
        void (await member(tx, await householdOf(tx, f.foreigner.id), LOGIN)),
    ],
    [
      'a member who was removed',
      async (tx: VerifyTx, f: ProgramRowFixture) =>
        void (await member(tx, await householdOf(tx, f.athlete.id), LOGIN, true)),
    ],
    [
      'a login other than the member’s',
      async (tx: VerifyTx, f: ProgramRowFixture) =>
        void (await member(tx, await householdOf(tx, f.athlete.id), `${LOGIN}_other`)),
    ],
  ] as const) {
    await rolledBack(async (tx) => {
      const f = await programRowFixture(tx);
      await plant(tx, f);
      assert.deepEqual(await mover(tx, f)({ toDay: WEDNESDAY }), moved(DAY, WEDNESDAY));
      assert.deepEqual(
        (await rows(tx)).map((r) => r.movedBy),
        [null],
        `${T}: a move by ${what} stores nobody as who moved it`,
      );
    });
  }
  console.log(`✓ ${T}: a move stores one active row and who moved it; a retry writes nothing`);
}

async function verifyMoveHome(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const move = mover(tx, f);
    await member(tx, await householdOf(tx, f.athlete.id), LOGIN);
    const [first, second, home, third, homeAgain] = [newId(), newId(), newId(), newId(), newId()];
    await move({ clientId: first, toDay: WEDNESDAY, reason: 'rest' });
    await move({ clientId: second, toDay: THURSDAY, reason: 'travel' });
    assert.deepEqual(
      (await rows(tx)).map((r) => [r.reason, r.movedBy !== null]),
      [
        ['rest', true],
        ['travel', true],
      ],
      `${T} calibration: both moves hold a reason and who moved it`,
    );
    assert.deepEqual(
      await move({ clientId: home, toDay: DAY }),
      moved(THURSDAY, DAY),
      `${T}: a move home answers the day it left`,
    );
    const bare = { cleared: true, reason: null, movedBy: null };
    const shown = async () =>
      (await rows(tx)).map(({ changeId, cleared, clearedByClientId, reason, movedBy }) => ({
        changeId,
        cleared,
        clearedByClientId,
        reason,
        movedBy,
      }));
    const chain = [
      { changeId: first, clearedByClientId: home, ...bare },
      { changeId: second, clearedByClientId: home, ...bare },
    ];
    assert.deepEqual(
      await shown(),
      chain,
      `${T}: a move home clears the whole chain, with no reason and nobody left on it`,
    );
    assert.deepEqual(
      [
        await move({ clientId: home, toDay: DAY }),
        await move({ clientId: first, toDay: WEDNESDAY }),
      ],
      [moved(THURSDAY, DAY), refused(PROGRAM_REFUSAL.moved_home)],
      `${T}: a retried move home answers again, and a retry of the move it cleared says moved home`,
    );
    // Moved and brought home once more: the first move home keeps its own marks.
    await move({ clientId: third, toDay: WEDNESDAY });
    await move({ clientId: homeAgain, toDay: DAY });
    assert.deepEqual(
      await shown(),
      [...chain, { changeId: third, clearedByClientId: homeAgain, ...bare }],
      `${T}: a second move home leaves the first one's marks`,
    );
  });
  console.log(`✓ ${T}: a move home clears its chain, drops the reason and who moved it`);
}

/** D9: an id that is not theirs is `not_found`, and nothing is written. */
async function verifyWhoseMove(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const move = mover(tx, f);
    const foreign = { profilePublicId: f.foreigner.publicId, workoutPublicId: f.fw.publicId };
    for (const [what, input, opts] of [
      ['another household’s athlete', { profilePublicId: f.foreigner.publicId }, {}],
      ['another household’s workout', { workoutPublicId: f.fw.publicId }, {}],
      ['another household’s athlete and workout', foreign, {}],
      ['this household’s athlete, from another', {}, { scope: f.F_SCOPE }],
      ['an athlete who is nobody', { profilePublicId: newId() }, {}],
      ['a workout that is nothing', { workoutPublicId: newId() }, {}],
      ['an athlete on another program', { profilePublicId: f.elsewhere.publicId }, {}],
    ] as const) {
      assert.deepEqual(
        await move({ toDay: WEDNESDAY, ...input }, opts),
        refused(PROGRAM_REFUSAL.not_found),
        `${T}: a move of ${what} is not_found`,
      );
    }
    assert.deepEqual(await rows(tx), [], `${T}: a move that is not theirs writes nothing`);

    // An id already on someone else's move: no replay of theirs, and nothing kept of this one.
    const theirs = newId();
    assert.deepEqual(
      await move({ clientId: theirs, ...foreign, toDay: WEDNESDAY }, { scope: f.F_SCOPE }),
      moved(DAY, WEDNESDAY),
      `${T} calibration: the other household moves its own`,
    );
    const siblings = newId();
    await move({ clientId: siblings, profilePublicId: f.sibling.publicId, toDay: WEDNESDAY });
    await move({ toDay: WEDNESDAY });
    const before = await rows(tx);
    assert.equal(before.length, 3, `${T} calibration: three athletes each hold a move`);
    for (const clientId of [theirs, siblings]) {
      assert.deepEqual(
        await move({ clientId, toDay: THURSDAY }),
        refused(PROGRAM_REFUSAL.not_found),
        `${T}: a move under an id someone else's move holds is not_found`,
      );
    }
    assert.deepEqual(
      await rows(tx),
      before,
      `${T}: a refused id leaves every move as it was, the superseded mark included`,
    );
  });
  console.log(`✓ ${T}: a move names only this household's athlete and that athlete's own workout`);
}

async function verifyRetryOutlivesTheWorkout(): Promise<void> {
  const deletedAt = new Date();
  for (const [what, hide] of [
    [
      'a hidden workout',
      (tx: VerifyTx, f: ProgramRowFixture) =>
        tx.update(schema.workouts).set({ deletedAt }).where(eq(schema.workouts.id, f.w2.id)),
    ],
    [
      'a hidden program',
      (tx: VerifyTx, f: ProgramRowFixture) =>
        tx
          .update(schema.programBlocks)
          .set({ deletedAt })
          .where(eq(schema.programBlocks.id, f.w2.blockId)),
    ],
    [
      'an archived athlete',
      (tx: VerifyTx, f: ProgramRowFixture) =>
        tx
          .update(schema.profiles)
          .set({ archivedAt: deletedAt })
          .where(eq(schema.profiles.id, f.athlete.id)),
    ],
    [
      'a workout whose start was removed',
      (tx: VerifyTx, f: ProgramRowFixture) =>
        tx
          .update(schema.programAssignments)
          .set({ deletedAt })
          .where(eq(schema.programAssignments.id, f.athleteOnBlock)),
    ],
  ] as const) {
    await rolledBack(async (tx) => {
      const f = await programRowFixture(tx);
      const move = mover(tx, f);
      const clientId = newId();
      await move({ clientId, toDay: WEDNESDAY });
      await hide(tx, f);
      assert.deepEqual(
        await move({ clientId, toDay: WEDNESDAY }),
        moved(DAY, WEDNESDAY),
        `${T}: a retry of a move of ${what} still answers its receipt`,
      );
      assert.deepEqual(
        await move({ toDay: THURSDAY }),
        refused(PROGRAM_REFUSAL.not_found),
        `${T}: a new move of ${what} is not_found`,
      );
      assert.equal((await rows(tx)).length, 1, `${T}: neither writes a row (${what})`);
    });
  }
  console.log(
    `✓ ${T}: a retry finds its move after the workout, program, athlete or start is put away`,
  );
}

/** Invariant: no move is superseded or cleared while its destination holds a set, live or un-ticked. */
async function verifyStartedStays(): Promise<void> {
  for (const unticked of [false, true]) {
    await rolledBack(async (tx) => {
      const f = await programRowFixture(tx);
      const move = mover(tx, f);
      await move({ toDay: WEDNESDAY });
      const at = { workoutPublicId: f.w2.publicId, day: WEDNESDAY };
      const logged = expectOk(
        await f.tick({ prescriptionPublicId: f.p.w2.publicId, ...at }, WEDNESDAY),
        `${T}: a ✓ on the day a workout was moved to saves`,
      );
      if (unticked)
        expectOk(
          await untickOn(tx, f, logged.entryPublicId, WEDNESDAY),
          `${T}: a set on the day its workout was moved to un-ticks`,
        );
      const before = await rows(tx);
      for (const toDay of [DAY, THURSDAY]) {
        assert.deepEqual(
          await move({ toDay }, { today: WEDNESDAY }),
          refused(PROGRAM_REFUSAL.started),
          `${T}: a workout with ${unticked ? 'an un-ticked' : 'a logged'} set stays where it was moved`,
        );
      }
      assert.deepEqual(
        await rows(tx),
        before,
        `${T}: a refused move of a started workout marks nothing`,
      );
    });
  }
  console.log(`✓ ${T}: a started workout is neither moved on nor moved home`);
}

const untickOn = (tx: VerifyTx, f: ProgramRowFixture, entryPublicId: string, day: string) =>
  settle(
    untickRow(asDb(tx), {
      scope: f.H_SCOPE,
      today: day,
      input: { profilePublicId: f.athlete.publicId, day, entryPublicId },
    }),
  );

/** P4: the ✓ follows the move; an un-tick and a Change work on the day it landed on. */
async function verifyRowsFollowMoves(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const move = mover(tx, f);
    const refusedRow = (r: Settled, reason: RowRefusal, title: string) =>
      assert.deepEqual(r, { ok: false, reason }, `${title} — got ${JSON.stringify(r)}`);
    const tickOn = (day: string, over = {}) =>
      f.tick(
        { prescriptionPublicId: f.p.w2.publicId, workoutPublicId: f.w2.publicId, day, ...over },
        WEDNESDAY,
      );
    refusedRow(
      await tickOn(WEDNESDAY),
      ROW_REFUSAL.not_scheduled,
      `${T} calibration: a ✓ on a day the workout isn't due is not_scheduled`,
    );
    await move({ toDay: WEDNESDAY });
    // Yesterday relative to the ✓s below is Tuesday, so Monday is tried as its own today.
    refusedRow(
      await f.tick({ prescriptionPublicId: f.p.w2.publicId, workoutPublicId: f.w2.publicId }, DAY),
      ROW_REFUSAL.not_scheduled,
      `${T}: a ✓ on the day a workout was moved away from is not_scheduled`,
    );
    refusedRow(
      await tickOn(WEDNESDAY, { profilePublicId: f.sibling.publicId }),
      ROW_REFUSAL.not_scheduled,
      `${T}: another athlete's move doesn't make the workout due`,
    );
    const logged = expectOk(await tickOn(WEDNESDAY), `${T}: a ✓ on the day it was moved to saves`);
    expectOk(
      await settle(
        amendRow(asDb(tx), {
          scope: f.H_SCOPE,
          today: WEDNESDAY,
          input: {
            profilePublicId: f.athlete.publicId,
            entryPublicId: logged.entryPublicId,
            values: { quantities: [] },
          },
        }),
      ),
      `${T}: a Change on the day it was moved to saves`,
    );
    expectOk(
      await untickOn(tx, f, logged.entryPublicId, WEDNESDAY),
      `${T}: an un-tick on the day it was moved to saves`,
    );
    refusedRow(
      await f.tick(
        {
          prescriptionPublicId: f.p.check.publicId,
          profilePublicId: f.takenOff.publicId,
        },
        DAY,
      ),
      ROW_REFUSAL.program_changed,
      `${T}: an athlete off the program is still told program_changed`,
    );
  });
  console.log(`✓ ${T}: the ✓, the un-tick and Change follow a moved workout to its day`);
}

/** The shared purge, once for each write that calls it: 48 hours, this athlete's, history only. */
async function verifyScheduleHistoryPurged(): Promise<void> {
  const callers = {
    'Move day': (tx: VerifyTx, f: ProgramRowFixture) => mover(tx, f)({ toDay: WEDNESDAY }),
    'Put on': async (tx: VerifyTx, f: ProgramRowFixture, programs: Programs) =>
      putOn(
        asTx(tx),
        f.H_SCOPE,
        {
          programPublicId: programs.other,
          profilePublicIds: [f.athlete.publicId],
          from: DAY,
          weekdays: [...WEEKDAYS],
        },
        DAY,
      ),
    'Take off': async (tx: VerifyTx, f: ProgramRowFixture, programs: Programs) =>
      takeOff(
        asTx(tx),
        f.H_SCOPE,
        { programPublicId: programs.own, profilePublicId: f.athlete.publicId },
        DAY,
      ),
    'Take off (a start removed)': async (
      tx: VerifyTx,
      f: ProgramRowFixture,
      programs: Programs,
    ) => {
      await tx
        .update(schema.programAssignments)
        .set({ activeFrom: DAY })
        .where(eq(schema.programAssignments.id, f.athleteOnBlock));
      return takeOff(
        asTx(tx),
        f.H_SCOPE,
        { programPublicId: programs.own, profilePublicId: f.athlete.publicId },
        DAY,
      );
    },
  };
  const hoursAgo = (hours: number) => sql`now() - make_interval(hours => ${hours})`;
  assert.equal(SCHEDULE_HISTORY_HOURS, 48, `${T}: history is kept 48 hours`);
  for (const [name, call] of Object.entries(callers)) {
    await rolledBack(async (tx) => {
      const f = await programRowFixture(tx);
      const d = schema.programAssignmentWeekdays;
      const siblingOn = await assignmentOf(tx, f.sibling.id, f.w2.blockId);
      const cleared = async (hours: number, over = {}) =>
        plantMove(tx, f, {
          firstDueDay: addDays(DAY, -21),
          toDay: addDays(DAY, -20),
          clearedAt: hoursAgo(hours) as unknown as Date,
          clearedByClientId: newId(),
          ...over,
        });
      const theirs = { profileId: f.sibling.id, assignmentId: siblingOn };
      const kept = [
        await cleared(47),
        await cleared(49, theirs),
        // Old, and still history something reads: a superseded move not moved home, and its active one.
        await plantMove(tx, f, {
          firstDueDay: addDays(DAY, -14),
          toDay: addDays(DAY, -13),
          supersededAt: hoursAgo(300) as unknown as Date,
          supersededByChangeId: newId(),
          createdAt: hoursAgo(300) as unknown as Date,
        }),
        await plantMove(tx, f, {
          firstDueDay: addDays(DAY, -14),
          toDay: addDays(DAY, -12),
          createdAt: hoursAgo(300) as unknown as Date,
        }),
      ];
      const gone = await cleared(49);
      const removed = async (assignmentId: number, weekday: number, hours: number) =>
        tx
          .update(d)
          .set({ deletedAt: hoursAgo(hours) as unknown as Date })
          .where(and(eq(d.assignmentId, assignmentId), eq(d.weekday, weekday)));
      await removed(f.athleteOnBlock, 5, 49);
      await removed(f.athleteOnBlock, 6, 47);
      await removed(siblingOn, 5, 49);
      const weekdaysOf = async (assignmentId: number) =>
        (
          await tx
            .select({ weekday: d.weekday })
            .from(d)
            .where(eq(d.assignmentId, assignmentId))
            .orderBy(asc(d.weekday))
        ).map((r) => r.weekday);
      const planted = async () =>
        (await rows(tx)).map((r) => r.changeId).filter((id) => [...kept, gone].includes(id));

      const programs = await programsOf(tx, f);
      // A refused call purges nothing.
      assert.deepEqual(
        await mover(tx, f)({ toDay: addDays(DAY, LOOK_AHEAD_DAYS + 1) }),
        refused(PROGRAM_REFUSAL.invalid),
      );
      assert.equal((await planted()).length, 5, `${T}: a refused move purges nothing`);

      const answer = await call(tx, f, programs);
      assert.ok('ok' in answer && answer.ok, `${T} calibration: ${name} writes`);
      assert.deepEqual(
        await planted(),
        kept,
        `${T}: ${name} deletes this athlete's moves cleared more than 48 hours ago, and only those`,
      );
      assert.deepEqual(
        [await weekdaysOf(f.athleteOnBlock), await weekdaysOf(siblingOn)],
        [
          [0, 1, 2, 3, 4, 6],
          [0, 1, 2, 3, 4, 5, 6],
        ],
        `${T}: ${name} deletes this athlete's weekdays removed more than 48 hours ago, and only those`,
      );
    });
  }
  console.log(`✓ ${T}: Move day, Put on and Take off each delete history older than 48 hours`);
}

type Programs = { own: string; other: string };
async function programsOf(tx: VerifyTx, f: ProgramRowFixture): Promise<Programs> {
  const publicIdOf = async (blockId: number) =>
    (
      await tx
        .select({ publicId: schema.programBlocks.publicId })
        .from(schema.programBlocks)
        .where(eq(schema.programBlocks.id, blockId))
    )[0]!.publicId;
  const [other] = await tx
    .select({ blockId: schema.programAssignments.blockId })
    .from(schema.programAssignments)
    .where(eq(schema.programAssignments.profileId, f.elsewhere.id));
  return { own: await publicIdOf(f.w2.blockId), other: await publicIdOf(other!.blockId) };
}

async function assignmentOf(tx: VerifyTx, profileId: number, blockId: number) {
  const a = schema.programAssignments;
  const [row] = await tx
    .select({ id: a.id })
    .from(a)
    .where(and(eq(a.profileId, profileId), eq(a.blockId, blockId)));
  return row!.id;
}

const factsFor = async (
  tx: VerifyTx,
  f: ProgramRowFixture,
  moving?: { workoutPublicId: string; firstDueDay: string },
) =>
  (await scheduleFacts(asTx(tx), f.H_SCOPE, [{ id: f.athlete.id, current: [] }], DAY, moving)).get(
    f.athlete.id,
  )!;

/** How far back the logged days are read: the window, a move still in it, and the one being moved. */
async function verifyFactsAreBounded(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const weeksAgo = (n: number) => addDays(DAY, -7 * n);
    const tickW2 = (day: string) =>
      f.tick({ prescriptionPublicId: f.p.w2.publicId, workoutPublicId: f.w2.publicId, day }, day);
    for (const n of [4, 3, 2, 1]) {
      expectOk(await tickW2(weeksAgo(n)), `${T} calibration: W2 is logged ${n} weeks ago`);
    }
    const days = async (moving?: { workoutPublicId: string; firstDueDay: string }) =>
      (await factsFor(tx, f, moving)).sets.map((s) => s.day).sort();
    assert.equal(MISSED_MOVE_WINDOW_DAYS, 7, `${T} calibration: the window is a week`);
    assert.deepEqual(await days(), [weeksAgo(1)], `${T}: the logged days start at the move window`);

    // An old move, still active, of another workout: it must not widen the read.
    const old = await plantMove(tx, f, {
      workoutId: f.w1.id,
      firstDueDay: weeksAgo(4),
      toDay: addDays(weeksAgo(4), 1),
    });
    assert.deepEqual(
      await days(),
      [weeksAgo(1)],
      `${T}: a move older than the window doesn't bring back every day logged since`,
    );
    await tx.delete(schema.workoutMoves).where(eq(schema.workoutMoves.changeId, old));

    // A move still in the window that landed before it: that day is read, or `started` is missed.
    const landing = weeksAgo(2);
    await plantMove(tx, f, { firstDueDay: weeksAgo(1), toDay: landing });
    assert.deepEqual(
      await days(),
      [landing, weeksAgo(1)],
      `${T}: a move still in the window has its landing day read, however early`,
    );
    await tx.delete(schema.workoutMoves).where(eq(schema.workoutMoves.profileId, f.athlete.id));

    // The writer names an old occurrence: its own day is read, so the word stays `started`.
    const move = mover(tx, f);
    assert.deepEqual(
      await move({ firstDueDay: weeksAgo(3), toDay: WEDNESDAY }),
      refused(PROGRAM_REFUSAL.started),
      `${T}: an old workout that was started is refused as started`,
    );
    const landed = await plantMove(tx, f, {
      firstDueDay: addDays(weeksAgo(3), 1),
      toDay: weeksAgo(4),
    });
    assert.deepEqual(
      await move({ firstDueDay: addDays(weeksAgo(3), 1), toDay: WEDNESDAY }),
      refused(PROGRAM_REFUSAL.started),
      `${T}: an old workout started where it was moved to is refused as started`,
    );
    await tx.delete(schema.workoutMoves).where(eq(schema.workoutMoves.changeId, landed));
    assert.deepEqual(
      await move({ workoutPublicId: f.w1.publicId, firstDueDay: weeksAgo(3), toDay: WEDNESDAY }),
      refused(PROGRAM_REFUSAL.out_of_window),
      `${T}: an old workout never started is refused as out of the window`,
    );
    const { result } = decideMove(
      await factsFor(tx, f),
      (await programsOf(tx, f)).own,
      {
        clientId: newId(),
        profilePublicId: f.athlete.publicId,
        workoutPublicId: f.w2.publicId,
        firstDueDay: weeksAgo(3),
        toDay: WEDNESDAY,
      },
      DAY,
    );
    assert.deepEqual(
      result,
      refused(PROGRAM_REFUSAL.out_of_window),
      `${T} calibration: a page's facts alone would answer the other word`,
    );
  });
  console.log(
    `✓ ${T}: an old move doesn't widen what a page reads, and the writer still sees a start`,
  );
}

/** Rows no writer makes, tying this athlete to another household's program: the facts don't change. */
async function verifyFactsStayInTheHousehold(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    expectOk(await f.tick({ prescriptionPublicId: f.p.check.publicId }), `${T} calibration: a ✓`);
    const before = await factsFor(tx, f);
    assert.ok(
      before.sets.length === 1 && before.programs.length > 0,
      `${T} calibration: the athlete has facts of their own`,
    );
    const [on] = await tx
      .insert(schema.programAssignments)
      .values({
        publicId: newId(),
        profileId: f.athlete.id,
        blockId: f.fw.blockId,
        idx: 90,
        activeFrom: f.LONG_AGO,
      })
      .returning({ id: schema.programAssignments.id });
    await tx.insert(schema.programAssignmentWeekdays).values(
      WEEKDAYS.map((weekday) => ({
        assignmentId: on!.id,
        weekday,
        effectiveFrom: f.LONG_AGO,
      })),
    );
    assert.deepEqual(
      await factsFor(tx, f),
      before,
      `${T}: a start on another household's program adds nothing to the facts`,
    );
    // The athlete's own logged set, its session renamed to the other household's workout.
    await tx
      .update(schema.sessions)
      .set({ workoutId: f.fw.id })
      .where(eq(schema.sessions.profileId, f.athlete.id));
    assert.deepEqual(
      await factsFor(tx, f),
      { ...before, sets: [] },
      `${T}: a set logged under another household's workout is not read`,
    );
    // And a session that belongs to someone else.
    await tx
      .update(schema.sessions)
      .set({ workoutId: f.w1.id, profileId: f.sibling.id })
      .where(eq(schema.sessions.profileId, f.athlete.id));
    assert.deepEqual(
      (await factsFor(tx, f)).sets,
      [],
      `${T}: a set in another athlete's session is not read`,
    );
  });
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const ask = async () =>
      (await scheduleFacts(asTx(tx), f.H_SCOPE, [{ id: f.athlete.id, current: [] }], DAY)).size;
    assert.equal(await ask(), 1, `${T} calibration: the athlete is read`);
    await tx
      .update(schema.profiles)
      .set({ deletedAt: new Date() })
      .where(eq(schema.profiles.id, f.athlete.id));
    assert.equal(await ask(), 0, `${T}: a removed athlete has no facts`);
  });
  console.log(`✓ ${T}: the facts hold only this household's rows`);
}

/** The day page's movable list: judged by today whatever day is open, on the days that offer it. */
async function verifyPagesJudgeByToday(): Promise<void> {
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    // Tuesday: yesterday is Monday, so a day a week on would judge last Monday's workouts otherwise.
    const today = addDays(DAY, 1);
    const on = async (day: string) =>
      (await resolveDayPlan(asTx(tx), {
        scope: f.H_SCOPE,
        profilePublicId: f.athlete.publicId,
        day,
        today,
        catalog: CATALOG_FIXTURE,
      }))!.occurrences;
    const todays = await on(today);
    assert.ok(
      todays?.some((o) => o.onDay < DAY),
      `${T} calibration: today lists a workout missed last week`,
    );
    const last = addDays(today, LOOK_AHEAD_DAYS);
    for (const day of [addDays(today, -1), addDays(today, 3), last]) {
      assert.deepEqual(
        await on(day),
        todays,
        `${T}: the day page lists the same movable workouts on ${day} as today`,
      );
    }
    for (const day of [addDays(today, -2), addDays(last, 1)]) {
      assert.equal(await on(day), undefined, `${T}: ${day} lists no movable workouts`);
    }
  });
  await rolledBack(async (tx) => {
    const f = await programRowFixture(tx);
    const names = async () => (await factsFor(tx, f)).programs[0]!.workouts.map((w) => w.name);
    assert.deepEqual(
      await names(),
      ['Push day', 'Pull day', 'Tuesday day'],
      `${T}: a program's workouts are read in the order they were made`,
    );
    // Two starts whose order is the reverse of the one they were stored in.
    const a = schema.programAssignments;
    const ofAthlete = () =>
      tx.select({ id: a.id }).from(a).where(eq(a.profileId, f.athlete.id)).orderBy(asc(a.id));
    const [first, second] = await ofAthlete();
    await tx.update(a).set({ idx: 95 }).where(eq(a.id, first!.id));
    assert.deepEqual(
      (await factsFor(tx, f)).assignments.map((x) => Number(x.assignmentId)),
      [second!.id, first!.id],
      `${T}: an athlete's starts are read in their program order`,
    );
  });
  console.log(
    `✓ ${T}: a page's movable workouts are judged by today, on yesterday to six days ahead`,
  );
}
