# BETA1-G2 CD5 — the code already in production is tested against each new migration

> Backlog: [plan.md](../plan.md#beta1-g2) row BETA1-G2. Spec:
> [CD5](../specs/beta-1-g2-three-to-five-groups.md). Branch: `chore/beta1-g2-cd5-last-deploy-run`.

## Goal

A migration reaches production before the code that was written with it. For some minutes, and for as long as a
rollback lasts, the previous deploy's code runs on the new schema. Nothing tests that pairing today:
`migrate-upgrade` proves that a migration applies over old rows, not that old code still works afterwards. This
PR makes CI run it, before the first gate 2 migration merges.

## Acceptance

- CD5, verbatim: "The previous production deploy's writers and proofs **shall** pass against each new
  migration, before that migration merges".
- A PR that adds a migration runs the base's `db:verify`, race cases and database-backed tests on the PR's schema.
- A migration that breaks the old writers turns `migrate-upgrade` red, and the job proves it can on every run.
- A new table needs no exception, unless it has a key into `movements` that doesn't abort a delete. Anything else that a migration rightly changes needs one: one
  migration, one named key or proof, a reason, and red if it matches nothing.

## Where this sits

- **Milestone:** Beta 1, gate 2, chunk F0. One PR of its own.
- **Gates:** S1's first migration (A3), S3's R1 and R10, H8b, and S6's M1.
- _Roadmap alignment (2026-12-29): advances `BETA1-G2`; `CD5` is the owning criterion and no other row
  covers it. `migrate-upgrade`'s [plan](./td-neon-branch-rehearsal.md) half 2 (production's real rows) stays separate._

## What was measured first

Each merged migration below was put under the code from just before it (`git archive` of the merge's parent, with only
`packages/db/migrations` replaced), then that code's own `db:verify` ran.

| Migration                    | Result on the old code                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `0035`, `0037`, `0038`       | green, 48 to 63 s                                                                                       |
| `0034` (adds a table)        | 3 assertions red, all of them "every table is listed"; with those three out, the other proofs pass      |
| `0036` (adds a table)        | 8 assertions red, the same kind; with those eight out, the other proofs pass                            |
| `0039` (forbids a NULL)      | red: a proof plants the undated weekday row that `0039` forbids                                         |
| (g) and (h), not merged      | red: (g) validates a CHECK that a proof pins as NOT VALID; (h) replaces a unique key that a proof names |
| Control: (g) on its own code | green, 70 s                                                                                             |

The database-backed Vitest files (104 tests at `0038`) took 10 s. The race cases were not timed locally: _unverified_,
settled by this PR's own CI run.

So three kinds of red are not defects:

- **A new table** trips the proofs that compare the database's whole table list with the code's. Common, and always the
  same few queries: § 2 handles it with no exception.
- **A new key between tables the old code knows** trips the proofs that list every key. Whether the old erasure copes with
  that key is a real question, so it owes an exception (§ 3) that answers it. R1 (`deleted_by`) and M1 (the copied-from key)
  are the first.
- **A contraction** trips a proof that plants or names what the migration removes. It owes an exception too.

## Design

### 1. The run

In `migrate-upgrade`, which already installs the base in a worktree. After its self-test, when the PR adds a file under
`packages/db/migrations/*.sql`, `last-deploy-run.sh`:

1. Replaces the base worktree's `packages/db/migrations` with the head's, then checks that the two directories are
   identical and that the journal's last entry is a migration the base does not have. Nothing else in the base changes.
2. Runs three suites in the base worktree, each even if one before it fails: `db:verify --last-deploy`, `db:concurrency`,
   and the Vitest files that migrate a PGlite.
3. Fails if any failed, naming which.

The Vitest files are found, not listed: every `*.test.ts` in the base that names `migratePglite`, `createPglite` or drizzle's
PGlite migrator (five today). Vitest ignores a file name that matches nothing and still exits 0 (tried), so the script reads
its JSON report and fails when a file it found has no test there that passed, or when it found none.

It replaces files only where git can bring every one of them back: the folder is the root of a git checkout, `git status`
answers, nothing under `packages/db/migrations` is changed, untracked, ignored or hidden from `git status`, and a restore
works before the swap. Otherwise it refuses, and changes nothing.

**The base is the PR's base** (`resolve-pr-base.sh`: the `main` the checked-out merge was built from). It is the last deploy
only when production serves that same commit, and nothing checks that today. So this PR adds a rule to the runbook and the
`db-migration` and `review-pr` skills: **a migration merges only when Vercel's production deployment is the base its last CI run tested.**

- Production is **behind** it (a rollback, or the manual promotion gate, where most gate 2 migrations merge): promote `main` first.
  When `main` can't be promoted because it is the broken build, and the migration is part of the fix: run the script by hand on
  the commit production serves, record the result on the PR, then merge.
- Production is **ahead** of it (another PR merged since): merge `main` in and wait for a fresh run. So a PR that adds a
  migration never uses `review-pr`'s allowance to merge while behind by unrelated commits.

On a stacked PR the base is the parent branch, so a green run there is not evidence for CD5; the retarget-then-push rule
covers it.

### 2. New tables: the lists ignore a table the old code cannot know

Eight queries in the proofs list every table or key. Under `--last-deploy` they leave out each row whose **own** table (the
child, for a key) is in neither `HOUSEHOLD_GRAPH` nor `REFERENCE_TABLES`, and print its name. **Every assertion still runs**
on the tables the old code knows: a changed key between two known tables, or a known table that disappears, stays red.
Without the flag nothing changes, and the PR's own `db:verify` still demands that a new table is listed.

| Query                                             | Where                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| P1's tables; P1's owned tables                    | `verify/erasure.ts:251`, `:273`                                           |
| P2's keys (`PROGRAM_EDGES`, `WORKOUT_EDGES` too)  | `:294`                                                                    |
| The lock set's parents                            | `:1053`; must select the child as well, since it returns only parents     |
| Keys into `movements`: the names, the delete rule | `:7058`, both assertions                                                  |
| Keys into the two movement join tables            | `:7085`                                                                   |
| Tables reachable from `profiles`                  | `verify/schema.ts:2293`; filtered inside the recursion, not on its result |

**One read is not filtered**: the legacy-movements correction reads the keys into `movements` itself and refuses when one
does not abort a delete. That refusal is what production's code would really do, and a migration that adds a set-null key into
`movements` meets it in its own `db:verify` too. A4 (`captured_rows`) is the first, and an earlier PR changes the correction.

A flag, not an environment variable: `gate-commands.json` pins the command `quality` runs, so the flag cannot leak into it.

### 3. Exceptions: named, in one file per migration

A PR whose migration rightly changes what an old proof pins adds `packages/db/scripts/last-deploy/<migration tag>.json`:

```json
[
  { "key": "sessions_deleted_by_household_members_id_fk", "why": "…" },
  { "proof": "weekday-check-not-validated", "why": "…" }
]
```

The script passes that file to the **base's** `db:verify --last-deploy <file>`.

- **`key`: a new foreign key between tables the old code knows.** The queries in § 2, and `verify/restore.ts`'s list of outward keys,
  leave out that one constraint. Its `why` says what the old erasure does when it meets the key. **It must be new:** a key
  that the base's own `schema.ts` declares is refused, so an entry can't hide a changed delete rule on a key the old code relies
  on. The run ends by reading every foreign key: it prints each named one's child, parent and delete rule beside the `why`,
  prints a new table's key that doesn't stop a delete, and is red when a key the old code declares is gone, so a renamed key can't hide one either.
- **`proof`: a place in the old proofs that already accepts the state after the migration.** The proof asks
  `accepts('<id>', changed)`, which is true only when the file names that id **and** the database is in the changed state. In
  every other run, `main`'s own `db:verify` included, the proof is as strict as it is today. Because the code that runs is the base's, the
  acceptance has to be on `main` **before** the migration's PR. S3b's H8a and S6's I2 already plan their changes that way.

**An entry that is never met turns the run red**, by name. So does an unknown id, an empty `why`, and a file whose name is not a
migration in the head's journal. Only the files of migrations new in this PR are read. Each entry is printed as a warning
on the PR's checks page.

**There is a way forward, and it is never an exception for app code.** (One case has none yet: dropping a foreign key the old code declares, § Out of scope.) Anything else that turns red (an old writer, the race
cases, a Vitest file, a fixture that plants what the migration forbids) is changed on `main` first, and the migration waits
for that to be in production.

**Validating a constraint** is the case that comes back: AGENTS.md requires `NOT VALID` and `VALIDATE` in separate PRs, and a
proof often pins the first half. One helper, `assertNotYetValidated`, takes the id and fails if the constraint is missing in either state.
A proof that pins `NOT VALID` uses it from the start.

#### What the next two migrations will carry

Found by running each one against the code before it. With exactly these four accepted, the rest of the old `db:verify` passes. This PR
adds the four `accepts`; (g)'s and (h)'s own PRs add the files that name them, and remove them from the proofs.

| Migration | The old proof                                                                             | What it accepts, and why that is safe                                                                |
| --------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| (g)       | `verify/schema.ts:4249`, "the CHECK is added NOT VALID (migration (g) validates it)"      | The CHECK is validated. It refuses the same new rows before and after                                |
| (h)       | `verify/schema.ts:2618`, a second live row for a weekday is refused by the old key's name | The refusal comes from `uq_program_assignment_weekdays_period`. Still refused; only the name differs |
| (h)       | `verify/move-facts.ts:31`, drops the old key so that it can plant an ended period         | The old key is already gone                                                                          |
| (h)       | `verify/day-plan.ts:3038`, the same drop                                                  | The same                                                                                             |

### 4. The job proves itself

- **It can go red.** On every run that is not skipped, a migration that adds a NOT NULL column without a default to
  `profiles` goes through the same swap function as the real run, and the base's `db:verify` must go red on an insert into `profiles`.
- **The table lists stay complete.** When the PR touches `packages/db/**` or the script, the script plants a table with a key into **every** graph
  and reference table (built from those two lists; the one into `profiles` is set null) under the **head's** own proofs, and they must be
  green with `--last-deploy`. A new "every table" assertion that forgets the filter fails in the PR that adds it, not in
  the next migration's.

## File-by-file changes

| Path                                                                   | Change | What and why                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/scripts/last-deploy-run.sh`                                   | NEW    | § 1 and § 4. `run <base>`, `selftest <base>`, `probe-table`; the two that edit in place refuse a dirty tree and restore on exit, as `upgrade-selftest.sh` does                                                                                                               |
| `.github/scripts/last-deploy-run.test.sh`                              | NEW    | With a stub in place of the suites: each suite failing alone fails the job by name; a swap that did nothing fails; a found test file missing from the report fails; a file for an unknown migration fails; an old migration's file is not passed on                          |
| `.github/workflows/ci.yml`                                             | EDIT   | Steps at the end of `migrate-upgrade`, behind its existing skip. No new permission, secret, action or job                                                                                                                                                                    |
| `package.json`, `.github/scripts/gate-commands.json`                   | EDIT   | The self-test joins `guards:test`                                                                                                                                                                                                                                            |
| `packages/db/scripts/verify/last-deploy.ts`                            | NEW    | Reads the flag and the file; `knownRows`, `accepts`, and the closing check in § 3 (`assertNotYetValidated` is in `verify/schema.ts`)                                                                                                                                         |
| `packages/db/scripts/verify/last-deploy.test.ts`                       | NEW    | Without the flag every row is kept and nothing is accepted. With it: only an unknown table's rows or a named key are dropped; `accepts` needs both the entry and the changed state; an unmet entry, an unknown id, an empty `why` and a key the schema already declares fail |
| `packages/db/scripts/verify.ts`                                        | EDIT   | The closing check, before "verify passed"                                                                                                                                                                                                                                    |
| `packages/db/scripts/verify/erasure.ts`, `schema.ts`, `restore.ts`     | EDIT   | The queries in § 2, and the declared keys                                                                                                                                                                                                                                    |
| `packages/db/scripts/verify/schema.ts`, `move-facts.ts`, `day-plan.ts` | EDIT   | (g)'s and (h)'s four `accepts`                                                                                                                                                                                                                                               |
| `packages/db/scripts/last-deploy/README.md`                            | NEW    | When an entry is owed, and what its `why` must answer                                                                                                                                                                                                                        |
| `.github/scripts/hold-the-bar.mjs`                                     | EDIT   | `packages/db/scripts/last-deploy/*` joins `BAR_PATHSPECS`, as the audit's exceptions do                                                                                                                                                                                      |
| `apps/web/scripts/concurrency-local.ts`                                | EDIT   | `--last-deploy <worktree>`: the run by hand, on a Postgres of its own                                                                                                                                                                                                        |
| `AGENTS.md`, `docs/runbooks.md`, `db-migration` and `review-pr` skills | EDIT   | The CI list; the rule that production must serve the base CI tested, in the runbook and both skills; when an exception is owed                                                                                                                                               |
| `beta1-g2-s3a-`, `s3b-`, `s5-` and `s6-` plans                         | EDIT   | Each says CD5 has no runner, or that the proofs that list tables are left out. They point here, and say what R1, H8b, M1 and M8 owe                                                                                                                                          |
| `docs/features/erasure.md`, changelog                                  | EDIT   | The guide owns the edited proofs, and gains `verify/last-deploy.ts`                                                                                                                                                                                                          |

## Test plan

- `last-deploy-run.test.sh` and `last-deploy.test.ts`, above.
- Replays with the new script, on code patched with the new flag: `0034` and `0036` green with no exception; `0039` red; (g) and (h) red
  with no file, green with the entries in § 3, and red with one entry too many.
- An R1-shaped migration (a nullable `deleted_by` on `sessions` into `household_members`, set null) is red with no file, naming the key, and green with that key named.
- This PR adds no migration, so its own CI runs § 4's two proofs; the race cases are exercised by hand, on a throwaway
  Postgres, before the shipit.
- Mutation patches that target the edited proofs still apply and still go red (CI's shards).

## Risks / rollback

| Risk                                                            | Mitigation                                                                                                                                                                                                |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An exception excuses a real break                               | It names one key, or one state that a reviewed proof on `main` already accepts; a written reason; a warning on the PR; hold-the-bar lists the file. Whether the reason is true is the reviewer's to judge |
| The filter hides a real break in a new table's keys             | The PR's own `db:verify` holds the new table's keys against the new graph; § Out of scope names what is left                                                                                              |
| The proofs stop at the first failure, so a second one is hidden | The run must be green to merge, so each one is met in turn                                                                                                                                                |
| `migrate-upgrade` is not a required check                       | shipit-check asks for every check to be green, as for the mutation shards                                                                                                                                 |
| Longer CI                                                       | About three minutes with a migration, beside shards that take over 30                                                                                                                                     |

Rollback: revert the PR. Nothing in the app or the database depends on it.

## Out-of-scope / deferred

- **Old code meeting rows that only new code writes** (S3's hidden session, an old erasure meeting a new table's rows). Each
  chunk's plan owns its own cases; S3a lists its three.
- **Deploys older than the last.** An open page can call one for as long as Skew Protection keeps it (12 hours). A
  contraction answers that with its own cutover check, as `0039` did with M4.
- **The by-hand run needs a served commit that has this PR's code.**
- **A migration that drops or renames a foreign key** the old code declares is always red. None is planned; a tech-debt row holds it.
- **New reference rows.** The run seeds with the base's seed, so old code never meets rows the head's seed adds. No gate 2
  migration is planned to add any.
- Production's real rows, and lock times: `td-neon-branch-rehearsal.md`, half 2.
- Making `migrate-upgrade` a required check.

## Alternatives considered

- **Leave out the whole schema and erasure sections**, as the S6 plan suggests: loses most of the proofs of erasure, one of
  the things an old deploy most needs to keep doing.
- **Skip the listing assertions under the flag:** simpler by a few lines, but it would also hide a changed key between two old tables.
- **An exception for every new table too:** up to eight edits each time, for a failure that means nothing.
- **Remove the doomed proof in an earlier PR:** then `main` has no proof of a state production can still hold. `0039`'s undated row was
  live until the migration ran. An `accepts` keeps the proof strict until the migration's own run.
- **A patch per exception, applied to the base's proofs** (this plan's second draft): one hunk can delete the call that runs a whole module, so
  a check that nothing else went missing is needed on top, and it is a second format beside the mutation patches.
- **One command that also builds the worktree for a run by hand:** the one case left for it is an incident, and the script already
  takes any installed worktree.
- **A job of its own:** a second install of both trees for no isolation gained.
- **Ask GitHub which commit production serves:** a new token permission, and it says nothing at the moment that matters, the merge.

## Open questions

- None. **Decided:** adding an exceptions file doesn't also wait for the `verifier-change` approval _(maintainer, 2026-12-29)_. It is flagged on
  the PR, and every migration already gets the strict review and the maintainer's merge.

This PR itself edits `.github/workflows/**`, so it needs that approval, and its merge is the maintainer's.

## Review-response log (adversarial panel)

Lenses (AGENTS.md → Review by risk): `correctness-reviewer` (CI, hooks and guards) and `architecture-reviewer` (a new
runner). No external read for either row. **`security-reviewer` is not owed:** no permission, secret or third-party action
changes, and the new steps come after all of them. The job's token is `contents: read`, it holds no secret, and its checkout
keeps no credentials; it already runs the PR's own code.

### Round 1 — correctness, on the first draft

Each finding was checked against the code before this revision.

| Finding                                                                              | Verdict         | What changed                                                                                    |
| ------------------------------------------------------------------------------------ | --------------- | ----------------------------------------------------------------------------------------------- |
| B1. "Six queries" missed the join-table count and the correction's own read          | holds, BLOCKING | § 2 lists them; the correction's refusal is real behaviour, so A4 owes an exception             |
| B2. One patch could remove several proofs and show only the first was needed         | holds, BLOCKING | § 3: one hunk per exception, each shown to be needed, then green                                |
| S1. A new key between known tables is a third kind of red                            | holds, SHOULD   | Named under "What was measured", with R1 and M1; a replay added                                 |
| S2. The lock set's query returns parents only, so a filter on names misses the child | holds, SHOULD   | § 2 filters by the child; § 4's planted table points at every table                             |
| S3. Test files and fixtures had no way forward                                       | holds, SHOULD   | § 3 allows the PGlite test files, lists what is refused, and says what to do about a fixture    |
| S4. A renamed test file would leave the run silently                                 | holds, SHOULD   | § 1 finds the files and checks the report. Tried: Vitest exits 0 on a name that matches nothing |
| S5. The self-test did not cover the swap, or the other two suites                    | holds, SHOULD   | § 1 checks the swap, § 4 shares it, and the script's test fails each suite alone                |
| S6. The runbook had no check that production runs the PR's base                      | holds, SHOULD   | This PR adds it                                                                                 |
| N1. The head's seed is not run against old code                                      | holds, NIT      | Out of scope, said                                                                              |
| N2. A stacked PR's base is not a deploy                                              | holds, NIT      | § 1 says so                                                                                     |

§ 3 changed again in round 2, so round 1's answers to B2 and S3 are replaced by the ones below.

### Round 2 — correctness re-check, and architecture

| Finding                                                                                                    | Verdict         | What changed                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both lenses: one hunk can delete the call that runs a whole module, and the run stays green                | holds, BLOCKING | § 3 has no patches. An exception names a key, or a state that a proof on `main` already accepts                                                                       |
| Correctness: the stack rule could refuse an honest exception                                               | holds, SHOULD   | The rule went with the patches                                                                                                                                        |
| Architecture 2: patches are more than CD5 needs; make the proof tolerant first                             | holds, SHOULD   | Taken, with one change: the proof accepts the new state only when the migration's file names it, so `main`'s own run stays strict                                     |
| Architecture 3: validating a constraint is a class of its own                                              | holds, SHOULD   | `assertNotYetValidated`                                                                                                                                               |
| Architecture 4: nothing that watches the bar covers the exceptions folder                                  | holds, SHOULD   | Joins `BAR_PATHSPECS`; `verifier-paths`: the maintainer said no                                                                                                       |
| Architecture 5: four gate 2 plans would contradict this one                                                | holds, SHOULD   | In the file table                                                                                                                                                     |
| Architecture 6: the by-hand run had no command, and gate 2 would need it often                             | holds, SHOULD   | Dropped. A migration merges only when production serves the base CI tested. Re-check: the first wording missed production being ahead; § 1 now covers both directions |
| Architecture 7: a second patch format beside the mutation patches                                          | holds, SHOULD   | Moot: no patches                                                                                                                                                      |
| Architecture 8 to 11: the probe ran too widely; an unknown tag was ignored; a guide's owner; a line number | hold, NIT       | §§ 3 and 4 and the file table                                                                                                                                         |

### Round 3 — both lenses, on the fixes only

No BLOCKING left; both lenses close their earlier findings. Two new ones, checked in code by the diff review:

| Finding                                                                                   | Verdict       | What changed                                     |
| ----------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------ |
| Correctness: a `key` entry could name a key the old code relies on, and hide its new rule | holds, SHOULD | § 3: a key the base's schema declares is refused |
| Correctness: "promote `main` first" has no answer when `main` is the broken build         | holds, SHOULD | § 1: the run by hand, on production's commit     |

### The diff review — both lenses, once

No P0. Every finding was checked against the code first.

| Finding                                                                                               | Verdict   | What changed                                                                              |
| ----------------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------- |
| Correctness P1-1: a named key's parent and delete rule were never printed                             | holds, P1 | Printed once, at the end, from `pg_constraint`; a test pins the line                      |
| Architecture P1-1: the README said a new table's set-null key needs an entry, and the run refuses one | holds, P1 | README and Acceptance reworded                                                            |
| Architecture P1-2: S1a's plan didn't say that A4 waits for a change to the correction                 | holds, P1 | Said there, with A3                                                                       |
| Architecture P1-3: `review-pr` gave the merge rule only for a PR that is behind                       | holds, P1 | A shipit condition of its own                                                             |
| Correctness P2-1: a renamed key could still hide a changed delete rule                                | holds, P2 | Red when a declared key is gone                                                           |
| Both: a run by hand refused two new migrations that each have a file                                  | holds, P2 | The files are passed as one                                                               |
| Both: the planted table was skipped on a PR that adds a migration                                     | holds, P2 | Planted on every PR that touches `packages/db`                                            |
| Correctness P2-3: nothing tested that the schema's own key names are read                             | holds, P2 | A test names a real one                                                                   |
| Correctness P2-5: the runbook didn't say where to get a Postgres                                      | holds, P2 | `db:concurrency:local --last-deploy` starts one                                           |
| Architecture P2-4, 6 and 8, and three wordings                                                        | hold, P2  | The helper is exported; S3b, S6 and the `db-migration` skill say what is owed and when    |
| Correctness re-check: `--last-deploy` after another argument ran the wrong thing                      | holds, P2 | Refused unless it is the only option                                                      |
| Architecture re-check: a migration that drops a foreign key on purpose has no way through             | holds, P2 | Said in § Out of scope and the README; a tech-debt row                                    |
| Architecture: the journal edit repeats `upgrade-selftest.sh`'s                                        | holds, P2 | A tech-debt row                                                                           |
| Independent bar read (Codex) P1: one entry excuses two new keys that share a name on two tables       | holds, P2 | Red when a name that is declared or in the file is on two keys; both were already printed |

### The Codex read at high effort, after the diff review

The first and the last are fixed in a PR of their own. The other two are tech-debt rows.

| Finding                                                                                 | Verdict    | What changed                                                                         |
| --------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| P1: on a folder that isn't a git checkout, the run by hand lost the folder's migrations | held at P2 | § 1: refused before anything changes; a test for each such case                      |
| P2: a new table's key can stand in for a renamed one                                    | holds, P2  | A tech-debt row                                                                      |
| P2: a new key between two old tables can pass without an entry                          | holds, P2  | A tech-debt row                                                                      |
| P2: a wholly skipped test file counted as run                                           | holds, P2  | § 1: each file needs a test that passed                                              |
| P2, on the fix itself: an ignored file saved there during a run was deleted at the end  | holds, P2  | Ignored files that came with the copy go right after it; the restore leaves the rest |

> Models: high-stakes no · correctness: opus, architecture: opus · external: not run (no row owes one) · second pass: opus · diff: both opus
