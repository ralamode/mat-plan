- **2026-12-24** — **BETA1-G2 F0: the two checks that keep parallel lanes apart now read both Beta 1 gate specs**
  ([plan](../plans/beta1-g2-f0-contract.md), PR 3). `pnpm guides:check` fails when a lane of one spec claims a path,
  or reaches a feature guide, that a lane of the other has, and `lane-imports.test.ts` fails when a file in one of the
  five lanes imports another lane's. History and Progress have no code yet, so they are named as empty, and the test
  fails until a name is removed once its lane has code. Both take the list of specs from one place, `read-lanes.mjs`. Before this, `guides:check` compared each spec only with itself, and the import test read only the first.
