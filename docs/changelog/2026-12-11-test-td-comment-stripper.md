# The tests that read source code share one comment stripper, which parses the file instead of pattern-matching it

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, five copies of a comment-stripping regex fed the guards that match calls and names in
    source text (`apps/web/test/source-scan.ts`, `packages/shared`'s `source-graph.ts`,
    `packages/db`'s `scope.test.ts`, and `db:verify`'s `codeOf` and erasure lock pin), in three
    spellings that already disagreed. Each was wrong somewhere a real file reaches: a `/*` inside a
    string (a glob such as `'**/*.ts'`) swallowed the code up to the next `*/`, a `//` inside a regex
    literal cut its line, and `codeOf` kept every JSX `{/* … */}` comment.
  - Now `packages/shared/src/test-support/comments.ts`'s `stripComments` is the one copy: it takes
    out exactly the comments TypeScript's parser skips as trivia, keeps their line breaks so line
    numbers still match, and refuses a file outside the JS/TS family. The five call sites read it;
    `codeOf` is gone.
- **Outside the lane's files:** the one stripping line in `packages/db/scripts/verify/erasure.ts`'s
  lock pin (erasure's file), by the desk's ruling.
- **Not changed:** the CSS comment strippers in the token tests (another language), and the
  line-level "is this line a comment" checks in `side-effect-free.test.ts` and
  `no-bare-unhide.test.ts`.
