# A critical advisory in the production dependency tree is patched

- `cross-spawn` 7.0.6 had a critical command-injection advisory (GHSA-ghv9-86vm-4v8m). It applies on
  Windows only: an argument could break out of its quoting when the command was a batch file. It
  reached the production tree through `@vercel/functions` › `@vercel/oidc` › `@vercel/cli-exec` ›
  `execa`, and the production audit failed on PRs from 2026-12-01.
- A pnpm override keyed to the vulnerable 7.x releases only (`cross-spawn@>=7.0.0 <7.1.2`; 7.1.0 has a follow-up advisory and 7.1.1 a batch-file regression) now takes 7.1.2. It leaves
  any other major alone and retires itself once nothing resolves a vulnerable version.
- The release was reviewed before adoption. Besides the Windows escaping fixes, it changes one thing
  on every platform: it closes a file descriptor that `readShebang` used to leak. It adds no install
  script and no new dependency. The review's tarball integrity is recorded in the override's
  comment.
- Nothing in the app changes.
