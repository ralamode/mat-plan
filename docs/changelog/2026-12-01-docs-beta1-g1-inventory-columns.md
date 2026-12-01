# The data inventory names every column the household tables hold

- [data-inventory.md](../privacy/data-inventory.md) §1a now lists every column of the twenty-one
  household tables in its "Personal columns" cell, except two kinds held not personal and named
  below the table: a table's `id`, and a foreign key that only says which listed row a row belongs
  to. 109 columns were added, and `profiles.public_id`, which only an aside named, is an entry of its
  own:
  - row timing (`created_at`, `updated_at`, `deleted_at`);
  - the UUIDv7 ids that carry a creation time (`public_id`, `client_id`);
  - the codes that say what was recorded (`kind`, `unit`, `metric_key`, `status`);
  - the foreign keys that say which athlete, and which movement, workout or prescribed item
    (`profile_id`, `movement_id`, `workout_id`, `entries.prescription_id`), which workout a week slot
    holds and which workout a copy came from;
  - `sessions.workout_name`, `supersets.prescription_group`, `entries.hide_reason`;
  - the household's own movement's attributes, and `households.synthetic`.
- `household_members`' row was outside the table, separated by a blank line; it is inside it now.
- §2 lists `movements.cues` and `movements.video_url` (free text, no writer) and
  `households.synthetic` (reserved for `OBS-2`, dark). Re-review trigger 3 names them, and a first
  writer of a skipped or failed `status`.
- Nothing stored changes. Every added column was checked against the export (§6), the erasure graph
  (all twenty-one tables are in `HOUSEHOLD_GRAPH`) and the notice. One question is left for the
  maintainer: the notice does not say that the database keeps when each thing was saved, changed
  and hidden.
- Lane O's O4 test (`BETA1-G1` chunk 5a, plan in #878) will check this once its O-2 PR lands, and
  migration (a) waits on O-2.
