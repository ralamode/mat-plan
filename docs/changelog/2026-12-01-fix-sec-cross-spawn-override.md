# A critical advisory in the production dependency tree is patched

- `cross-spawn` 7.0.6 had a critical command-injection advisory (GHSA-ghv9-86vm-4v8m, Windows `cmd.exe`
  only). It reached the production tree through `@vercel/functions` › `@vercel/oidc` ›
  `@vercel/cli-exec` › `execa`, and it failed every PR's and `main`'s production audit from
  2026-12-01.
- A pnpm override now takes 7.1.2, capped below 8 so the new major isn't pulled in. The release was
  reviewed before adoption: the change is the escaping code only, with no install script and no new
  dependency.
- Nothing in the app changes. The production audit is green again.
