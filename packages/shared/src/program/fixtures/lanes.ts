/**
 * **Each lane's numbers** (Beta 1 chunk 0 PR 10, P66): the `db:mutations` patch numbers, fixture
 * ordinals and test athletes a lane may use, so two lanes working at once never take the same one.
 * Once this file is on `main` it is the record; the board that assigns the blocks maps its sessions
 * to these public names, which name the work, never a session.
 *
 * Every range is inclusive. **A block only grows, by appending a range** (P66): nothing that already
 * holds a number moves. Membership is checked by tests (`fixtures.test.ts`, P67 (c), on every id in
 * the read maps, the named results and `FIXTURE_ITEMS`, never in a lane's own test or seed file; and
 * `mutations-readme.test.ts`, P67 (a)); which lane minted a number inside its block is a review.
 *
 * - `mutations`: `packages/db/scripts/mutations/<n>-*.patch` numbers from 640 up. The numbers below
 *   640 predate the blocks and are pinned as they are (`mutations-readme.test.ts`).
 * - `ordinals`: the number in a fixture id (`fixtureIds`) of a program, workout, entry or move: a
 *   prototype id's ordinal (`p1`, `w1001`) or an explicit number. A prescription is judged by its
 *   workout.
 * - `athletes`: an athlete fixture's ordinal (`a1`).
 */
export type LaneRange = readonly [first: number, last: number];

/** Every resource a block holds: what the overlap check walks, and `LaneBlock`'s keys. */
export const LANE_RESOURCES = ['mutations', 'ordinals', 'athletes'] as const;
export type LaneResource = (typeof LANE_RESOURCES)[number];

/** A lane's block: every lane has patch numbers; ordinals and athletes only where it mints them. */
export type LaneBlock = { readonly mutations: readonly LaneRange[] } & {
  readonly [R in Exclude<LaneResource, 'mutations'>]?: readonly LaneRange[];
};

export const LANE_BLOCKS = {
  /**
   * The contract's own fixtures and proofs. a1001–a1022: the 25-athlete household's generated
   * athletes. 930–999: the chunk 2w writers' patches (the 2w plan's Decided 1, 2026-12-15).
   */
  contract: {
    mutations: [
      [700, 719],
      // 930–999: board, 2026-12-15
      [930, 999],
    ],
    ordinals: [[1, 18999]],
    athletes: [
      [1, 14],
      [1001, 1022],
    ],
  },
  'contract-runner': { mutations: [[720, 729]], ordinals: [[19000, 19999]], athletes: [[15, 19]] },
  /** Lane L (the day page) runs two seats, each with its own block. */
  'lane-l-seat-2': { mutations: [[730, 734]], ordinals: [[20500, 20999]], athletes: [[25, 29]] },
  'lane-l-seat-1': {
    mutations: [
      [735, 739],
      // 1220–1229: board, 2026-12-29
      [1220, 1229],
    ],
    ordinals: [[20000, 20499]],
    athletes: [[20, 24]],
  },
  /** Lane P (the program pages). */
  'lane-p': { mutations: [[740, 749]], ordinals: [[21000, 21999]], athletes: [[30, 39]] },
  /** Lane O (onboarding). */
  'lane-o': { mutations: [[750, 754]], ordinals: [[22000, 22499]], athletes: [[40, 44]] },
  /** PRIV-3 (erasure), whose block grew three times by appending (860–869: board, 2026-12-09). */
  erasure: {
    mutations: [
      [755, 759],
      [800, 849],
      [860, 869],
      // 870–899: board, 2026-12-11
      [870, 899],
      // 900–929: board, 2026-12-12
      [900, 929],
    ],
    ordinals: [[22500, 22999]],
    athletes: [[45, 49]],
  },
  migrations: {
    mutations: [
      [760, 799],
      // 1000–1009: board, 2026-12-16
      [1000, 1009],
      // 1030–1049: board, 2026-12-23
      [1030, 1049],
      // 1050–1054: board, 2026-12-24
      [1050, 1054],
      // 1055–1064: board, 2026-12-24
      [1055, 1064],
    ],
    ordinals: [[23000, 23999]],
    athletes: [[50, 59]],
  },
  upkeep: { mutations: [[650, 669]] },
  /** OPS-3 (restoring one household from backup). */
  'restore-drill': { mutations: [[850, 859]] },
  /** The three parallel tech-debt lanes (board, 2026-12-10). */
  'tech-debt': { mutations: [[670, 679]] },
  'tech-debt-2': { mutations: [[680, 689]] },
  'tech-debt-3': { mutations: [[690, 699]] },
  /** Extras are saved (Beta 1 G1 chunk 2w, 2w8). 1070–1079 and 1120–1129: board, 2026-12-27.
   *  1210–1219: board, 2026-12-29. */
  'feat-2w8-extras': {
    mutations: [
      [1070, 1079],
      [1120, 1129],
      [1210, 1219],
    ],
  },
  /** Chunk 2w 2w10, copying the starter. */
  // 1080–1089: board, 2026-12-27
  'feat-2w10-starter': { mutations: [[1080, 1089]] },
  /** The Progress page's reads (Beta 1 gate 2, S4). 1280–1289 and 1440–1449: board, 2026-12-30. */
  'g2-progress': {
    mutations: [
      [1280, 1289],
      [1440, 1449],
    ],
  },
  /** The operator Admit screen's admit core (`docs/plans/beta1-admit-screen.md`, PR 1). */
  'feat-admit-core': {
    mutations: [
      // 1090–1099: board, 2026-12-27
      [1090, 1099],
    ],
  },
  /** GROUP-1 (renaming a group). 1100–1109: board, 2026-12-27. */
  'feat-group-name': { mutations: [[1100, 1109]] },
  /** Beta 1 chunk 2w 2w4 (each athlete's weekdays are dated). */
  'feat-2w4-weekdays': {
    mutations: [
      // 1110–1119: board, 2026-12-27
      [1110, 1119],
    ],
  },
  // 1130–1139: board, 2026-12-27
  'feat-2w7-amended': { mutations: [[1130, 1139]] },
  /** JOIN-1 (a second adult joins a group). 1230–1239, then 1240–1249: board, 2026-12-30. */
  'join-plan': {
    mutations: [
      [1230, 1239],
      [1240, 1249],
    ],
  },
  /** Beta 1 chunk 2w 2w6 (Move day). */
  'feat-2w6-move-day': {
    mutations: [
      // 1160–1169: board, 2026-12-28
      [1160, 1169],
    ],
  },
  // 1290–1299: board, 2026-12-30
  /** Beta 1 G2, S3: History, corrections, delete and restore. */
  'g2-history': { mutations: [[1290, 1299]] },
} as const satisfies Record<string, LaneBlock>;

export type Lane = keyof typeof LANE_BLOCKS;

/**
 * The lanes whose `resource` block holds `n`: exactly one for a number in use, none for a stray.
 * `blocks` is for a test's made-up table; everything else reads `LANE_BLOCKS`.
 */
export function lanesHolding(
  resource: LaneResource,
  n: number,
  blocks: Record<string, LaneBlock> = LANE_BLOCKS,
): string[] {
  return Object.entries(blocks)
    .filter(([, block]) => (block[resource] ?? []).some(([first, last]) => n >= first && n <= last))
    .map(([lane]) => lane);
}

/**
 * Each range end held by other than exactly one lane (P67 (b)): two overlapping ranges put an end
 * of one inside the other, and a reversed range holds neither of its ends.
 */
export function overlapsIn(blocks: Record<string, LaneBlock> = LANE_BLOCKS): string[] {
  return Object.entries(blocks).flatMap(([lane, block]) =>
    LANE_RESOURCES.flatMap((resource) =>
      (block[resource] ?? []).flatMap(([first, last]) =>
        [first, last]
          .filter((n) => lanesHolding(resource, n, blocks).length !== 1)
          .map((n) => `${lane} ${resource} ${n}`),
      ),
    ),
  );
}
