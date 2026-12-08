# CI — a pull request that changes only a template or SECURITY.md no longer runs the mutation proof

CI only; the app does not change.

- **2026-12-08** — **The mutation proof skips inert `.github/` files** (DX-18 savings): the trigger
  list in `changed-scopes.mjs` matched all of `.github/`, so a change to only the PR or issue
  templates, `SECURITY.md`, the Mermaid parser or an image there still ran every mutation shard,
  though none of those is what a patch applies to or what runs the gate. The blanket entry is gone; a
  workflow or a CI script under `.github/` still runs every flag through the existing
  workflow-or-script check, and a `package.json` or `tsconfig` anywhere still triggers.
  `changed-scopes.test.sh` covers both directions, and two probe mutants (the blanket entry put back;
  the workflow-or-script check dropped from the trigger) each turn a new case red. Measured before the
  change: 3 of the last 130 merges were inert-`.github/`-only.
- **Review fixes in the same PR:** the template entry in `INERT` is anchored (the folder, or the
  one `.md` file), so a code file named like a template is no longer inert; the root `.npmrc`, which
  every mutation shard's `pnpm install` reads, now triggers the proof; `INERT`'s docblock says a
  `.github/` entry there also exempts the proof; the test helper refuses a case whose fixture
  changed nothing; and the mutations README and the DX-18 plan's D7 say what the trigger is now.
