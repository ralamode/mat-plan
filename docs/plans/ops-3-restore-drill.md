# OPS-3 — restore one household from backup, rehearsed

> Backlog: [plan.md](../plan.md) row OPS-3. Milestone: [beta-1](../milestones/beta-1.md) → the Gantt's
> `ops3` bar, which `Invite family 1` waits on, and the Beta 0 exit boxes _"a single household has been
> restored from backup without touching any other"_ and _"`OPS-3`'s per-household restore has been
> rehearsed **before** any real household is deleted"_.
>
> **The PRs, then one drill:** this plan; the ledger docs and the notice (the erasure lane's); the copy
> core; the ledger reader; the runner; the drill, run once by the maintainer in their own terminal; its
> dated record (§ "The PRs").
> **No Claude session connects to production or to a branch of it.**
>
> _Roadmap alignment (2026-12-08): advances `OPS-3`, which gates the first outside invite and the first
> real deletion of an outside family's data; consumes `PRIV-3`'s graph and gates; checked against the
> private roadmap, nothing to add here._
>
> Redrafted from an unmerged draft of 2026-11-13 after `PRIV-3` shipped the graph, the erasure core,
> `erase-household`, `erase-athlete`, the production host pin and a three-grain ledger, and after the
> fresh start removed the seeded household. Reshaped by a four-lens panel on 2026-12-08: the drill now
> runs the restore in its real direction, and the tool is three PRs (review-response log at the bottom).

## Goal

Today a mistaken or fraudulent household deletion is **not practically recoverable**
([runbooks.md](../runbooks.md) → "Delete a household and everyone in it", Precondition 1). The branch
held across a deletion is a copy of the **whole** database: restoring it rolls back every other
family's writes and brings back every deletion made since. So no outside family's data may be deleted,
and no outside family invited, until one household can be put back on its own.

When this work is done:

1. **A guarded tool copies one household** from the branch held across its deletion into production.
   It is a dry run by default, runs in one transaction, keeps the original ids, refuses anything the
   deletion ledger says must stay deleted, and restores **no sign-in access**: binding an account is a
   separate, verified step.
2. **The runbook says who may ask for a restore, and how it is done.**
3. **It has been rehearsed once**, end to end in its real direction, on a throwaway household that
   holds nobody's data, and the result is recorded with a date and no ids.

## Acceptance

**Verbatim, from [plan.md](../plan.md) row OPS-3:**

> **OPS-3 — restore one household from backup, rehearsed.** The runbook's restore section is a TODO.
> Per-household restore (branch → extract → copy) plus a deletion ledger, because a whole-database
> point-in-time restore rolls back other families and un-deletes deleted ones. One drill; delete the
> drill branch.

and the invariant the row sets: **a per-household restore replays the ledger before the data is
served.** A restored household has no membership, so no one can read it (`apps/web/lib/dal/household.ts`
resolves a household only through a membership) until the bind step, which comes after the ledger
check.

The row's "two locations" paragraph (the preview project) is moot here: the tool refuses the preview
as a target, and the preview's own recovery is a rebuild from `db:migrate` and `db:seed`.

**Done when:**

1. **`pnpm --filter @mat-plan/db db:restore-household` is a dry run by default**: the whole copy and
   the comparison, then `ROLLBACK`. `--apply` commits. Every input is passed inline from a hidden
   prompt, never exported.
2. **Its checks run in a fixed order, and any failure refuses with nothing written:**
   1. **both connections** pass the gate matrix (§2): the target is production by the pin for
      `--apply`; the source is a different endpoint; `current_database()` read on both;
   2. **H is absent from the target** (no row with its `public_id`, live or hidden);
   3. **the extract holds exactly one `households` row**, and H is not a seed household
      (`seedTargetIssue`);
   4. **the ledger** (§4): every line that starts `target` parses; on `--apply`, H's own `target:`
      line is found and is `reversed` (so a wrong or stale ledger file refuses); no other `target:` line
      names an id in the extract unless it is `reversed`;
   5. **same schema**: source and target each match the checkout's migration journal;
   6. **catalog references agree**: each out-of-household row the extract references has the same id
      and natural key on both sides;
   7. **every copied id is at or below the target's sequence**;
   8. copy, then compare every copied table with the source; re-read the journal; any difference →
      `ROLLBACK`;
   9. `COMMIT` (with `--apply`) or `ROLLBACK`.
3. **`db:verify` proves on PGlite:** the round trip (extract, erase through the core, copy back, compare
   byte for byte, every other household unchanged); each refusal; **every graph table classified** as
   copied or not restored, and **every copied column's type on a reviewed list**, so a new table or a
   new column type turns the proof red until someone decides; no value in any failure's output. A mutation that
   skips a table in the copy turns it red.
4. **runbooks.md** has "Restore one household from a Neon branch (OPS-3)": who may ask, the sitting,
   the bind, the partial-loss paths, the drill, an empty Drill log. The ledger has a `target:` line per
   entry and the 7-day branch cap (§4).
5. **The drill has run once** and its Drill log row is committed: date, `pass`/`fail`, elapsed time,
   "refused without a reversal: yes", "other households unchanged: yes", "branch deleted: yes". No ids,
   no counts, no table names.

## What is true today (read 2026-12-08)

- **The graph exists.** `packages/db/src/erasure/graph.ts`: `HOUSEHOLD_GRAPH` (21 tables, delete
  order), each `{ table, householdRows(scope) }`; `REFERENCE_TABLES`. `db:verify` proves P1 (every
  table classified), P2 (FK order), P7 (the predicates partition the households; a straddling row is
  matched by neither) and P8 (athlete grain agrees).
- **The erasure gates exist** (`packages/db/scripts/corrections/erasure-gates.ts`): `erasureTargetIssue`;
  the **production pin**, the one positive test for production; `PINNED_ENV_FALLBACKS`;
  `migrationIssue`; `seedTargetIssue`. `redact.ts`'s `redactedFailure` prints a SQLSTATE and a
  constraint name only. ⚠️ **"Not pinned" does not mean "not production"**: the pin also refuses
  production's own host with an extra URL parameter, another port or `sslmode=prefer`
  (`erasure-gates.ts:116-165`). Nothing in this plan treats a pin failure as proof of anything.
- **Helpers the tool needs are private today**: `populateEveryGraphTable`
  (`scripts/verify/erasure.ts`), `appliedMigrations` and `checkoutMigrations`
  (`scripts/corrections/registry.ts`). Those files are the erasure lane's; each export rides in the PR
  that first uses it, with that lane's agreement.
- **The ledger has three grains**, outside git and outside the database. Entries name ids in more than
  one role: an athlete entry also names the requesting household, an item entry names kept copies, a
  Q12 rename names an item that still exists. So "this id appears in the ledger" does not mean "this
  was deleted".
- **The branch held across a deletion** is cut immediately before the apply with no compute and kept 7
  days (household and athlete; 3 days for an item). Neon's point-in-time window is **6 hours**
  (data-inventory.md §8, read 2026-10-15). ⚠️ _Unverified_ since #710: that a branch with no compute
  can be read once compute is attached (`docs/runbooks.md:1550`); the drill is the first thing that
  depends on it.
- **`household-claim`** binds any account with no live membership to any live household, always as
  `owner`, and prints both ids (`registry.ts:973-1018`). A household's deletion keeps two kinds of
  account: one live in another household, and one already removed from H (`here: hidden`).
- **Production holds the maintainer's household.** Beta 1 adds tables (chunk 1), including
  `admissions`, which holds an invitee's email and has no `public_id`.
- **The role's `statement_timeout` is 15s and it has no `lock_timeout`** (migration `0028`);
  `migrate.yml` runs migrate and seed on every push to `main`.

## Design

### 1. What the restore copies: `RESTORE_PLAN`

It walks `HOUSEHOLD_GRAPH` forwards to extract and backwards to insert, through `householdRows(scope)`,
with the scope from the existing script constructor, so no raw household id reaches a predicate. One
declaration in `packages/db/scripts/restore/plan.ts`:

```ts
// shape, not final code. Completeness is db:verify's, not the compiler's.
export const RESTORE_PLAN = {
  households: 'copy',
  profiles: 'copy',
  // … every other graph table …
  household_members: {
    skip: 'Access is never restored by copy; it is bound after verification (§5).',
  },
  admissions: {
    skip: "An invitee's email; the deletion removed it, and an invitation is re-sent, not restored.",
  },
};
```

`db:verify` asserts: its keys are exactly `HOUSEHOLD_GRAPH`'s tables, and every column of every
`copy` table, read from the catalog, has a type on a reviewed list (`int8`, `int4`, `text`, `uuid`,
`bool`, `timestamptz`, `date`, `numeric`, `jsonb` today), each proven faithful once. So a Beta 1 table
or a new column type is a red proof and a decision, never a silent copy. A new column of a known type
needs no restore decision; if it holds personal data (a login id, say), the test that holds every graph
column to the inventory (`BETA1-G1` O4) is where it is caught, as for every schema PR. The comparison
walks the `copy` entries **on its own**, so a loop that skips a table cannot agree with itself.

### 2. The runner, its inputs and its gates

A new `packages/db/scripts/restore-household.ts`, not a `db:correct` entry: `registry.ts` is the
erasure lane's, is large, and anchors 49 mutation patches; a restore also reads one database and writes
another.

| Input     | Variable                      | Rule                                                                     |
| --------- | ----------------------------- | ------------------------------------------------------------------------ |
| Household | `RESTORE_HOUSEHOLD_PUBLIC_ID` | A UUID. Its own name, so a leftover erasure or claim id never reaches it |
| Source    | `RESTORE_SOURCE_URL`          | The held branch's direct string                                          |
| Target    | `DATABASE_URL_UNPOOLED`       | Required, no `DATABASE_URL` fallback (a proof, like mutation 544's)      |
| Ledger    | `RESTORE_LEDGER`              | A path to the ledger text; required in every mode                        |

**Input convention: `PRIV-3`'s, exactly.** Each value is read with `read -rs` and passed **inline on
the one command**, never exported (runbooks.md → "Delete a household", step 3), so `db:migrate`, a
correction or a claim in the same shell never inherits production's string. The tool prints which
inputs are set, by name. There is no reversal input: a reversal is the ledger line's own state.

**The gate matrix:**

| Side   | Dry run                                                                                                                                                                                      | `--apply`                  |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Target | `erasureTargetIssue(url, null, { apply: false, productionOnly: false })` plus `isPreviewTarget` (that mode alone admits the preview); `current_database()` read                              | the same, **plus the pin** |
| Source | the same                                                                                                                                                                                     | the same                   |
| Both   | neither is `-pooler`; `PINNED_ENV_FALLBACKS` unset; different endpoints, by the first DNS label with `-pooler` stripped; `source:` and `target:` hosts printed first, each with its pin line | the same                   |

The source session sets `default_transaction_read_only = on` in `onConnect` and reads it back. Each
transaction opens with `setLocalTimeouts(tx, '60s')` and `SET LOCAL TimeZone = 'UTC'` (`SET LOCAL`, so
a pooled client never carries it).

**Output never contains a value.** drizzle puts bound parameters in its error message and in a
`params` property, and this tool binds a household's rows; Node's `ERR_INVALID_URL` carries the whole
string, password included. So: one `try` around the runner, `uncaughtException` and
`unhandledRejection` handlers that print fixed text, both URLs parsed behind a catch, and every failure
through `redactedFailure`. Messages say "nothing restored", not the erasure's "nothing erased".

### 3. The copy, and why it is byte-faithful

- **Extract** (source, read-only): per table, `SELECT coalesce(json_agg(${table} ORDER BY ${table.id}),
'[]')::text FROM ${table} WHERE <householdRows(scope)>`. The table is its own row variable, because
  the graph's predicates are table-qualified (an alias fails with `42P01`). Held as text, never parsed
  in JS: a JS `Date` cuts `timestamptz` to milliseconds, and `updated_at` is the token LWW and
  correction guards compare; a JS number cuts `numeric`. Hidden rows keep `deleted_at`.
- **Insert** (target, one transaction, graph reversed, `copy` tables only): `INSERT INTO ${table}
OVERRIDING SYSTEM VALUE SELECT * FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, never
  `sql.raw`. A panel probe on PGlite round-tripped microseconds, `45.000`, `''` against `NULL`,
  escapes, emoji, `infinity`, jsonb values and a self-FK in one statement, and left the sequence alone.
- **One refused collapse:** JSON makes jsonb `'null'` and SQL `NULL` the same, and the md5 compare
  cannot see it (probe). The tool refuses when a copied jsonb column holds `jsonb_typeof = 'null'`;
  remedy, normalise it on a child branch.
- **Same schema**, checked before the copy and again before `COMMIT`: `jsonb_populate_recordset` makes
  a missing key an explicit `NULL` and drops a key the target lacks. Remedy (runbook): cut a child of
  the held branch, run `db:migrate` with **that child's** string inline, use the child as the source.
- **Ids are kept, so nothing is remapped.** Each catalog row the extract references must have the same
  id and natural key on both sides (the key is the referenced table's unique constraint, read from the
  catalog, not a hand list): a whole-database reset inside the hold could let an
  id name a different row, and a `NO ACTION` FK would not notice. Each table's largest copied id must
  be at or below `pg_sequence_last_value` of `pg_get_serial_sequence(...)`; `NULL` refuses (probe: a
  copy above the sequence succeeds and the next two app inserts fail `23505`). No `nextval`, no
  `setval`.
- **Straddling rows are not extracted** (P7), and a row that belongs to a live household is already in
  the target and refuses on its key.
- **Compare inside the transaction:** re-extract from the target; each `copy` table's text `md5` and
  row count must equal the source's.
- **A dry run is the apply without `COMMIT`.** It really inserts and holds row locks on production
  until it rolls back, which is why the sitting freezes merges (§5).

Terminal output: table names, row counts, `match`/`MISMATCH`, and the source's memberships as counts
by role and live/hidden (never ids), so the operator sees what the skip left behind.

### 4. The ledger

`runbooks.md` → "The deletion ledger" stays the one ledger, with its three grain sections. The tool
reads it as text, never sends it anywhere, and uses one machine-read convention, asked of the erasure
lane (§ "The PRs", PR 2):

- **Each entry carries one line `target: <grain> <public_id> <state>`**, state ∈ `removed`, `renamed`,
  `pending`, `reversed`. Every other mention of an id (the requesting household, a kept copy) is not a
  target and never refuses; the dry run reports it. **A line whose trimmed, lower-cased text starts
  with `target` but does not parse exactly refuses**, by line number, so a typo never turns a deletion
  into a non-target. PR 2 backfills the line into every existing entry.
- **Matching is by hex-normalised UUID**, and the tool refuses a ledger holding a UUID-like token that
  is not canonical (naming the line number, never the value).
- **On `--apply`, H's own target line must be present and `reversed`.** The deletion that removed H
  wrote it, and retention keeps it while the held branch exists, so its absence means the wrong file.
- **Any other target line naming an id in the extract refuses**, whatever its state, unless it is
  `reversed`. A `pending` or `renamed` line has no override: the runbook sends those to the maintainer.
  Normally none arises, because the held branch was cut after any earlier removal.
- **`Reversed`** records the restore's commit time and the verifying channel. A whole-database replay
  skips reversed entries, or it would delete a correctly restored household again.
- **Retention, by a cap instead of a branch audit:** no branch of production outlives 7 days from its
  creation (Neon's expiry where it exists), and a branch can only be cut from a point at most 6 hours
  old; so every ledger entry, at every grain, is kept for **7 days and 6 hours after its apply** (after
  the restore's commit for a `reversed` entry), and then deleted. That covers a point-in-time branch
  cut after the apply and the schema remedy's child branch. Item entries rise from 3 days to this.

### 5. The sitting: who may ask, the restore, then the bind

**Who may ask** (a precondition, as the deletion's is):

- the request is confirmed on **the channel recorded in H's ledger entry**, with the deletion's own
  verified requester, never on whatever address the request came from;
- a valid consent withdrawal is **never reversed on another adult's request**; an adult's own erasure,
  pending or applied, is never marked `reversed` on anyone else's request;
- a **re-signed consent form** is on file before the bind (the deletion removed the old one).

**The sitting:** merges frozen, the newest `migrate.yml` run green and nothing queued, no deletion
sitting open; compute attached to the held branch only for the sitting (the runbook's no-compute rule
is amended to say exactly this), its password reset on the branch first if Neon allows (unknown d;
if it is shared and cannot be reset, production's password is rotated after the sitting);
dry run; `--apply`; compute removed. Then re-run, dry run first, each correction in the Applied table
dated after the branch's cut (a correction is a no-op on rows already right).

**The bind is a separate step, after verification.** Only the consent-form signer is bound: an account
whose verified email in the production Clerk dashboard equals the ledger's recorded channel, or the
signer's own `here: live` id if that account still exists (PR 2 adds a signer mark to the ledger's
account block; the deletion's step 3 already identifies that account). A `here: hidden` id is never bound; other adults
are re-invited by that owner. If verification fails, the household is erased again. A family that
already signed up again holds a live membership, which `household-claim` refuses; the runbook gives the
maintainer that decision (move them, or keep the new household).

**Partial loss is out of scope for the tool.** The runbook offers two paths, chosen with the household:
give back what was lost by hand from the branch, or delete the household and restore it, which loses
every write since the branch point and is said first.

### 6. The drill: the real direction, on a throwaway household

The first draft drilled the mirror image (production as source, a branch as target, with a drill mode
that erased on the branch). Three lenses blocked it: it never rehearsed the pinned `--apply`, attaching
compute to a held branch, or a real ledger entry; and its "not production" gate was the negation of the
pin, which reads production's own host as "not production" given one extra URL parameter. So the drill
is a real deletion and a real restore of a household that holds nobody's data:

```mermaid
flowchart LR
  T[throwaway household in production] -->|deletion procedure: held branch, ledger entry, erase-household| G[gone]
  B[(held branch)] -->|read-only source, compute for the sitting| R[db:restore-household]
  R -->|dry run refuses without reversal, then --apply under the pin| P[(production)]
  P -->|bind, check, erase again| G2[gone]
```

0. **Prepare.** Answer the Neon unknowns below and write them into the runbook. Start a timer.
1. **Create the throwaway household** with `create-household-2026-11-17` and a second sign-in account
   of the maintainer's; log a few rows through the app. Its name is not a person's. Its id is taken
   from the correction's output with `read -rs`, never retyped.
2. **Delete it by the standing procedure, without the notice and the 7-day pause** (a household holding
   nobody's data has no one to notify); every other step runs as written: held branch, ledger entry
   with its `target:` line, `erase-household --apply`. Before the apply, the dry run's account block
   lists the second account only, and its total is the handful of rows logged. The Clerk account is
   kept: it is the maintainer's.
3. **Dry run before the entry is marked `reversed`**: it **must refuse** on the ledger.
4. **Mark H's `target:` line `reversed`; dry run**: every table `match`.
5. **`--apply`**, then re-run the same command: it **must refuse "already present"**.
6. **Bind** the second account with `household-claim`, sign in, and see the rows. Check the
   maintainer's real household is unchanged (its counts on the day page, by eye).
7. **Clean up.** Erase the throwaway household again (the same account-block and total check first);
   check the real household again; only then delete the held branch and confirm it is gone;
   delete the ledger's drill entries and any ledger export; before `unset`, `fc -l 1 | grep -c --
"$RESTORE_HOUSEHOLD_PUBLIC_ID"` prints 0; `unset` every variable including the claim's two; clear
   the scrollback; stop the timer.
8. **Record it**: the Drill log row, in the record PR. A failed drill is recorded as `fail`.

While the throwaway household exists, the milestone's ticked "the live app holds no test athletes" is
briefly untrue; step 7 makes it true again.

**When:** after the chunk 1 migrations the first invite needs are applied, so the drill exercises the
schema a family will write to, and before `Invite family 1`. No logging in the throwaway household
during the sitting.

**Neon unknowns, answered at step 0, not guessed:** (a) branch limit and a day's cost; (b) the console
path or `neonctl` command for a branch from a time or LSN; (c) whether a branch can carry an expiry;
(d) whether branch roles share the parent's password, and whether it can be reset on the branch alone;
(e) whether the 6-hour window has changed; (f) whether a branch with no compute can be read once
compute is attached; (g) whether a deleted branch can be recovered, and for how long.

## The PRs

| #   | PR                                           | Owner         | What                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | this plan                                    | restore-drill | The plan; `plan.md`, `roadmap.md`, `beta-1.md` link it                                                                                                                                                                                                                                                                                                                                                                                             |
| 2   | the ledger (docs)                            | erasure       | runbooks.md's three ledger sections: the `target:` line and its backfill, `Reversed`, the canonical-UUID rule, a signer mark on the account block, the 7-day-6-hour retention; "Cut a Neon RESTORE branch": the 7-day cap; the stale "do not run in production before 2b-ii" banner removed (2b-ii shipped); data-inventory §8 rows (the held branch with compute for a sitting, a ledger export, the restore's in-memory copy) and the field list |
| 2n  | the notice                                   | erasure       | notice.md's ledger sentence and its "cannot be undone", with its in-app mirror (`apps/web/lib/privacy/notice-content.ts`) and test; its own PR if it needs the maintainer's sign-off again                                                                                                                                                                                                                                                         |
| 3   | the copy core (`feat/ops-3-restore-copy`)    | restore-drill | `scripts/restore/plan.ts` (`RESTORE_PLAN`), `scripts/restore/copy.ts` (extract, copy, compare, sequence and catalog checks); `scripts/verify/restore.ts`; one mutation; the `populateEveryGraphTable` export. No environment, no runner, no ledger                                                                                                                                                                                                 |
| 4a  | the ledger reader (`feat/ops-3-ledger-read`) | restore-drill | `scripts/restore/ledger.ts`, pure (no database, no environment), with colocated unit tests: parse `target:` lines, refuse malformed ones and non-canonical UUIDs, match by hex                                                                                                                                                                                                                                                                     |
| 4b  | the runner (`feat/ops-3-restore-runner`)     | restore-drill | `scripts/restore-household.ts` (inputs, gate matrix, output discipline); its proofs; the two journal exports; `package.json`'s `db:restore-household`; runbooks.md's new section; `docs/features/erasure.md` one line                                                                                                                                                                                                                              |
| 5   | the drill record (`docs/ops-3-drill`)        | restore-drill | The Drill log row; Precondition 1's "not practically recoverable" becomes "recoverable for 7 days after the apply (drilled <date>)"; the beta-1 boxes and `plan.md`'s row, linking the log                                                                                                                                                                                                                                                         |

**Size.** PRIV-3's comparable scripts ran 1.6k to 2.2k lines with their proofs. Expect PR 3 at about
500, 4a at about 250 and 4b at about 600, most of each in proofs; each stays one concern.

**Order.** 2 and 3 run side by side; 4a follows 2 (it reads the format 2 writes); 4b follows 3, 4a and
`PRIV-3` 3b (both edit runbooks.md); the drill follows 4b and the chunk 1 migrations the invite needs.
PRs 3, 4a and 4b merge on the maintainer's double-check. The mutation number for PR 3 is asked of the
desk (this lane holds no block).

## Test plan (PRs 3 and 4)

PGlite, `db:verify`; one instance (the functions take a handle; two endpoints are the runner's).

1. **Fixture**: `populateEveryGraphTable` for H, plus a hidden row, a household-owned movement, an
   `updated_at` with non-zero microseconds, a `routine_config` object, a `''` `prescribed_snapshot`, a
   text value with a quote, a backslash and a newline. TEN-1's second household is the witness. Every
   type on the reviewed list has a non-`NULL` value in at least one copied fixture column.
2. **Classification**: `RESTORE_PLAN`'s keys equal the graph's tables; every copied column's type,
   read from the catalog, is on the reviewed list.
3. **Round trip**: extract → erase through the core → copy → compare. Digests and counts match; the
   witness is unchanged; hidden rows keep `deleted_at`; microseconds survive; every graph sequence's
   `last_value` is unchanged; the extract run under a non-UTC session still carries `+00:00`.
4. **Refusals**, each in a rolled-back transaction, in check order: H present (live, hidden); not one
   `households` row; a seed id; ledger: H's line missing on apply, H not `reversed`, a profile's line, a
   program's, a `pending` line, a non-canonical UUID, a malformed `target` line (`Target :`, a misspelled state);
   household reversed but profile not (still refused); a journal row missing; a catalog row with a
   different slug; a sequence below a copied id and a `NULL` sequence (both via `ALTER TABLE … ALTER
COLUMN id RESTART`, which rolls back; `setval` does not); a jsonb `'null'`; the gate matrix's rows,
   including production's string with an extra parameter on `--apply`.
5. **No values in output**: a forced failure in each of extract, copy, compare, and an unparseable
   source URL; the captured output holds no fixture value and no password.
6. **Source is read-only**: a write on the source handle fails (by proxy on PGlite, through the
   `onConnect` setting).
7. **A dry run leaves H absent.** **The mutation** (the copy skips a table) turns item 3 red.

Not covered by CI, and what the drill is for: two real Neon endpoints, TLS, a held branch with compute
attached, the pinned `--apply`.

## Risks / rollback

| Risk                                                                         | Mitigation                                                                                                                  |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Restoring a household, athlete or item that asked to be deleted              | `target:` lines at every grain, checked before `COMMIT`; a malformed line refuses; reversal is per id, the line's own state |
| A wrong, stale or mangled ledger file                                        | `--apply` needs H's own reversed line; canonical-UUID check                                                                 |
| Restored access lands with the wrong adult                                   | No membership is copied; the bind is a separate step, signer only, never a `here: hidden` id                                |
| A real restore writes a copy of production and reports success               | `--apply` needs the production pin                                                                                          |
| A branch outlives its ledger entry                                           | The 7-day cap and 7-day-6-hour retention (§4)                                                                               |
| Schema drift, or a migration landing mid-sitting                             | Journal read before the copy and before `COMMIT`; merges frozen for the sitting                                             |
| A new table, column or type copied without thought                           | `RESTORE_PLAN` classification and column pins                                                                               |
| Values or passwords in output                                                | One `try`, process handlers, URL parse behind a catch, `redactedFailure`, proofs on four failures                           |
| Production's string inherited by another command                             | Inline values only, never exported                                                                                          |
| The drill writes production                                                  | It does, on purpose, to a household holding nobody's data, by the standing procedures                                       |
| Restored rows keep their old `updated_at`; v1.5 sync keyed on it misses them | Out of scope; written in the module docblock as a constraint on sync's design                                               |

**Rollback.** The tool is a script nothing calls automatically; reverting it returns the runbook to
"not recoverable". An applied restore is undone by the deletion procedure, which is why the dry run is
mandatory.

## Alternatives considered

| Alternative                                                            | Why not                                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Runbook only, `psql \copy` per table                                   | 21 transactions, a hand-typed table list, the ledger checked from memory, no fidelity check, a child's data on disk       |
| `pg_dump --data-only` from a branch with every other household deleted | Runs the riskiest procedure once per other household; a dump file on disk                                                 |
| Whole-database restore plus ledger replay                              | Rolls back every other family: the reason the row exists                                                                  |
| A `db:correct` entry                                                   | `registry.ts` is the erasure lane's and anchors 49 patches; a restore reads one database and writes another               |
| Drill in the mirror direction with a drill-only erase (first refresh)  | Rehearses neither the pinned apply nor a held branch; its gate negated the pin (panel: security 1, db-safety 1, scope B1) |
| Drill on two throwaway branches                                        | No production write, but still a drill-only mode and gate, and still no pinned apply rehearsed                            |
| Drill in `mat-plan-preview`                                            | Fixture data and different catalog ids prove less, and the preview is publicly reachable                                  |
| A free-text ledger searched for any id                                 | An id in the ledger is not always a deleted one (panel: privacy B3, security 6)                                           |
| Branch-aware retention (keep an entry while any older branch lives)    | A step on every close-out; the 7-day cap gives the same guarantee by arithmetic                                           |
| A reference-table digest before and after                              | The tool only inserts graph rows; under a merge freeze nothing else writes the catalog                                    |

## Out of scope

Merging into a live household; restoring across lineages; restoring one athlete; the migration journal
reconcile after a whole-database restore; a household's full extract written to a file for hand-over;
re-running the drill after outside families are in production (a different case: their data would sit
on a branch with compute).

## Open questions (maintainer decisions)

1. **The drill writes production**: a throwaway household created, deleted, restored, bound and
   deleted again, with a second sign-in account of the maintainer's, skipping the deletion's notice and
   7-day pause because the household holds nobody's data. _Recommendation: yes._ It is the only drill
   that rehearses what a real restore does. The alternative is two throwaway branches (no
   production write, a drill-only mode, the pinned apply never rehearsed).
2. **Who may ask for a restore, and who is bound** (§5): the deletion's verified requester on the
   recorded channel; never reversing a withdrawal for another adult; a re-signed form; bind the signer
   only. _Recommendation: yes._
3. **The ledger convention** (`target:` lines backfilled into every entry, canonical UUIDs, a signer
   mark, 7 days 6 hours for every grain, a 7-day cap on every branch), made by the erasure lane in PR 2. _Recommendation: yes._ Item entries
   are kept 4 days longer than today.
4. **Absent households only**; a partial loss takes §5's two paths. _Recommendation: yes._
5. **Where the ledger lives for a run**: read from a file outside the repository and outside any synced
   or backed-up folder, created with `umask 077`, deleted after. _Recommendation: yes._

## Review-response log

### Carried from the first draft's panel (2026-11-13)

Correctness, simplicity, architecture and DB-safety/privacy lenses. Still applied here: values in
drizzle's error message (P-B2); a schema mismatch silently NULLs columns (C-B1); per-id reversal
(C-B2); UTC sessions and jsonb `'null'` (C-S3); a `NULL` sequence refuses, no `setval` (C-S4, C-S5);
the compare walks the graph on its own (C-S6); memberships not copied (C-S7); presence before the
ledger (C-S8); yes/no only in the public log (P-S6); a branch name identifies no one (P-N2); sync's
`updated_at` constraint recorded, not built (A-S4). Moot since: the graph and partition proofs (S-B1,
S-B2, A-B1, A-B2; `PRIV-3` built them), the seed tombstone (X-2), the host parser (S-S2), the witness
guard (P-B1) and the maintainer's own household as the drill subject (P-S7; superseded by panel round
1 below).

### Panel round 1 (2026-12-08)

> Lenses: db-safety, privacy, security, scope, each on Fable (high-stakes: an erasure-adjacent path
> that writes production). Cost: db-safety 281k · 11m42s; privacy 166k · 6m47s; security 195k ·
> 7m34s; scope 160k · 6m53s.

| #                | Lens                         | Critique (short)                                                                                                                                                                                          | Verdict                  | Resolution                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC1             | Security                     | **B.** Drill mode's "not production" negates a one-sided pin; production's string plus one parameter passes                                                                                               | **accepted**             | Drill mode removed; §6 drills the real direction. "What is true today" says a pin failure proves nothing                                                                                                                                   |
| DB1              | DB-safety                    | **B.** Same, plus the erase could receive the source pool, which is production                                                                                                                            | **accepted**             | As SEC1. DB1's two-branch drill is in Alternatives and Open question 1                                                                                                                                                                     |
| SC-B1            | Scope                        | **B.** The drill rehearses the mirror image; recommend a throwaway household in production                                                                                                                | **accepted**             | §6; Open question 1 puts the production write to the maintainer                                                                                                                                                                            |
| SC-B2            | Scope                        | **B.** Private helpers in erasure-lane files; size off by a multiple                                                                                                                                      | **accepted**             | Exports listed in PR 2 (or PR 3 by agreement); split into copy core and runner; sizes restated                                                                                                                                             |
| PR-B1            | Privacy                      | **B.** No rule for who may reverse; consent form deleted; an adult's own erasure                                                                                                                          | **accepted**             | §5 "Who may ask"; Open question 2                                                                                                                                                                                                          |
| SEC2             | Security                     | **B.** The re-bind can hand the household to the wrong adult as owner                                                                                                                                     | **accepted**             | §5: restore and bind separate; signer only; never `here: hidden`; erase again if verification fails; role counts printed                                                                                                                   |
| PR-B2            | Privacy                      | **B.** A stale, wrong or mangled ledger passes silently                                                                                                                                                   | **accepted**             | `--apply` needs H's own reversed line; canonical-UUID refusal; `RESTORE_LEDGER_EMPTY` dropped                                                                                                                                              |
| PR-B3            | Privacy                      | **B.** An id in the ledger is not always a deleted one                                                                                                                                                    | **accepted, simplified** | `target: <grain> <id> <state>` lines; other mentions never refuse. **Pushed back:** comparing a `renamed` hit's name with the ledger's new name; a `renamed` or `pending` hit refuses with no override instead, and goes to the maintainer |
| SEC6             | Security                     | Ledger fails open on spelling, wrong file, empty extract; free-form reversals                                                                                                                             | **accepted**             | Hex-normalised match; H's line required; exactly one `households` row; reversal checked against its line                                                                                                                                   |
| PR-S1            | Privacy                      | Branch-aware retention keys on the wrong property, has no bound, misses notice and inventory                                                                                                              | **accepted, via SC-S2**  | Replaced by the 7-day cap and 7-day-6-hour retention, which covers branches cut after the apply; notice and inventory edits listed in PR 2                                                                                                 |
| SC-S2            | Scope                        | A cap on branch life gives branch-aware retention by arithmetic                                                                                                                                           | **accepted**             | §4                                                                                                                                                                                                                                         |
| PR-S2            | Privacy                      | Compute on the held branch, the child branch and the ledger export are unlisted copies                                                                                                                    | **accepted**             | §5 sitting; PR 2's inventory rows; Open question 5; Neon unknown (g)                                                                                                                                                                       |
| PR-S3, SEC5, DB3 | Privacy, security, DB-safety | `read -s … export` contradicts `PRIV-3`'s inline rule; the history grep cannot work as ordered                                                                                                            | **accepted**             | Inline only, never exported; `fc -l` before `unset`; reversal passed from the variable; the claim's variables in close-out                                                                                                                 |
| PR-S4            | Privacy                      | `ID-1`'s six items unanswered; `admissions`; the preview paragraph                                                                                                                                        | **accepted**             | Table below; `admissions` skipped in §1; preview moot (Acceptance)                                                                                                                                                                         |
| SEC3             | Security                     | The target rule as written cannot be built; the source has no rules                                                                                                                                       | **accepted**             | §2 gate matrix; `current_database()` on both; hosts printed first                                                                                                                                                                          |
| SEC4             | Security                     | Nothing detects the drill touching production                                                                                                                                                             | **moot**                 | No drill mode. Step 6 checks the real household by eye                                                                                                                                                                                     |
| SEC7             | Security                     | Values reach the terminal outside `redactedFailure`                                                                                                                                                       | **accepted**             | §2 output discipline; test plan 5 covers four failures                                                                                                                                                                                     |
| SEC8             | Security                     | Branch credentials; the standing no-compute rule                                                                                                                                                          | **accepted**             | §5: password reset on the branch if possible, compute only for the sitting, rule amended; unknown (d)                                                                                                                                      |
| DB2              | DB-safety                    | No timeouts, no merge freeze, journal read once                                                                                                                                                           | **accepted**             | `setLocalTimeouts`; freeze in §5; journal re-read before `COMMIT`                                                                                                                                                                          |
| DB3b             | DB-safety                    | Corrections applied after the cut are not replayed                                                                                                                                                        | **accepted**             | §5: re-run each later correction, dry run first                                                                                                                                                                                            |
| DB4              | DB-safety                    | Mirror drill; a row logged mid-sitting; "every table exercised" cannot be yes; sittings collide                                                                                                           | **accepted**             | §6; "no logging during the sitting"; that log field dropped; sittings never overlap                                                                                                                                                        |
| DB5              | DB-safety                    | Fidelity proven only on the columns the fixture fills                                                                                                                                                     | **accepted**             | Column-coverage and type pins; fixture additions; non-UTC extract (test plan 1-3)                                                                                                                                                          |
| DB6              | DB-safety                    | The sequence check has no proof; `setval` is not transactional                                                                                                                                            | **accepted**             | `ALTER … RESTART` arms; every sequence unchanged                                                                                                                                                                                           |
| DB7              | DB-safety                    | A catalog id can name a different row after a reset                                                                                                                                                       | **accepted**             | Check 6, catalog natural keys; source gets the target's shape checks                                                                                                                                                                       |
| DB8              | DB-safety                    | The extract's alias fails `42P01`                                                                                                                                                                         | **accepted**             | The table is its own row variable                                                                                                                                                                                                          |
| SC-S1            | Scope                        | The reference digest guards a change the restore cannot make                                                                                                                                              | **accepted**             | Cut                                                                                                                                                                                                                                        |
| SC-S3            | Scope                        | The ledger work is an unlisted PR                                                                                                                                                                         | **accepted**             | PR 2                                                                                                                                                                                                                                       |
| SC-S4            | Scope                        | The drill log's fields do not map onto the boxes                                                                                                                                                          | **accepted**             | Log fields replaced. **Pushed back:** moving the re-bind into `db:verify` only; with the drill in production, step 6 signs in for real                                                                                                     |
| SC-N1            | Scope                        | `scripts/lib/` for one file; `GraphTableName` does not exist                                                                                                                                              | **accepted**             | `scripts/restore/`; completeness is `db:verify`'s                                                                                                                                                                                          |
| SC-N2            | Scope                        | `RESTORE_LEDGER_EMPTY`, `DateStyle`, `IntervalStyle` unneeded                                                                                                                                             | **accepted**             | Dropped; `TimeZone` only                                                                                                                                                                                                                   |
| NITs             | Several                      | Derive the id set by query; record the restore's commit time; source read-only by `onConnect`; no `DATABASE_URL` fallback proof; "nothing erased" wording; the jsonb remedy; a family who signed up again | **accepted**             | §2, §3, §4, §5                                                                                                                                                                                                                             |

**`ID-1`'s six keep-open items** (the restore re-binds a membership):

| Item                                          | Verdict                                                                                                                                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. The principal is a login                   | Holds. No login column is copied (`household_members` is skipped), and the column pins make a new one a decision                                                                                             |
| 2. Access through `getHouseholdScope()`       | Holds. The restore adds no access path; a restored household is reachable only after a bind                                                                                                                  |
| 3. Nothing relies on one household per person | Holds for the tool. The runbook's case of a family that signed up again is a maintainer decision, not a check that assumes one household                                                                     |
| 4. Nothing pins an athlete to a household     | Holds. Ledger matching is by profile `public_id`, not by `(household, profile)`                                                                                                                              |
| 5. No age-based logic                         | Holds. None                                                                                                                                                                                                  |
| 6. Roles a const plus a CHECK                 | Holds, with a cost recorded: `household-claim` binds as `owner`, so a restored household's other roles are not kept; harmless while every adult is an owner, and the dry run prints the source's role counts |

### Re-review (2026-12-08)

> Security and scope, one light pass each on the reshaped plan (security 223k · 1m35s; scope 187k ·
> 1m30s). Every round-1 finding of theirs: resolved or moot. No BLOCKING.

| #   | Lens     | Critique (short)                                                                         | Verdict      | Resolution                                                                                                                                     |
| --- | -------- | ---------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Scope    | `RESTORE_REVERSES` restates the ledger line's `reversed` state                           | **accepted** | Dropped; reversal is the line's state; drill step 3 is "before the entry is marked"                                                            |
| R2  | Scope    | Per-column pins and per-column fixture coverage trip on every future column              | **accepted** | Table-level classification plus a type allow-list read from the catalog; fidelity proven per type; a personal-data column is O4's test's catch |
| R3  | Scope    | PR 2 is three concerns; "2 beside 3" was false                                           | **accepted** | Exports ride with their first user; the notice is 2n; order restated                                                                           |
| R4  | Scope    | Stale helper list                                                                        | **accepted** | Three helpers                                                                                                                                  |
| R5  | Scope    | The ledger reader is separable                                                           | **accepted** | PR 4a                                                                                                                                          |
| R6  | Scope    | Does the drill's deletion take the 7-day pause?                                          | **accepted** | No notice or pause for a household holding nobody's data; every other step as written; Open question 1                                         |
| R7  | Scope    | The throwaway household makes a ticked box briefly false                                 | **accepted** | One sentence in §6                                                                                                                             |
| N1  | Security | The bind's second arm admits any live member                                             | **accepted** | "The signer's own `here: live` id"; PR 2 adds a signer mark                                                                                    |
| N2  | Security | The drill's erasures need a check that the target is the throwaway                       | **accepted** | Id from the correction's output; account block and total checked before each apply; the real household re-checked before the branch goes       |
| N3  | Security | A missing or malformed `target:` line never refuses                                      | **accepted** | Malformed lines refuse; PR 2 backfills every entry; refusal tests                                                                              |
| —   | Security | NITs: the unpinned mode admits the preview; `-pooler` on both sides; no fallback for (d) | **accepted** | Gate matrix rows; rotation after the sitting                                                                                                   |
| —   | Scope    | Where the catalog key map lives                                                          | **accepted** | Read from each table's unique constraint, not a hand list                                                                                      |
