# A ✓ resolves the household once, not twice

PERF-3 2a ([plan](../plans/perf-3b-page-rerender.md) → PR 2). Nothing on the screen changes.

- The four day-page row actions (✓, un-✓, re-✓, Change) no longer read the athlete before the
  write. Their one DAL call resolves the household once and checks the athlete in it
  (`lib/dal/day/row-scope.ts`), then hands that scope to the writer. Per write: Clerk's `auth()`
  3 → 2 and membership lookups 2 → 1, pinned by `row-actions.statements.test.ts`.
- An athlete outside the household is still `not_found`, with the same bytes and no writer call,
  and its miss is reported from the DAL. The four actions are household-addressed in the boundary
  matrix, as Program order is; the wrong-household proof moved to the day DAL's tests.
- React's `cache()` does not share inside a Server Action. Five comments that said it did are
  corrected (`session.ts`, `household.ts`, `profiles.ts`, `catalog.ts`, `profile-actions.ts`), with
  a lessons entry and a tech-debt row for the ten actions that still resolve two to four times.
- The tenancy guards now know every household resolver, not only `getHouseholdScope`:
  `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS` (`getHouseholdScope`, `rowScope`) is what no
  source file outside `lib/dal` may name (`.js` files included) and no `lib/dal` file may re-export
  under another name, and `lib/dal/scoped.test.ts` reads `await rowScope(…)` as a resolved scope. The household matrix also fails a refusal that calls `refresh()`.
- [Day page guide](../features/day-page.md) invariant 8; [write path](../features/write-path.md)
  invariants 1, 2 and 13; [architecture](../architecture.md) §2b and §2i.
