# The contract gains the extras' writes, the starter copy and six schedule refusal words

Beta 1 gate 1, chunk 0, PR 2 ([plan](../plans/beta1-g1-chunk-0-contract.md) → PR 2; spec K9, K11,
K12). Contract only: nothing is stored, no action is wired and no screen changes.

- **Extras** (one item logged on a day outside any program). `addExtra`, `removeExtra` and
  `restoreExtra` each have an input schema and share a result schema of their own, so a row's result
  cannot stand in for an extra's. A day may list its extras (`DayPlan.extras`, optional until the
  writers produce it). Sets and an amount come together, or neither, in what is sent, listed and
  answered.
- **The write schemas are their own subpath,** `@mat-plan/shared/program/writes`, not the root
  barrel that client screens import: there they added about 3 KiB of JavaScript to every program
  and day page. Their types are still in the barrel, at no cost.
- **The starter copy.** `copyStarter` takes a `clientId` only, and answers the copy with
  `existed: true` when the household already had one.
- **Six refusal words** join `PROGRAM_REFUSALS`, after the existing ones: `not_scheduled`,
  `already_on_day`, `past_day`, `started`, `out_of_window` and `moved_home`. Their meanings live in
  one docblock in `actions.ts`. The builder shows its default "Couldn’t save" line for them until
  its own words land.
- **A row write can say its answer is not its own effect.** A row write's success may carry
  `applied: false`: a losing write, or a replay of a ✓ whose row was amended since, answers the row
  as it is stored now. A replay of an unchanged ✓ answers exactly as the first call did, as ADR
  0010 has it.
- **One registry of the contract's schemas** (`test-support/contract-schemas.ts`) and one deep
  walker. A new proof reads them, and fails if a contract export is missing from the registry: no read or
  result names `movedBy` or `clientId` at any depth, no schema names ADR 0010's reserved
  `confirmed` or `revision`, and every `slot` and `origin` in a day is the enum the tolerant reader
  repairs. The lower-case id table is now built from the registry, so the new inputs are in it.
- **Where a shape is imported from is written down** in the chunk 0 plan (a dated amendment) and in
  the contract guide: types and read shapes from the root barrel, a write's schemas from
  `/program/writes`. A proof fails if a new write's schema lands in the barrel, and the
  control-character table now finds every input that takes typed text by itself.
- **An extra's `amount` means one thing per type,** and its `unit` is the amount's own, so a weighted
  movement's extra of "3 × 10" never reads as 10 lb.
