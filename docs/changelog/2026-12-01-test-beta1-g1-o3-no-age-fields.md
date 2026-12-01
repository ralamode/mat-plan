# A test keeps an age, a birthdate or a date of birth out of every schema and form

`apps/web/test/no-age-fields.test.ts` (Beta 1 gate 1, O3). No child's age is asked, and no
permission depends on one; this test now holds that as the lanes build.

- It reads names, not copy: identifiers, keys, form field names and ids, and FormData reads, across
  `packages/shared` and `apps/web`'s app, components and lib. Prose that mentions an age is fine.
- A name is split into words, so `athleteAge` and `DATE_OF_BIRTH` are caught and `page` is not. A
  cookie's `max-age` is the one exception, with its reason.
