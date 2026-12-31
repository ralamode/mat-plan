---
name: db-migration
description: Make a mat-plan schema change safely — edit packages/db/src/schema.ts, drizzle-kit generate, hand-harden the SQL (timeouts, breakpoints, NOT NULL via backfill, expand→contract), seed idempotently from packages/shared, add a db:verify proof, and pass the forward-only / Squawk / drift gates. Use for ANY change to the Drizzle schema, a migration, a reference table, or a seed — "add a column", "new table", "migration", "change the schema", "seed X".
---

# DB migration

Rules: [AGENTS.md](../../../AGENTS.md) → "Schema & migration conventions" and "Database / migration
PR rules". Traps: [docs/lessons.md](../../../docs/lessons.md) → "Database / migrations". A migration
**always** owes a plan with a DB-safety lens (`plan-with-panel`), and **one migration per PR**.

**Forward-only is permanent.** Once a migration is on `main` it cannot be edited, only fixed forward
(#139 → #147). Get it right on the branch.

## 1. Edit the schema

- There is one file, `packages/db/src/schema.ts`. Casing is `snake_case` via `drizzle.config.ts`.
- Conventions: `bigint` identity PK, `public_id` UUIDv7 for anything that leaves the server,
  `client_id` UUIDv7 with a **NON-partial** unique index for anything new — a partial arbiter stops
  arbitrating once the row hides, so a replay inserts a twin
  ([ADR 0008](../../../docs/decisions/0008-deletion.md) 3.4; `uq_profiles_client_id`, migration
  `0020`, was the first built that way, and `V1-9b` B0 — migration `0021` — re-predicated the five
  older ones, so this is now the whole schema's rule and not a new-table convention) — `timestamptz` everywhere, `deleted_at` for soft delete, an FK plus a covering index on every ref, and
  `idx_<table>_<cols>` naming.
- Enums are **reference tables seeded from a `packages/shared` as-const array**, or text + CHECK for
  status. Never `pgEnum`.
- A composite FK's parent key must be `primaryKey()` or `unique()`, **not `uniqueIndex()`**. The index
  is created after the FK, so the migration aborts (lessons.md, 0011).

## 2. Generate, then harden by hand

```bash
pnpm db:generate --name <id>_<slug>   # → packages/db/migrations/NNNN_<id>_<slug>.sql + meta/ (e.g. 0011_gap3_quantities_expand)
```

- Always pass `--name`. Without it you get a random name (`0010_chemical_miss_america`) that says
  nothing in a review.
- **Add or drop in one change?** drizzle-kit prompts "rename?" and needs a TTY. Generate in two
  passes, merge them, and **fix the promoted snapshot's `prevId`**. CI checks the chain.

Then edit the generated SQL, the way 0009–0011 do:

```sql
-- <WHY, plan link, and the safety argument: prod row counts, lock impact, why each step is safe>
SET lock_timeout = '5s';--> statement-breakpoint
SET statement_timeout = '60s';--> statement-breakpoint
ALTER TABLE "x" ADD COLUMN IF NOT EXISTS "y" text;--> statement-breakpoint
```

- **Every statement gets `--> statement-breakpoint`, the SETs included.** Without it you get
  "cannot insert multiple commands into a prepared statement".
- **`ADD COLUMN … NOT NULL` on a populated table fails.** Split it: add nullable → backfill `UPDATE`
  (bounded) → `SET NOT NULL`. A new constraint on existing data: `NOT VALID` now, `VALIDATE` in a
  **separate PR**, applied before the next merges (in one transaction they'd share the lock, and NOT
  VALID buys nothing). ⚠️ drizzle's migrator runs **every pending file in one transaction**, not one
  per file, so it's the queue (AGENTS.md → Database / migration PR rules, "Queue") that keeps them
  apart, not the files.
- **Destructive changes are expand→contract across deploys.** Add the new column, then ship code
  that writes both and reads the new one, backfill, and drop the old column in a later PR. Only
  collapse the steps with evidence (0011 had 0 prod rows) written in the header.
- **Indexes:** `CONCURRENTLY` can't run inside drizzle's migration transaction (one for all pending
  files), and no runner applies a file outside it. So Squawk's `require-concurrent-index-creation`
  is on, and each plain `CREATE INDEX` on a table that **already exists** needs
  `-- squawk-ignore require-concurrent-index-creation` directly above it, with the reason above
  that: the table's size and why a `SHARE` lock for the build is harmless. The written reason is the
  gate. An index on a table the same file creates needs nothing. On a large hot table, stop and
  plan the runner first.
- **Squawk exceptions:** `-- squawk-ignore <rule>` on the line **directly** above the statement, with
  the justification above that. Any comment in between silently voids it.

## 3. Seed (if reference data changed)

- Add the value to the `packages/shared` const. `packages/db/src/seed.ts` reads it.
- `onConflictDoNothing` on the natural key is the default. `UNITS` deliberately uses
  `onConflictDoUpdate` so the table mirrors its source. Never switch a row that FKs depend on to
  DoUpdate if it could change the key.
- 🔴 **A conflict target on a partial index must repeat the index's predicate, and the KEY DIFFERS BY
  METHOD** — the single-source is [lessons.md](../../../docs/lessons.md)'s `42P10` entry, verified in
  drizzle `0.45.3`'s source. `onConflictDoUpdate` reads **`targetWhere:`**; `onConflictDoNothing` reads
  **`where:`** and **silently drops** `targetWhere`, so the predicate vanishes, the partial index
  cannot be inferred, and you get `42P10` with no sign of why. This line used to prescribe
  `targetWhere` for both, which is the broken form for the method the seed actually uses.

## 4. Prove it in `db:verify`

`packages/db/scripts/verify.ts` runs every migration on in-process PGlite, seeds **twice**
(idempotency), then runs sections marked `// ── <ROW-ID>: <title> ──`. Append one for this change,
before the final log:

- column shape (`columnsOf`), CHECK ↔ const parity (`assertCheckCoversConst`), reference table ↔
  const (`assertRefTableMatches`)
- each new constraint **rejects** bad data (`expectRejectedBy('<constraint_name>', fn)`)
- the happy path round-trips through the real writer or DAL query
- a proof that pins `NOT VALID`, or a name a later migration changes, uses `assertNotYetValidated` or `accepts` **now**. If your
  migration changes what an older proof pins, that proof's `accepts` ships in an earlier PR and reaches production first
  ([README](../../../packages/db/scripts/last-deploy/README.md))

`verify.ts` is typechecked since DX-7 (`packages/db/tsconfig.json`, wired into `pnpm typecheck`), so a
stale column reference is now a compile error. A **tautological** assertion still is not — only running
it proves anything. Run it.

## 5. Local gates

Where each gate runs is one list: [AGENTS.md](../../../AGENTS.md) → "Local hooks vs CI merge-gates".
CI runs `db:verify` and every mutation shard on a schema change; locally, run the proofs and the
patches you are writing (`pnpm --filter @mat-plan/db db:mutations --only <n>`).

```bash
pnpm db:generate && git status --short packages/db/migrations   # must be clean: no drift
pnpm verify                                                       # includes db:check and db:verify
npx squawk-cli@2.66.0 -c .squawk.toml packages/db/migrations/NNNN_*.sql
```

CI adds: **the code in production on your migration** (`migrate-upgrade`), the **forward-only guard** (migrations may only be ADDED; `_journal.json` append-only and in
time order), `snapshots:check` (each snapshot's `prevId` is the id before it, never its own),
`drizzle-kit check` (two snapshots claiming one parent), **Squawk** on added `.sql`, and the **drift guard**. There is **no
Neon-branch apply** yet (tech-debt.md), so don't cite one. Where each of these runs: AGENTS.md → "Local hooks vs CI merge-gates".

⚠️ **Generate on top of the newest migration on main, never before it.** drizzle's migrator applies a
migration only when its journal `when` is later than the newest one already applied, so a migration
generated before another one that merged first is **skipped on prod without an error**. The guard
fails a journal out of time order, and both of its messages point here.

### Regenerate on top of main

When another migration lands while yours is open (or the snapshot chain broke after a merge or a
regenerate). Each command is one line; run them from the repo root.

1. Save your migration's SQL and hand-hardening **from the commit that has your real SQL**, not one
   after a wrong regenerate: `git show <commit>:packages/db/migrations/<your file>.sql`, saved
   outside the repo.
2. Bring main in, and make sure it **is** in. A merge that CONFLICTS is fine: you resolve it below,
   and it is still in progress. A merge that is REFUSED (a dirty tree: "Your local changes would be
   overwritten") brings nothing in, and every later step then regenerates against an old main and
   drops main's columns. Resolve `packages/db/src/schema.ts` by keeping **both** sides, never "ours".

   ```bash
   git fetch origin && git merge origin/main
   git rev-parse -q --verify MERGE_HEAD >/dev/null || git merge-base --is-ancestor origin/main HEAD || echo "STOP: main is not merged"
   ```

   The second line must print nothing.

3. Make `meta/` **exactly** main's. A snapshot with your number is **main's** and stays; any snapshot
   of yours that main lacks goes, **tracked or untracked**, or drizzle-kit diffs against it and emits
   main's DDL as yours:

   ```bash
   rm -rf packages/db/migrations/meta && git checkout origin/main -- packages/db/migrations/meta
   git add -A packages/db/migrations/meta && git diff --cached --stat origin/main -- packages/db/migrations/meta
   ```

   The second line must print nothing.

4. Delete only your own `.sql`, then generate. A migration with a schema change:

   ```bash
   pnpm --filter @mat-plan/db db:generate --name <id>_<slug>
   ```

   A hand-written migration **with no schema change** (a backfill, a `VALIDATE`):

   ```bash
   pnpm --filter @mat-plan/db db:generate --custom --name <id>_<slug>
   ```

   then paste your saved SQL into the new file.

5. The new `.sql` must contain **only your change**. Re-apply its hand-hardening (§2). Then commit:
   while a merge is in progress, that commit concludes it. In this recipe, never edit a `when` or a
   `prevId` by hand. (Repairing a `prevId` is right in one other case, the two-pass add-or-drop
   above, where no merge with main is involved.)

## 6. Ship and deploy order

- The PR description gets a **Mermaid ERD** (no backticks in labels) and the DB section of the
  template: lock/rewrite risk (paste the Squawk output), backfill plan, rollback, PII, new indexes.
- `migrate.yml` applies to prod **on merge to main** (GitHub Actions is the only migrator, never
  Vercel). Expand migrations therefore land **before** code that needs them. A contract (drop)
  lands only after no deployed code reads the column.
- Before a destructive or backfill step: cut a Neon restore branch ([runbooks.md](../../../docs/runbooks.md)).

## Done when

- [ ] The generated SQL is committed and hand-hardened: `lock_timeout` and `statement_timeout`, breakpoints, NOT NULL via a backfill.
- [ ] No applied migration was edited, and `drizzle-kit generate` leaves a clean tree.
- [ ] Seeds come from `packages/shared` consts and are idempotent.
- [ ] Each new constraint has a `db:verify` proof.
- [ ] The PR states the deploy order: expand before the app, contract after.
- [ ] `migrate-upgrade` is green with the code in production on the new schema; what it accepts is named in `packages/db/scripts/last-deploy/` (its README).
- [ ] At the merge, production serves the base that run tested (`docs/runbooks.md` → "Before a migration merges").

## Red flags

- A modified file under `packages/db/migrations/` that already exists on `main`. (#132)
- Generated SQL committed unedited, with no header, timeouts or breakpoints. (lessons: "cannot insert multiple commands")
- A `DROP`/`RENAME` in the same PR as the code that stops using it. (hypothesis)
- A new constraint with no `db:verify` rejection proof. (hypothesis)
- `drizzle-kit push` anywhere. (hypothesis)
