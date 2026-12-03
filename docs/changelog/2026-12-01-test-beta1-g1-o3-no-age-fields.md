# A test keeps an age, a birthdate or a date of birth out of every schema and form

`apps/web/test/no-age-fields.test.ts` (Beta 1 gate 1, O3). No child's age is asked, and no
permission depends on one; this test now holds that as the lanes build.

- It reads names, not copy: identifiers, JSX attribute names and every key-shaped string, across all of
  `apps/web`, `packages/shared` and `packages/db`. Prose that mentions an age is fine.
- A name is split into words, so `athleteAge` and `DATE_OF_BIRTH` are caught and `page` is not. Two exceptions,
  each one name in named files: the timezone cookie's `COOKIE_MAX_AGE`, and the existing
  `profiles.birthdate` column's declaration in `schema.ts`.
