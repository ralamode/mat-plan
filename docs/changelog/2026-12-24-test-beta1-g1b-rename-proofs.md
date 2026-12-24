# Renaming an exercise while a set of it is being logged is now tested, and so is whose exercises the list shows

- A new two-connection test logs a set and renames its exercise at the same moment. The rename waits
  until the set is stored, so a set never picks up an old name after the rename is done.
- The test of a group's own exercise list now also covers a deleted exercise, and checks the names and
  the log counts separately.
- Three mutation patches (`1055` to `1057`) show these tests fail when the rule they guard is removed.
- Tests only. No behaviour changes.
