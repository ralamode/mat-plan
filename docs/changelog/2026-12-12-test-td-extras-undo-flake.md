# The extras test that checks Add takes Undo away no longer fails on a busy test runner

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, `apps/web/components/day/extras.test.tsx`'s "Undo lasts until the next extras write"
    waited for the added extra to be listed, then expected Undo gone. The list changes as soon as
    the write answers, but Undo is withdrawn only when the sheet hands focus back, which Radix does
    in a zero-delay timer after the close. On a loaded runner the check could land between the two,
    and it turned a pull request's `quality` check red.
  - Now the test waits for focus on the new extra, which is set in the same step that withdraws
    Undo. With Radix's timer delayed on purpose, the old test fails every time and the new one
    passes. It still fails if Add stops withdrawing Undo.
  - `docs/lessons.md` → Vitest / RTL has the trap and the way to reproduce it.
