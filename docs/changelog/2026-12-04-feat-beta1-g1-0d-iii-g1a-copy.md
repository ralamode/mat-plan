# A test now fails on a sentence written inline on the logging, program and onboarding screens

Beta 1 gate 1, chunk 0, PR 9a ([plan](../plans/beta1-g1-chunk-0-refresh-pr-9.md) → § Refresh · PR 9,
P39; `I18N-1`'s first step). Nothing a person sees changes.

- **The guard.** `apps/web/test/copy-is-keyed.test.ts` reads every `.tsx` under `COPY_KEYED_PATHS`
  (the three G1 lanes' screens) and fails on JSX text, a string or template reached from a JSX child,
  or copy in an attribute, written in place instead of read from a copy module. It walks a ternary's
  branches and what follows `&&`, which the ESLint rule `I18N-1` planned misses. Its red and
  green cases test the scanner on its own. It runs before push as a filesystem scanner. It also
  reads an object literal spread as attributes, and counts a named entity as a letter unless it is
  a known glyph (`&nbsp;`, `&mdash;`); `role` is never copy.
- **The eight strings it found are keys now:** the weigh-in form's "Weight" and "Unit", the day
  nav's arrow names, week-strip cells and date-line words (`DAY_NAV_COPY`), the settings row's export
  name, and "Loading…", which five places spelled and now read `LOADING_LABEL`.
- Tests and e2e specs that spelled these strings read the constants, the weigh-in editor's field included (`AMEND_WEIGHT_FIELD`, from `AMEND_COPY.valueLabel`). The day-page, program-builder
  and movement-picker guides, and `I18N-1`'s row, say where the rule lives.
