import type {
  DayActions,
  DayItem,
  DayPlan,
  DayRow,
  DayWorkout,
  ProgramActions,
  RenameHousehold,
  RenameHouseholdResult,
  SetupActions,
  Weekday,
} from '@mat-plan/shared';

/**
 * **The case table's first shape** (Beta 1 chunk 0, PR 6; the plan's § The case type's first shape).
 *
 * A case is a call and an answer, never a Server Action: it calls the contract's own members over a
 * {@link Transport} and asserts what they answer and what the day then reads. The real runner
 * supplies the transport from the Server Actions over a migrated PGlite; the fake runner from the
 * day fake over a fixture; a later one could supply it over HTTP. Nothing in a case names a Server
 * Action, `FormData` or a module path, and **a case never holds an id**: it reads the day and finds
 * what it acts on by name.
 */

/**
 * One stored set row of an entry, as the database holds it (the real runner's direct read; re-typed
 * here because a non-test file may not import `packages/db/scripts`).
 */
export type StoredSet = {
  /** The prescription's set this row logs. */
  set: number | null;
  /** `false` for a row a later write soft-deleted. */
  live: boolean;
  reps: number | null;
  /** The reps' stored origin and the set it came from (spec K4); NULL as `null`. */
  repsOrigin: string | null;
  repsOriginSet: number | null;
  /** Each quantity row, with its stored origin columns; `live: false` for one an edit replaced. */
  quantities: {
    slot: string;
    unit: string;
    value: number;
    live: boolean;
    origin: string | null;
    originSet: number | null;
    noCopy: boolean | null;
  }[];
};

/**
 * One admission as the database holds it (the real runner's direct read; re-typed, as
 * {@link StoredSet} is). `household` is named from the signed-in login's memberships.
 */
export type StoredAdmission = {
  used: boolean;
  usedClientId: string | null;
  /** `true` once the email is NULL: K13 clears it on use. */
  emailCleared: boolean;
  household: 'none' | 'the seed' | 'the caller’s' | 'another';
};

/** One stored move row (the real runner's direct read; re-typed, as {@link StoredSet} is). */
export type StoredMove = {
  /** The `clientId` of the move that wrote it. */
  changeId: string;
  firstDueDay: string;
  fromDay: string;
  toDay: string;
  reason: string | null;
  superseded: boolean;
  /** The `clientId` of the move home that cleared it. */
  clearedBy: string | null;
};

/** `SetupActions`' members: the one write a login with no household is meant to reach. */
export const SETUP_MEMBERS = ['setupHousehold'] as const satisfies readonly (keyof SetupActions)[];

/**
 * Group settings' one write (`GROUP-1` PR 1). Declared here, not in the contract's action objects: no
 * screen is handed one, because Group settings' form calls its Server Action itself.
 */
export type GroupActions = {
  renameHousehold(input: RenameHousehold): Promise<RenameHouseholdResult>;
};

export type Transport = {
  /** The object a day screen is handed. */
  day: DayActions;
  /**
   * The setup screen's object (chunk 2w 2w1): the Server Action on the real runner; on the fake,
   * the setup fake seeded with the signed-in login's state (`fake-runner.test.ts`).
   */
  setup: SetupActions;
  /** Real only: the group's name has no fake. */
  group?: GroupActions;
  /** Real only in PR 6: the day fake and the program fake share no state. */
  programs?: ProgramActions;
  /** Real only: a fixture program's public id, by its name. */
  programNamed?(name: string): string;
  /**
   * The case's athlete and day, as a screen reads them, **always as the household's owner**:
   * reading is how a case observes, whoever it is signed in as. Never null: a day that does not
   * resolve fails here. `day` reads another day of the same athlete's: **the fake holds one day**, so
   * a case that also runs there reads another only behind `stored`.
   */
  readDay(day?: string): Promise<DayPlan>;
  /** The public id of a workout of the athlete's program, by its name. */
  workoutNamed(name: string): Promise<string>;
  /** Real only: the day it is now, for every call after this one. */
  setToday?(day: string): void;
  /**
   * Real only: take `workout` off `weekday` in program `program` through the week editor's own save.
   * The runner puts the week back when the case ends, however it ends.
   */
  takeOffWeek?(program: string, workout: string, weekday: Weekday): Promise<void>;
  /** Real only: plain SQL on the ungated handle, never the app's read path. */
  stored?: {
    /** Whether the entry is hidden at exactly `token`, and its hide reason. */
    hide(
      entryPublicId: string,
      token: string,
    ): Promise<{ atToken: boolean; reason: string | null }>;
    /** Every set row the entry holds, dead ones included. */
    sets(entryPublicId: string): Promise<StoredSet[]>;
    /**
     * `entries` and `program_assignments`, every row counted: what PR 6's cases write. It cannot see
     * an update in place; a refusal on another table needs that table counted first.
     */
    counts(): Promise<{ entries: number; assignments: number }>;
    /** Every move row of the case's athlete, superseded and cleared ones included, in write order. */
    moves(): Promise<StoredMove[]>;
    /** Every household, live or not (a setup case's "one household"). */
    households(): Promise<number>;
    /** The name of the group the owner signs in to (the seed's). */
    groupName(): Promise<string>;
    /** The admission the runner gave the signed-in login (an `invited` or `join-invited` case). */
    admission(): Promise<StoredAdmission>;
  };
  /**
   * Real only: run `call` with the database cut away (control E2 (c)), for a refusal that must need
   * none. A call that touched it would throw instead of answering. Absent, a case calls directly.
   */
  withNoDatabase?<T>(call: () => Promise<T>): Promise<T>;
  /** Real only: who the mocked session says is signed in, and how many live households they have. */
  session?: { userId(): Promise<string | null>; memberships(): Promise<number> };
};

export type Runner = 'real' | 'fake';

export type Case = {
  /** `tick-read-untick` here; an RG id in PR 10's register. */
  id: string;
  /** The member the case is about. A setup call (Put on before a ✓) does not count. */
  action: keyof DayActions | keyof ProgramActions | keyof SetupActions | keyof GroupActions;
  /** Only an action entry has a case (P70); a component or correction entry is its owner's test. */
  layer: 'action';
  /**
   * Who is signed in: a login, never a profile. `invited` holds a live create admission and
   * `join-invited` only a join admission to the seed household (RG48); the real runner admits each,
   * and Clerk answers each a verified primary address. Anything but `owner` is real only, except
   * a setup case: the setup fake is seeded with the login's state, so it models who is signed in.
   */
  as: 'owner' | 'no-household' | 'invited' | 'join-invited';
  /**
   * Whose world, athlete and day it starts on: a `DAY_PLAN_FIXTURE_SOURCES` name. A string, checked
   * by each runner as it starts the case: outside the preview route, only a test file may import the
   * fixtures (`app/design/program/fakes.test.ts`).
   */
  from: string;
  /**
   * Set by a case that moves workouts: the real runner gives it a new athlete, on the program of the
   * source's athlete since the same day, with nothing logged, so what it moves and starts is no other
   * case's. The fake is new for every case and needs none.
   */
  ownAthlete?: true;
  runners: readonly Runner[];
  /** Why a runner is left out; required when one is. */
  only?: string;
  /** Calls members, asserts answers and the day's read. */
  steps(t: Transport): Promise<void>;
};

/**
 * The one match among `found`, or a failure naming what was looked for, where, and what there was.
 * No match and several matches both fail: a case that picked an ambiguous name is wrong by name.
 */
export function exactlyOne<T>(found: readonly T[], what: string, where: string): T {
  if (found.length !== 1) {
    throw new Error(`case table: expected exactly one ${what} in ${where}, found ${found.length}`);
  }
  return found[0]!;
}

/** The item called `name` on the day, with its workout. */
export function itemNamed(plan: DayPlan, name: string): { workout: DayWorkout; item: DayItem } {
  return exactlyOne(
    plan.workouts.flatMap((workout) =>
      workout.items.filter((item) => item.name === name).map((item) => ({ workout, item })),
    ),
    `item "${name}"`,
    `${plan.day}'s workouts (${plan.workouts.map((w) => w.name).join(', ') || 'none'})`,
  );
}

/** Set `set` of `item`. */
export function rowOf(item: DayItem, set: number): DayRow {
  return exactlyOne(
    item.rows.filter((row) => row.set === set),
    `set ${set}`,
    `"${item.name}" (sets ${item.rows.map((r) => r.set).join(', ')})`,
  );
}
