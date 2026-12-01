# The data inventory names every column the household tables hold

- [data-inventory.md](../privacy/data-inventory.md) §1a now lists every column of the twenty-one
  household tables in its "Personal columns" cell, except three kinds held not personal and named
  below the table: a table's `id`, an `updated_at`, and a foreign key to another household table.
  79 columns were added: row timing (`created_at`, `deleted_at`), the UUIDv7 ids that carry a
  creation time (`public_id`, `client_id`), the codes that say what was recorded (`kind`, `unit`,
  `metric_key`, `status`), `sessions.workout_name`, `supersets.prescription_group`, `entries.hide_reason`,
  the household's own movement's attributes, and `households.synthetic`.
- `household_members`' row was outside the table, separated by a blank line; it is inside it now.
- `movements.cues` and `movements.video_url` are listed in §2 as free text with no writer anywhere.
- Nothing stored changes. Every added column was checked against the export (§6), the erasure graph
  (all twenty-one tables are in `HOUSEHOLD_GRAPH`) and the notice. The notice stays true: the export
  "is not yet a complete copy", and the rest comes with the full copy on request.
- This is what lane O's O4 test (`BETA1-G1` chunk 5a, plan in #878) checks, so its O-2 PR, and
  migration (a) behind it, can land.
