# Lint config — a comment now states typescript-eslint's real `ignoreRestSiblings` default

Comment only; lint behaves exactly as before.

- **2026-12-06** — **`apps/web/eslint.config.mjs`'s note on `no-unused-vars` said `ignoreRestSiblings`
  defaults to `true`; typescript-eslint's default is `false`.** The comment now says so, and says why
  the other defaults apply (the options object sets only `argsIgnorePattern`). Checked against the
  installed rule (8.72.2) and probed: in `const { a, ...rest } = o`, an unused `a` still warns.
- **Also in that note:** "this silences nothing today" was true when the pattern landed (#378) and is
  not now. Without `argsIgnorePattern`, `pnpm lint` reports 14 more warnings, later underscore-prefixed
  mock parameters among them, so the sentence is now in the past tense and says so.
