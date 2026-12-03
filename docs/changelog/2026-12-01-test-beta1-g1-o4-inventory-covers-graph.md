# A test holds every household column to the data inventory

`packages/db/src/privacy-inventory.test.ts` (Beta 1 gate 1, O4). Every column of every table the
household erasure reaches must be listed in `docs/privacy/data-inventory.md` §1a, or be an internal
key: a table's own id, or a key to another household row. Each G1 migration that adds a column now
adds its inventory line in the same PR, or this test fails.

- Only the "Personal columns" cell counts; a column named in the notes ("No `public_id`") does not.
- The only columns left out are a table's own id and a named list of keys that only say which row
  this one belongs to, each checked against the schema; a key that says which athlete never is.
