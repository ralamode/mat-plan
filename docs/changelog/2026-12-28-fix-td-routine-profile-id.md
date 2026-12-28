- **2026-12-28** — **Saving an athlete's activity list checks the athlete's id with the shared validator, like every other save.**
  The routine editor's save only checked that the id was text and left the rest to the athlete
  lookup. A malformed id is now refused in the action, with the same answer as before, and an id sent
  in capitals is folded to lower case before the lookup. Nothing changes for a person using the
  editor. Roadmap: none moved.
