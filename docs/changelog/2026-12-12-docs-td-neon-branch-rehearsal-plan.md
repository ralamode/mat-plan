# A plan for trying each database change against existing data before it reaches production

- **Who it affects:** people working on the code. Nothing changes in the app yet.
  - Today every check before merge applies a database change to an empty database, so a change that
    fails only on rows that already exist is first seen by production.
  - The plan adds two things: an automatic check on every pull request that changes the database,
    which applies the change on top of the previous version's data, and a written, guarded procedure
    for timing a risky change against a short-lived copy of production that never leaves it.
  - It replaces the earlier idea of copying production for every pull request, which would have put
    families' data where automated checks can reach it.
- **Plan:** [td-neon-branch-rehearsal.md](../plans/td-neon-branch-rehearsal.md).
