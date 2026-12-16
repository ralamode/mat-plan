import type { RaceCase } from './harness';
import { harnessBlockerProof, harnessProof } from './harness-proof';

/**
 * Every race case, in the order the runner takes them. The harness's own proofs run first, so a
 * broken barrier fails before any case that relies on it. Later PRs append theirs (chunk 2w plan
 * § 2w0): setup's race (2w1), the admit lock (2w2), the move cap and the ✓ against a move home (2w6).
 */
export const RACE_CASES: readonly RaceCase[] = [harnessProof, harnessBlockerProof];
