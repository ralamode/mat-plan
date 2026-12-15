# The Beta 1 milestone lists which team's code each shared test helper depends on

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, the milestone's shared-files table named the owner of the shared browser-test helpers
    (`e2e/steps.ts` and four others, since #980) but not what each one imports from a lane, so a
    lane renaming an export could not tell which shared file it would break. One contract test
    that imports a lane module, `lib/dal/program/picker.test.ts`, was missing from the table.
  - Now [beta-1.md](../milestones/beta-1.md) → "Shared files and seams" adds a row for
    `picker.test.ts` (the contract owner's) and lists, lane by lane, which lane module each shared
    helper imports. The rename rule is unchanged: keep the old name as an alias, and the owner
    moves the importer. Tech-Debt (Beta 1) rank 68.
