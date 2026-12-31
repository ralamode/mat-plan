import { keyBySelf } from '../key-by-self';

/**
 * **The words for a group's people, the audit and the export** (Beta 1 gate 2, F0 group 4; spec
 * § Roles and membership, § Audit, § The export). `@mat-plan/shared/group/words`, zod-free.
 */

/**
 * What a write on a group's people, or an ask for an export, can answer beside the two caller words
 * (`../caller-words`). Every one means nothing was written.
 *
 * - `not_found`: a membership or an athlete that is not in the caller's group (ADR 0006). For `changeRole`, also a
 *   membership that has ended; `removeMember` and `leaveHousehold` answer `ok` for one (leaving, only the caller's own). An archived athlete is found.
 * - `last_owner`: the group would be left with no Admin.
 * - `retry`: over a limit, five open export requests included.
 */
export const GROUP_REFUSALS = ['invalid', 'not_found', 'last_owner', 'retry'] as const;
export type GroupRefusal = (typeof GROUP_REFUSALS)[number];
export const GROUP_REFUSAL = keyBySelf(GROUP_REFUSALS);

/** What the group is told for `GROUP_CHANGE_DAYS`, by kind and day: never who did it, or about whom. */
export const GROUP_CHANGES = ['made_owner', 'made_member', 'removed'] as const;
export type GroupChange = (typeof GROUP_CHANGES)[number];
export const GROUP_CHANGE_DAYS = 14;

/* ── the audit ── */

/**
 * Every event that has an audit row. A name is never reused for another meaning. A role change is two
 * events, because no column holds a new value. Not here: a deletion asked for, cancelled or done (its
 * own record holds it), logging, moves, program edits, a declined invite (nobody who chose not to join is
 * kept), and a refusal, which is no row.
 */
export const AUDIT_EVENTS = [
  'invite_sent',
  'invite_cancelled',
  'joined',
  'left',
  ...GROUP_CHANGES,
  'athlete_archived',
  'athlete_restored',
  'days_excused',
  'excusal_changed',
  'excusal_revoked',
  'streak_policy_set',
  'training_zone_set',
  'verdict_repaired',
  'export_asked',
  'export_released',
] as const;
export type AuditEvent = (typeof AUDIT_EVENTS)[number];

export const AUDIT_ACTORS = ['login', 'scheduler', 'operator'] as const;
export const AUDIT_TARGETS = ['membership', 'invite', 'excusal', 'export_request'] as const;
/**
 * `committed`: the row and its effect are one transaction. `before_effect`: the row is written first,
 * for an effect that is not a database write. An export has one of each, under one operation id.
 */
export const AUDIT_PHASES = ['committed', 'before_effect'] as const;
/** `not_known` goes with `before_effect`: the app cannot tell whether a download arrived. */
export const AUDIT_OUTCOMES = ['applied', 'not_known'] as const;
export const AUDIT_KEPT_DAYS = 90;

/**
 * 🔴 **The audit's columns, whole: a list of names, never a schema**, so nothing can send a row to a
 * screen. S2's migration makes these and no other, and its test compares the two. None is free text,
 * and none may hold a name, an email, a note, a reason, a weight, a token, a request body, or an old or
 * new value.
 *
 * Its key is `operation_id` with `phase`. The operation id is the write's `clientId`, which is how a repeat
 * of `changeRole` and `removeMember` is known. A write with no `clientId` (archiving, cancelling an invite,
 * the scheduler, the operator) has one the server makes, and its repeat is known by state. One write is one
 * row a phase: the invites that a removal, a role change or leaving ends have no row of their own.
 */
export const AUDIT_COLUMNS = {
  id: 'bigint',
  event: AUDIT_EVENTS,
  event_version: 'smallint',
  operation_id: 'uuid',
  phase: AUDIT_PHASES,
  outcome: AUDIT_OUTCOMES,
  actor_kind: AUDIT_ACTORS,
  /** The login's id. `null` unless `actor_kind` is `login`. */
  actor_user_id: 'text',
  household_id: 'bigint',
  profile_id: 'bigint',
  target_kind: AUDIT_TARGETS,
  /** For a cancelled invite, the id it had until then: cancelling gives it a new one. */
  target_public_id: 'uuid',
  created_at: 'timestamp with time zone',
} as const;
/** The columns that may be empty. Every other one is `NOT NULL`. */
export const AUDIT_NULLABLE_COLUMNS = [
  'actor_user_id',
  'profile_id',
  'target_kind',
  'target_public_id',
] as const satisfies ReadonlyArray<keyof typeof AUDIT_COLUMNS>;

/* ── the export ── */

/** How long an asked-for export can be downloaded, once. */
export const EXPORT_REQUEST_MINUTES = 10;
/** Requests one login may have open. One more answers `retry`. */
export const EXPORT_REQUESTS_OPEN_MAX = 5;
/** The daily purge takes a request's row once it is this old. It has been dead for most of that. */
export const EXPORT_REQUEST_PURGED_AFTER_HOURS = 1;
/** The longest a row stays, when every daily run succeeds. The number the notice gives, not the purge's. */
export const EXPORT_REQUEST_KEPT_HOURS = 24 + EXPORT_REQUEST_PURGED_AFTER_HOURS;
