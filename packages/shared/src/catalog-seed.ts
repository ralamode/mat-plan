import type { ActivityTypeSeedRow } from './catalog-activity-types';
import { keyBySelf } from './key-by-self';
import type { MetricAggregation, MetricValueType } from './metrics';
import type { Unit } from './units';

/**
 * Minimal catalog rows that V1-1b's entry backfill + DAL dual-write reference: the
 * `weigh_in` / `sc_lift` activity types and the `bodyweight` metric. The FULL catalog
 * (every activity_type / movement / metric_definition) is seeded at V1-2 — these three
 * rows are the single source of truth BOTH this phase and V1-2 reuse (AGENTS.md
 * constants convention: define once, import everywhere).
 *
 * V1-2 MUST reuse these exact keys AND public_ids: its full-catalog seed is
 * `ON CONFLICT DO NOTHING` on the natural key (`activity_types.key` /
 * `metric_definitions.key`), so re-declaring these rows there is a safe no-op — no
 * duplicate, no drift. Fixed UUIDv7s (seed namespace `019826b4-0000-7000-8000-…`,
 * alongside SEED_HOUSEHOLD_PUBLIC_ID `…010` / SEED_PROFILE_PUBLIC_ID `…001`) keep the
 * rows stable-by-identity across re-seeds.
 */

/**
 * Shared seed-namespace prefix + helper (single source — AGENTS.md constants
 * convention). Every fixed-identity seed row's public_id is `seedPublicId('<hex>')`
 * so the `019826b4-0000-7000-8000-…` UUIDv7 namespace is defined ONCE and the full
 * catalog (V1-2) can't drift its suffix scheme from these reused rows. `<hex>` is the
 * trailing 3 hex digits (12-digit final segment): `020`/`021` activity types, `030`
 * metrics, `050`+ movements, alongside SEED_HOUSEHOLD `010` / SEED_PROFILE `001`.
 */
export const SEED_PUBLIC_ID_PREFIX = '019826b4-0000-7000-8000-000000000';
export function seedPublicId(suffix: string): string {
  return `${SEED_PUBLIC_ID_PREFIX}${suffix}`;
}

export const SEED_ACTIVITY_TYPE_WEIGH_IN_PUBLIC_ID = seedPublicId('020');
export const SEED_ACTIVITY_TYPE_SC_LIFT_PUBLIC_ID = seedPublicId('021');
export const SEED_METRIC_BODYWEIGHT_PUBLIC_ID = seedPublicId('030');

/** Natural keys (activity_type.key / metric_definition.key) the backfill + DAL branch on. */
export const SEED_ACTIVITY_TYPE_KEYS = {
  weighIn: 'weigh_in',
  scLift: 'sc_lift',
} as const;

export const SEED_METRIC_KEYS = {
  bodyweight: 'bodyweight',
} as const;

type CatalogMetricDefinitionSeed = {
  publicId: string;
  key: string;
  label: string;
  unit: Unit;
  valueType: MetricValueType;
  aggregation: MetricAggregation;
};

/** The two activity types the v0 write paths map onto (weigh-in + S&C lift). */
export const CATALOG_ACTIVITY_TYPE_SEED_ROWS = [
  {
    publicId: SEED_ACTIVITY_TYPE_WEIGH_IN_PUBLIC_ID,
    key: SEED_ACTIVITY_TYPE_KEYS.weighIn,
    label: 'Weigh-in',
    category: 'measurement',
    inputShape: 'single_metric',
    defaultUnit: 'lb',
  },
  {
    publicId: SEED_ACTIVITY_TYPE_SC_LIFT_PUBLIC_ID,
    key: SEED_ACTIVITY_TYPE_KEYS.scLift,
    label: 'S&C lift',
    category: 'strength',
    inputShape: 'set_list',
    defaultUnit: null,
  },
] as const satisfies readonly ActivityTypeSeedRow[];

/** The one metric the v0 bodyweight write path maps onto. */
export const CATALOG_METRIC_DEFINITION_SEED_ROWS = [
  {
    publicId: SEED_METRIC_BODYWEIGHT_PUBLIC_ID,
    key: SEED_METRIC_KEYS.bodyweight,
    label: 'Bodyweight',
    unit: 'lb',
    valueType: 'number',
    aggregation: 'last',
  },
] as const satisfies readonly CatalogMetricDefinitionSeed[];

/**
 * Full `activity_types` catalog (spec.md §4/§4a) — the single source seeded at V1-2 and
 * validated by the coverage test. What makes the logger portable: every activity (wake,
 * weigh_in, wrestling_practice, calisthenics, sc_lift, …) is a ROW, not code.
 *
 * The first two rows are SPREAD from `CATALOG_ACTIVITY_TYPE_SEED_ROWS` above (V1-1b's `weigh_in` /
 * `sc_lift`), so they keep ONE definition + their fixed public_ids (`…020` / `…021`); the seed's
 * `ON CONFLICT (key) DO NOTHING` makes re-declaring them a safe no-op. `category`,
 * `inputShape`, and `defaultUnit` are `as const satisfies` the shared enums, so a bad
 * value fails typecheck (not just at runtime). public_ids follow the shared seed
 * namespace (`seedPublicId('02x')`).
 *
 * **Here, in a zod-free module**, so `ACTIVITY_TYPE_KEYS` reaches a client component through
 * `@mat-plan/shared/values` without loading zod. The row type is `import type`d from
 * `./catalog-activity-types`, which holds its zod schema and re-exports these; the compiler erases
 * that cycle. The DB seed (`packages/db/src/seed.ts`) and `db:verify` read these same rows.
 */
export const ACTIVITY_TYPE_SEED_ROWS = [
  // Reused from V1-1b (fixed public_ids …020 / …021) — single source, spread not redefined.
  ...CATALOG_ACTIVITY_TYPE_SEED_ROWS,
  {
    publicId: seedPublicId('022'),
    key: 'wake',
    label: 'Wake',
    category: 'routine',
    inputShape: 'timing',
    defaultUnit: 'timing',
  },
  {
    publicId: seedPublicId('023'),
    key: 'rice_bucket',
    label: 'Rice bucket',
    category: 'habit',
    inputShape: 'boolean',
    defaultUnit: 'bool',
  },
  {
    publicId: seedPublicId('024'),
    key: 'wrestling_practice',
    label: 'Wrestling practice',
    category: 'skill',
    inputShape: 'single_metric',
    defaultUnit: 'min',
  },
  {
    publicId: seedPublicId('025'),
    key: 'calisthenics',
    label: 'Calisthenics',
    category: 'conditioning',
    inputShape: 'single_metric',
    defaultUnit: 'count',
  },
  {
    publicId: seedPublicId('026'),
    key: 'brush_teeth',
    label: 'Brush teeth',
    category: 'skill',
    inputShape: 'single_metric',
    defaultUnit: null,
  },
  {
    publicId: seedPublicId('027'),
    key: 'brain_rep',
    label: 'Brain rep',
    category: 'habit',
    inputShape: 'boolean',
    defaultUnit: 'bool',
  },
  {
    publicId: seedPublicId('028'),
    key: 'splits',
    label: 'Splits',
    category: 'habit',
    inputShape: 'boolean',
    defaultUnit: 'bool',
  },
  {
    publicId: seedPublicId('029'),
    key: 'shots',
    label: 'Shots',
    category: 'skill',
    inputShape: 'single_metric',
    defaultUnit: 'count',
  },
  {
    // Added from a 2nd real training day (Tue 2026-07-21 = a Conditioning session).
    publicId: seedPublicId('02a'),
    key: 'conditioning',
    label: 'Conditioning',
    category: 'conditioning',
    inputShape: 'single_metric',
    defaultUnit: 'min',
  },
  {
    // FAM-1 step 3 (plan §2): the activity of every row logged against a template workout's item.
    // One type for all seven tracking types: the code branches on `movements.tracking_type`, and the
    // row's unit rides on the entry. `set_list` because an item's rows are its set rows.
    publicId: seedPublicId('02b'),
    key: 'workout_item',
    label: 'Workout item',
    category: 'strength',
    inputShape: 'set_list',
    defaultUnit: null,
  },
] as const satisfies readonly ActivityTypeSeedRow[];

/** Every activity_type key (keyed-by-self) — the typed key set for ACTIVITY_METRIC_MAP. */
export const ACTIVITY_TYPE_KEYS = keyBySelf(ACTIVITY_TYPE_SEED_ROWS.map((r) => r.key));

export type ActivityTypeKey = (typeof ACTIVITY_TYPE_SEED_ROWS)[number]['key'];
