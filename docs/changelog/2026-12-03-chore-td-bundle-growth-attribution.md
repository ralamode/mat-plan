# Why every page's JavaScript grew about 2 KiB after #865, and why none of it is left to remove

Tech debt. Nothing on the screen changes, and no code changes.

- `next build` and `next analyze` at #865 and at its parent split its +0.7 to +3.0 KiB per route
  in two. About 0.6 KiB is #865's own code (`value-origins.ts` and the `day-shapes.ts` it feeds), on
  the routes that loaded the program shapes. The rest, up to 1.3 KiB on every route including `/`,
  is no code: every Turbopack module id in the build gained a digit, so every id and every
  reference to one grew by a byte. The build grew by 11 modules at the same time; that the id
  width follows the module count is inferred, not documented.
- After #879, `main` has fewer modules and the shorter ids again, and `value-origins.ts` ships only
  on the day page and `/design/program`, which use it. Nothing is left to fix.
- [tech-debt](../tech-debt.md) records the effect and how to recognise it, since it can happen
  again. The [performance ledger](../performance-ledger.md) has the measurement.
- #875's changelog fragment and tech-debt note said three of `kept-tap.test.tsx`'s cases fail on
  the old code. Four do (rerun against the pre-#875 `use-row.ts`). Both now say four, and the
  tech-debt note names them.
