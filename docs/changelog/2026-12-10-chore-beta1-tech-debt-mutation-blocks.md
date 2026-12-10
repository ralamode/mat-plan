# The three tech-debt lanes get their own mutation-patch numbers

Test infrastructure only; nothing a person using the app sees changes.

- **2026-12-10** — `LANE_BLOCKS` (`packages/shared/src/program/fixtures/lanes.ts`) gains `tech-debt` [670, 679],
  `tech-debt-2` [680, 689] and `tech-debt-3` [690, 699], free between upkeep's 650–669 and contract-shapes' 700–719.
  `mutations-readme.test.ts` refuses a patch number outside every block, so the first tech-debt fix that adds a proof
  needs these first. The test's "past every block" control moves from 670 to 870.
