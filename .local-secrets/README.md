# .local-secrets/ — local, uncommitted credentials

**This README is the only committed file in here.** Everything else is gitignored
(`/.local-secrets/*` with a `!README.md` exception in the root `.gitignore`), so the
folder's _existence and contents are documented_ while the secrets themselves never
get committed. **Never commit a real secret file to this folder.**

These are account/recovery secrets that are **not** app environment variables (env
vars live in `apps/web/.env.local`, which is separately gitignored).

## What lives here (local only)

| File                        | Contents                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `vercel-recovery-codes.txt` | Vercel account 2FA recovery / backup codes                                                                |
| `pii-terms.txt`             | The term list `pnpm scan:refs` and the pre-push hook search for: personal data itself (data inventory §9) |
| `pii-scan-ids-<time>.json`  | Each scan's commit and blob ids of every match, kept until the removal is proved                          |
| `pii-signoff.json`          | The refs and commit ids at the maintainer's sign-off of the household's residuals                         |

The last three belong to [runbooks.md](../docs/runbooks.md) → "Scan every ref for personal data". The scan
reads the term list from the **main checkout's** `.local-secrets/`, so a worktree has no copy of its own.

## Related local secrets (elsewhere)

- **`apps/web/.env.local`** — `DATABASE_URL` (Neon pooled),
  `DATABASE_URL_UNPOOLED` (Neon direct). Loaded by `pnpm dev`.

## Rules

- Treat everything here as sensitive; do not paste into commits, PRs, logs, or issues.
- If a secret is exposed, rotate it at the source (Vercel account settings, Neon console)
  — these local copies are conveniences, not the source of truth.
