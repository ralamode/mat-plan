import { HOUSEHOLD_ROLE, PROFILE_KIND, type Unit } from '@mat-plan/shared';
import { type SQL, sql } from 'drizzle-orm';

/**
 * **The export golden's athlete** (Beta 1 gate 2, S4 PR 1): one invented athlete with a row of each
 * kind today's export writes, for `test/case-table/real-runner.test.ts`'s
 * "today's export, byte for byte".
 *
 * - **Everything here is made up.** 🔴 Never add a row taken from a real export.
 * - **It shares nothing with the seed:** its own group, login, movements and programs, so a change to
 *   the seed or the movement library never moves the golden.
 * - **Plain SQL, frozen, and never a writer.** These are rows as the database holds them today, some
 *   of which no writer makes any more. A writer that starts storing something else must not change them.
 * - **It lives here, not in `test/`,** because `prescribed_snapshot` may be named only in the data layer
 *   (`test/prescribed-snapshot-is-contained.test.ts`). Test support only: nothing in the app imports it.
 * - **`created_at` is written, never `now()`:** the export orders a day's rows by it.
 *
 * A later kind of entry (gate 2's activities, replacements, notes) adds one such row here. If it is not
 * meant to be in today's files, the golden must not change.
 */

/** The login that owns the invented group. */
export const EXPORT_OWNER = 'user_exportGoldenOwner';
/** The athlete's public id: every path in the zip carries it. */
export const EXPORT_ATHLETE = '019826b4-0000-7000-8000-00000000e001';

/** The runner's PGlite handle, as much of it as this needs. */
type Db = { execute(query: SQL): Promise<{ rows: Record<string, unknown>[] }> };

type Quantity = readonly [slot: string, unit: Unit, value: number];
type SetRow = {
  reps?: number;
  status?: 'done' | 'skipped' | 'sub_failure';
  bodyweight?: boolean;
  band?: boolean;
  quantities?: readonly Quantity[];
  hidden?: boolean;
  /** A quantity an edit replaced: soft-deleted beside the live one. */
  replaced?: Quantity;
};
type EntryRow = {
  day: string;
  /** An `activity_types.key`. */
  activity: string;
  profile?: number;
  unit?: Unit;
  movement?: string;
  metric?: string;
  value?: number;
  text?: string;
  context?: string;
  notes?: string;
  status?: 'done' | 'skipped' | 'sub_failure';
  session?: number;
  /** `''` is a real frozen value; leave it out for a row that never had one (NULL). */
  prescribed?: string;
  prescription?: number;
  prescriptionSet?: number;
  hidden?: boolean;
  /** Minutes after the day's first row; by default, the order rows are written in. */
  minute?: number;
  sets?: readonly SetRow[];
};

const lb = (value: number): Quantity => ['primary', 'lb', value];

/** Seed the invented group, its athlete and every row. Once per database. */
export async function seedExportAthlete(db: Db): Promise<void> {
  const insert = async (query: SQL): Promise<number> =>
    Number((await db.execute(query)).rows[0]!.id);
  const deleted = (hidden?: boolean) => (hidden ? sql`now()` : sql`null`);

  const household = await insert(sql`
    insert into households (public_id, name) values (gen_random_uuid(), 'Export golden') returning id`);
  await insert(sql`
    insert into household_members (public_id, household_id, clerk_user_id, role)
    values (gen_random_uuid(), ${household}, ${EXPORT_OWNER}, ${HOUSEHOLD_ROLE.owner}) returning id`);
  const profile = async (publicId: SQL, name: string) =>
    insert(sql`
      insert into profiles (public_id, name, kind, household_id)
      values (${publicId}, ${name}, ${PROFILE_KIND.kid}, ${household}) returning id`);
  const athlete = await profile(sql`${EXPORT_ATHLETE}`, 'Golden Athlete');
  const teammate = await profile(sql`gen_random_uuid()`, 'Golden Teammate');

  // The files write a movement's slug. Its name, and the name an entry froze, differ so neither can
  // stand in for it.
  const movements: Record<string, number> = {};
  for (const slug of [
    'golden_squat',
    'golden_press',
    'golden_pull_up',
    'golden_carry',
    'golden_plank',
    'golden_run',
    'golden_jacks',
  ]) {
    movements[slug] = await insert(sql`
      insert into movements (public_id, slug, name, household_id)
      values (gen_random_uuid(), ${slug}, ${`Shown as ${slug}`}, ${household}) returning id`);
  }

  const session = (row: {
    day: string;
    type: string;
    dayRole?: string;
    workout?: number;
    name?: string;
    hidden?: boolean;
  }) =>
    insert(sql`
      insert into sessions
        (public_id, client_id, profile_id, activity_date, session_type, day_role, workout_id, workout_name, deleted_at)
      values (gen_random_uuid(), gen_random_uuid(), ${athlete}, ${row.day}, ${row.type}, ${row.dayRole ?? null},
              ${row.workout ?? null}, ${row.name ?? null}, ${deleted(row.hidden)})
      returning id`);

  let written = 0;
  const entry = async (row: EntryRow) => {
    written += 1;
    const at = `${row.day}T12:00:00Z`;
    const id = await insert(sql`
      insert into entries
        (public_id, client_id, profile_id, activity_date, activity_type_id, unit, movement_id, movement_name,
         metric_key, value_num, value_text, context, notes, status, session_id, prescribed_snapshot,
         prescription_id, prescription_set, created_at, deleted_at)
      values
        (gen_random_uuid(), gen_random_uuid(), ${row.profile ?? athlete}, ${row.day},
         (select id from activity_types where key = ${row.activity}), ${row.unit ?? 'lb'},
         ${row.movement ? movements[row.movement]! : null}, ${row.movement ? `Logged as ${row.movement}` : null}, ${row.metric ?? null},
         ${row.value ?? null}, ${row.text ?? null}, ${row.context ?? null}, ${row.notes ?? null},
         ${row.status ?? 'done'}, ${row.session ?? null}, ${row.prescribed ?? null},
         ${row.prescription ?? null}, ${row.prescriptionSet ?? null},
         ${at}::timestamptz + make_interval(mins => ${row.minute ?? written}), ${deleted(row.hidden)})
      returning id`);
    for (const [i, set] of (row.sets ?? []).entries()) {
      const setId = await insert(sql`
        insert into entry_sets (public_id, client_id, entry_id, idx, reps, is_bodyweight, is_band, status, deleted_at)
        values (gen_random_uuid(), gen_random_uuid(), ${id}, ${i + 1}, ${set.reps ?? null}, ${set.bodyweight ?? false},
                ${set.band ?? false}, ${set.status ?? 'done'}, ${deleted(set.hidden)})
        returning id`);
      const quantity = ([slot, unit, value]: Quantity, hidden = false) =>
        insert(sql`
          insert into entry_set_quantities (client_id, entry_set_id, slot, dimension, unit, value_num, deleted_at)
          select gen_random_uuid(), ${setId}, ${slot}, dimension, code, ${value}, ${deleted(hidden)}
          from units where code = ${unit}
          returning id`);
      if (set.replaced) await quantity(set.replaced, true);
      for (const q of set.quantities ?? []) await quantity(q);
    }
  };

  // ── Programs: one built in the app, and one of the old day-role kind ──
  const block = (kind: 'legacy' | 'template') =>
    insert(sql`
      insert into program_blocks (public_id, household_id, slug, name, kind, client_id)
      values (gen_random_uuid(), ${household}, ${`golden-${kind}`}, ${`Golden ${kind}`}, ${kind},
              ${kind === 'template' ? sql`gen_random_uuid()` : sql`null`})
      returning id`);
  const template = await block('template');
  const workout = await insert(sql`
    insert into workouts (public_id, client_id, block_id, name)
    values (gen_random_uuid(), gen_random_uuid(), ${template}, 'Renamed since') returning id`);
  const planned = async (idx: number, movement: string) =>
    insert(sql`
      insert into prescriptions (public_id, client_id, block_id, workout_id, movement_id, idx, sets, target_reps)
      values (gen_random_uuid(), gen_random_uuid(), ${template}, ${workout}, ${movements[movement]!}, ${idx}, 3, '5')
      returning id`);
  const plannedPress = await planned(0, 'golden_press');
  const plannedPressAgain = await planned(1, 'golden_press');

  const legacy = await block('legacy');
  const oldPlan = async (
    idx: number,
    movement: string,
    load: string | null,
    reps: string | null,
  ) => {
    const id = await insert(sql`
      insert into prescriptions (public_id, block_id, day_role, movement_id, idx, sets, target_reps)
      values (gen_random_uuid(), ${legacy}, 'strength_a', ${movements[movement]!}, ${idx}, 3, '5') returning id`);
    await insert(sql`
      insert into prescription_targets (public_id, prescription_id, profile_id, load, reps)
      values (gen_random_uuid(), ${id}, ${athlete}, ${load}, ${reps}),
             (gen_random_uuid(), ${id}, ${teammate}, '999', '99') returning id`);
  };
  await oldPlan(0, 'golden_squat', '65', '8');
  // The same movement twice on one day: the old plan can't say which, so the cell stays empty.
  await oldPlan(1, 'golden_carry', '50ft', null);
  await oldPlan(2, 'golden_carry', '75ft', null);

  // ── November 2025: old strength entries, from before programs were built in the app ──
  const lift = { activity: 'sc_lift' } as const;
  const oldDay = await session({ day: '2025-11-03', type: 'strength', dayRole: 'strength_a' });
  const old = { ...lift, day: '2025-11-03', session: oldDay } as const;
  // No frozen target: read from the old plan, with this athlete's own reps and load.
  await entry({
    ...old,
    movement: 'golden_squat',
    sets: [5, 5, 4].map((reps) => ({ reps, quantities: [lb(65)] })),
  });
  // A frozen target wins over the old plan, and a frozen empty one stays empty.
  await entry({
    ...old,
    movement: 'golden_squat',
    prescribed: '3x10 @ 45',
    sets: [{ reps: 10, quantities: [lb(45)] }],
  });
  await entry({
    ...old,
    movement: 'golden_squat',
    prescribed: '',
    sets: [{ reps: 6, quantities: [lb(52.5)] }],
  });
  await entry({
    ...old,
    movement: 'golden_carry',
    sets: [{ quantities: [['primary', 'ft', 50]] }],
  });
  // A skipped movement has no sets; a skipped set leaves the others; one that fell short names itself.
  await entry({ ...old, movement: 'golden_press', status: 'skipped', notes: 'Shoulder, sore' });
  await entry({
    ...old,
    movement: 'golden_press',
    sets: [
      { reps: 8, quantities: [lb(20)] },
      { reps: 8, quantities: [lb(25)], status: 'skipped' },
      { reps: 6, quantities: [lb(30)] },
    ],
  });
  await entry({
    ...old,
    movement: 'golden_pull_up',
    status: 'sub_failure',
    sets: [
      { reps: 4, bodyweight: true },
      { reps: 2, bodyweight: true, status: 'sub_failure' },
    ],
  });
  // Written last and logged first: the day is in the order it was done, not the order it was stored.
  await entry({
    ...old,
    movement: 'golden_plank',
    minute: 0,
    sets: [{ quantities: [['primary', 'sec', 45]] }],
  });

  // No day role: the session's own type is written.
  const pullDay = await session({ day: '2025-11-30', type: 'pull' });
  const pull = { ...lift, day: '2025-11-30', session: pullDay } as const;
  await entry({
    ...pull,
    movement: 'golden_pull_up',
    unit: 'kg',
    sets: [{ reps: 5, bodyweight: true, quantities: [['vest', 'kg', 4.5]] }],
  });
  await entry({
    ...pull,
    movement: 'golden_pull_up',
    sets: [
      {
        reps: 5,
        bodyweight: true,
        quantities: [
          ['vest', 'lb', 8],
          ['ankle', 'lb', 2],
          ['wrist', 'lb', 1],
        ],
      },
    ],
  });
  await entry({
    ...pull,
    movement: 'golden_pull_up',
    sets: [
      { reps: 8, band: true },
      { reps: 6, band: true, bodyweight: true },
    ],
  });
  await entry({
    ...pull,
    movement: 'golden_squat',
    unit: 'kg',
    sets: [{ reps: 5, quantities: [['primary', 'kg', 42.5]] }],
  });
  await entry({
    ...pull,
    movement: 'golden_carry',
    sets: [{ quantities: [lb(123), ['distance', 'ft', 50]] }],
  });
  await entry({
    ...pull,
    movement: 'golden_run',
    unit: 'mi',
    sets: [{ quantities: [['primary', 'mi', 1.125]] }, { quantities: [['primary', 'min', 12]] }],
  });
  // An edit replaced this set's weight, and took another set away.
  await entry({
    ...pull,
    movement: 'golden_press',
    sets: [
      { reps: 9, quantities: [lb(35)], replaced: lb(999) },
      { reps: 99, hidden: true },
    ],
  });

  // ── December 2025: weigh-ins, on both sides of the year's end ──
  const weigh = { activity: 'weigh_in', metric: 'bodyweight' } as const;
  await entry({ ...weigh, day: '2025-12-01', value: 101, context: 'morning' });
  await entry({ ...weigh, day: '2025-12-15', value: 101.25, notes: '=1+1' });
  await entry({
    ...weigh,
    day: '2025-12-31',
    unit: 'kg',
    value: 46.2,
    context: 'morning',
    notes: 'Hotel scale',
  });
  await entry({ ...weigh, day: '2026-01-01', unit: 'kg', value: 46.5 });
  await entry({ ...weigh, day: '2026-01-02', value: 999, notes: 'HIDDEN', hidden: true });
  // The weight's name with another activity is still a weigh-in, never a check-in.
  await entry({ ...weigh, activity: 'calisthenics', day: '2026-01-03', value: 102 });

  // ── February 2026: nothing visible, so no file. March: a program, extras and check-ins ──
  await entry({ ...weigh, day: '2026-02-10', value: 999, notes: 'HIDDEN', hidden: true });

  const day = '2026-03-02';
  const workoutDay = await session({ day, type: 'workout', workout, name: 'As it was named' });
  const row = {
    activity: 'workout_item',
    day,
    session: workoutDay,
    movement: 'golden_press',
  } as const;
  // One item, a row a set. Set 2 was ticked first; the file has set 1's target and note.
  await entry({
    ...row,
    prescription: plannedPress,
    prescriptionSet: 2,
    prescribed: 'HIGHER SET',
    notes: 'HIGHER SET',
    sets: [{ reps: 5, quantities: [lb(50)] }],
  });
  await entry({
    ...row,
    prescription: plannedPress,
    prescriptionSet: 1,
    prescribed: '3x5 @ 50',
    notes: 'Felt "easy", go up',
    sets: [{ reps: 5, quantities: [lb(45)] }],
  });
  await entry({
    ...row,
    prescription: plannedPress,
    prescriptionSet: 3,
    hidden: true,
    notes: 'HIDDEN',
    sets: [{ reps: 99, quantities: [lb(999)] }],
  });
  // The same movement again in the workout is its own line.
  await entry({
    ...row,
    prescription: plannedPressAgain,
    prescriptionSet: 1,
    prescribed: '3x5',
    sets: [{ reps: 12, quantities: [lb(20)] }],
  });
  // An item since purged from the program: its rows still make one line.
  for (const prescriptionSet of [1, 2])
    await entry({
      ...row,
      movement: 'golden_jacks',
      unit: 'count',
      prescriptionSet,
      prescribed: '',
      sets: [{ quantities: [['primary', 'count', 30]] }],
    });
  // A session hidden on its own lends its rows nothing, and hides none of them.
  const hiddenSession = await session({
    day: '2026-03-03',
    type: 'workout',
    name: 'HIDDEN',
    hidden: true,
  });
  await entry({
    ...row,
    day: '2026-03-03',
    session: hiddenSession,
    prescriptionSet: 1,
    sets: [{ reps: 5 }],
  });
  // An extra: no session at all.
  await entry({
    activity: 'workout_item',
    day: '2026-03-04',
    movement: 'golden_plank',
    unit: 'sec',
    notes: '+1 round; @home',
    sets: [{ quantities: [['primary', 'sec', 60]] }],
  });

  await entry({ activity: 'wake', day, unit: 'timing', value: 390 });
  await entry({ activity: 'rice_bucket', day, unit: 'bool', value: 1 });
  await entry({
    activity: 'wrestling_practice',
    day,
    metric: 'practice_minutes',
    unit: 'min',
    value: 90,
    notes: '-hard, but good',
  });
  await entry({ activity: 'calisthenics', day, metric: 'pushups', unit: 'count', value: 40 });
  await entry({ activity: 'calisthenics', day, metric: 'pushups', unit: 'count', value: 35 });
  // Text beside a number is not written: the number is. (The database refuses text on its own.)
  await entry({
    activity: 'brush_teeth',
    day: '2026-03-31',
    metric: 'stance',
    unit: 'min',
    value: 3,
    text: 'HIDDEN',
  });
  await entry({ activity: 'splits', day, unit: 'bool', value: 999, notes: 'HIDDEN', hidden: true });

  // ── Logged late: the files go by day, then session, never by when a row was stored ──
  // The first of a month, for each file: in that month and in no other.
  await entry({
    ...lift,
    day: '2025-12-01',
    movement: 'golden_squat',
    sets: [{ reps: 5, quantities: [lb(70)] }],
  });
  await entry({ activity: 'rice_bucket', day: '2025-12-01', unit: 'bool', value: 1 });
  // Not ASCII: the zip counts bytes, never characters.
  await entry({
    activity: 'rice_bucket',
    day: '2026-03-01',
    unit: 'bool',
    value: 1,
    notes: 'Good form — café',
  });
  await entry({ ...weigh, day: '2025-12-10', value: 100 });
  // A second session on an old day comes after the first, and an entry with no session after both,
  // though each was logged before the first session's rows.
  const secondSession = await session({ day: '2025-11-03', type: 'pull' });
  await entry({
    ...lift,
    day: '2025-11-03',
    minute: 0,
    movement: 'golden_jacks',
    sets: (['in', 'cm', 'm', 'yd'] as const).map((unit) => ({
      quantities: [['primary', unit, 30]] as const,
    })),
  });
  await entry({
    ...lift,
    day: '2025-11-03',
    minute: 0,
    session: secondSession,
    movement: 'golden_pull_up',
    sets: [{ reps: 1, bodyweight: true, quantities: [lb(20)] }],
  });
  await entry({
    ...pull,
    movement: 'golden_carry',
    sets: [{ quantities: [['distance', 'ft', 40]] }],
  });

  // ── A teammate in the same group: none of this is the athlete's ──
  for (const theirs of [
    { ...weigh, value: 999 },
    { activity: 'wake', unit: 'timing', value: 999 },
    { ...lift, movement: 'golden_squat', sets: [{ reps: 99 }] },
  ] as const)
    await entry({ ...theirs, day, profile: teammate, notes: 'TEAMMATE' });
}
