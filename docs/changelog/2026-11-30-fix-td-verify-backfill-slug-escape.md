# Verify's backfill simulation slugs names as the migration does, and leaves no stray row

`db:verify` re-runs V1-1b's backfill (migration `0002`) against legacy entries. The SQL sat in a JS
template, where `'\s+'` is cooked to `'s+'`, so the simulation replaced runs of the letter "s"
instead of whitespace and minted global movements named `back squat` and `goblet _quat`. Migration
`0002` itself was never affected: its `.sql` file carries `\s+` as written.

- Both statements now carry `'\\s+'`, so Postgres sees `\s+`. A new assertion proves the backfill's
  slug for "Back Squat" equals `movementSlug('Back Squat')`, which makes the "movementSlug parity"
  comment true. Restoring the old escaping turns `db:verify` red on it.
- "Goblet squat" now lands on the test library's `goblet_squat` row. "Back Squat" has no library
  row, so the backfill still mints a global with no modality and no pattern, the shape TEN-2c's
  `NOT VALID` re-add is run against. Once that has run, the entry and the row are removed: the rest
  of the file expects CAT-3 F1-i's library-only database, and FAM-1 3's "no built-in" proof now
  holds without help.
- Found while fixing #833 (mutation 636 had been caught by these stray rows, not by its own proof).
