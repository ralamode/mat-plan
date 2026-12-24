# Renaming an exercise while a set of it is being logged is now tested, and so is whose exercises the list shows

- A new two-connection test logs a set and renames its exercise at the same moment. The rename waits
  until the set is stored, and the set keeps the name it was logged with.
- The test of a group's own exercise list now also covers a deleted exercise, and checks the names and
  the log counts separately.
- Three mutation patches (`1055` to `1057`) show these tests fail when the rename's lock, or either of
  the list's two household conditions, is removed.
- A race test whose second write fails now reports that write's own error, not a missing wait.
- Tests only. No behaviour changes.
