import type { RaceCase } from './harness';
import { harnessBlockerProof, harnessProof } from './harness-proof';
import { ADMIT_RACE_CASES } from './admit';
import { MOVEMENT_RENAME_RACE_CASES } from './movement-rename';
import { MOVE_RACE_CASES } from './moves';
import { SETUP_RACE_CASES } from './setup';

/**
 * Every race case, in the order the runner takes them. The harness's own proofs run first, so a
 * broken barrier fails before any case that relies on it. Later PRs append theirs (chunk 2w plan
 * § 2w0): setup's races (2w1, `./setup.ts`), the admit lock (2w2), the move cap, one
 * workout moved twice and the ✓ against a move home (2w6, `./moves.ts`). Renaming a group's items (`MOV-1`, `./movement-rename.ts`) is chunk 8's.
 */
export const RACE_CASES: readonly RaceCase[] = [
  harnessProof,
  harnessBlockerProof,
  ...SETUP_RACE_CASES,
  ...ADMIT_RACE_CASES,
  ...MOVEMENT_RENAME_RACE_CASES,
  ...MOVE_RACE_CASES,
];
