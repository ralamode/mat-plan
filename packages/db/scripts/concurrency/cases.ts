import type { RaceCase } from './harness';
import { harnessBlockerProof, harnessProof } from './harness-proof';
import { ADMIT_RACE_CASES } from './admit';
import { AMENDED_REPLAY_RACE_CASES } from './amended-replay';
import { EXTRA_RACE_CASES } from './extras';
import { HOUSEHOLD_RACE_CASES } from './household';
import { MOVEMENT_RENAME_RACE_CASES } from './movement-rename';
import { MOVE_RACE_CASES } from './moves';
import { REMOVE_MEMBER_RACE_CASES } from './remove-member';
import { SETUP_RACE_CASES } from './setup';
import { STARTER_RACE_CASES } from './starter';

/**
 * Every race case, in the order the runner takes them. The harness's own proofs run first, so a
 * broken barrier fails before any case that relies on it. Later PRs append theirs (chunk 2w plan
 * § 2w0): setup's races (2w1, `./setup.ts`), the admit lock (2w2), the move cap, one
 * workout moved twice and the ✓ against a move home (2w6, `./moves.ts`). Renaming a group's items (`MOV-1`, `./movement-rename.ts`) is chunk 8's. A ✓
 * retried during a Change (2w7) is `./amended-replay.ts`; two copies of the starter (2w10) are
 * `./starter.ts`; renaming the group while it is erased (`GROUP-1`, `./household.ts`) is the group
 * rename's. Two removals of a group's admins at once (`MEMBER-1`) are `./remove-member.ts`.
 */
export const RACE_CASES: readonly RaceCase[] = [
  harnessProof,
  harnessBlockerProof,
  ...SETUP_RACE_CASES,
  ...ADMIT_RACE_CASES,
  ...MOVEMENT_RENAME_RACE_CASES,
  ...MOVE_RACE_CASES,
  ...EXTRA_RACE_CASES,
  ...STARTER_RACE_CASES,
  ...HOUSEHOLD_RACE_CASES,
  ...AMENDED_REPLAY_RACE_CASES,
  ...REMOVE_MEMBER_RACE_CASES,
];
