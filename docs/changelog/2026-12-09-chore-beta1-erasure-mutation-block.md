# The erasure lane's mutation-patch numbers grow by 860–869

Test infrastructure only; nothing a person using the app sees changes.

- **2026-12-09** — `LANE_BLOCKS` (`packages/shared/src/program/fixtures/lanes.ts`) appends `[860, 869]` to
  erasure's `db:mutations` block. 800–849 is full and 850–859 is restore-drill's, so the next proofs of the
  program-removal work take 860 onwards; `mutations-readme.test.ts` refuses a patch number outside every block.
