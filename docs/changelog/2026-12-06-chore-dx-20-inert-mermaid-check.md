# DX-20 follow-up — a change to the Mermaid parser's folder no longer builds the app or runs the smoke

[DX-20 plan → C8](../plans/dx-20-pr-mermaid-check.md). CI scoping only; nothing in the app changes.

- **2026-12-06** — **`.github/mermaid-check/**` joins `changed-scopes.mjs`'s `INERT` list**, so a
  pull request that changes only DX-20's PR-description parser (a Dependabot bump of its own
  package, most often) skips `next build` and the Playwright smoke. The app never imports that
  folder; it has its own package and lockfile.
- **What still runs:** the mutation proof, as for every `.github/` change, and the import pins when
  a `package.json` changes (any depth). `changed-scopes.test.sh` pins both with a case each, and each
  case fails without the new entry.
- **Tech debt:** the `INERT` clause leaves "Mermaid in tracked docs is not checked…"; the rest of
  that row stands.
