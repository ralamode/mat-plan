/**
 * FAM-1's contract (chunk 0a): the shapes the builder, the day page, their writers and their
 * queries agree on ([plan §4](../../../../docs/plans/fam-1-family-program.md)).
 *
 * Four parts of the contract are deliberately NOT exported from here, because this file is in the
 * root barrel that `'use client'` components import:
 *
 * - `prescribedText` is the `@mat-plan/shared/program/prescribed-text` subpath. It builds on the
 *   CSV's renderer, and `csv/` is kept out of the barrel on purpose.
 * - The named fixtures are the `@mat-plan/shared/program/fixtures` subpath: preview and test data.
 * - `tolerantDayPlanSchema` is the `@mat-plan/shared/program/tolerant` subpath: another build's day.
 * - Beta 1's write schemas are the `@mat-plan/shared/program/writes` subpath; their TYPES are
 *   exported below, at no cost (`../../../../docs/features/program-contract.md`, "Where a lane
 *   imports a shape from").
 *
 * `quantityText` IS exported here: it spells one quantity as `prescribedText` does, and imports
 * nothing from `csv/`, so a client component can write a logged value the way its prescription reads.
 */
export * from './pieces';
export * from './schedule';
export * from './program-shapes';
export * from './day-shapes';
export * from './value-origins';
export * from './actions';
export * from './quantity-text';
// Beta 1's write schemas are the `/program/writes` subpath (see its header); only their types are here.
export type {
  AddExtra,
  ChangeDays,
  ChangeDaysResult,
  CheckProgramWeight,
  CheckWeight,
  CopyStarter,
  CopyStarterResult,
  ExtraResult,
  DeclineInvite,
  JoinHousehold,
  MovementRename,
  MovementRenameResult,
  MoveWorkout,
  MoveWorkoutResult,
  PutOnResult,
  RemoveExtra,
  RenameHousehold,
  RenameHouseholdResult,
  RestoreAthlete,
  RestoreExtra,
  SaveWorkoutResult,
  SetupHousehold,
  SetupResult,
} from './writes';
