# A preview database refreshed from a branch is reset from main afterwards

- `migrate-preview.yml` and the OPS-1 runbook now say to reset the preview database from `main` after
  refreshing it from a branch, and why: drizzle skips a later-merged migration from `main` whose
  journal `when` is older, with no error, and re-applies a regenerated branch migration.
- The runbook no longer suggests dispatching the preview workflow from a branch, which the
  workflow's own comment already forbade.
- Closes the tech-debt entry "The preview database can skip a migration main later merges".
