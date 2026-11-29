- **2026-11-28** — **The movement picker and its read lose the code that existed only for the old
  built-in movements** (`CAT-3` PR 2, [plan](../plans/cat-3-after-the-fresh-start.md)). Since the
  fresh start every global movement is a library movement with its equipment and muscles, so:
  - the read lists library rows only, each with its taxonomy;
  - the old picker list (`movement-picker-catalog.ts`) is deleted, along with its groups, the
    "Not sorted yet" section and the old built-ins' copy;
  - the search no longer counts rows "with no library data".

  `newItem`'s answer now carries the item's owner, unit and bodyweight flag. So when someone types
  the name of a library movement the list didn't have, it is added as that movement with its unit,
  not as a "Custom item" with none. Until the next read, that row sits at the end of All movements.
  Nothing else a person sees changes on a database that holds the library.
