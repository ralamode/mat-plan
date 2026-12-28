/**
 * **The regression register** (Beta 1 chunk 0 PR 10, P69, P70): every live `RG` id of the spec's
 * register (`docs/specs/beta-1-g1-first-invited-family.md`, § The test of the contract), with the
 * layer its test runs at and, for an action case of G1a, the writer capabilities it waits on.
 *
 * **Nothing here is copied from the spec or stored by hand.** The gate is read from the spec's row
 * (`register.test.ts`); an action entry is active when `CASES` holds a case with its id, so its state
 * cannot disagree with the cases. This file changes in three ways only: a spec Delta adds or retires an
 * id; a writer PR flips its capability to `'implemented'` in the same diff as every case whose
 * last pending requirement it is (an entry requiring two waits for the second); and a plan adds a
 * `'pending'` capability that an owed line already names, or that the plan's writer PR flips (chunk
 * 2a added `amended-replay` and `copied-fill` so).
 *
 * - `action`: a case in `cases/`, run by the real runner (and the fake, unless it says why not).
 * - `component` / `correction`: no case and no capability. Its test is its owner's, found by a test
 *   title that starts with the id, in a test file under `owner` (P70).
 * - `example`: a contract example no runner executes (RG34, v1.5).
 *
 * The G1b ids have no `requires` until G1b's plans name their capabilities.
 */

/** Whether a writer capability's real writer exists yet. */
export type CapabilityState = 'pending' | 'implemented';

/** A writer capability an action case needs before it can pass on the real runner. */
export const CAPABILITIES = {
  /** `moveWorkout` and the move home (chunk 2w 2w6). */
  moves: 'implemented',
  /** Change days and the dated weekday rows (chunk 2w). */
  'dated-weekdays': 'pending',
  /** The stored value origins on a ✓, and the day's read of them (chunk 2a writes, 2b reads). */
  'stored-value-origins': 'implemented',
  /** The un-ticked set on the day's read (chunk 2b). */
  'unticked-read': 'implemented',
  /** `entries.amended` and the `applied: false` replay of an amended ✓ (chunk 2w, owed line P79). */
  'amended-replay': 'pending',
  /** A ✓ that fills empty reps from the set before, stored `copied` (chunk 2c, spec L4). */
  'copied-fill': 'implemented',
  /** `setupHousehold` (chunk 2w 2w1): RG10 and RG48. */
  setup: 'implemented',
} as const satisfies Record<string, CapabilityState>;

export type Capability = keyof typeof CAPABILITIES;

export type RegisterEntry =
  | { id: string; layer: 'action'; requires?: readonly Capability[] }
  | { id: string; layer: 'component' | 'correction'; owner: string }
  | { id: string; layer: 'example' };

/** An `RG` id's shape, unanchored, for the scans that find one inside a line. */
export const RG_ID_PATTERN = 'RG\\d{2}';
/** An `RG` id: what makes a case a register case rather than a contract case (`tick-read-untick`). */
export const RG_ID = new RegExp(`^${RG_ID_PATTERN}$`);

const moves = (id: string): RegisterEntry => ({ id, layer: 'action', requires: ['moves'] });
const g1b = (id: string): RegisterEntry => ({ id, layer: 'action' });

/** One entry per live id, in id order. */
export const RG_REGISTER: readonly RegisterEntry[] = [
  { id: 'RG01', layer: 'action', requires: ['moves', 'dated-weekdays'] },
  moves('RG02'),
  moves('RG03'),
  { id: 'RG06', layer: 'component', owner: 'apps/web/components/day/' },
  {
    id: 'RG07',
    layer: 'action',
    requires: ['stored-value-origins', 'unticked-read', 'copied-fill'],
  },
  { id: 'RG08', layer: 'action', requires: ['stored-value-origins'] },
  { id: 'RG09', layer: 'action', requires: ['dated-weekdays'] },
  { id: 'RG10', layer: 'action', requires: ['setup'] },
  { id: 'RG11', layer: 'action', requires: ['stored-value-origins'] },
  g1b('RG12'),
  g1b('RG13'),
  g1b('RG14'),
  g1b('RG15'),
  g1b('RG16'),
  g1b('RG17'),
  g1b('RG18'),
  { id: 'RG19', layer: 'action', requires: ['moves', 'dated-weekdays'] },
  { id: 'RG20', layer: 'action', requires: ['stored-value-origins', 'copied-fill'] },
  { id: 'RG22', layer: 'action', requires: ['moves', 'dated-weekdays'] },
  moves('RG23'),
  moves('RG26'),
  g1b('RG27'),
  g1b('RG28'),
  g1b('RG29'),
  g1b('RG30'),
  g1b('RG31'),
  g1b('RG32'),
  g1b('RG33'),
  { id: 'RG34', layer: 'example' },
  { id: 'RG37', layer: 'action', requires: ['stored-value-origins', 'amended-replay'] },
  moves('RG38'),
  moves('RG40'),
  moves('RG43'),
  moves('RG44'),
  moves('RG45'),
  { id: 'RG46', layer: 'action', requires: ['moves', 'dated-weekdays'] },
  moves('RG47'),
  // The action half: RG48's page and Sentry tag are lane O's sign-in test (an owed line, P72).
  { id: 'RG48', layer: 'action', requires: ['setup'] },
  { id: 'RG49', layer: 'correction', owner: 'packages/db/scripts/corrections/' },
  { id: 'RG50', layer: 'correction', owner: 'packages/db/scripts/corrections/' },
];
