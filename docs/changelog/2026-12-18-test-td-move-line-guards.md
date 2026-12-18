# The line after a move is tested against late answers

- **Who it affects:** no one using the app; nothing it does changes. It is for whoever next changes
  the line that says "Moved Heavy B from today to …" on the day page.
- **What changed:** three checks in `apps/web/components/day/use-move-toast.ts` handle an answer that
  arrives after a newer move. No test failed when one was removed. `move-back-line.test.tsx` now has
  a case for each place they apply:
  - a cancelled move that lands late does not put its workout's name on the newer move's line;
  - a Move back that lands, or is dropped, after a newer move leaves the newer move's line alone;
  - a Move back dropped after a newer move is not announced, since its button has gone.
