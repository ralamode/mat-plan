# Database proofs — one check on the exercises a lookup returns, not two identical ones

Test code and docs only (`db:verify`); the app does not change.

- **2026-12-08** — **`db:verify` drops a check that could never fail first:** the scoped
  `TEN-2c END-STATE MEMBERSHIP (4/4)` assertion tested the same rows, with the same conditions, as
  `TEN-2b THE COLUMN IS LIVE` a few lines earlier, so a stray row always failed the earlier one. It is
  removed; its anti-vacuity check (the resolver returned at least one global row) stays, and the
  table-wide membership assertion now carries the explanation the removed message held. No mutation
  named the removed message, and `650` still reddens the table-wide one.
- **`docs/lessons.md`:** a push that starts no `ci.yml` run on a PR is fixed by closing and reopening
  the PR, not by another push (#943).
