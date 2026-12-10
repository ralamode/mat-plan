# The gate docs name the required checks and every check `pnpm verify` leaves out

Docs only; the app does not change.

- **2026-12-10** — `docs/definition-of-done.md` said no check is required in branch protection;
  `quality` and `gitleaks` have been required since DX-5(a), and it now says so, pointing to
  `AGENTS.md` for the rest. `AGENTS.md` → "Local hooks vs CI merge-gates" said `pnpm verify` runs
  everything CI's `quality` job does except `status:check`; the feature-guide and catalog
  append-only checks also compare with the base and are not in it either. The sentence and its
  "Not covered by it" list now name all three, with the command that runs each.
