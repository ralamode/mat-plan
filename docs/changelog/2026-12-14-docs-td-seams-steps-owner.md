# The Beta 1 milestone lists which team's code each shared test helper depends on

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, the milestone's shared-files table named the owner of the shared browser-test helpers
    (`e2e/steps.ts` and four others, since #980) but not what each one imports from a lane, so a
    lane renaming an export could not tell which shared file it would break. Three more files that
    import a lane module were missing from it: one contract test and two layout files.
  - Now [beta-1.md](../milestones/beta-1.md) → "Shared files and seams" adds a row for
    `lib/dal/program/picker.test.ts` (the contract owner's) and one for
    `components/layout/nav-rail-memory.tsx` and `app-shell.test.tsx` (Tech Debt's, as files on no
    lane's list), each under the same rename rule: keep the old name as an alias, and the owner
    moves the importer. It also lists, lane by lane, which lane module each of these files imports.
    Tech-Debt (Beta 1) rank 68.
