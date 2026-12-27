# The database mutation proof runs on database pull requests and on main

- A pull request runs the mutation proof only when it touches the database layer (`packages/db`, a file
  some patch edits, the lockfile and install config) or what runs the proof. It then uses 8 shards
  instead of 4. Of 242 pull requests merged since 2026-12-03, 32 that waited for it would not have.
- Any other pull request that could affect a patch, such as a change to the shared schemas, is proved by
  `main`'s run after the merge. Its `mutations-total` check shows "skipped", never green, and the plan
  job's summary says why. `db:verify` still runs on every pull request.
- A plan job that fails after deciding to skip now turns `mutations-total` red instead of skipping it.
- A full green proof on `main` closes the open "mutation gate red on main" issue, unless it names a
  commit that run does not contain.
- AGENTS.md says who fixes a red proof on `main`, and that it comes before other database merges.
- [Plan](../plans/dx-18-mutations-on-database-prs.md).
