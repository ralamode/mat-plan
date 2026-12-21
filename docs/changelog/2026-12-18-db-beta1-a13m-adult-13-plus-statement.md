# Each adult's membership has a place for the 13+ statement they tick, still empty

- **Who it affects:** nobody sees a change. Each adult will tick "I'm 18 or older, and everyone I
  add will be 13 or older" at setup or when they join a household; this is where that tick is kept.
  Nothing writes it until the setup screen asks (13+ PR 5), and nothing in the app reads it.
- **What changed:** migration `0037` adds two nullable columns to `household_members`:
  `audience_statement_version`, a short id from `AUDIENCE_STATEMENT_VERSIONS` in `packages/shared`
  (`'v1'`, with its exact wording and approval date beside it), and `audience_statement_at`. One
  CHECK accepts only a listed version; a second keeps both columns set or both empty. Every existing
  row stays empty, which is the recorded gap for adults added before the tick or bound by hand. The
  names avoid the word "age" so the guard that no schema names an age keeps no exception; the plan
  carries a dated amendment for the rename.
- **Test:** `db:verify` pins the version CHECK to the shared list, checks both column types, refuses
  an unknown version, a version with no time and a time with no version (each by its constraint's
  name), and shows the household's erasure takes a live and a hidden member's statement while
  another household's stays. Mutation patches `799` and `1004` drop each CHECK, and `db:verify`
  goes red on both. A source scan holds that nothing but the schema and those proofs names the
  columns. A shared test pins `'v1'`'s wording. The setup writer's owed proofs are `it.todo` lines.
- **Privacy:** the notice says a removed member's hidden record keeps their statement until the
  household is deleted, that a household put back after a deletion does not get its owner's
  statement back, and that a full copy carries only your own; "before the app can do that itself"
  is gone. The inventory adds the columns to §1a, a no-writer row to §2, the hidden row to §5, the
  full copy to §6, §8's row as stored, and what the first writer owes under re-review trigger 3.
  The runbooks, the spec's Delta 10 item 4 and `SECURITY.md` say the same.
- **Roadmap:** the milestone's `a13m` bar is active and now runs before migration (e), which is
  held for the alignment.
