# A set logged from a program now records whether each number was typed or filled in

- **Who it affects:** athletes and parents logging a program's sets; nothing on screen changes yet.
  - The ✓ and Change now store, beside each number, how it was entered: `typed` when it was sent,
    `prescribed` when the app filled it in from the program's target. The server works it out from
    what was sent; one a client sends is dropped.
  - An un-ticked set brought back with its numbers unchanged keeps the origins it had. A set brought
    back after "Clear day" is treated as a new ✓. A set logged before this change keeps no origin,
    which reads as unknown.
  - Nothing reads the origins yet: the day page shows them once the day's read returns them, and the
    copy from the set before comes after that.
- **Proofs:** `db:verify` reads the stored columns back for ten cases through the real ✓ and Change,
  and mutations 705–709 turn it red (no origins stored, every number typed, Change keeping every
  origin, a cleared row counted as held, Change dropping a weight's origin). A test pins that the revive reads its held set after its
  lock, and one that a client-sent origin never reaches the writer. Fifteen existing mutation
  patches are re-cut against the new code, each failing on the same assertion as before.
- **Privacy:** the notice's "What we store" and Training line say it, and the export does not carry
  it (a full copy on request does); the data inventory records both.
- **Plan:** [beta1-g1-chunk-2-thin-slice.md](../plans/beta1-g1-chunk-2-thin-slice.md) § 2a.
