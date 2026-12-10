# The tech-debt register drops an entry the code no longer has, and corrects two others

Docs only; the app does not change.

- **2026-12-10** — `docs/tech-debt.md` no longer lists "The `day_role` schedule is a hardcoded app
  const, not data". The const it described, `apps/web/lib/programming/day-role-schedule.ts`, went
  with the old strength form in #725 (FAM-1 12f), along with the program card its layout-shift
  note was about; which workout an athlete does on a day is now assignment data
  ([ADR 0007](../decisions/0007-scheduling-model.md)). The file's own rule deletes a paid-down
  entry. The `profiles.birthdate` entry keeps its heading, which the tracker links to, and gains a
  note: `ID-1` has owned the column since 2026-11-07, the maintainer decided on 2026-11-17 that no
  birthday is collected in Beta 0 or Beta 1, and the entry waits for `ID-1`'s revisit after Beta 1
  rather than for a drop.
- **2026-12-10** — The entry "Columns the legacy strength writer was the last to write" said the
  export reads all of them. It reads two: `sessions.day_role` and the NULL arm of
  `entries.prescribed_snapshot`, which wait on an export change. The other four (`sessions.feel`,
  the superset label and note, `ramp_targets`, the superset-order inserts) are not exported and wait
  on a count of the values production still holds, after Beta 1's G1a migrations.
