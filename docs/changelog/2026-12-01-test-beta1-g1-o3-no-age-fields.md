# A test keeps an age, a birthdate or a date of birth out of every schema and form

`apps/web/test/no-age-fields.test.ts` (Beta 1 gate 1, O3). No child's age is asked, and no
permission depends on one; this test now holds that as the lanes build.

- It reads names, not copy: identifiers, JSX attribute names and every key-shaped string, across
  `packages/shared` and `apps/web`'s app, components and lib. Prose that mentions an age is fine.
- A name is split into words, so `athleteAge` and `DATE_OF_BIRTH` are caught and `page` is not. The timezone
  cookie's `COOKIE_MAX_AGE` is the one exception, with its reason.
