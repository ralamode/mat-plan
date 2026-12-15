# PRIV-3: the household and athlete deletions as guarded scripts, with `db:verify` proofs

> Backlog: [plan.md](../plan.md) row `PRIV-3` (`docs/plan.md:2308-2342`). Milestone:
> [beta-1](../milestones/beta-1.md) → "the remaining path", item 8 (`beta-1.md:485`).
> PRs, by this plan's ids: **1** `db/priv-3-1-household-graph` · **2a** `db/priv-3-2a-erase-core` · **2b**
> `db/priv-3-2b-erase-household` · **3** `db/priv-3-3-erase-athlete`, as two PRs, **3-i** and **3-ii** · **3b** (Q6)
> `db/priv-3-3b-remove-programs` · **4** the purge, a deferred section of this file. This plan PR is
> `docs/priv-3-plan` (plan only, no code).
>
> **Refreshed 2026-11-17** against `origin/main` `26fdb025`; every `file:line` was re-read there. The
> first draft (2026-11-13, `200a697`) predates FAM-1's five program tables, step 5's manual athlete
> erasure (#487), the `verify/` split and `OPS-2`'s decisions (draft #494). § "What changed" lists the
> differences; round 2 of the log records a six-lens panel on this text.
>
> **Refreshed again 2026-12-03, PR 2b only,** against `origin/main` `59cc555f`: § "Refresh · PR 2b"
> below supersedes D4's database gate, runner strings and checklist, D8's "2b keeps `kind:
'erasure'`", and § PR 2b's file list, and splits 2b into 2b-i and 2b-ii. Round 3 of the log
> records its panel. PRs 3, 3b and 4 are unchanged by it.
>
> **Refreshed again 2026-12-05, PR 3 only,** against #916's head `c91ac4b3`: § "Refresh · PR 3"
> supersedes how D7 is built and § PR 3's file list, and splits 3 into 3-i and 3-ii.
>
> **Refreshed again 2026-12-07, the database gate only** (CX2): § "Refresh · CX2" gives every
> `--apply` and production-only read a positive test for production, its pinned host. R2b-1's
> "cannot be told apart" bullet is superseded by it.
>
> **Refreshed again 2026-12-08, PR 3b only** (erasure-17): § "Refresh · PR 3b" supersedes § PR 3b,
> D7's last paragraph and R3-11's lock note; 3b is the program removal only, and the workout, item
> and Q12 rename move to a later 3c. Panelled the same day; it ships as two PRs, 3b-i (the core)
> then 3b-ii (the entry).
>
> **Refreshed again 2026-12-10, PR 3c only** (erasure-26, erasure-27): § "Refresh · PR 3c" scripts the
> runbook's last hand removals that change no one's data, one workout and one typed item, and the two
> name replacements (Q12's rename and a kept copy's "copied from" name). It ships as three PRs, 3c-i
> (the grains), 3c-ii (the removal entries) and 3c-iii (the name replacements).

## Where this sits

Pillar **Privacy** (`PRIV-*`). Beta 0, remaining-path item 8: `PRIV-1`'s "deletion run once end to end"
box. This plan is the whole row; PR 4 waits on `V1-9b` B1-3.

**Order across the Beta 0 deletion tracks** _(re-ordered 2026-11-18: `OPS-3` moved to before the first invite, #628; the fresh start's chunks from the [CAT-3 spec](../specs/cat-3-movement-library.md))_. Gate 1
of `parallel-work.md` fails between them on `runbooks.md`, `verify.ts`, `mutations/`,
`corrections/registry.ts` and the privacy docs, so they run in order:

1. ✅ PRIV-3 PR 1 (the graph and its proofs, #520) and RC, `create-household` (#546);
2. `OPS-2` PR 1 (#592);
3. PRIV-3 PR 2a (the erasure core). It adds code only;
4. CAT-3 R0's code PR, the one-shot erasure of the seeded household, then, after CAT-3 A2, R1, the
   fresh start's runbook and step 5's correction ([plan](./priv-3-fresh-start-prep.md));
5. R2, the fresh start, on the maintainer's go;
6. PRIV-3 PR 2b (the household erasure), PR 3, then PR 3b, one at a time on `registry.ts`. (`OPS-2`
   PR 2, the fixture athlete, is retired: after R2 it has no target.)

`OPS-3`'s restore drill is not in this order: #628 moves it to before the first invite. It was never a gate on 2a, only a shared
file set, and the fresh start does not wait for it (K15).

**Against FAM-1** (in build). Three of PRIV-3's PRs touch files FAM-1 has assigned:

- **Lane A** owns `packages/db/scripts/verify/schema.ts` and `packages/db/src/writers/ownership.ts`
  (`docs/milestones/fam-1-family-program.md:8-11`), and has open work on them (#496, then its `VALIDATE` PR). PR 1
  edits both, PR 2a and PR 3 edit `verify/schema.ts`.
- `docs/features/write-path.md` owns `packages/db/src/writers/` and `scope.ts`, and FAM-1 makes that
  guide one queue (`docs/milestones/fam-1-family-program.md:4-6`).
- The privacy docs (`runbooks.md`, `data-inventory.md`, `notice.md`) are a FAM-1 seam.

So each of PRs 1, 2a, 2b and 3 enters those queues as a **guest**, as `OPS-2` and `SCALE-3` did, adds
its row to FAM-1's §6 seam table (`docs/plans/fam-1-family-program.md`), and the board orders it after lane A's `VALIDATE` PR. Keeping the
erasure's own code in its own directory with its own guide (D2) is what keeps the guest turns short:
only the `ownership.ts` leaves, the `household-scope-script.ts` caller list and `verify/schema.ts` are
shared.

**Separate from the PR order** _(amended 2026-11-18)_: the household that carries
`SEED_HOUSEHOLD_PUBLIC_ID` is erased by CAT-3 R0's one-shot entry at the fresh start (K7), with **no
`SEC-6` re-key first**, so `OPS-2` PR 2 and D10 have no target in production after R2 and are retired
([plan](./priv-3-fresh-start-prep.md)). PR 2b's seed-id refusal (D4) still stands for any later
deletion.

_Roadmap alignment (2026-11-17): advances `PRIV-3` (Beta 0, remaining-path item 8); consumes `OPS-2`'s
decisions Q2 (re-key first), Q4 and Q6; puts `SEC-6` on the path of the seed household's deletion;
scripts FAM-1 step 5's manual athlete erasure rather than designing a second one; checked against
`ID-1`'s six keep-open items (the table in round 2 of the log) and against the private roadmap;
nothing to add here._

## What changed since the first draft

| First draft (2026-11-13)                                       | Now                                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14 tables; the order from `runbooks.md:1388-1403`              | **19 tables**; the order from step 4's table (`runbooks.md:1570-1590`)                                                                                           |
| One `OR` predicate made `AND`                                  | **Two:** `program_assignments` (step 4's 9d) gets the same `AND` (D2)                                                                                            |
| Pre-flights (a)–(d); "the FK aborts are the real check"        | **(a)–(h).** (e), (f) and (g) guard the only three `ON DELETE SET NULL` edges, which have **no** abort to fall back on; P2 now pins the set of such edges (D3)   |
| "No runbook describes the per-athlete deletion"                | Step 5 wrote one (`runbooks.md:1757-1910`) with a proven list. PR 1 makes that list a filter of the graph; PR 3 scripts the runbook (D7)                         |
| D6: seed ids become scrubbed tombstones                        | **Withdrawn.** `OPS-2` Q2 chose re-key first _(maintainer, 2026-11-16)_. The **live** seed household and its **live** seed profiles are refused instead (D4, D6) |
| The core takes `SEED_HOUSEHOLD_WRITE_LOCK`                     | **Withdrawn** with `OPS-2` D6. No erasure/restore lock; a merge freeze in the checklist instead (D3, D4)                                                         |
| Modules spread over `src/`, `writers/`, `queries/`, `scripts/` | One directory, `packages/db/src/erasure/`, with its own guide, `docs/features/erasure.md` (D2)                                                                   |
| Q4 (PR 3 in Beta 0) and Q5 (tombstone or hard delete) open     | Q4 answered: Beta 0 _(maintainer, 2026-11-14)_. Q5 answered by `OPS-2` Q2. **New:** Q6, a PR 3b that scripts step 5's optional program removal                   |

## Refresh · PR 2b (2026-12-03)

**Why a refresh, not a build.** PR 2b's section was written before the code it now sits beside.
Four things moved under it:

1. **R0 shipped the first caller of the core** (`erase-seeded-household-2026-11-19`, #708,
   `registry.ts:1172-1290`), and its panel made it stricter than D4: a URL gate that refuses host
   spellings of loopback, unix sockets, an empty host and a URL that names no database
   (`erasure-gates.ts:35-122`); a type-back total, `EXPECT_ERASED_ROWS` (`:25`); and redaction
   inside the entry, with no runner `kind` and `correct.ts` untouched. D4, followed literally, would
   ship a weaker gate on the general erasure than on the one-shot.
2. **The fresh start ran in production on 2026-11-26.** Production holds no seed household, and
   its seed writes none (`OPS-2` PR 1). D4's message "re-key first (`SEC-6`)" names a step that
   will not run: `plan.md:2207` records that the fresh start replaced `SEC-6`'s re-key.
3. **#885 (O-3) made "Delete a household" a step of "A family withdraws consent"**
   (`runbooks.md:2904-3032`). That section cites the household runbook's Precondition 1 and steps
   0b, 1, 4, 5, 5b and 6 by number, says "Precondition 2 of that runbook is rewritten by `PRIV-3`
   2b", and defers its full walk "until 2b lands", on a non-seed **preview** household
   (`runbooks.md:3029-3031`). D4 says nothing of either.
4. **Beta 1 brings the first outside families and a way into a household** (spec D18; K13's
   admissions and setup, chunk 2w). Chunk 1 puts two new graph tables behind 2b: `admissions` in
   migration (d), and `workout_moves` with a new pre-flight in migration (c)
   (`beta1-g1-chunk-1-migrations.md:282-287, 474-492`). 2b, 3 and 3b go before (c) (`:180, 189`).
   `OPS-3`, which Q7 makes a precondition of erasing an outside family, has no plan yet
   (`roadmap.md:82`).

**What does not change:** the core (D3) and its proofs, except one field in its report (R2b-5), D1 (the target is read from the environment
by a hidden prompt), D2, D5, D6's withdrawal of tombstones, D7, and everything for PRs 3, 3b and 4.
Below, "pre-flight (d)" is the core's check and "migration (d)" is chunk 1's letter.

### R2b-0. Two PRs, both before migration (c)

The panel's fixes put 2b over the 400-line target, so it ships as two PRs, in order, one session
each:

- **2b-i, the entry.** R2b-1 to R2b-5 and R2b-9: the shared gate and apply skeleton, `erase-household`,
  its proofs and mutations. The runbook gains one line, "the script exists; the procedure below is
  still the one to follow until 2b-ii", and nothing else changes for an operator.
- **2b-ii, the procedure.** R2b-6 to R2b-8: the account re-check entry, and the runbook rewrite with
  every edit it owes in the consent-withdrawal section, the inventory and the guide.

_Alternative:_ one PR. It would be the largest erasure PR yet, reviewed once by the maintainer with
code and procedure mixed; splitting puts the procedure change in a PR a reviewer can read alone.

### R2b-1. The database gate: R0's URL checks, for every erasure

`seededHouseholdErasureIssue` (`erasure-gates.ts:35`) becomes `erasureTargetIssue(url, observed,
{ apply, productionOnly })`; R0's entry passes `productionOnly: true`. The shared checks are R0's,
unchanged and in the same order: unset, unparseable, not `postgres:`, empty host, a socket path,
loopback in any spelling, a host override, no database name, then on the writing connection a
`current_database()` that differs from the URL's.

The two arms that differ, as the `it.each` the unit test carries:

| `apply` | `productionOnly` | URL names the preview | `observed` is the preview | Result                  |
| ------- | ---------------- | --------------------- | ------------------------- | ----------------------- |
| any     | true             | yes                   | —                         | refused (R0, unchanged) |
| any     | true             | no                    | yes                       | refused (R0, unchanged) |
| false   | false            | yes                   | — (not read)              | **runs** (2b's dry run) |
| true    | false            | yes                   | —                         | refused                 |
| true    | false            | no                    | yes                       | refused                 |

- **A dry run never reads `current_database()`** (R0 passes `observed: null`, `registry.ts:1208`,
  and 2b does the same). A dry run writes nothing; the connection check guards the one connection
  that writes.
- **Messages.** The two "runs against production only" texts (`erasure-gates.ts:47, 119`) become
  "this erasure does not run against a local database"; R0's tests match `/local database/` and
  `/preview database/`, which both keep.
- **The preview's dry run.** It is allowed because a dry run writes nothing and shows its operator
  only what that connection string already lets them read. It is **not** justified by the preview
  holding only seed data: it does not (`runbooks.md:867-869, 909-912`). On the preview, the
  `PERSONAL` block (R2b-5) prints counts only.
- **A Neon branch of production cannot be told apart from production by name** (superseded for the
  host by § "Refresh · CX2": `--apply` and production-only reads need production's pinned host)
  (`erasure-gates.ts:12-16`), so the gate cannot refuse one. It is not a supported target. The only
  branch this procedure cuts is the restore branch, which never gets compute while the sitting is
  open (`runbooks.md:1535-1536`). An apply is rehearsed by `db:verify` on PGlite, nowhere else.

_Alternatives:_ D4 as written (unset, host override, and the preview under `--apply` only) is weaker
than R0's on every row the security lens added on #708. R0's gate as is (production only) blocks
#885's preview walk, which the maintainer double-checked as part of O-3.

### R2b-2. One apply skeleton for both entries; `--apply` restates the total

R0's apply body (`registry.ts:1227-1268`) moves into one helper in `registry.ts` that both entries
call, in this order: `EXPECT_ERASED_ROWS` parsed **before** `BEGIN`, keeping its "needs
`EXPECT_ERASED_ROWS`" refusal as at `registry.ts:1227-1233` (R0's bare-apply proof matches it) →
`setLocalTimeouts` → `current_database()` and the gate → **the migration check**
→ resolve → the entry's own refusals (2b: the seed gate) → the global catalog before → the core →
the global catalog after → the total against `EXPECT_ERASED_ROWS`. Any refusal rolls back
everything. So mutations `338` and `540` cover both entries.

- **The total.** `EXPECT_ERASED_ROWS`, unchanged. Its caveat (`erasure-gates.ts:19-24`) is repeated
  in the runbook with the half it leaves out: the number confirms a size, not which household; two
  households of the same size pass each other's number. The target is bound by R2b-7's one-sitting
  rule, not by the number.
- **The migration check** (db-safety S2). The transaction reads `count(*)` and `max(created_at)`
  from `drizzle.__drizzle_migrations` and compares them with the bundled
  `migrations/meta/_journal.json` (entry count, last `when`), the runbook's own restore check
  (`runbooks.md:1552-1555`). `--apply` refuses on a mismatch; a dry run prints it as a note. A
  checkout older than the database would otherwise walk a graph without a newer table, and a
  `SET NULL` edge (migration (c)'s `moved_by`) would null another household's column silently.
  Both compared as numbers (`pg` returns `bigint` as a string). The count arm is stricter than
  drizzle's own guard (`max(created_at)` against the last `when`), so 2b-i's PR body records one
  read-only `SELECT count(*), max(created_at)` on production against the journal before it relies
  on it. On a mismatch the runbook says: run from the commit of the last green `migrate.yml` run,
  not from `main`. Mutation 758's proof plants both directions inside `rolledBack` (an extra later
  ledger row; the last row removed).
- **The global catalog.** Before and after the core: the global `movements` rows, and their
  `movement_equipment` and `movement_muscles` rows. A decrease refuses (a concurrent seed can only
  add). The compare is a pure function in `erasure-gates.ts` with a unit test. It is defence behind
  P7 and mutations `318` and `319` (the 10a and 10b predicates widened to global rows), which prove
  the predicates themselves; P3's `sharedRows` (`verify/erasure.ts:687-702`) gains the two join
  tables' global id lists.
- **The dry run** reads in one `REPEATABLE READ READ ONLY` transaction with `setLocalTimeouts`, so
  its counts and its total are one snapshot and it cannot wait unbounded behind `migrate.yml`'s DDL.
- **`--apply` prints the restore point**, `restore point: <at> LSN <walLsn>`, from the core's report
  (`erase.ts:304-310`). It is not an identifier. The runbook says a branch at that LSN can be cut
  only inside Neon's history window, and restoring from it is the whole-database operation of
  `runbooks.md:1677-1685`.

### R2b-3. No runner `kind`; the entry redacts its own output

D4's `kind: 'erasure'`, its three runner strings, the `correct.ts` edit and `correctionTargetHost()`
are **withdrawn**. R0 showed the entry can carry it: its own lines, the core's typed errors mapped to
fixed-text `CorrectionRefusal`s, and `redactedFailure` (`redact.ts:63-69`) for anything else. The
runner's header (`correct.ts:66-78`) prints the name, the database host and "APPLY — this writes".

- **Not found:** a dry run returns a note and exits 0 (`summary.ts`); `--apply` throws a
  `CorrectionRefusal`, so the runner exits 1 (`correct.ts:109`). The dry run's not-found path also
  prints the households note and the migration note, as R0's prints the first
  (`registry.ts:1214`). Steps 4b and 5 compare them with step 3's, and a proof asserts both appear
  after an erasure.
- **One mapping.** R0's `catch` (`registry.ts:1269-1290`) moves into `erasureRefusal(err, subject)`
  in `erasure-gates.ts` (`subject` is `'the seeded household'` or `'the household'`). It imports the
  four error classes as values; `movement-gates.ts:2-7` is the precedent, and no connection opens.
  `erasureLines` and `preflightNotes` move with it, so both entries print alike (R2b-9).
- **A failure at `COMMIT`** has an unknown outcome, but `redactedFailure` says "nothing committed"
  (`redact.ts:52-53`) and the runner's banner says the transaction "rolled back"
  (`correct.ts:93-96`). 2b-i changes both texts, which are true of every caller only when they
  allow for it: "nothing committed, unless it failed at commit: re-run the dry run", and "it rolled
  back, unless it failed at `COMMIT`, whose outcome is unknown until a dry run shows it". That is a
  wording edit to `correct.ts`, not a `kind`. The runbook's step 4b (R2b-7) is the reconciliation.
- The unit test D4 asked for stays: a `DrizzleQueryError` with a UUID in its params, through
  `erasureRefusal`, yields no UUID.

### R2b-4. The target and the seed-id refusal

- **The input** is parsed by `uuidSchema` (`packages/shared/src/id.ts:32`, `z.uuid().toLowerCase()`),
  which lower-cases and rejects `{…}`, unhyphenated and padded forms. A bad value refuses with fixed
  text that never echoes it.
- **Two targets refuse:** `ERASE_ATHLETE_PUBLIC_ID` set beside `ERASE_HOUSEHOLD_PUBLIC_ID` (PR 3's
  variable, D7), so a leftover athlete target never rides into a household erasure.
- **The seed refusal reads stored ids:** the household's and its **live** profiles'. The parsed input
  already equals the stored household id; the profiles' ids can come from nowhere else. The rule is
  unchanged: the household or a live profile in `SEED_PUBLIC_IDS` refuses, a hidden one does not.
- In production the refusal is now unreachable (item 2). It is kept because it costs one read and
  the preview dry run meets the seeded household, which the seed re-creates there. Its text: _"a
  seed household or a live seed profile is not erased here (runbook: 'A household or athlete with a
  seed id'); nothing erased"_. Precondition 2 says the entry enforces it.

### R2b-5. The sign-in accounts: two marks, printed in both modes

The core's report lists every membership of H, live and hidden (`erase.ts:177-206`), as
`{ clerkUserId, liveElsewhere }` (`:129`). **It gains `hidden`**: the select at `:181` reads
`deleted_at`, the one core change in 2b. One Clerk id with a hidden and a live row in H prints once,
as `live` (else `parseAccountList` would refuse the pasted list as a repeated id). The entry prints
them under one heading, `PERSONAL — private ledger only; never in a PR, issue or commit`, one line
per Clerk id with two marks, never another household's name or id. The ids leave the ledger one way
only: into the re-check's hidden prompt (R2b-6), which echoes nothing.

- `here: live | hidden`: R0's distinction (`registry.ts:1133-1146`), which the first text dropped. A
  `hidden` account belongs to someone removed from H, who is not part of the request.
- `elsewhere: yes | no`: a live membership in another household, as the core measures it.

On the preview the block prints only its counts. The block is built by a pure
`personalLines(members, { preview })` in `erasure-gates.ts`, whose unit test asserts that no `user_`
id appears in the preview form. No other line prints an id. The apply prints the
block again, as of its own transaction.

### R2b-6. Before deleting any account, a re-check (2b-ii)

The first text argued that the apply's marks are enough, because at G1 only the operator makes a
membership. The panel showed they are not: an adult of H who holds an unused create admission meets
setup's precondition (spec K13) the moment the apply removes their membership, and can make a new
household between step 4 and step 6. `household-claim` and `create-household` also make memberships
(`registry.ts:973, 1087`), and `INVITE-1`'s join admissions are next.

So 2b-ii adds the re-read the core's docblock promises (`erase.ts:126-127`), as a second entry,
**`erasure-account-recheck`**, `kind: 'report'`:

- It reads `ERASE_RECHECK_CLERK_USER_IDS` by hidden prompt and parses it with `parseAccountList`
  (`accounts.ts:31`). Those helpers were factored out "so `PRIV-3` 2b reuses them" (`:12`).
  `parseAccountList` gains the variable's name as a parameter, so its empty-list refusal names the
  re-check's variable, not `create-household`'s. A household whose `PERSONAL` block lists no account
  skips the re-check and step 6, and the ledger records "no accounts".
- It marks each id with `liveMembershipsOf` (`accounts.ts:75`): a live member row, whatever the
  household's own state. That is the wider set, which is the safe direction when the question is
  "may this account be deleted".
- It prints positions only: `account 2 of 3: a live membership: yes`. No id, no household.
- **It fails closed on the wrong database, and it needs positive evidence of the right one.** As a
  report it would read whatever the runner connects to, and an empty database answers `no` for
  every account, the answer that permits deletion. A URL gate alone cannot prove that the target is
  production: it refuses what it can recognise as not production. So the re-check, in one
  `REPEATABLE READ READ ONLY` transaction:
  1. resolves `correctionTargetUrl({ kind: 'erasure' })` and refuses through `erasureTargetIssue(…,
{ apply: false, productionOnly: true })`, **passing the `current_database()` it reads on its
     own connection as `observed`**. A dry run skips that read (R2b-1) because it authorises
     nothing; the re-check's answer authorises a deletion outside the database, so it gets the
     writing connection's check;
  2. runs R2b-2's migration check and refuses on a mismatch, so an unmigrated or empty database
     refuses;
  3. refuses when the database holds no household outside `SEED_PUBLIC_IDS`, and otherwise prints
     R0's households note (`registry.ts:1118-1125`: live and hidden counts, no id);
  4. checks each id with `accountIssue`'s shape check (`accounts.ts:59`) before any read;
  5. reads the memberships (`liveMembershipsOf`) in that same transaction, on the connection whose
     `current_database()` step 1 checked.

  The runbook then requires the households note to equal step 5's, and the `target:` host to equal
  the one step 3 checked against the production project's endpoint in the Neon console. Those two
  comparisons are the positive evidence; a difference stops step 6 until it is explained. The
  residual is named: a Neon branch of production passes every check (R2b-1), and the procedure cuts
  none with compute.

  **When H was the last household** outside `SEED_PUBLIC_IDS`, step 5's households note reads zero
  and the refusal in 3 is expected. Nothing is deleted by default: the accounts are decided with the
  maintainer and the decision is recorded in the ledger. _Superseded as built (2026-12-05): the
  last-household rule, in "As built, 2b-ii"._

- **It redacts its own failures.** `liveMembershipsOf` binds the Clerk ids, and the runner prints a
  thrown error's message, cause and stack (`correct.ts:97-107`). So its `catch` goes through
  `redactedFailure`, like the erasure entries (R2b-3). A proof makes the read fail with a `user_`
  id in its parameters and asserts the printed error carries none.
- It runs twice: at the start of 5b and again immediately before the Clerk dashboard. An account
  whose answer changed from `yes` to `no` between the two goes back through 5b's account part
  (its waitlist entry, invitation and admission) before step 6 deletes it. Both times
  the ids go from the private ledger into the hidden prompt, never typed. It runs in step 2's shell,
  whose direct string stays set until step 6 ends.

The rule for step 6 becomes: delete an account only if the re-check says `no`, **and** the apply
marked it `here: live` (after a reconciled 4b, 0b's dry run did). A `yes` is recorded as kept. **A `here: hidden` account is never deleted by
this procedure**, whatever the re-check says. It belongs to someone removed from H before the
request, who is not part of it, and the family cannot ask on their behalf. The ledger records it as
"kept: not part of the request". Deleting it is that person's own request. 2b-ii's inventory edit
says a removed member's sign-in account can outlive the household's erasure.

### R2b-7. The runbook rewrite (2b-ii)

**What is deleted is the executable SQL only**: steps 2–5's `SELECT … WHERE public_id`, the count
CTE, the `BEGIN … DELETE … COMMIT` and step 5's re-counts. **What stays, as reference prose:** the
step table (the delete order and each table's predicate, now pointing at `HOUSEHOLD_GRAPH`), and a
table of the pre-flight letters, each with its meaning, a read-only query that **locates** its rows
and its remedy. Today only (e)–(h) have whole `SELECT`s (`runbooks.md:1824-1871`); (a) and (b) are
prose and (c) and (d) fragments (`:1796-1820`), so 2b-ii writes each missing one in full, with H
substituted, each citing the shape it copies: (a), (b) and (c) from `preflight.ts:65-91`; (d) from
the two joins in `queries/movement-ownership.ts:114-123` (entries and prescriptions of another
household on a movement of H), narrowed as `movementRefsIntoHousehold` (`:134`) narrows them. Each
query returns the rows its check counts: ids, not a count, and hidden rows included, since none of
the shapes filters `deleted_at`. The entry
prints a letter and a count; finding the rows is a hand read, and every remedy except (d)'s repoint
(3S15) goes through a guarded correction (AGENTS.md → "Start here"), never a hand write.

- **The (d) repoint** stays the runbook's procedure, written as a `BEGIN … ROLLBACK` rehearsal and
  then its committed run, in its own transaction before the entry's apply. The core re-reads (d)
  under its locks (`preflight.ts:151`).
- **The runbook's hand pre-flight (i)** (`runbooks.md:1872-1881`) is not in the core
  (`preflight.ts:40`). It finds every entry in a session of another profile. Only one of its cases
  stops an erasure: an entry of an athlete outside H in a session of H, which (b) finds
  (`preflight.ts:79-83`) because the delete of that session would abort on it. Its other cases do
  not: an entry of H in another household's session is H's own row and goes with H, leaving that
  session intact, and an entry and a session of two athletes of H both go. Those are app invariants,
  which the day resolver guards (`verify/day-plan.ts` → "FAM-1 12a (i)", mutation 242). So (i)
  leaves the procedure. The letters table keeps its query as a diagnostic, not a gate, marked
  retired from the procedure for that reason. Migration (c)'s new check takes the letter `j`
  (board, 2026-12-03), because a retired letter is never reused: four code comments still cite
  "runbook pre-flight (i)" in the old sense (`day-plan.ts:479`, `program-rows.ts:91`,
  `export-month.ts:121`, `amend-row.ts:49`).

**Each step, after 2b-ii:**

| Step | After 2b-ii                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2   | The entry refuses it (R2b-4); the section says why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 0b   | Keeps its number, which the consent-withdrawal section cites, and is now done at step 3: the recovery list is the `PERSONAL` block, both marks, of the **last** dry run before `--apply`, written to the ledger. A dry run re-run after a remedy replaces it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 1    | Unchanged: the export, and the full copy delivered or declined, before step 4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2    | **One sitting, one shell:** `read -rs` the id and the direct string once; they are passed inline, never `export`ed. The id stays set until step 5 ends, the direct string until step 6 ends (both re-checks need it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 3    | The dry run. Check the runner's `target:` host against the production project's endpoint in the Neon console, and record it. Record the `PERSONAL` block (0b) and the households note. Any non-zero pre-flight stops: locate with the letters table, remedy, dry run again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 4    | `EXPECT_ERASED_ROWS=<total> … --apply`. The runner's `target:` must equal step 3's. **The proof is its `✓ erased … N row(s)` line, with N equal to the variable.** Its `PERSONAL` block and restore point go to the ledger. No `✓ erased` line means the outcome is unknown: step 4b, never "it rolled back"                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 4b   | **If it failed without a refusal** (a dropped connection, a timeout, a failure at `COMMIT`), the ledger records the outcome as **unknown**, and nothing outside the database is touched until it is reconciled. Re-run the dry run in the same shell. It counts as committed only when all of these hold: the `target:` equals step 3's, the dry run says NOT FOUND, its migration note is clean, and its households note is step 3's with H removed. Then step 6's list is 0b's, the re-checks decide, and the ledger records the reconciliation and no restore point. Found: nothing committed; start again at step 3. Anything else: stop until it is explained. A failure that repeats is a bug: fix it forward in a PR, move the date and tell the family. Never a hand `DELETE` |
| 5    | A cross-check, not the proof: the dry run again, same shell, same `target:`, prints NOT FOUND, and its households note is step 3's with H removed. Then `unset` the household id; the direct string stays for 5b and 6. A households note of zero means H was the last household: the re-check will refuse; step 6's last-household rule (as built)                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 5b   | **The household's part is unconditional:** the signed consent form, deleted by its file and read back, whatever happens to the accounts. **The accounts' part** (waitlist entry, invitation, admission) runs the re-check first (R2b-6) and covers only the accounts step 6 will delete; a kept account keeps them. An account whose answer changes at step 6's re-check comes back here first                                                                                                                                                                                                                                                                                                                                                                                        |
| 6    | The re-check again, immediately before the Clerk dashboard. Delete only what R2b-6 allows, and read each back; record every other account as kept, with its reason. Then `unset` the direct string and close the shell                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 7    | Unchanged; for a consent withdrawal, that section's steps 6–8 replace it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Also edited in 2b-ii:** the consent-withdrawal section's step 4 (the steps it runs), step 7's
read-back ("the Clerk users gone, except an account kept by step 6's rule") and its store-table row
for Clerk accounts (`runbooks.md:2946-2949, 2964, 2999`), and its last "What is proven" bullet; the
deletion ledger's fields (`grain`, the restore point, both marks, the re-check's date;
`runbooks.md:2166-2177`) and inventory §8 to match; D4's preview-recreated ledger line is dropped,
since a preview erasure is never applied.

**The walk.** The consent-withdrawal section's bullet becomes: the dry run was walked on a non-seed
preview household with the entry, and `--apply` was rehearsed on PGlite by `db:verify` only. **The
maintainer runs it**, since it needs the preview's direct string; an agent session never runs an
erasure entry against a remote database. The PR body records only the `would erase … row(s)` lines
and the total. README rule 9 (`corrections/README.md:62-64`) is extended from bodyweight to the
`PERSONAL` block and the `target:` line, in 2b-i, with the entry whose output it governs.

### R2b-8. The dry run points at the runbook; it restates nothing (2b-ii)

The entry prints the household section's heading and step labels from a constant in
`erasure-gates.ts`. Its unit test asserts each heading exists in `docs/runbooks.md` **and** each
cited step label (`**4b.**`, `**5b.**`, …) occurs under that heading, so a renumber turns it red.

- before `--apply`: Precondition 1 and its `OPS-3` rule for an outside family; step 1, the export
  and full copy; merges to `main` frozen; a restore branch cut, no compute, and the Neon console
  showing no branch with compute;
- after: steps 5, 5b and 6; then step 7, **or**, for a consent withdrawal, that section's steps 6–8
  in its place.

Until 2b-ii, 2b-i prints one pointer line to the section.

### R2b-9. The new tables need nothing from 2b

`erasureLines` and `preflightNotes` iterate the core's report (`registry.ts:1149-1169`), so
`admissions` (migration (d)) and `workout_moves` with its pre-flight (migration (c)) appear in the
output when they join the graph, with no 2b edit. R2b-2's migration check is what keeps the operator's
checkout and the database on one graph.

### PR 2b-i's files (supersedes the table in § PR 2b)

About 300 lines of code and tests, and one runbook line.

| Path                                                                                       | Change     | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts`                            | EDIT       | `erasureTargetIssue` and its truth table (R2b-1); `erasureRefusal`, `erasureLines`, `preflightNotes` (R2b-3); the seed gate, the input parse and the two-targets refusal (R2b-4); the catalog compare and the journal compare (R2b-2); the header (`:8-16`)                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/corrections/registry.ts`                                              | EDIT       | The shared apply skeleton and the read-only dry run (R2b-2); `erase-household`; R0's entry on the shared pieces                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/scripts/corrections/redact.ts` + `.test.ts`, `packages/db/scripts/correct.ts` | EDIT       | The "unless it failed at commit" texts: `redactedFailure`'s and the runner's banner (R2b-3); the text is also pinned by `accounts.test.ts:121` and quoted by `runbooks.md:1165`, which 2b-i edits with it                                                                                                                                                                                                                                                                                                                                   |
| `packages/db/src/erasure/erase.ts`                                                         | EDIT       | `hidden` on the report's members (R2b-5); docblocks: `:44` and `:126-127` name the re-check (R2b-6), `:47` says four typed errors                                                                                                                                                                                                                                                                                                                                                                                                           |
| `packages/db/scripts/verify/erasure.ts`                                                    | EDIT       | After `verifyOneShotErasure` (`:118`): the entry on PGlite through `withEnv`: dry run, apply, NOT FOUND in each mode, the type-back refusal, a preview URL (dry run runs and its `PERSONAL` block prints counts only, no `user_` id; apply refuses with the preview message), the seed refusal on a non-seed household holding a live seed profile, both `PERSONAL` marks, the restore-point line, the journal refusal, the catalog-shrink trigger (mutation 759); `sharedRows` gains the two join tables. P5b is mutation `541`'s, already |
| `packages/db/scripts/mutations/755`–`759`                                                  | NEW        | 755 the named-preview arm dropped under `--apply`; 756 the apply's `here` mark dropped; 757 the seed gate drops the live profiles' ids; 758 the journal check removed; 759 the catalog compare skipped, reddened by a proof that plants an `AFTER DELETE` trigger on `households` inside `rolledBack`, deleting one global `movement_muscles` row, and requires the apply to refuse and roll back                                                                                                                                           |
| `packages/db/scripts/mutations/336`–`339`, `540`                                           | REGENERATE | Their lines move with R2b-1 to R2b-3; each `.expect` stays R0's                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `packages/db/scripts/corrections/README.md`                                                | EDIT       | Rule 8's "needs a `--household` flag" (`:56`) re-worded to the environment (D1; the claim's Amendment shipped with RC, `:106-109`); rule 9 extended (R2b-7); the Applied value `standing — never dated` and its row (D5)                                                                                                                                                                                                                                                                                                                    |
| `docs/runbooks.md`, `docs/features/erasure.md`                                             | EDIT       | One line each: the entry exists, the hand procedure stands until 2b-ii; the guide's map and its "🚧 Nothing calls the core yet" line                                                                                                                                                                                                                                                                                                                                                                                                        |
| `docs/plan.md`, `docs/milestones/beta-1.md`                                                | EDIT       | The `PRIV-3` row's "needs a `--household` flag" paragraph re-worded, as Q1 promised                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**As built, 2b-i (2026-12-04).** Where the code differs from the table above, or the table
miscounted:

- **The runbook got three edits, not one line:** the pointer at the top of "Delete a household and
  everyone in it" (which also says not to run the entry in production before 2b-ii), and the
  one-shot section's "If `--apply` refuses or fails, nothing was erased" and its quoted failure text,
  which R2b-3's wording change made false. The guide's intro line and its `erasure-gates.ts` map row
  both changed. So "One line each" undercounts.
- **The failure text** is `<name> failed (nothing committed, unless it failed at COMMIT: re-run the
dry run): <code> <constraint>`, one constant (`FAILED_AT`, `redact.ts`).
- **`erasureRefusal(err, { name, subject })`** takes the entry's name too, for `redactedFailure`.
- **The seed refusal runs in both modes**, after the household is resolved, so a dry run on the
  seeded household refuses rather than printing a total nobody may apply.
- **The catalog compare holds id sets, not counts**, so a lost row and a concurrent seed's added row
  cannot cancel out.
- **The `PERSONAL` block** prints a count line with no heading when the household has no account,
  and against the preview. The dry run's migration note prints only on a mismatch.
- **Mutation `756`** drops the apply's account lines (the whole `PERSONAL` block), and **`757`**
  blanks the live profiles' ids; each reddens the assertion its row names.
- **From #911's review (privacy and correctness on Fable, DB safety on Fable):**
  - The entry prints R2b-8's one pointer line in both modes (`HOUSEHOLD_RUNBOOK_POINTER`), unit-tested against `runbooks.md`.
  - The migration check is read again after the core, once the deletes hold their locks. A migration that committed in between refuses.
  - The remedy text branches three ways: database ahead, checkout ahead, or the same last migration with a different count.
  - A dry run whose core fails on a table the database does not have yet (a checkout ahead of it) reports the migration note, not a bare SQLSTATE.
  - Proofs added:
    - the dry run's transaction config, through R0's proxy;
    - the skeleton's timeouts before its first read, pinned from the source;
    - a database error through the entry's `catch`, which prints no id;
    - the seed refusal under `--apply`;
    - the catalog compare on both join tables;
    - the preview's and the NOT FOUND lines in the leak check.
  - Mutations `800`–`803` were granted by the board on 2026-12-04, and back the four new proofs.
  - **From the re-review:**
    - the dry-run config is pinned as a literal on the assertion side;
    - the migration re-read has its own proof (a trigger adds a ledger row as the household row goes), backed by mutation `804`, taken from the erasure lane's block, which leaves 2b-ii `805`–`807`;
    - the dry run's migration note carries the redacted SQLSTATE, with a proof: a renamed graph table on a database behind the checkout.
  - `542` and `544` were regenerated with `336`–`339` and `540`.
- **Pushed back, or carried to 2b-ii:**
  - **"Nothing committed" vs "failed at `COMMIT`" told apart in code** (db-safety P2). R2b-3 chose the hedged text, and 2b-ii's step 4b reconciles an unknown outcome either way.
  - **The dry run inside the merge freeze** (it holds `ACCESS SHARE` for the transaction). A runbook line, so 2b-ii.
  - **The restore point on an unacknowledged `COMMIT`**, and a hang after `mode: APPLY`. Both are 2b-ii's step 4b.
  - **When a membership was hidden.** The mark says "as of this run". Whether one hidden after the request is part of it is 2b-ii's step 6.
  - **A hidden membership in another household keeps a deleted account's id** (from #654). This goes to 2b-ii's inventory edit.

### PR 2b-ii's files

About 120 lines of code and tests, plus the runbook rewrite.

| Path                                                            | Change | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/registry.ts`, `accounts.ts`    | EDIT   | `erasure-account-recheck` (R2b-6); `parseAccountList` takes the variable's name                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts` | EDIT   | The runbook pointers and their test (R2b-8)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `packages/db/scripts/verify/erasure.ts`                         | EDIT   | The re-check: live elsewhere, hidden elsewhere, a live member of a hidden household (`yes`), none; positions only; a local or preview target, an observed database that is not the URL's, a migration mismatch and a database with no household each refuse instead of printing `no`; a failing read with a `user_` id in its parameters prints none. Mutations, numbers from the board: the re-check passes `observed: null`; the no-household refusal removed; the migration compare skipped; the `catch` rethrows unredacted |
| `docs/runbooks.md`                                              | EDIT   | R2b-7 in full                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/privacy/data-inventory.md`                                | EDIT   | §8's ledger fields; a removed member's sign-in account can outlive the household's erasure (R2b-6); the step citations re-pointed where the reference table moved them; the stale sentence at `:553-554` once #889 is on `main`                                                                                                                                                                                                                                                                                                 |
| `docs/privacy/notice.md`, `docs/runbooks.md:2135`               | EDIT   | The household paragraph (`notice.md:337-338`, "Your sign-in accounts are deleted too") says which accounts are kept and why: one that also belongs to another household and, per erasure-2's answer, one of someone removed earlier, deleted at that person's own request. Its "What remains afterwards" list names a kept account. The wording is put to the maintainer. Step 6's "the notice promises the sign-in accounts are deleted" changes with it                                                                       |
| `docs/features/erasure.md`, `docs/architecture.md`              | EDIT   | Citations of the hand SQL re-pointed (`erasure.md:44, 59`, `architecture.md:654, 1027`)                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Not edited by either: `target-url.ts`, `packages/shared`. `correct.ts` changes one string (R2b-3). **`verify/erasure.ts` waits for
`contract-runner`'s chunk 0 PR 6** (which edits `packages/db/scripts/verify/**`), or merges `main`
in after it (board, 2026-12-03). The mutation numbers are the erasure lane's block, `755`–`759`;
2b-ii's four (its files table) are asked of the board.

**Proofs this changes from § Test plan:** P5b is mutation `541`'s; the seed case, the output case and
the Clerk-id variant run through the entry; "Output (PR 2b, unit)" is `erasureRefusal`'s test. P3–P5
are unchanged, and P3's `sharedRows` grows by two tables.

**Superseded elsewhere in this file by this section:** D1's "the runner changes only for output",
D6's "`SEC-6` re-keys it first" (the seed household is gone; R2b-4), the Acceptance bullet for PR 2b
("the checklist" is R2b-8's pointers), and the Test plan's P5b and Output rows. **The Goal and D2
describe the state before PR 1**, and are history: "its order is proved by nothing" stopped being
true when PR 1 shipped P2 (`verify/erasure.ts:171-197`), which proves the graph's order and its
non-aborting edges against `pg_constraint`, and D2's 19-entry table is the graph as first planned.
The shipped graph has 21 tables ([the erasure guide](../features/erasure.md) → The map). What no
proof covers is the hand runbook's own SQL, which 2b-ii deletes.

**As built, 2b-ii** (2026-12-04, stacked on #911). The files table above, with these differences:

- **The re-check refuses when no _live_ household remains outside `SEED_PUBLIC_IDS`**, not when none
  remains at all. A database holding only hidden households is no more evidence of production than an
  empty one, and the refusal is the safe direction.
- **Its id check is `accountIssue`'s shape only.** The fixture check refuses a binding on a remote
  database; the re-check binds nothing, and the fixture id never holds a production membership.
- **R2b-8's pointers are two lines**, `HOUSEHOLD_RUNBOOK_BEFORE` (the dry run) and
  `HOUSEHOLD_RUNBOOK_AFTER` (the apply), citing the labels in `HOUSEHOLD_RUNBOOK_CITES`. The unit test
  holds each label to its section of `runbooks.md` and to the printed text, in both directions.
- **The runbook carries what 2b-i carried to it:** merges are frozen from step 3, so the dry run is
  inside the freeze; a run still silent two minutes after `mode: APPLY` is a 4b case; 4b records no
  restore point for an unacknowledged `COMMIT`.
- **A membership hidden during the pause is `here: hidden`, and kept** _(maintainer, 2026-12-05)_.
  Step 6's rule does not ask when it was hidden; keeping is the safe direction, and that person can
  ask for their own deletion.
- **"Erase one athlete" now states the transaction shape** it borrowed from the household runbook,
  whose `BEGIN … COMMIT` this PR deletes. It stays hand-typed until PR 3.
- **The (d) locating query counts the direction the core refuses** (another household's row on H's
  movement). H's own row on another household's movement goes with H.
- **Mutations:**
  - `805`–`807` are the re-check's, from the erasure block;
  - `808`–`811` _(board, 2026-12-05)_: the files table's fourth (the `catch` keeping the
    unredacted database error as its cause), and the panel's three (no read-only snapshot, no
    timeouts, the gate allowing the preview);
  - `812` _(maintainer, 2026-12-05; the block is now `800`–`815`)_: the last-household refusal
    given although an account still has a live membership row;
  - `272`, `278`, `756` and `757` were regenerated on the new context.
- **The notice's wording** (`notice.md`, the household paragraph and "What remains afterwards") is
  approved as proposed _(maintainer, 2026-12-05)_; `apps/web/lib/privacy/notice-content.ts` is
  regenerated from it. With it:
  - **only the removed person** may ask for their sign-in account to be deleted, never the household
    on their behalf. The notice's "Honest limitations" item 1 said a household could ask; it is
    corrected, with a line in the 5 December entry;
  - **the last household:** when step 5's households note reads `live 0, hidden 0` and the re-check
    refuses for no live household with no live membership row for any account it read (as built
    after the 5 December review: a live row in a seed or hidden household is the ordinary refusal), step 6 deletes the `here: live` accounts and keeps the
    `here: hidden` ones, the ledger saying why. That refusal has its own words, since
    `recheckRefusal`'s "delete no account on this run" would contradict the rule; R2b-6's "decided
    with the maintainer" is superseded by it.
- **The walk** (the consent-withdrawal section's last bullet) is the maintainer's. The preview holds
  no non-seed household and nothing in the app creates one, so it ran on a throwaway branch of the
  preview project with the seed household's ids changed there (erasure-8, maintainer 2026-12-05):
  198 rows would be erased, no pre-flight, no migration line. The PR records only those lines.

**Review panel, 2b-ii** (2026-12-04; UX on Opus, privacy, DB-safety and correctness on Fable). No P0.

| Lens        | Finding (short)                                                                        | Verdict      | Resolution                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX          | The notice's exceptions read as a paragraph; "before you asked" misses the pause       | **accepted** | A two-item list, "before it is deleted", the address to ask at                                                                                                      |
| Privacy     | A kept account "holds a login" understates what Clerk holds                            | **accepted** | Points at the notice's own list of Clerk's sign-in details                                                                                                          |
| Privacy     | A kept account has no retention answer                                                 | **accepted** | Retention rows in the notice and the inventory §8: until its holder asks                                                                                            |
| Privacy     | The notice changes a promise with no date or change entry                              | **accepted** | Last updated 2026-12-04 and a "What changed" entry                                                                                                                  |
| Privacy     | The ledger omits the target host, households notes, copy delivery, each answer         | **accepted** | Ledger rows and the inventory's field list; the dry run's total is typed back, never recorded                                                                       |
| Privacy/DB  | "Positive evidence of production" overstates the gate                                  | **accepted** | Reworded in the code, architecture and README: the operator's host comparison is the positive check                                                                 |
| Privacy     | "The family cannot ask on their behalf" contradicts the 1 November notice entry        | **accepted** | The maintainer: only the removed person may ask (2026-12-05); the notice's limitation item 1 is corrected                                                           |
| Privacy     | The last household has no rule                                                         | **accepted** | The maintainer approved the proposed rule (2026-12-05); runbook steps 5 and 6, the refusal's own text                                                               |
| DB-safety   | The item-removal section points at the deleted transaction block                       | **accepted** | It states its own `BEGIN; SET LOCAL …; COMMIT` shape                                                                                                                |
| DB-safety   | The (d) repoint lost its timeouts, guard and restore-branch order                      | **accepted** | Written out: timeouts, `current_database()`, from-value guard, `23505` rule, rehearsal, branch cut first                                                            |
| DB-safety   | Nothing proves the re-check's snapshot or timeouts                                     | **accepted** | `db:verify` pins both; mutation numbers asked                                                                                                                       |
| DB-safety   | 4b: a late `COMMIT`, a one-minute interrupt, the refusal/failure discriminator         | **accepted** | Two minutes; the `failed (nothing committed …` line is named; a later `NOT FOUND` is reconciled by 4b                                                               |
| DB-safety   | The freeze has no actor; stops leave the shell holding secrets                         | **accepted** | Points at the fresh start's step 1; an unset-and-close rule and a re-entry rule                                                                                     |
| DB-safety   | The locating queries are read-only by comment only                                     | **accepted** | A `psql` line with `default_transaction_read_only=on`                                                                                                               |
| DB-safety   | Three stale sentences (restore replay, athlete "manual until", the compute check)      | **accepted** | Reworded                                                                                                                                                            |
| Correctness | `read -rs` lines with a comment echo the pasted secret in interactive zsh              | **accepted** | No comment inside any `read -rs` block (the fresh start's too); `EXPECT_ERASED_ROWS=NNN`                                                                            |
| Correctness | The preview refusal matched a generic regex and could not fail on its flag             | **accepted** | Each wrong-database refusal matched by its own text                                                                                                                 |
| Correctness | Nothing ties "account k of N" to an id                                                 | **accepted** | Paste every id in the block's order; answer k is line k; a different N stops                                                                                        |
| Correctness | The pointer test compared unions, not sections                                         | **accepted** | Per section, in order                                                                                                                                               |
| Correctness | The redaction proof did not pin that the read failed                                   | **accepted** | It matches the `42P01` failure line                                                                                                                                 |
| Correctness | No "no accounts" branch; a `no`→`yes` flip; the athlete's Clerk step                   | **accepted** | One sentence each                                                                                                                                                   |
| Re-review   | The read-only `psql` line put the production string on argv; `psql` was unstated       | **accepted** | Host, database and role on argv; the password by its own hidden prompt; `\getenv`; `\conninfo` and `SHOW transaction_read_only` prove the session; `psql` 15+ named |
| Re-review   | The (d) repoint could not run in a read-only session; elided columns; `23505` aborts   | **accepted** | A stated write session, the full column list, a slug lookup before the `INSERT`, `\gset`, quoted variables                                                          |
| Re-review   | The stop rule unset what the pre-flight read still needs; (d) does not lift the freeze | **accepted** | Locate first, then unset all four values; (d) stays inside the freeze; re-entry reads the household id only before step 5 ends                                      |
| Re-review   | An interrupted run prints no `failed (…)` line                                         | **accepted** | Said so in 4b                                                                                                                                                       |
| Re-review   | The list-wrap and failure-wording assertions could not fail                            | **accepted** | Matched to their end text, a repeated-id case, a `doesNotMatch` on "nothing committed"; the source pin skips commented lines                                        |
| Re-review   | The kept-account retention row is wrong for the live-elsewhere case                    | **accepted** | Split by case in the notice and the inventory; the inventory's "only their own request" softened                                                                    |
| Re-review   | After a reconciled 4b, the mark is the last dry run's                                  | **rejected** | A window of minutes inside the freeze; recorded here rather than adding a step                                                                                      |
| Correctness | The households note's counts could be pinned                                           | **rejected** | Other proofs' households share the verify database; a pinned count would couple unrelated proofs                                                                    |

**Review, 2026-12-05** (after erasure-4 and erasure-5): Codex read-only on #911 at `ded59d83` and #916
at `5e833c85` (`P0 0 · P1 2 · P2 2` and `P0 0 · P1 4 · P2 1`), and the privacy and correctness
lenses (Fable) on the delta `061a1a10..5e833c85` (`P0 0 · P1 2 · P2 3` and `P0 0 · P1 0 · P2 3`).
Fixed in `342f5c27` and `26dc7580` unless marked otherwise.

| Source                           | Finding                                                                                                                                                  | Verdict      | Resolution                                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex #916, privacy, correctness | The last-household rule rests on step 5's note; the re-check refuses before reading memberships, so a live row in a seed or hidden household goes unseen | **accepted** | The re-check reads the memberships first: any live row is the ordinary refusal; only none gives the last-household words, with the hidden count (`recheckLastHousehold`, mutation `812`) |
| Correctness                      | The refusal restates runbook steps in text no test holds                                                                                                 | **accepted** | A constant naming the section and step 6, held to the runbook by the label test                                                                                                          |
| Codex #916                       | The household id comes from the ledger, never tied to the requester                                                                                      | **accepted** | Step 3: the requester's own account must be in the `PERSONAL` block, `here: live`, or stop                                                                                               |
| Codex #916                       | The re-check's order is the dry run's while step 6 uses the apply's marks                                                                                | **accepted** | After a confirmed apply, the apply's block is the one list; after a reconciled 4b, step 0b's, as the earlier re-review row decided                                                       |
| Codex #916                       | The (d) locator returns neither the movement nor the other household                                                                                     | **accepted** | Both columns, ordered by pair; the repoint runs once per pair                                                                                                                            |
| Codex #916                       | The (d) clone copies H's `name`, `video_url` and `cues` into another household, against the notice                                                       | **accepted** | The clone's only text is `slug` and `name`; `video_url` and `cues` are NULL; one sentence in the notice _(maintainer, 2026-12-05)_                                                       |
| Privacy                          | "Only they can ask" has no procedure                                                                                                                     | **accepted** | A runbook paragraph: confirmed from the account's own address, re-checked, deleted only on `no`                                                                                          |
| Privacy                          | "Deleting it leaves nothing behind" is untrue: the hidden row keeps the id                                                                               | **accepted** | The notice says so                                                                                                                                                                       |
| Privacy, correctness             | The rule is missing from the inventory, architecture, the guide, the plan and the fragment                                                               | **accepted** | One sentence in each                                                                                                                                                                     |
| Privacy                          | The notice's dates carry a 5 December decision under 4 December                                                                                          | **accepted** | 5 December; moved again if the merge is later                                                                                                                                            |
| Codex #911                       | A Neon branch with compute passes every check                                                                                                            | **rejected** | Its endpoint host differs: the operator's `target:` comparison with the console is the check (R2b-1), and the restore branch is cut without compute                                      |
| Codex #911                       | The runbook's step 6 deletes every captured account                                                                                                      | **rejected** | #911's banner says not to run the script in production before 2b-ii, and step 6 keeps both kinds; 2b-ii rewrites the step                                                                |
| Codex #911                       | The redaction proof passes if the planted error never fires                                                                                              | **accepted** | It requires `P0001`, `RAISE`'s code (in 2b-ii, the same file)                                                                                                                            |
| Codex #911                       | An account id outside `PERSONAL` passes if its line repeats one inside                                                                                   | **accepted** | Counted per output, and none on the console (in 2b-ii)                                                                                                                                   |

**Fix check, 2026-12-05** (Fable, `5e833c85..841b4546`, `P0 0 · P1 0 · P2 4`), all accepted: the
last-household refusal prints how many ids it read, and step 6 compares that with the block; the unit
test holds the words step 6 quotes to the refusal's own; step 3's requester check says what happens
to a household with no sign-in account; the docblock, the guide and this note now describe the
membership read. Also: (d)'s zero read comes after the last pair, a refused-then-`yes` account is
kept, and any other zero-live refusal leaves the accounts to the maintainer.

**Item 6 applied, 2026-12-05** (`4f1e4424`), then reviewed: Codex (`P0 0 · P1 1 · P2 2`) and Fable
privacy (`P0 0 · P1 1 · P2 4`), all accepted. The notice no longer says flat that no other household
sees a typed name (the copy is listed in the receiving household's movements), and allows for the
receiving household already having its own movement of that slug; "only `slug` and `name`" is now
"no other text" (the fixed values are copied); the inventory's §5 and §8 row carry the exception.
The privacy P1, the household never told: it is told before the repoint, at step 4 and at step 7,
and the ledger gains a nameless "(d) repoint" field. Its other half, no removal route, is the
maintainer's answer itself (the name stays, erasure-7): the other household's log rows already keep
the name they were logged with (`entries.movement_name`), so removing it would rewrite another
family's log.

**Fix check, 2026-12-05** (Fable, `4f1e4424..32512094`, `P0 0 · P1 2 · P2 4`): the first fix offered
the Q12 rename before the repoint, and both P1s show it cannot work: Q12's own stop refuses while the
(d) rows exist, and its `UPDATE entries` is scoped to H, so the other household's log keeps the name.
The offer is withdrawn, which also retires two P2s (a neutral slug colliding in the other household;
Q12's ledger fields). Accepted: the notice says the other household already sees the name in its
log, not only after the deletion; the changelog's "name only" and the inventory's header now match.

**Fix check, 2026-12-05** (Fable, `32512094..f4f2a096`, `P0 0 · P1 1 · P2 3`), all accepted: the
other household does not see the name before the repoint (the day resolver drops a row on another
household's movement, `day-plan.ts` E2), so the notice says its records hold it and the copy is
given before the deletion; a prescription has no name column, so the runbook says entries; the
repoint runs only after the household re-confirms, and the copy stays if it cancels later; the
inventory's §8 ledger list names the "(d) repoint" field.

**Codex, 2026-12-05** (`67ab8a81..f4c40256`, `P0 0 · P1 3 · P2 5`), all accepted. The notice now
says only that the other household **may** keep the name (a prescription has no name column, and a
repoint onto that household's own movement of the slug keeps its own name), and no longer that its
records already hold the name or that a copy is always made. A cancel after the repoint has its own
ledger outcome and restore-branch deletion. The repoint's real run leaves `COMMIT` to be typed after
the counts are read. The inventory names the export path (the slug, before the repoint),
prescription-only repoints and "the only columns from typed text". A consent withdrawal's close-out
says it too. The fix check above overstated the day resolver: it hides the rows on the day page,
not in the export.

**Codex, 2026-12-05** (`67ab8a81..fa03b16a`, `P0 0 · P1 3 · P2 5`), all accepted: a dropped `COMMIT`
in the repoint has a read-back (does the clone exist, do the located ids point at it) before
anything else; the same-slug fallback stops for the maintainer when the two movements' `tracking_type`
differ; the household is told before the repoint that the name may stay even if it cancels, and the
notice says so; the remaining "stays" became "may stay"; the inventory names the workout editor's
read of a prescription's movement name; the ledger's outcome row carries the cancel, whose 7 days
run from the last pair's `COMMIT`. P2-8 (what the copy carries) was already stated as "the only
columns from typed text", the rest fixed values.

**Codex, 2026-12-05** (`01ce81f3`, `P0 0 · P1 2 · P2 1`), all accepted: the dropped-`COMMIT` read-back
sets the pair's values again in the read session (`\set` is per session) and reads how many located
rows still point at the old movement (both `0`: committed; both the located counts: not); the
fallback summary carries the `tracking_type` condition, and a `23505` after the lookup looks again;
the pre-repoint disclosure says "may stay".

**Codex, 2026-12-05** (`d1309d16`, `P0 0 · P1 1 · P2 1`), all accepted: the read-back waits until the
dropped session's backend (`write_pid`, printed at the block's start) has ended, so its `COMMIT` is
decided, and counts the located rows now on the new movement rather than those left on the old one
(an app change between could zero the old count without a commit); a `23505` is read by its
constraint: the household-slug index means look again, the `public_id` one a fresh id.

**Codex, 2026-12-05** (`168f06fe`, `P0 0 · P1 1 · P2 1`), both accepted: when the read-back is not a
clear commit (the receiving household may itself have changed, or been erased, since), the operator
runs the (d) query again and acts only on what it lists, recording an unlisted pair's outcome as
unknown, instead of retrying the pair; the read-back sets `clone_public_id` before using it.

_Roadmap alignment (2026-12-03): advances `PRIV-3` 2b, which Beta 1 chunk 1's migration (c) waits on;
consumes R0's gates (`CAT-3`) and O-3's runbook (`BETA1-G1`); leaves `OPS-3` (no plan) as the
precondition Q7 already makes it; `INVITE-1`'s join admissions are a reason R2b-6's re-check exists;
checked against `ID-1`'s six keep-open items (round 3) and against the private roadmap: nothing to
add here._

## Refresh · PR 3 (2026-12-05)

> Drafted against #916's head `c91ac4b3`. Six lenses reviewed it, then three fix checks reviewed
> `cae07b72`; § "Review-response log (refresh · PR 3)" at the end of this section records every
> finding. The maintainer answered erasure-9 as proposed (2026-12-05); see § "Decided (erasure-9)".

**Why a refresh.** D7 and § PR 3 predate the code they now sit beside: the core at household grain
(`erase.ts:261-265`, the option deferred at `:79-80`), `ATHLETE_GRAPH` (`graph.ts:94-113`), P8
(`verify/erasure.ts:608-655`) and 2b-i's skeleton (`registry.ts:1438-1549`). Migration (c) waits on PR
3 (`beta1-g1-chunk-1-migrations.md:189-192, 475-476`). **Unchanged:** D7's policy, which is the
runbook's (`runbooks.md:2340-2362`); D3's letters; the Acceptance bullet for PR 3.

### R3-0. Two PRs, in order, both before migration (c)

- **3-i, the core at athlete grain:** R3-1, R3-2, R3-8. Two commits: the pure move of step 5's proof
  into `verify/erasure.ts`, `eraseAthlete` included, then the swap to the core (S2).
- **3-ii, the entry and the procedure:** R3-3 to R3-7, R3-10. Each PR is about 1.2–1.6k diff lines,
  judged from #520, #654 and #911; no third PR (S1).
- **No athlete erasure is applied between 3-i and 3-ii** (C7): 3-i deletes the hand SQL's proof.

### R3-1. The core: a required `grain` on `eraseHousehold` (3-i)

`eraseHousehold(exec, scope: OwnerScope, { apply, grain })`, where `grain` is
`{ kind: 'household' } | { kind: 'athlete'; profilePublicId: string }`. It is required on the core's
options and on `HouseholdErasure` (R3-3), so a caller that forgets it does not compile (D1, A1).
Household callers pass `HOUSEHOLD_GRAIN`: `registry.ts:1463, 1518` and ten calls in
`verify/erasure.ts`. _Rejected:_ an optional `athlete?` (missing, it erases the household); a sibling
`eraseAthlete`, whose copied loops mutations 284–288 and 331 would not prove.

- **Resolve.** `athleteInHousehold(profilePublicId, scope)` in `ownership.ts`: the `public_id` and
  `inHousehold(scope)` (`:124-126`), no `deleted_at`. `isLiveProfile` (`:173-179`) becomes it plus
  `isNull(deletedAt)`, same argument order (U1, A7). No row throws a fifth typed error,
  `ErasureAthleteNotInHousehold`, fixed text, no id. The core resolves again after the lock statement
  and throws the same, as the household grain re-checks after its locks (`erase.ts:284`) (DF2).
- **One row predicate.** `rowsFor` (`erase.ts:228-230`) takes the grain: the household rows AND, at
  athlete grain, the table's `ATHLETE_GRAPH` scope for P. Lock, count and delete all call it (C1, D3,
  U2). The household conjunct keeps a broken athlete scope inside H; the athlete scope keeps the walk
  off H's other athletes. _Rejected:_ D2's `householdRows(scope, athlete?)`, which edits all 21
  predicates and the graph mutations (260–270, 318, 319) when P8 already holds the two forms equal.
- **Lock.** The one existing statement (`erase.ts:279-283`), over `LOCK_ORDER` filtered by
  `isAthleteGrain`: P's `profiles` row first, no household-grain row. It takes no block lock. A
  `40P01` (deadlock), with a program writer or a log write (`:64-68`), aborts the whole transaction,
  and the operator re-runs from the dry run (DF3). `verifyLocks` (`verify/erasure.ts:728-780`) pins
  from source that both grains lock through `rowsFor` in that one `FOR UPDATE` statement, that the
  athlete list starts with `profiles` and holds no household-grain table, and that the re-resolve
  follows the lock (DF2).
- **Walk.** `ATHLETE_GRAPH` in its order (P2), each table's graph entry found by name. The guard
  against a missing table is `tablesReachableFromProfiles` (`vs:2448-2452`), so migration (c) must
  give `workout_moves` an `ATHLETE_GRAPH` scope (C3, S3, A3, D7).
- **Owner check on every walked table** (C2, D5). Beside the household-column check
  (`erase.ts:302-310`), each athlete-grain `RETURNING` returns the row's owner, which must be P, else
  `ErasureForeignRow`: the `profile_id` column; for `profiles`, its `id`, in exactly one row; for
  `entry_set_quantities`, `entry_sets`, `supersets` and `program_assignment_weekdays`, the owner through
  the parent, which still exists because the walk deletes child before parent. `ErasureForeignRow`'s
  docblock and text name the grain's owner (A6); the `.expect`s pin the message.
- **Pre-flights.** `ATHLETE_PREFLIGHT_CHECKS`, `['a', 'b', 'c', 'h']`, a `satisfies` subset beside
  `PREFLIGHT_CHECKS` (`preflight.ts:40`) (D4, A2, U8, C8). The refusal loop (`erase.ts:293-295`)
  iterates the grain's list, so a letter missing from the record refuses instead of passing. Not
  (d)–(g): each guards a household-grain row's delete, and the only non-aborting keys into athlete-grain
  tables are two cascades inside the graph (`graph.ts:250-255`).
- **Report.** `ErasureReport` carries `grain`; `preflights` is typed per grain, not `Partial`;
  `members` is empty (D7). At athlete grain it carries `blocks`, the sorted `public_id`s from
  `blocksOnlyThisAthleteWasOn`, read in both modes (CX3). The dry run takes no lock. At `--apply` the
  list is read after P's locks and before the walk: once P's assignments are deleted, its `EXISTS` arm
  is empty, so the order matters. P's locks close P's own assignments, not another athlete's on the
  same block (DS2); harmless while "remove" waits for 3b (R3-10), which locks the blocks itself
  (R3-11).

### R3-2. The athlete pre-flights and the report (3-i)

`preflight.ts:24-25` calls step 5's checks interim until PR 3. One join per shape, so a mutation on a
letter reaches both the core and P6's views.

| Today (`vs` = `verify/schema.ts`)                                                                 | In 3-i                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —                                                                                                 | **New** in `preflight.ts`: `athletePreflightRows(exec, athlete: IdIn)`, ids per letter `{ a, b, c, h }` from the shapes at `:65-91`; the core counts them                        |
| `strayEntriesInAthletesSessions` (`vs:2337`), `athleteRowsOnAnotherHouseholdsProgram` (`vs:2347`) | Test-local in `verify/erasure.ts`, as (b) ∪ (c) and (a) ∪ (h) of the above (U7). `shapeIds` (`preflight.ts:128-129`) goes if nothing else reads it                               |
| `blocksOnlyThisAthleteWasOn` (`vs:2321`)                                                          | `preflight.ts`, filtered through `templateBlockIn(scope)` (`ownership.ts:598-603`), not a raw household id (U4). It returns `public_id`s only: no name, no internal id (S5, PV2) |
| `othersOnTheseBlocks` (`vs:2359`)                                                                 | Stays, with `export`, for P6. It moves once, into `preflight.ts`, in 3b (A7)                                                                                                     |

### R3-3. One skeleton: `HouseholdErasure` gains `grain` (3-ii)

- **`grain`** on `HouseholdErasure` (`registry.ts:1387-1409`), passed to the core at `:1463` and
  `:1518`. Once the core returns, the skeleton refuses when an athlete-grain report counts any table that
  is not athlete grain (D1). The names stay: a rename would regenerate every registry patch.
- **Two NOT FOUND texts, no id** (C5, D8): "household not found" and "athlete not in this household".
  `resolve` returns the scope or which one was missing; the household entry only ever returns the
  first. The athlete entry resolves the household by `householdScopeByPublicId` (`:1125-1135`), then
  the athlete by `athleteInHousehold`. The dry run prints the note and exits 0 (`:1458`); `--apply`
  refuses (`:1510-1514`). One text could not tell a mistyped household from a committed one.
- **One wording map, keyed by grain** (U6): the subject in refusals, `ErasureForeignRow`'s owner, and
  the two pre-flight texts that say "another household" (`erasure-gates.ts:283-284, 450`), which say
  "another athlete or household" at athlete grain, since (b) and (c) are usually a sibling's entries.
- **What the athlete entry prints.** No account block. The block shape is extracted from
  `personalLines` (`erasure-gates.ts:399-430`) (U6), with its rule: against the preview, counts only.
  - `kind`, on its own line, in both modes (V4).
  - Dry run, under `COMPARE_HEADING` ("COMPARE WITH THE REQUEST — record nowhere"), never
    `PERSONAL_HEADING` (`:383`), whose block the runbook copies into the ledger (`runbooks.md:2293`)
    (PV1): the profile's `name` (production only) and the last 8 characters of its `public_id`, to
    compare with the request (D6). Neither appears in `--apply` output or any refusal text.
  - Dry run, under its own heading, the `blocks` (V2): `public_id`s only, never a name or internal id
    (PV2), and their digest (SHA-256 of the sorted ids, 12 hex characters; `none` when empty).
  - **`--apply` restates both** (CX1, CX3): `EXPECT_ATHLETE_ID_TAIL` and `EXPECT_ATHLETE_BLOCKS`,
    beside `EXPECT_ERASED_ROWS` (`erasure-gates.ts:54`). The tail is checked against the resolved
    athlete before the core runs (siblings can share a name, a `kind` and a total); the digest against
    the report's `blocks` before the commit. A mismatch refuses, naming the variable, never the value.
  - **Which value prints where** (PF5): the name under `COMPARE_HEADING`, production only; the id tail
    under `COMPARE_HEADING`; the block `public_id`s under the blocks heading. Against the preview,
    counts only.

  The rest is shared: the skeleton's mutations (338, 540, 758, 759, 800–804) cover both entries.

### R3-4. The targets (3-ii)

Both `ERASURE_TARGET_ENV` variables (`erasure-gates.ts:40-43`), by hidden prompt, parsed by
`uuidSchema` in one private helper; a missing or malformed one refuses naming the variable, never the
value. `erasureTargetOf` (`:182-206`) is unchanged. A hidden athlete of H is erased (CX7); another
household's is NOT FOUND: step 2's "assert their household" (`runbooks.md:2376-2384`).

### R3-5. The requester gate (3-ii)

D7's `ERASE_REQUESTER`, inline: `HOUSEHOLD_ROLE.owner` (`packages/shared/src/enums.ts:44`) or
`PROFILE_KIND.adult` (`packages/shared/src/profile-kinds.ts:12`); anything else refuses. Under `adult`
the entry reads the profile's `kind` in its own transaction, in both modes, and refuses unless it is
adult (`runbooks.md:2381-2383`). **A kind refusal goes to the maintainer; it is never re-run as
`owner`** (V4). Under `owner`, "Who may ask" (`:2342-2350`) is followed by hand, through the pointer.
`requesterIssue(value, kind)` is unit-tested; mutation 815 proves the `db:verify` case.

### R3-6. Seed ids: one gate over an id list (3-ii)

`seedTargetIssue` (`erasure-gates.ts:214-221`) becomes one gate over a list of stored ids (U5): the
household's and its live profiles' (`registry.ts:1278-1288`), or the target profile's only, so an
app-added athlete of a seed household passes (D7). The section it names (`runbooks.md:957`) becomes a
constant held to the runbook by the heading test. A hidden seed profile refuses at athlete grain and
goes with its household at household grain (R2b-4); the runbook says so (V6).

### R3-7. The database gate and the pointers (3-ii)

`productionOnly: false` and no runner `kind`, as `erase-household` (R2b-1, R2b-3); `erasureRefusal`
maps `ErasureAthleteNotInHousehold` to fixed text. `ATHLETE_RUNBOOK_HEADING` (`'Erase one athlete'`),
`_BEFORE`, `_AFTER` and `_CITES` sit beside the household's (`erasure-gates.ts:303-330`). Before
`--apply`: the Preconditions, step 1, merges frozen, a restore branch with no compute; after: step 5.
The pointer test (`erasure-gates.test.ts:216-260`) gains the athlete section.

### R3-8. `verify/schema.ts` and P6 (3-i, one row 3-ii)

| What                                                                                      | Where it goes                                                                                                                                                  | PR   |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Step 5's proof (f) (`vs:2965-3170`), its controls (`vs:3172-3232`), `eraseAthlete`        | Moved into `verify/erasure.ts` as P6 (commit 1); then through the core, `eraseAthlete` and `athleteCounts` deleted (commit 2)                                  | 3-i  |
| The helpers (`vs:2321-2351`); `othersOnTheseBlocks` (`vs:2359-2380`)                      | R3-2                                                                                                                                                           | 3-i  |
| The catalog-completeness check (`vs:2448-2452`)                                           | Stays, against `ATHLETE_GRAPH_TABLES`                                                                                                                          | —    |
| `runbookEraseAthleteLists` (`vs:2305-2314`) and the runbook-order checks (`vs:2453-2464`) | Deleted with mutation 200, the runbook's table and count block, for a pointer at the household's reference table (`runbooks.md:2132-2140`; P2 keeps its order) | 3-ii |

- **P6 keeps step 5's households** (A and B) unless the PR writes a reason (S2), and reuses
  `populateEveryGraphTable`, `stillThere`, `householdOf` (`verify/erasure.ts:246-270, 678`) (U3).
- **Each letter planted alone, in a savepoint**, refuses as `ErasurePreflightRefused` naming it, as P4
  does (`verify/erasure.ts:1195-1230`) (C4). Step 5 plants (b), (c) and (h) (`vs:3108-3116, 3224`); P6
  adds (a), a target of P on another household's prescription.
- **Known counts** (CX4): P6 plants a known number of P's rows per graph table; the dry run's counts
  and the `RETURNING` totals must equal them, so a shared `rowsFor` cannot hide a cascaded undercount.
  **Order** (DS1): P6's widening and survivor case runs first, in its own savepoint, and asserts
  `ErasureForeignRow` and the survivors; the known-count comparison is a separate, later case.
  `mutations.mjs` requires the `.expect` to be the first failure, so 813 and 817 stay pinned to the
  survivor assertion and to `ErasureForeignRow`.
- **3-ii's entry proof**, through `--apply`: the sibling, H's programs and H survive (D1); a hidden,
  non-seed athlete is erased (CX7); a stale tail or digest refuses (CX1, CX3). The name is absent
  from `--apply` output, the preview and every refusal (PV1); the blocks heading holds no program
  name or internal id (PV2).

### R3-9. Mutations

The erasure block is `800`–`823` (816–823 granted by erasure-9 Q4, 2026-12-05); 813–823 are this
refresh's, so 3b's one mutation takes a new board number. Every `.expect` is confirmed
by `db:mutations` before it is committed; where a row names two candidates, that run decides.

| #                 | PR   | Patches                                                                                                                            | Turns red                                                                                                    |
| ----------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 813               | 3-i  | `athlete-scope-passes-the-parent`: `entry_sets`' athlete scope dropped (H's entry sets) and its owner-through-parent check skipped | P6: "the sibling's rows are exactly as they were"                                                            |
| 814               | 3-i  | `athlete-resolve-drops-the-household`: the core's resolve uses `eq(profiles.publicId, …)` in place of `athleteInHousehold`         | P6: H's id with K's athlete refuses with `ErasureAthleteNotInHousehold`                                      |
| 816               | 3-i  | `athlete-lock-skips-rowsfor`: the lock statement reads `householdRowsOf`, not `rowsFor`                                            | `verifyLocks`' source pin                                                                                    |
| 817               | 3-i  | `athlete-quantities-scope-widens`: `entry_set_quantities`' athlete scope dropped, nothing else                                     | P6's apply: `ErasureForeignRow` on `entry_set_quantities`, the message pinned (DF1)                          |
| 818               | 3-i  | `athlete-skips-the-resolve-after-lock`: the re-resolve after the lock removed                                                      | `verifyLocks`' source pin of the order (DF2)                                                                 |
| 815               | 3-ii | `requester-gate-ignores-kind`: the entry never reads the profile's `kind`                                                          | The entry's proof: `adult` on a child profile refuses                                                        |
| 819               | 3-ii | `erase-athlete-drops-the-grain`: the entry passes `HOUSEHOLD_GRAIN`                                                                | The entry's survivor proof (the grain refusal cannot fire when a household grain is passed) (DS3)            |
| 820               | 3-ii | `erase-athlete-resolver-skips-the-athlete`: the entry's resolve returns H's scope without `athleteInHousehold`                     | The entry's proof: K's athlete under H's id prints "athlete not in this household"; the core refuses instead |
| 821               | 3-ii | `erase-athlete-resolver-skips-hidden`: the entry's resolve uses `isLiveProfile`                                                    | The entry's proof: the hidden, non-seed athlete is erased (CX7)                                              |
| 822               | 3-ii | `erase-athlete-ignores-the-id-tail`: the `EXPECT_ATHLETE_ID_TAIL` check removed                                                    | The entry's proof: a sibling's tail refuses (CX1)                                                            |
| 823               | 3-ii | `erase-athlete-ignores-the-blocks`: the `EXPECT_ATHLETE_BLOCKS` check removed                                                      | The entry's proof: a stale digest refuses (CX3)                                                              |
| 200               | 3-ii | Deleted                                                                                                                            | Its check goes (R3-8)                                                                                        |
| 109 (regenerated) | 3-i  | Unchanged: `ATHLETE_GRAPH`'s target scope, by prescription                                                                         | The owner check on `prescription_targets`; P8 (`verify/erasure.ts:646-650`) first if B shares one            |
| 201 (regenerated) | 3-i  | `athletePreflightRows`: (c)'s query returns an empty list; the key stays (CX5)                                                     | P6's (c) planted alone no longer refuses                                                                     |
| 204 (regenerated) | 3-i  | `blocksOnlyThisAthleteWasOn`: the `templateBlockIn` filter dropped                                                                 | P6's "never lists another household's program"                                                               |
| 205 (regenerated) | 3-i  | `athletePreflightRows`: (h)'s query returns an empty list; the key stays (CX5)                                                     | P6's stray assignment, (h) planted alone, no longer refuses                                                  |

817 replaces a `supersets` widening that aborts with `23503` on the sibling's `entries.superset_id`
(`schema.ts:431`) before the owner check; 817's leaf reaches its owner through two parents (DF1).

P6 runs after P8. 814 patches the core's call, never the shared leaf, which `isLiveProfile` is built on
(U1). Every patch whose context 3-i edits is regenerated, `.expect` unchanged: likely 279, 284–288,
330, 331 (`erase.ts`), 280–283, 289, 333 (`preflight.ts`), 542, 803 (call sites), 206, and those on
`isLiveProfile`'s body. `db:mutations` decides the list before commit.

### R3-10. The runbook (3-ii)

"Erase one athlete" (`runbooks.md:2329-2543`), on R2b-7's pattern:

- **Intro and Preconditions** (`:2331-2362`): the hand transaction goes; "Who may ask" is untouched;
  precondition 2 says the entry refuses, and that a hidden seed profile goes with its household (V6).
- **Step 2:** one sitting, one shell; `read -rs` for the two ids and the direct string, one line each,
  no comment in the block (`:1753-1764`); `ERASE_REQUESTER` inline. The household id is the
  requester's, from the verified request.
- **Step 3, the dry run.** Record the `target:` host. Compare the name, the id tail and `kind` with
  the request (D6); copy the name and tail nowhere (PV1). A kind refusal goes to the maintainer (V4).
  Put the blocks, `public_id`s only (PV2), to the household; keep the digest for step 4. A
  `pre-flight` line stops; its locating queries (`:2405-2422`) stay for 2b-ii's read-only session
  (`:1809-1829`). Report parts 2 and 3 (`:2433-2453`) stay read-only hand queries until 3b.
- **Step 4, the apply:** `EXPECT_ERASED_ROWS=NNN EXPECT_ATHLETE_BLOCKS=… --apply`, the id tail by
  `read -rs` as the ids are; the `✓ erased` line is its proof. A failure without a refusal follows the
  household's 4b (`:2039-2050`): outcome unknown; committed only when a dry run in the same shell shows
  the same `target:`, no migration note and "athlete not in this household"; a FOUND may be a late
  commit, reconciled the same way at the next dry run (C5, D8). "Athlete not in this household" from
  `--apply` (the core's re-resolve) means already erased or moved: reconcile the same way (DF2). A
  `40P01` or a `lock_timeout` rolls back: re-run from the dry run (DF3).
- **"Remove" waits for 3b** _(maintainer, 2026-12-05, erasure-9 Q1)_ (D2, S4, V3). An athlete whose
  household answered "remove" for a listed program or item is not erased until 3b ships, and the
  household is told; "keep" answers, and athletes with no program of their own, go ahead. Step 4b goes
  with the hand SQL; D7 is unchanged. _Rejected:_ an interim hand 4b after the scripted commit, a hand
  delete on production with no proof. **The wait is unbounded, so 3-ii says so** (PF1):
  - the notice's "remove each only if you say so" (`notice.md:320-322`) adds that an athlete whose
    household asks to remove their own programs waits until that removal ships;
  - inventory §8 says what a waiting ledger entry holds (the profile `public_id`, the requesting
    household's `public_id`, the block list and its answers, the verifying channel and the request
    date), and that it is kept until the erasure runs and then the restore window passes;
  - the runbook offers the household "keep now, and remove the program afterwards through 'Remove one
    program, workout or typed item on request' (`runbooks.md:2547`)", so the athlete's data can go at
    once.
- **Removed:** step 2's resolve SQL (`:2379-2384`), the count block (`:2390-2403`), step 4's table
  (`:2462-2477`), the sentence pinning them (`:2387-2388`) (A5). **Step 5:** "athlete not in this
  household"; `unset` every value.
- **The ledger** (`:2538-2543`) gains what the script prints, as the household's (`:2289-2308`): grain
  `athlete`, the outcome, the restore point, the target host; inventory §8
  (`data-inventory.md:1242-1244`) says so either way (PV3). _Decided (maintainer, 2026-12-05, erasure-9 Q2)_ (V1,
  V2): also the requesting household's `public_id`, from the verified request (steps 0–1), never from
  the profile row, and the dry run's block list with the keep-or-remove answers: program `public_id`s
  and answers only, never a name or an internal id (PV2), kept as long as the entry; §8 and
  `notice.md:325-327` add both. Re-deriving the household at each sitting fails at `OPS-3`'s replay.
- Migration (c)'s `workout_moves` row goes in the household's table, the only one after 3-ii
  (`beta1-g1-chunk-1-migrations.md:489-490`).

### R3-11. PR 3b, and what migration (c) owes

**3b** moves `othersOnTheseBlocks` into `preflight.ts` (206 regenerated) and ends R3-10's wait, as
decided (erasure-9 Q1, 2026-12-05). It must lock the listed blocks, block before profile, matching
`lockProgram` and `lockAthletes` (`writers/program/assign.ts:25, 44`) (DS2). **Migration (c)** owes, through the board to chunk 1's owner (A3): an `ATHLETE_GRAPH` scope for
`workout_moves`, and at athlete grain a pre-flight letter or a recorded "the FK abort suffices".

### PR 3-i's files (supersedes the table in § PR 3)

About 1.2–1.6k diff lines, the move included.

| Path                                                                  | Change                | What                                                                                                                                                                                                                               |
| --------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/erasure/erase.ts`                                    | EDIT                  | R3-1: `grain`, `HOUSEHOLD_GRAIN`, `rowsFor`, the lock, the re-resolve after it, the walk, the owner check, `ErasureAthleteNotInHousehold`, the refusal loop, the report and its `blocks`; `:79-80`; `ErasureForeignRow`'s docblock |
| `packages/db/src/erasure/graph.ts`                                    | EDIT                  | The "verify-only" docblock (`:87-88`)                                                                                                                                                                                              |
| `packages/db/src/erasure/preflight.ts`                                | EDIT                  | `ATHLETE_PREFLIGHT_CHECKS`, `athletePreflightRows`, `blocksOnlyThisAthleteWasOn` (R3-2); the "interim" docblock (`:24-25`); `shapeIds` if unused                                                                                   |
| `packages/db/src/writers/ownership.ts`, `docs/features/write-path.md` | EDIT                  | `athleteInHousehold`; `isLiveProfile` composed from it (U1). Lane A's file; the guide owns `writers/`                                                                                                                              |
| `packages/db/scripts/corrections/registry.ts`                         | EDIT                  | `HOUSEHOLD_GRAIN` at `:1463` and `:1518`                                                                                                                                                                                           |
| `packages/db/scripts/verify/schema.ts`                                | EDIT                  | R3-8's 3-i rows; `probeEntryBase` and `othersOnTheseBlocks` exported                                                                                                                                                               |
| `packages/db/scripts/verify/erasure.ts`                               | EDIT                  | P6 (R3-8), its known counts per table; `verifyLocks`' athlete pins, the re-resolve's order included; the two test-local views; `HOUSEHOLD_GRAIN` at the ten core calls                                                             |
| `packages/db/scripts/mutations/`                                      | NEW; REGENERATE; EDIT | 813, 814 and 816–818 (R3-9); the regenerated patches; `README.md`'s rows and the note on 109 (`:626`)                                                                                                                              |
| `docs/features/erasure.md`                                            | EDIT                  | The map's `erase.ts` and `preflight.ts` rows; invariants 5 (step 5's proof is P6), 7 (the athlete lock list) and 8 (the athlete letters) (A5)                                                                                      |
| `docs/architecture.md`                                                | EDIT                  | The core's "re-run pre-flights a to h" (`:1049`): a, b, c and h at athlete grain (A5)                                                                                                                                              |
| `docs/runbooks.md`                                                    | EDIT                  | `:2521-2532`'s citations of `eraseAthlete` and "FAM-1 5", to P6                                                                                                                                                                    |

### PR 3-ii's files

About 1.2–1.6k diff lines, the runbook rewrite included.

| Path                                                                           | Change            | What                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts`                | EDIT              | The athlete target parse (R3-4); `requesterIssue` (R3-5); the seed gate over a list and its heading constant (R3-6); the wording map, the block shape, `COMPARE_HEADING`, `EXPECT_ATHLETE_ID_TAIL`, `EXPECT_ATHLETE_BLOCKS` and the digest, the athlete pointers and their test, `ErasureAthleteNotInHousehold`'s mapping (R3-3, R3-7) |
| `packages/db/scripts/corrections/registry.ts`                                  | EDIT              | `erase-athlete`; `HouseholdErasure.grain`, the two NOT FOUND texts, the grain refusal, the tail and digest checks (R3-3)                                                                                                                                                                                                               |
| `packages/db/scripts/verify/erasure.ts`                                        | EDIT              | The entry on PGlite through `withEnv`, both modes: both NOT FOUND texts; each variable missing or malformed; the requester and seed refusals; R3-8's entry proof; the preview's counts; no `public_id` outside `COMPARE_HEADING` (the id tail) and the blocks heading, no `user_` id                                                   |
| `packages/db/scripts/verify/schema.ts`, `packages/db/src/erasure/graph.ts`     | EDIT              | R3-8's 3-ii row; `graph.ts`'s docblock pins on the runbook's table and count block (`:83-85`) (A5)                                                                                                                                                                                                                                     |
| `packages/db/scripts/mutations/`                                               | NEW; DELETE; EDIT | 815 and 819–823 (R3-9); 200; `README.md`                                                                                                                                                                                                                                                                                               |
| `packages/db/scripts/corrections/README.md`                                    | EDIT              | `erase-athlete`'s Applied row, `standing — never dated` (D5); rule 8's standing-entry sentence (`:57`) names it                                                                                                                                                                                                                        |
| `docs/runbooks.md`, `docs/privacy/data-inventory.md`, `docs/privacy/notice.md` | EDIT              | R3-10; §8's athlete entry gains grain, outcome, restore point and target host either way (PV3); Q2's two fields and the notice's sentence (erasure-9 Q2); the notice's wait (`notice.md:320-322`), §8's waiting entry and its retention, the runbook's keep-now offer (PF1)                                                            |
| `docs/features/erasure.md`, `docs/architecture.md`                             | EDIT              | "the athlete grain (PR 3) is planned" and "still by hand" (`erasure.md`); "`erase-athlete` … planned" and its flowchart node (`architecture.md:1043, 1051`)                                                                                                                                                                            |

### Decided (erasure-9)

_Answered by the maintainer, 2026-12-05, all four as proposed:_

1. **"Remove" waits for 3b.** "Keep" answers, and athletes with no program of their own, go ahead
   through the script; the household is told when it waits. `runbooks.md:2524`'s promise that PR 3
   scripts report parts 2 and 3 moves to 3b.
2. **The athlete ledger adds two fields:** the requesting household's `public_id`, from the verified
   request, and the dry run's block list with each keep-or-remove answer (program `public_id`s and
   answers only, never a name or an internal id). Inventory §8 and `notice.md:325-327` change in
   3-ii. This supersedes round 2's 2S26 (the replay resolved the household from the restored profile).
3. **The 2026-11-17 ruling:** its first clause bound PR 1 only. PR 3-i moves step 5's proof into
   `verify/erasure.ts` before chunk 1's migrations start; lane A is told when its session starts.
4. **Mutations 816–823 are granted**; the erasure block is `800`–`823`.

**`ID-1`'s six keep-open items** (`plan.md:1519-1561`):

| #   | Item                                                          | This refresh                                                                                                                                                                                             |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                     | Not touched: an operator script, no session, no column                                                                                                                                                   |
| 2   | Every access decision goes through `getHouseholdScope()`      | Not touched in the app: the scope is minted by `householdScopeByPublicId` → `householdScopeForScript`; `athleteInHousehold` composes `inHousehold`                                                       |
| 3   | "Two memberships throws" is Beta 0's invariant, not the model | Not touched: the athlete grain reads and deletes no membership                                                                                                                                           |
| 4   | Nothing pins an athlete to a household                        | Holds: no key or index. _Erasure-9 Q2:_ the ledger records the requesting household as a fact of the request; a replay after a move refuses ("athlete not in this household"), it never erases elsewhere |
| 5   | No age-based permission logic; `birthdate` is `ID-1`'s        | A permission that turns on `profiles.kind`, in an operator script (`scripts/`) rather than an auth chunk; recorded for `ID-1`'s policy module to absorb (round 2, PV4). It reads no `birthdate`          |
| 6   | Household roles stay a shared const plus a CHECK              | Not touched: the requester values come from `HOUSEHOLD_ROLE` and `PROFILE_KIND`                                                                                                                          |

_Roadmap alignment (2026-12-05): advances `PRIV-3` PR 3 (Beta 0, remaining-path item 8), which Beta 1
chunk 1's migration (c) waits on; scripts FAM-1 step 5; answers `ID-1`'s six items above; checked
against the private roadmap; nothing to add here._

### Review-response log (refresh · PR 3)

> Panel cost/models: six lenses, all on Fable (2026-12-05). Per lens, `P0 · P1 · P2`: correctness
> 0 · 5 · 3; DB-safety 2 · 4 · 2; privacy 1 · 4 · 1; scope 0 · 4 · 3; architecture 0 · 5 · 3; reuse
> 0 · 5 · 3. Ids: the lens's letter (C, D, V, S, A, U), then the finding's place in its report. Every
> finding was checked against the tree before its verdict.

| #   | Verdict  | Resolution                                                                                            |
| --- | -------- | ----------------------------------------------------------------------------------------------------- |
| D1  | accepted | A required `grain`; the skeleton's grain refusal; the survivor proof; a mutation (R3-1, R3-3)         |
| D2  | decided  | "Remove" waits for 3b; the interim 4b is cut (R3-10; decided, erasure-9 Q1, 2026-12-05)               |
| D3  | accepted | One lock statement through `rowsFor`, pinned (R3-1)                                                   |
| D4  | accepted | `ATHLETE_PREFLIGHT_CHECKS`; the loop iterates the grain's list (R3-1)                                 |
| D5  | accepted | The owner check on every walked table (R3-1)                                                          |
| D6  | accepted | The name in the dry run, never in the ledger; its heading moved by PV1 (R3-3)                         |
| D7  | accepted | The vacuous throw dropped; 813 re-aimed (R3-1, R3-9)                                                  |
| V1  | decided  | The household `public_id` and the block list in the ledger (R3-10; decided, erasure-9 Q2, 2026-12-05) |
| V2  | accepted | Its own heading (R3-3); its ledger home and retention go with V1                                      |
| V4  | accepted | `kind` printed in both modes; a kind refusal goes to the maintainer (R3-3, R3-5)                      |
| V5  | accepted | The `ID-1` table; item 5 as round 2 wrote it                                                          |
| V6  | accepted | A hidden seed profile goes with its household; the runbook says so (R3-6)                             |
| C2  | accepted | With D5; the message pinned in `.expect`s                                                             |
| C4  | accepted | Each letter alone in a savepoint; the (a) plant added (R3-8)                                          |
| C5  | accepted | Two NOT FOUND texts; step 4 carries the household's 4b conditions (R3-3, R3-10)                       |
| C6  | rejected | Reversed by CX3                                                                                       |
| C7  | accepted | No athlete erasure between 3-i and 3-ii (R3-0)                                                        |
| S1  | accepted | Honest sizes from #520, #654, #911; no third PR (R3-0)                                                |
| S2  | accepted | The move, then the core, as two commits; P6 keeps step 5's households (R3-0, R3-8)                    |
| S5  | accepted | The block report's return shape: settled by PV2, `public_id`s only (R3-2)                             |
| S6  | accepted | Repetition trimmed; the section, both logs included, is about 380 lines                               |
| S7  | accepted | The base SHA; the plan's header lists 3-i and 3-ii                                                    |
| A2  | accepted | With D4; the report carries `grain`                                                                   |
| A3  | accepted | With D7; and what migration (c) owes, sent through the board (R3-11)                                  |
| A4  | decided  | Both clauses of the 2026-11-17 ruling: the first bound PR 1 only (decided, erasure-9 Q3, 2026-12-05)  |
| A5  | accepted | The guide's invariants, `architecture.md`, `graph.ts`'s pins, `runbooks.md:2387-2388` (files)         |
| A6  | accepted | `ErasureForeignRow` re-documented, its text by grain (R3-1)                                           |
| A7  | accepted | `athleteInHousehold`'s argument order; `othersOnTheseBlocks` moves once, in 3b (R3-2)                 |
| U1  | accepted | `athleteInHousehold` in `ownership.ts`, `isLiveProfile` built from it (R3-1)                          |
| U2  | accepted | With D3; the order derived from `LOCK_ORDER`                                                          |
| U3  | accepted | P6 reuses `populateEveryGraphTable`, `stillThere`, `householdOf` (R3-8)                               |
| U4  | accepted | `blocksOnlyThisAthleteWasOn` through `templateBlockIn(scope)` (R3-2)                                  |
| U5  | accepted | One seed gate over an id list; the heading a constant (R3-6)                                          |
| U6  | accepted | One wording map; the block shape from `personalLines` (R3-3)                                          |
| U7  | accepted | The two interim checks test-local; `shapeIds` dropped if unused (R3-2)                                |
| U8  | accepted | With D4: a per-grain type, not `Partial`                                                              |

**Folded into another finding:** D8 (C5), V3 and S4 (D2), C1 (D3), C3 and S3 (D7), C8 (D4), A1 (D1).
**NITs** (S5–S7, U7, A6, A7, C7, V6, the Test plan's P6 entry): in the text; P6's entry is bannered.

**C6, rejected then reversed by CX3.** The first answer held the list moot once "remove" waits for
3b. CX3 showed the answers bind only if `--apply` erases against the same list, so it recomputes the
blocks under the lock and refuses on a different digest (R3-3).

### Fix checks (2026-12-05, `cae07b72`)

Each finding was verified against the code. `P0 · P1 · P2`, ids PV, DF, CX:

- Privacy: 0 · 2 · 2.
- DB-safety: 0 · 1 · 2.
- Codex read: 0 · 4 · 3.

| #   | Verdict  | Resolution                                                                                                                                            |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| PV1 | accepted | The name and id tail under `COMPARE_HEADING`, never `PERSONAL`; absence pinned (R3-3, R3-8, R3-10)                                                    |
| PV2 | accepted | Blocks heading and ledger field: program `public_id`s and answers only (R3-2, R3-3, R3-10, Q2)                                                        |
| PV3 | accepted | The §8 edit is unconditional; Q2's fields go on top (R3-10, 3-ii files)                                                                               |
| PV4 | accepted | `ID-1` item 5 names the `kind` permission plainly                                                                                                     |
| DF1 | accepted | The widening mutation re-aimed at `entry_set_quantities` (817); `ErasureForeignRow` pinned (R3-9)                                                     |
| DF2 | accepted | The core re-resolves after the lock (`erase.ts:284`'s pattern); pinned, 818; reconcile (R3-1, R3-10)                                                  |
| DF3 | accepted | Softened (R3-1, R3-10). Not cited: `assign.ts:34, 61` orders block before profile, but no writer in `writers/program/` touches `prescription_targets` |
| CX1 | accepted | The id tail printed and restated as `EXPECT_ATHLETE_ID_TAIL`; 822 (R3-3)                                                                              |
| CX2 | rejected | Below                                                                                                                                                 |
| CX3 | accepted | Blocks recomputed under the lock, digest restated as `EXPECT_ATHLETE_BLOCKS`; 823; reverses C6 (R3-3)                                                 |
| CX4 | accepted | P6 plants known counts per table and asserts both modes against them (R3-8)                                                                           |
| CX5 | accepted | 201 and 205 return an empty list; the key stays (R3-9)                                                                                                |
| CX6 | accepted | With DF1; 813 stays as the end-state proof                                                                                                            |
| CX7 | accepted | The entry erases a hidden, non-seed athlete; 821 resolves on `isLiveProfile` (R3-8, R3-9)                                                             |

**Rejected for this PR: CX2**, a writable production clone that keeps the database name passes the
database gate. That gate is 2b's, inherited unchanged (R2b-1, approved by the maintainer) and shared
by both entries; changing it here forks it or widens 3-ii into 2b. Follow-up for the shared gate, to
be logged with the board; R3 is unchanged.

### Final reads (2026-12-05, 13760f98)

Each finding was verified against the tree. `P0 · P1 · P2`, ids PF, DS:

- Privacy: 0 · 1 · 4.
- DB-safety: 0 · 1 · 2.

| #   | Verdict  | Resolution                                                                                                                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| PF1 | accepted | The wait stays; the notice says it, §8 holds and times out the waiting entry, the runbook offers keep-now-remove-later (R3-10, 3-ii files)      |
| PF2 | fixed    | The changelog fragment's stale line, fixed in the fragment                                                                                      |
| PF3 | accepted | Banners on D2's replay sentence and D7's "privileged heading"                                                                                   |
| PF4 | accepted | D2, V1 and A4 marked decided (erasure-9, 2026-12-05); R3-11 states Q1's decision                                                                |
| PF5 | accepted | Which value prints under which heading, the preview counts only (R3-3); the entry proof names both headings (3-ii files)                        |
| DS1 | accepted | P6's widening and survivor case first, in its own savepoint; known counts a later case; 813 and 817 stay pinned (R3-8)                          |
| DS2 | accepted | The dry run takes no lock; at apply the list is read after P's locks, before the walk (R3-1); 3b locks the blocks, block before profile (R3-11) |
| DS3 | accepted | 819 turns red on the entry's survivor proof only (R3-9)                                                                                         |

### As built in 3-ii (2026-12-07)

Three deviations from R3-10, from 3-ii's review rounds and erasure-16. R3-10's text above is left as
decided.

- **An adult's own erasure never waits on the household's answer** _(maintainer, 2026-12-07,
  erasure-16 (a))_. Under `ERASE_REQUESTER=adult` the programs list is still put to the household,
  but the erasure goes ahead; a program's "remove" is recorded as step 0 of "Remove one program,
  workout or typed item on request" and run after the erasure (or by 3b once it ships). An owner's
  request, which a child's erasure always is, still waits for 3b on a program's "remove" (Decided 1,
  erasure-9 Q1). The owner cannot cancel an adult's request, and now cannot hold it up either.
- **Only a program's "remove" waits for 3b** _(maintainer, 2026-12-07, erasure-16 (b))_. A copied
  workout's or a typed item's "remove" (report parts 2 and 3) is recorded when the household answers,
  as step 0 of "Remove one program, workout or typed item on request", marked as following the
  erasure, and that section runs from its step 2 once the athlete section's step 5 is done. Part 3
  cannot be re-run after the apply, so that entry is the only list. Each such removal, an adult's
  program "remove" above included, is a hand transaction through that section, which R3-10 rejected for the
  athlete's own 4b; nothing proves it at item grain yet.
- **The requesting household's id comes from the requester's sign-in.** Step 0 takes it from the
  requester's own live `owner` membership (the consent-form signer's, the owner's, for an adult's own
  request too) in a read-only lookup, and step 3 checks it again before any
  apply (security review P1), rather than only reading it from the verified request (R3-10's step 2
  and ledger bullets, Decided 2). A replay from the ledger uses the recorded id.

## Refresh · CX2 (2026-12-07): the gate recognises production's host

_Decided (erasure-13, maintainer, 2026-12-07): the pinned digest. It replaces R2b-1's "no positive
test for production" for the host. Mutations 828–829. Panelled (security, db-safety, privacy, Codex);
the log is at the end of this section and supersedes the first draft where they differ._

**The defect.** The database gate (R2b-1, `erasureTargetIssue`, `erasure-gates.ts`) refuses only
what it can recognise as not production. A writable copy of production on another host (a Neon branch
given compute, a dump restored into another project) keeps the name `mat_plan`, the rows, the
migration journal and the count, so it passed every check, and the run would print `✓ erased` while
production still held the person (Codex CX2 on #924, rejected there for scope; sheet row _The
erasure scripts' database gate passes a writable production clone that keeps the database name_).
The harm is a false erasure record: the ledger and the family are told the data is gone. The only
defence was the operator comparing the printed `target:` with the Neon console (runbook step 3).

**The fix, one PR (`fix/priv-3-cx2-erasure-db-gate`), before 3-ii.**

- **CX2-1. A pinned digest.** `PRODUCTION_DB_HOST_SHA256` in `erasure-gates.ts`: SHA-256 (hex) of
  production's direct host, lower-cased, computed by the maintainer from the Neon console's host
  (erasure-13). `productionHostDigest(host)` is the one function that computes it; the unit test holds
  it equal to the runbook's `printf %s | tr | shasum` line. The host is not secret
  (`runbooks.md` § the read session says so); the digest keeps it out of the repo's text, and does
  not stop a determined guess at a structured endpoint name.
- **CX2-2. Where it applies.** When `apply || productionOnly`: every `--apply`, R0's one-shot (both
  modes: production-only means production; R0 has run, after the fresh start), and
  `erasure-account-recheck` (its `no` decides whether sign-in accounts are deleted). A dry run of
  `erase-household`, and later of the athlete entry, is not refused by it, so the preview dry run
  (#885) still runs. Checked after the preview checks (their messages keep precedence) and before
  `observed`, so it refuses before connecting. Fixed text, never the host.
- **CX2-3. What the pinned path accepts.** Fail closed on everything `pg` could use to reach a server
  other than the host hashed: query parameters other than `sslmode` and `channel_binding` (decoded
  keys, as `pg-connection-string` reads them: `options`, `host`, `port`, `user`, `password`, `db`,
  `uselibpqcompat` …); `PGOPTIONS`, `PGPORT` or `PGPASSWORD` set in the environment (`pg`'s fallbacks,
  `connection-parameters.js`); a port other than 5432; an empty password (so neither `PGPASSWORD` nor
  `.pgpass` is read); a password starting `endpoint=` or `project=` (Neon's routing for clients without
  SNI); an `sslmode` other than `require` or `verify-full`; a repeated parameter; whitespace or a
  malformed `%` escape; `NODE_TLS_REJECT_UNAUTHORIZED` or `NODE_EXTRA_CA_CERTS` set (implementation
  review, below). With TLS, `pg` sends SNI equal to the host
  and `createDbPool` upgrades both modes to `verify-full`; Neon's proxy refuses an `options` endpoint
  that differs from SNI (security lens, citing the proxy's `InconsistentProjectNames`). The hostname is
  percent-decoded and lower-cased; a trailing dot or the `-pooler` host does not match.
- **CX2-4. The rehearsal host.** `db:verify` drives the real entries with a URL it never dials.
  `REHEARSAL_DB_HOST` (`ep-verify.invalid`) is the one other host the pinned path accepts: `.invalid`
  never resolves (RFC 6761 §6.4), and the TLS rule holds for it too, so a hosts-file entry pointing it at
  a copy fails `verify-full` (no public certificate names a `.invalid` host). Every verify URL takes the
  constant. No test-only parameter in the gate: the shipped function is the one tested.
- **CX2-5. The pin line.** Every `erase-household` dry run, and every apply, prints
  `production pin: yes` or `production pin: no, so --apply refuses this target`, never the host
  (`productionPinLine`). It is how the operator, and the maintainer before merge, see the pin match
  production before any `--apply`; the ledger records the apply's line.
- **CX2-6. Proofs.** Unit: a copy refuses on `--apply`, on R0 and on the re-check, and a dry run reads
  it; each CX2-3 refusal; upper-case and percent-encoded spellings pass; the env fallbacks; the pin
  line; the digest against an independent `sha256`. `db:verify`: `PRIV-3 CX2: --apply refuses a copy
of production on another host` (household block) and `PRIV-3 2b-ii: the re-check refuses a copy of
production on another host` (re-check block), plus the dry run's pin line both ways. Mutations
  **828** (the pin check removed: reddens the household row, which runs first) and **829** (the pin on
  `apply` only: reddens the re-check row). **336** is regenerated (its trailing context moved); its
  `.expect` is unchanged.
- **CX2-7. Docs.** `runbooks.md`: step 3 requires `production pin: yes` and says how a pin is updated
  (the maintainer hashes the console's host; an erasure PR, double-checked); 4b's reconciliation
  requires it; the ledger gains "Production pin (step 4)": the apply's line and the checkout's commit;
  the restore-branch warnings are scoped to what the pin refuses (`--apply` and the re-check) and what
  it does not (a dry run, every other correction, `psql`). `data-inventory.md`'s ledger fields gain the
  pin line and the commit, with a dated re-read note. `notice.md` promises nothing about how erasure is
  verified, so it does not change; the two owed notice review-trail rows go with PR 3-ii, which edits
  `notice.md`. `docs/features/erasure.md`'s gate row; a changelog fragment. 3-ii's athlete runbook
  carries the same pin rule when it switches to the script.

**Residual.** A copy restored behind production's own endpoint is production. If production moves to
another endpoint (a restore that creates one, a project move), every `--apply` refuses until a pin PR
merges, and the old endpoint, while it exists, still matches: the restore section says to update the
pin and delete the old endpoint.

**Alternatives** (erasure-13): the operator types the host back (mechanises the same human check);
the host in plain text (publishes the endpoint); record the gap as accepted (the sheet row says fix it);
a salted slow hash (security P2: the maintainer chose SHA-256); `migrate.yml` asserting the pin
(privacy and security P2s: a CI change; the pin line and the maintainer's pre-merge dry run witness it
without one, and a wrong pin fails closed).

### Review-response log (refresh · CX2)

Plan at `af2d94b2`. `P0 · P1 · P2`: security (Fable) 0 · 2 · 5; db-safety (Fable) 0 · 3 · 3; privacy
(Fable) 0 · 2 · 4; Codex 0 · 4 · 3. Findings were verified against the tree before each verdict.

| Lens · #                     | Finding                                                              | Verdict  | Resolution                                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex 3, DB 1, Sec 1         | `db:verify` drives the entries with a host the pin refuses           | accepted | CX2-4: the rehearsal host, with the TLS rule, no test parameter                                                                                                                           |
| Codex 4, DB 1                | Mutations run `db:verify` only; "its unit row" cannot redden         | accepted | CX2-6: two named `db:verify` rows, 828 and 829's `.expect`; 336 regenerated                                                                                                               |
| Sec 2                        | 828/829 prove the inner check, not the binding                       | accepted | No seam: the exported gate is the one tested, and 829 reddens the re-check's `db:verify` row                                                                                              |
| Codex 1, Sec 5, Priv 5       | The port: "refuses" contradicted hashing the hostname                | accepted | CX2-3: port 5432 or none; `?port=` and `PGPORT` refused                                                                                                                                   |
| Codex 2, Sec 3, DB 4, Priv 4 | `pg` also reads `?password=`, `PGOPTIONS`, `PGPASSWORD`, `.pgpass`   | accepted | CX2-3: parameter allow-list, env fallbacks refused, a password required                                                                                                                   |
| Sec 4                        | Without verified TLS only DNS binds the name                         | accepted | CX2-3: `sslmode` `require` or `verify-full`, on the rehearsal host too                                                                                                                    |
| Priv 1, DB 3, Sec 7          | Nothing witnesses that the pin is production's                       | accepted | CX2-5 pin line; the maintainer's pre-merge dry run (PR's "Owed by the maintainer"); `productionHostDigest` held to the runbook's command. `migrate.yml` rejected (Alternatives)           |
| Priv 2, DB 2                 | The ledger cannot show a `✓` passed the pin; the dry run is silent   | accepted | CX2-5, CX2-7: the line on dry runs and applies; ledger row with the commit; 4b requires `yes`                                                                                             |
| Codex 5                      | `apply ‖ productionOnly` changes R0's dry run                        | accepted | CX2-2 says so: R0 is production-only in both modes and has run                                                                                                                            |
| Codex 6                      | Upper-case contradiction in the test list                            | accepted | CX2-3, CX2-6: upper-case and encoded pass; trailing dot and pooler do not                                                                                                                 |
| Codex 7, DB 6                | Runbook warnings overstate or miss the shared restore-branch section | accepted | CX2-7: each sentence scoped to `--apply` and the re-check                                                                                                                                 |
| DB 3                         | An endpoint move leaves the old endpoint matching                    | accepted | Residual, and the restore section's line                                                                                                                                                  |
| DB 5                         | No mutant for the `productionOnly`-only arm                          | rejected | 829 is that arm: it gates the pin on `apply`, and the re-check (production-only, never applies) goes red                                                                                  |
| DB (also)                    | OPS-3's replay can no longer `--apply` against a copy                | accepted | Intended: OPS-3 (not built) replays erasures on production after a restore; a restore that leaves production on a new endpoint needs the pin PR first (Residual), which its plan inherits |
| Sec 6, Priv 3                | "Does not publish" overstates an unsalted digest                     | accepted | CX2-1 reworded; salted hash in Alternatives                                                                                                                                               |
| Priv 6                       | The notice review-trail rows slip again                              | accepted | CX2-7 names PR 3-ii                                                                                                                                                                       |

### Implementation review (2026-12-07, #939 at `2bc84085`)

Fable correctness 0 · 3 · 2; Fable security 0 · 1 · 4; Codex 0 · 2 · 4. Fixed in `4a8c9d9c` unless marked.

| Lens · #               | Finding                                                                                    | Verdict             | Resolution                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Corr 1, Sec 1, Codex 1 | The gate read the first `sslmode`, `pg` the last: `sslmode=require&sslmode=disable` passed | fixed               | Any repeated parameter refuses                                                                                                                                                          |
| Sec 2                  | Whitespace or a malformed `%` makes `pg` re-encode and dial another host                   | fixed               | Refused before parsing                                                                                                                                                                  |
| Sec 3, Codex 2         | `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS` decide what `verify-full` verifies   | fixed               | Refused with the `PG*` fallbacks                                                                                                                                                        |
| Corr 2                 | The apply's and NOT FOUND's pin lines were not asserted                                    | fixed               | Both asserted in `db:verify`                                                                                                                                                            |
| Corr 3                 | An unescaped pipe split the guide's table row                                              | fixed               | "yes or no"                                                                                                                                                                             |
| Corr 4                 | `no` hid its reason (a set `PGPASSWORD` read as a wrong host)                              | fixed               | The line names its fixed-text reason; runbook step 3 says so                                                                                                                            |
| Corr 5, Sec 5          | The ambient shell's `PG*` could redden proofs; an unreachable `env` parameter              | fixed               | Cleared in `db:verify`'s env helpers and the unit suite; the parameter is gone                                                                                                          |
| Sec 4                  | The docblock still said "does not publish"                                                 | fixed               | CX2-1's sentence                                                                                                                                                                        |
| Codex 3                | The pin line can say `yes` for a preview-named URL on the pinned host                      | no change           | The line is the host check (step 3 says so); the preview is another project's host, and `--apply` refuses it first                                                                      |
| Codex 4                | No in-repo test reaches the production digest's accept arm                                 | rejected, sheet row | It needs the host. The maintainer's production dry run (`production pin: yes`) is that proof; Tech-Debt (Beta 1): _The erasure gate's production-digest accept arm has no in-repo test_ |
| Codex 5                | `target:` prints the host                                                                  | no change           | Predates this PR and is how step 3 compares hosts; the runbook keeps transcripts out of tracked files                                                                                   |
| Codex 6                | The restore-branch warning missed that the one-shot refuses on dry run too                 | fixed               | Scoped to `erase-household`'s dry run                                                                                                                                                   |

**Re-check of the fix diff** (`2bc84085..c3c14363`, Fable security, 0 · 1 · 2), fixed in `d5c92f8c`:
the rows for a repeated parameter, whitespace and a malformed escape had not been written (P1: the
edit's anchor had been reformatted, so the replace matched nothing), now added with a legal-escapes
row; an escaped parameter key or value is refused, as `withVerifiedTls` matches raw text (P2);
`NODE_OPTIONS`, `NODE_USE_SYSTEM_CA`, `SSL_CERT_FILE` and `SSL_CERT_DIR` are refused, as they choose
the certificate authorities `verify-full` trusts (P2).

**The pin itself.** The first digest was not production's host: the maintainer's dry run printed
`production pin: no`, and the gate refused as designed. The digest in `4a8c9d9c` is of the endpoint
that run printed, which the maintainer confirmed as production's direct host; the dry run is re-run
for `yes` before the double-check.

## Refresh · PR 3b (2026-12-08): remove the programs an erased athlete leaves behind

> Drafted against #942's head (3-ii, merged as `74a1561e`, the base of this branch). Panel run
> 2026-12-08 (Fable db-safety, correctness, privacy, security, plus Codex); this section is the
> reconciled text, and the log is at its end. _Decided (erasure-17, maintainer, 2026-12-08): 3b is
> the program removal only; the workout, item and Q12 rename go to a later 3c; 3b runs as its own
> entry after the athlete erasure, so R3-11's lock note is superseded. Mutations 830–849 (erasure-17,
> erasure-18; block 800–849)._

**Why a refresh.** § PR 3b (2026-11-18) and D7's last paragraph predate the code they now sit beside,
and three of their claims no longer hold:

- `blocksOnlyThisAthleteWasOn` already lives in `preflight.ts` (3-i, R3-2) and mutation 204 was
  regenerated there; only `othersOnTheseBlocks` (`verify/schema.ts:2283-2310`) is left to move.
- R3-11 says 3b "locks the listed blocks, block before profile", which only means something if the
  removal runs inside the athlete erasure; D7 (and round 2's 2S3) says it runs after the erasure
  commits. erasure-16 (a) settles it: an adult's own erasure goes ahead and a program's remove runs
  **afterwards**, so 3b must work after the commit, and one path serves both (R3b-1).
- "About 150 lines" covered the program removal **and** the one-workout removal, the typed-item
  removal and Q12's rename. erasure-16 (b) says only a program's remove waits; the other three do not
  (R3b-0).

**Unchanged:** D7's policy, the runbook's "Remove one program, workout or typed item on request"
preconditions (Q7–Q11 and the 2026-11-18 principle), and migration (c)'s wait on 3b.

### R3b-0. Scope, and two PRs

3b scripts **removing a program that no one's data refers to**: the case an owner's "remove" waits on
after its only athlete is erased (erasure-9 Q1), an adult's own erasure followed by a remove
(erasure-16 (a)), and an ordinary request for a program never assigned, under the removal section's
own preconditions (Q7–Q10). The one-workout removal, the typed-item removal and Q12's rename stay the
runbook's hand transactions, scripted by a later **PR 3c**, which is not on migration (c)'s path.
Q12's "PR 3b scripts it with the removal" moves to 3c with them. A program **other athletes are on, or
logged against,** is not 3b's: 3b refuses it (R3b-3), and the runbook's program case (told who,
accepted, their logs' links cleared) stays by hand.

**Two PRs, in order, both before migration (c)**, as R3-0 split PR 3 (the panel's size finding: the
reconciled plan is about 2k lines):

- **3b-i, the core** (`db/priv-3-3b-i-program-grain`): `PROGRAM_GRAPH`, the program grain,
  `programRefsRows`, the lock, the `removable` list on the athlete report, R3b-8's catalog proof, the
  core proofs and mutations 830–838, 841–846 and 849, and in `erasure-gates.ts` what the wider grain
  union needs to compile: `ERASURE_WORDING`'s `programs` entry, `grainIssue`'s programs arm and
  `erasureRefusal`'s branch, with their unit tests. No entry, no runbook: nothing new is runnable,
  though `erase-athlete`'s `measure` gains one read (the `removable` list) from 3b-i on.
- **3b-ii, the entry** (`db/priv-3-3b-ii-remove-programs`): `remove-programs`, the digest, the shared
  ids-printable predicate (closing Tech-Debt (Beta 1) row 62 for `erase-household` too), the target
  variable refusals, `removable` on `erase-athlete`'s output, the runbook, notice and inventory, and
  mutations 839, 840, 847 and 848. Migration (c)'s wait ends when 3b-ii merges.

### R3b-1. Its own entry, after the athlete erasure commits

`remove-programs`, a standing registry entry beside `erase-athlete`, run once the athlete erasure's
`✓ erased` line is in the ledger. _Rejected:_ a remove list inside `erase-athlete`'s transaction
(R3-11's lock note): it serves only the owner's case, since erasure-16 (a) runs an adult's remove
after the commit, so it would be a second path; and it adds a mode to the one entry that erases a
person. R3-11's "block before profile" and `erase.ts`'s module-doc line "PR 3b locks the programs
itself" are superseded by R3b-4, which takes no profile lock at all.

**The costs, stated.**

- Between the erasure's commit and the removal's, the program exists with no assignment. An app
  write in that gap (an adult puts someone on it, or logs against it) makes the removal refuse
  (R3b-3), and the household is asked again (R3b-6). The runbook runs both in one sitting.
- After the erasure the database cannot say which programs were "only that athlete's", or which the
  household answered "keep": every unreferenced template program of the household passes R3b-3. The
  dry run's digest (R3b-5) binds `--apply` to the reviewed list, and the runbook reads each printed
  id back against the ledger's "remove" answers before the total is typed. **A keep/remove swap made
  before the dry run is not detectable by the script**; the read-back is the only check on it.

### R3b-2. The core: a third grain

`eraseHousehold(exec, scope, { apply, grain })` gains
`{ kind: 'programs'; blockPublicIds: readonly string[] }`. The lock, count, delete and owner check
stay one code path. _Rejected:_ a sibling `removePrograms`, for R3-1's reason (its copied loops would
be proved by nothing).

- **An exhaustive switch, not a null.** Today every branch reads `athlete === null ⇒ household`
  (`erase.ts:338, 344, 349, 370, 389-393, 475, 496-497, 513, 519, 543`); only `athleteOf` and
  `ERASURE_WORDING`'s `satisfies` are compile-forced. The resolved target becomes a tagged union
  (`household` | `athlete` with P's id | `programs` with the block ids), and every site switches on
  its `kind` with an `assertNever` default, so a grain a site forgets does not compile.
  `grainIssue` (`erasure-gates.ts:823`) gains the programs arm: any counted table outside
  `PROGRAM_GRAPH` refuses, in both modes. This rewrites the lines most erasure patches sit on (see
  the files table).
- **`PROGRAM_GRAPH`** in `graph.ts`, beside `ATHLETE_GRAPH`: `prescription_quantities`,
  `prescriptions`, `block_day_workouts`, `workouts`, `program_blocks`, in graph order, each scoped to
  a list of block ids. The program's athlete-grain rows (`prescription_targets`,
  `program_assignment_weekdays`, `program_assignments`) are **not walked**: after the erasure any row
  there is another athlete's, so it is a refusal (R3b-3), never a delete.
- **`rowsFor`** at program grain: the household's rows AND the table's `PROGRAM_GRAPH` scope for the
  resolved block ids. The household conjunct keeps a broken scope inside H: defence in depth, since the resolve through
  `templateBlockIn` and the composite keys (`prescriptions_workout_block_fkey`,
  `block_day_workouts_workout_block_fkey`) leave no row it could exclude, so it has no mutation (841
  is the boundary's).
- **Resolve.** Every listed `public_id` resolves through `templateBlockIn(scope)`
  (`ownership.ts:605`): H's, `kind = template`. **All or nothing:** fewer rows than ids refuses with
  a sixth typed error, `ErasureProgramNotInHousehold`, carrying the positions that did not resolve
  ("2 of 3"), never an id, in both modes. A `legacy` block, another household's or a mistyped id all
  land there (`program_blocks.household_id` is `NOT NULL`: there is no catalog program). An empty list
  refuses in the core too, and so does a duplicated id: checked before the resolve, case folded (`public_id` is a `uuid`),
  as the same `ErasureProgramNotInHousehold` with a second field, `duplicates` (positions). The core resolves again after the lock, as the athlete grain does (DF2).
  `erasureRefusal` (`erasure-gates.ts:874-907`) gains its branch.
- **Owner check.** Each `RETURNING` returns the row's block (`block_id`; `program_blocks.id`;
  `prescription_quantities` through its prescription, which still exists because the walk deletes
  child before parent); a `null` or an unlisted block is `ErasureForeignRow(table, 'program')`.
  `program_blocks` must return exactly the list's length.
- **Report.** `ProgramErasureReport`: `grain: 'programs'`, the counts, the checks as
  `preflights: Record<ProgramPreflightCheck, number>` (the field `preflightNotes` reads over every
  report, `erasure-gates.ts:495-496`, so 3b-i compiles without touching it) (R3b-3),
  `members: []`, and `copiesKept`: the `public_id`s of H's workouts outside the list that were copied
  from a listed program's workout, **read in `measure`, before the walk** clears the link it counts
  (the trap `erase.ts:224-227` documents for `blocks`).
- **The athlete report gains `removable`**: the `public_id`s among `blocks` that
  `programRefsRows(…, except = P)` finds nothing on, computed in `measure` beside `blocks`. `blocks`
  and its digest are untouched, so 204, 823 and 827 keep their shape.

### R3b-3. The checks

`othersOnTheseBlocks` moves from `verify/schema.ts` into `preflight.ts` as
`programRefsRows(exec, blocks: IdIn, except: IdIn | null)`, ids by check, one join per shape (so a
mutation on a shape reaches the core and P6 alike); 206 is regenerated against it. P6 calls it with
`except` = P **after** the erasure (`verify/erasure.ts:1548`, `:1589`, `:1612`), so its `except` is
vacuous there; the `removable` proofs (R3b-7) are what exercise it over P's live rows. The core calls
it with `except = null`. **No arm filters `deleted_at`** (`preflight.ts:35`).

| Check         | Rows that refuse                                                      | FK on delete | Why it refuses                                     |
| ------------- | --------------------------------------------------------------------- | ------------ | -------------------------------------------------- |
| `assignments` | any `program_assignments` row on a listed block, hidden ones included | NO ACTION    | someone is (or was) on it                          |
| `targets`     | any `prescription_targets` row on a listed block's prescription       | NO ACTION    | someone's own target on it                         |
| `sessions`    | any session whose workout is a listed block's                         | SET NULL     | would clear another athlete's log's link, silently |
| `entries`     | any entry whose prescription is a listed block's                      | SET NULL     | as above                                           |
| `copies`      | a copy of a listed block's workout in **another household's** program | SET NULL     | another family's row would change                  |

The two `NO ACTION` rows would abort anyway; the check names the cause instead of a raw `23503`. The
three `SET NULL` rows are the only guard there is. The `copies` arm calls the existing
`workoutCopiesAcross(blocks)` (`preflight.ts:105-110`). `PROGRAM_PREFLIGHT_CHECKS` is a named list on
`ATHLETE_PREFLIGHT_CHECKS`' pattern; the refusal loop iterates the grain's list, so a missing check
refuses instead of passing. `ErasurePreflightRefused`'s `check` widens to the union.

**A copy inside H is kept**, its link cleared by the `SET NULL` key and its
`copied_from_program_name` left: the runbook's "keep it as is", which changes no athlete's data. The
dry run lists the kept copies (R3b-5), so the household can choose keep, clear the name, or remove
for each, before the apply. _Rejected:_ refusing on any copy, which would send the common case (a
workout copied into the next block) back to a hand transaction.

**The dry run of `erase-athlete` says which programs 3b can remove** (3b-ii): its blocks heading
marks each program `removable: yes|no` from the report's `removable` list, and for a `no`, the check
that made it so with its count, for the operator only. Counts-only targets print `removable: n of m`.
A `no` caused by another household's row (`copies`) goes to the maintainer and is never told to the
requester; `removable` is never written to the ledger.

### R3b-4. The lock

At program grain, one `FOR UPDATE` statement per table over `PROGRAM_LOCK_ORDER`: the listed
`program_blocks` rows first, then their `workouts`, then their `prescriptions`, each in id order;
then the re-resolve; then the checks, the counts, the walk. **No profile, no household row.**

- **Cycle-free against every writer today** (db-safety, checked writer by writer): `saveWorkout`,
  `saveWeek`, `putOn`/`takeOff`, `renameProgram` and the household grain all take the block before
  its workouts before its prescriptions; `logRow` takes a workout before a prescription; `copyWorkout`
  holds only its target block and `KEY SHARE` on the source workout; `reorderPrograms` locks only the
  profile and shares no lock with it. R3b-8 derives the lock list from the catalog so a new child
  table cannot skip it.
- The workouts and prescriptions locks stop a session, an entry or a copy being inserted against them:
  the insert's FK check takes `KEY SHARE`, which `FOR UPDATE` blocks. A write that waited fails
  `23503` if the removal commits, and goes ahead if it refuses and rolls back. The reachable one is
  `copyWorkout` from a listed program's workout (`logRow` needs an assignment, which refuses the
  removal first): it throws a raw `23503` on `workouts_copied_from_workout_id_workouts_id_fk`, a
  thrown refusal filed as a Tech-Debt (Beta 1) row, not fixed here.
- **The one write outside the listed blocks:** deleting a listed workout `SET NULL`s each kept copy in
  H, a row lock taken last on a workout of an unlisted block. It can wait behind `saveWorkout` on that
  program (a `55P03` once the work is done), and two removals of programs copied from each other can
  deadlock (`40P01`). Both roll back whole. The runbook runs **one removal per household, every id in
  one list**, and says "re-run from the dry run" for either code.
- `setLocalTimeouts(tx, '60s')`, as the other grains. `verifyLocks` pins the order and the mode from
  source (PGlite cannot show a wait).

### R3b-5. The entry, `remove-programs` (3b-ii)

```
read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs ERASE_REMOVE_PROGRAMS; read -rs DB
… pnpm --filter @mat-plan/db db:correct remove-programs
… EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_PROGRAMS=<digest> … --apply
```

- **Input.** `ERASE_HOUSEHOLD_PUBLIC_ID` (the requester's household, as `erase-athlete`'s step 0
  takes it) and `ERASE_REMOVE_PROGRAMS`: the "remove" answers, program `public_id`s,
  whitespace-separated as `parseAccountList` (`accounts.ts:32`) reads its list. Parsed before
  connecting: each a UUID, at least one, lower-cased, then no duplicate; a refusal names positions,
  never a value.
- **One target per sitting (R2b-4), both ways.** `ERASE_REMOVE_PROGRAMS` joins `ERASURE_TARGET_ENV`;
  `remove-programs` refuses while `ERASE_ATHLETE_PUBLIC_ID` is set, and `erase-household` and
  `erase-athlete` refuse while `ERASE_REMOVE_PROGRAMS` is set. Every `unset` line in the runbook gains
  it, and step 5 unsets the athlete id and tail before the removal block.
- **No `ERASE_REQUESTER`.** A program is the household's; the owner answers for it, in both cases.
  Who answers for a program written for one adult stays a runbook rule, which `ID-1` can change
  without touching the script.
- **No seed gate**, as R3-6 for an app-added athlete: `SEED_PUBLIC_IDS` holds no program id, the
  `kind = template` resolve keeps the seed's `legacy` block out, and a template program added in the
  app to a seed household is removable.
- **The shared skeleton** (`runHouseholdErasure`): the dry run may read the preview, `--apply` needs
  production's pin (CX2); migration note; catalog compare; `EXPECT_ERASED_ROWS`. No account block.
- **The restatement.** The dry run prints `EXPECT_REMOVE_PROGRAMS`: one digest over the resolved
  program ids and the kept copies' ids (`blocksDigest`'s construction, `erasure-gates.ts:743`).
  `--apply` requires it, checked against the ids resolved and the copies read **under the lock**, as
  `athleteBlocksIssue` does (`erasure-gates.ts:850`, a `reportIssue` after the walk): **before the
  commit**, so a mismatch rolls back. The two id lists are digested with a separator between them. Two programs with the
  same total (the next block, built by copying this one) do not share a digest, and a copy made
  since the dry run refuses the apply. _This reverses the draft's rejection_: the ids are re-read at a
  silent prompt after a lost shell (`runbooks.md:2509-2512`), so the digest does not restate the input
  against itself.
- **Output.** Both modes: the per-table counts, `copiesKept` as a count, the checks. **Ids print only
  where `idsPrintable(url)` holds** — `!isPreviewTarget(url) && productionPinned(url)` — one shared
  predicate that `erase-athlete`'s blocks lines and `erase-household`'s `PERSONAL` block also adopt
  (Tech-Debt (Beta 1) row 62 closes here). There, on the dry run only, under its own
  `REMOVAL_HEADING` ("PROGRAMS TO REMOVE — read each back against the ledger's remove answers"): the
  program ids, then the kept copies' workout ids. `BLOCKS_HEADING` stays `erase-athlete`'s: this entry
  cannot know a program was only one athlete's. NOT FOUND names the positions that did not resolve.

### R3b-6. The runbook, the notice and the inventory (3b-ii)

**Runbook, "Erase one athlete":**

- The owner's "remove" no longer waits: the `waiting` outcome and its text go (`runbooks.md:2361-2372`,
  `:2474`, `:2483`, `:2772`, `:2782`). **Step 5 gains the removal**, after verification and before its
  final `unset`, under the same merge freeze, so the consent-withdrawal path (which runs this section
  "up to and including its verification step", `:3327-3329`) includes it and its read-back gains a
  pending row for it. The removal: unset the athlete variables; dry run; read each printed id back
  against the ledger's "remove" answers; ask keep / clear the name / remove for each kept copy listed;
  apply with the total and the digest; record. An adult's own erasure does the same, afterwards.
- A `removable: no` program, or a removal that refuses, goes back to the owner: keep it, or the hand
  program case below (told who, accepted). A cross-household cause goes to the maintainer only.
- One removal per household, every id in one list; `40P01` or `55P03`: re-run from the dry run.
- Offer the program's full copy before the removal, as the hand case does (inventory §6).
- If any entry is `waiting` when 3b-ii ships: tell that household and run its removal.

**The removal's ledger entry** records the household `public_id`, the program ids, the kept copies'
ids with their answers, the outcome, the target host. Outcomes: `committed`; `unknown` (then the
read-back, as 4b); `refused: asked again` (an app write in the gap); `withdrawn`.

- **Retention when it follows an athlete erasure:** no second branch is cut; the athlete's branch,
  cut before its step 4, predates both applies and stands in. The entry is kept **until the athlete
  erasure's restore window has passed** (7 days), and a replay after a restore runs `remove-programs`
  from it. _Not_ the 3-day hand-removal hold (Q8), which would let a restore bring the program back
  with nothing to remove it again.
- **When the removal applies more than 4 days after the athlete's apply** (an adult's, run
  afterwards), the athlete's branch no longer covers it for 3 days: the removal cuts its own branch,
  and both it and the entry are held until 3 days after the removal (Q8).
- **`refused: asked again`** is kept until the household answers, then follows the program case's
  rules (keep: deleted; remove, accepted: run by hand). _Decided (erasure-19, maintainer, 2026-12-08):_ the household is asked again once; with no
  answer after 30 days it counts as keep, and the entry is deleted. The notice and the inventory
  both state it (3b-ii).
- `unknown` follows the athlete entry's (its read-back, as 4b); `withdrawn` is deleted then, as a
  `cancelled` athlete entry is.
- An ordinary request for a never-assigned program keeps the hand case's rules (its own restore
  branch, Q8's 3 days).
- The workout and item cases' pointers move to 3c: `runbooks.md:2569`, `:2794`, `:3101`.

**`notice.md`:** the wait sentences (`:325-331`, "Removing a program alongside an athlete is not built
yet … the athlete is not erased until it can be") and `:335-337` ("While an erasure waits…") go; one
sentence is added: if another athlete starts on the program or logs against it after the erasure, it
is not removed and the household is asked again. A "What changed on …" entry and `Last updated`.
`apps/web/lib/privacy/notice-content.ts` is regenerated (the drift test checks it).

**`data-inventory.md`:** §8's waiting entry (`:1180-1185`, `:1187`, `:1270-1275`, `:1285`) and the
header's re-read note (line 30) lose the wait; the item-grain entry's new fields (household
`public_id`, outcome, target host, the kept copies' answers) are listed (`:1276-1282`, and the
runbook's table at `:3185-3191`), with the retention above.

`docs/features/erasure.md`: the third grain, `PROGRAM_GRAPH`, the lock list, the invariants (3b-i);
the entry (3b-ii). `docs/architecture.md`: the core's flowchart node (3b-i).

### R3b-7. Proofs (`verify/erasure.ts`, P6b) and mutations

**Every refusal proof asserts the typed error's class and its `check`, and the count, in both modes
where the dry run reaches it** (P4's "naming itself"): "it threw and no id changed" is what the
`NO ACTION` keys, the length check and a seeded block's own rows would also produce.

**P6b, behavioural (3b-i).** Household A: P alone on `onlyP` and `onlyP2` (workouts, prescriptions
and their quantities, `block_day_workouts`, P's sessions and entries; a copy inside `onlyP` and one
from `onlyP` into `onlyP2`), a copy of an `onlyP` workout in A's `sharedBlock`, a sibling S on
`sharedBlock`, a `prescription_quantities` row in `sharedBlock`; household B mirrors it. Before the
erasure, the athlete dry run's `removable` holds `onlyP` and `onlyP2` (P's own session, entry and
target on them do not count), and drops `onlyP` once S's borrowed session is planted on it. Erase P
(athlete grain), then remove `[onlyP, onlyP2]`:

- their rows are zero in every `PROGRAM_GRAPH` table ("removed, not hidden");
- every **unlisted** row of A and every row of B keep the same **row texts** (a nulled pointer shows);
- the copy in `sharedBlock` survives, `copied_from_workout_id` NULL, its program name unchanged, and
  `copiesKept` is its id on the dry run and the report (empty with no copy);
- a second run is NOT FOUND, and changes nothing.

**Refusals roll back** (each planted alone, every row text unchanged, the named `check`): S's hidden
assignment on `onlyP` (`assignments`); S's target (`targets`); S's hidden session on its workout
(`sessions`); S's hidden entry on its prescription, in a session not on a listed workout (`entries`);
B's session and B's entry on A's program (named, FK value unchanged); a hidden copy of its workout in
B (`copies`). `ErasureProgramNotInHousehold`, both modes: a bare `legacy` block with no rows; B's
block; a list with one unresolved id (positions); an empty list; a duplicated id, in mixed case
(`duplicates`, positions).

**Entry proofs (3b-ii)** through `withEnv`: each variable missing or malformed, a duplicate (case
folded), the athlete variable beside it and the list variable beside the other two entries; the
preview **and a copy on another host** print counts only; **first, a successful `--apply` through the
registry** removes exactly the listed programs, every other row of A (sibling, household,
memberships, movements) and of B unchanged (840's first red, so it runs before the refusals below);
then `--apply` without the pin, the total or the digest, or with a copy made since the dry run. `erase-household` against `COPY_URL` prints no `PERSONAL` block.

**Locks (3b-i).** `verifyLocks`: program grain locks `program_blocks`, then workouts, then
prescriptions, and no profile; and `PROGRAM_LOCK_ORDER` equals the parent tables R3b-8 derives. That
assertion lives in `verifyLocks`, not in `verifyCatalog`, which runs first (`verify/erasure.ts:153`,
`:155`) and would otherwise take 837's first red.

**Mutations** (830–849, erasure-17 and erasure-18; `.expect` is the first failure):

| #   | Mutation                                                                 | First red                                                             | PR    |
| --- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- | ----- |
| 206 | regenerated: `programRefsRows` drops its session arm                     | P6's control                                                          | 3b-i  |
| 830 | `PROGRAM_GRAPH`'s scope drops the block-list conjunct                    | owner check: `ErasureForeignRow` (DF1)                                | 3b-i  |
| 831 | the core skips the `assignments` check                                   | P6b: `check` is not `assignments`                                     | 3b-i  |
| 832 | the core skips the `targets` check                                       | P6b: `check` is not `targets`                                         | 3b-i  |
| 833 | `programRefsRows`' entry arm drops                                       | P6b: `entries` refusal                                                | 3b-i  |
| 834 | `copies` checks H instead of other households                            | P6b: the kept copy refuses                                            | 3b-i  |
| 835 | the resolve drops `kind = template`                                      | P6b: the bare legacy block                                            | 3b-i  |
| 836 | the resolve accepts a partial list                                       | P6b: the dry run's NOT FOUND                                          | 3b-i  |
| 837 | the lock list drops prescriptions                                        | `verifyLocks`                                                         | 3b-i  |
| 838 | `prescription_quantities`' scope dropped **and** its owner check skipped | P6b: `sharedBlock`'s quantity row                                     | 3b-i  |
| 839 | `remove-programs` ignores `ERASE_ATHLETE_PUBLIC_ID` beside the list      | entry proof                                                           | 3b-ii |
| 840 | `remove-programs` passes `HOUSEHOLD_GRAIN`                               | the registry `--apply` survivor proof (`grainIssue`'s arm: unit test) | 3b-ii |
| 841 | the core's resolve drops the household (814's analog)                    | P6b: B's block                                                        | 3b-i  |
| 842 | the core's empty-list refusal dropped                                    | P6b: the empty list's refusal                                         | 3b-i  |
| 843 | the program-grain lock skips `rowsFor` (816's)                           | `verifyLocks`                                                         | 3b-i  |
| 844 | `programRefsRows` drops its copies arm                                   | P6b: B's copy                                                         | 3b-i  |
| 845 | the core skips the `sessions` check                                      | P6b: `sessions` refusal                                               | 3b-i  |
| 846 | `removable` ignores `except`                                             | P6b: `removable` before the erasure                                   | 3b-i  |
| 847 | the entry ignores `EXPECT_REMOVE_PROGRAMS`                               | entry proof: the copy made since                                      | 3b-ii |
| 848 | `idsPrintable` drops the pin arm                                         | `erase-household` against `COPY_URL` (runs first)                     | 3b-ii |
| 849 | the `sessions` arm filters `deleted_at`                                  | P6b: S's hidden session                                               | 3b-i  |

### R3b-8. The catalog proof, and what migration (c) owes

A proof over **direct** `pg_constraint` rows, as P2 does (`verify/erasure.ts:219-269`), exact-set:
every FK whose parent is a `PROGRAM_GRAPH` table is either from a `PROGRAM_GRAPH` table earlier in the
walk (child before parent, P2's "at a lower index"), or its `conname` is in `PROGRAM_EDGES`, an exhaustive map to a `PROGRAM_PREFLIGHT_CHECKS`
member (today's five: `program_assignments_block_id…` → `assignments`,
`prescription_targets_prescription_id…` → `targets`, `sessions_workout_id…` → `sessions`,
`entries_prescription_id…` → `entries`, `workouts_copied_from_workout_id…` → `copies`). `verifyLocks`
derives `PROGRAM_LOCK_ORDER` as the parent tables the walk and the map reach (the
`PARENT_TABLES` assertion, `verify/erasure.ts:766-778`), so a new child of `prescription_quantities`
or `block_day_workouts` cannot be added without its parent joining the lock list.

Migration (c)'s `workout_moves.workout_id` is a new inbound edge, so the proof turns red when (c)
lands, whatever its `ATHLETE_GRAPH` scope, until (c) maps it to a check (a move of another athlete's
on a listed workout must refuse, `NO ACTION` or not). Sent through the board to chunk 1's owner when
3b-i merges.

### PR 3b's files

| Path                                                                                                                     | PR    | Change     | What                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | ----- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/db/src/erasure/graph.ts`                                                                                       | 3b-i  | EDIT       | `PROGRAM_GRAPH`, `PROGRAM_EDGES`                                                                                                                                               |
| `packages/db/src/erasure/preflight.ts`                                                                                   | 3b-i  | EDIT       | `programRefsRows` (moved), `PROGRAM_PREFLIGHT_CHECKS`                                                                                                                          |
| `packages/db/src/erasure/erase.ts`                                                                                       | 3b-i  | EDIT       | the tagged target and its switches, the program grain, `PROGRAM_LOCK_ORDER`, the new error, the report, `removable`; module doc                                                |
| `packages/db/scripts/verify/schema.ts`, `verify/erasure.ts`                                                              | 3b-i  | EDIT       | `othersOnTheseBlocks` removed; P6b, R3b-8, `verifyLocks`' pins rewritten for the tagged target                                                                                 |
| `packages/db/scripts/mutations/`                                                                                         | 3b-i  | NEW; REGEN | 830–838, 841–846, 849; regenerate 206 and every patch on the rewritten lines (279, 285, 287, 288, 813, 814, 816, 817, 818, 824, 825, 826) and any other that no longer applies |
| `docs/features/erasure.md`, `docs/architecture.md`                                                                       | 3b-i  | EDIT       | the grain                                                                                                                                                                      |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts`                                                          | 3b-i  | EDIT       | `ERASURE_WORDING`'s `programs` entry, `grainIssue`'s programs arm, `erasureRefusal`'s branch (the grain union compiles)                                                        |
| `packages/db/scripts/corrections/registry.ts`, `erasure-gates.ts` + `.test.ts`                                           | 3b-ii | EDIT       | `remove-programs`; `idsPrintable`; the digest; the target refusals; `removable` lines                                                                                          |
| `packages/db/scripts/corrections/README.md`, `scripts/verify/erasure.ts`                                                 | 3b-ii | EDIT       | the entry's row; the entry proofs                                                                                                                                              |
| `packages/db/scripts/mutations/`                                                                                         | 3b-ii | NEW; REGEN | 839, 840, 847, 848; regenerate any of 819–823, 828, 829 that no longer applies                                                                                                 |
| `docs/runbooks.md`, `docs/privacy/notice.md`, `apps/web/lib/privacy/notice-content.ts`, `docs/privacy/data-inventory.md` | 3b-ii | EDIT       | R3b-6                                                                                                                                                                          |
| this plan                                                                                                                | both  | EDIT       | as-built notes; Q12's pointer to 3c                                                                                                                                            |

**`ID-1`'s six keep-open items:** none touched. An operator script; no principal, no session, no
membership read; the scope is minted by `householdScopeByPublicId`; no `kind` or age logic (the
program grain reads no profile); the checks key on rows, not on `(household_id, profile)`, so a moved
athlete's logs refuse rather than being unlinked.

_Roadmap alignment (2026-12-08): advances `PRIV-3` PR 3b, which Beta 1 chunk 1's migration (c) waits
on; ends the owner's "remove" wait (erasure-9 Q1, erasure-16); checked against the private roadmap;
nothing to add here._

### As built · 3b-i (2026-12-09)

Built as R3b-0 to R3b-8 say, with these decisions the plan left open or that the code settled:

- **The error's fields.** `ErasureProgramNotInHousehold(listed, unresolved, duplicates)`, positions
  1-based. A malformed id never reaches the resolve query: it is one that does not resolve.
- **`removable`** is `removableAfter(exec, scope, blocks, athlete)` in `preflight.ts`: each id
  resolved through `templateBlockIn(scope)` (one that does not resolve is left out), then one
  `programRefsRows` per program with the athlete as `except`. Read on the dry run only; `null` under
  `apply`.
- **The household check before the resolve** now covers both narrower grains (`grain.kind !==
'household'`), so a removal in a household that is gone refuses as the household.
- **`ERASURE_WORDING.programs`** is "an athlete or another household".
- **P6b's order:** `removable` first, then the resolve cases, then the removal, then the seven
  planted refusals, so each mutation's named proof is its first red. Two firsts differ from the
  table: `834` reddens `removable` (the household's own copies stop a program being removable)
  before the kept copy refuses, and `830` widens `prescription_quantities`, the one program table
  whose extra rows have no children, so the delete reaches the owner check instead of a `23503`.
- **Household B's copy** in P6b is planted with an insert: the copy writer refuses a source in
  another household, so no writer makes the row the `copies` check exists for.
- R3b-8's catalog proof lives in `verifyCatalog` beside P2; the derived lock order in `verifyLocks`.

**Implementation review, round 1 (2026-12-09, #957).** Fable correctness 0 · 2 · 4, db-safety
0 · 0 · 3, privacy 0 · 0 · 4, security 0 · 1 · 2, Codex 0 · 1 · 3. No P0. The four P1s were three proof
gaps, each code that was right with nothing to turn red without it:

| Finding                                                                        | Verdict           | Change                                                                                                                                       |
| ------------------------------------------------------------------------------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| S1 = C1 (P1): `copiesKept`'s household conjunct unproven                       | accepted          | every planted refusal asserts `copiesKept` is the household's kept copy only; mutation `860`                                                 |
| C2 = D1 (P1): no listed program holds a hidden row                             | accepted          | `onlyP2` is hidden with every row in it; section 3 asserts both resolve; mutation `861`                                                      |
| C3: the malformed-id filter and the trim unproven                              | accepted          | a malformed id and a padded, upper-case repeat in the resolve cases; mutation `862`                                                          |
| C4: the household-gone refusal proved at athlete grain only                    | accepted          | the gone-household loop runs at program grain too; mutation `863`                                                                            |
| C5 = D2 = X1 (P1): a key in `PROGRAM_EDGES` is tied to its check by label only | accepted          | P6b's plants are keyed by foreign key (`Record<keyof typeof PROGRAM_EDGES, …>`), each refusing under its mapped check                        |
| C6: `targetMoved` is a ternary                                                 | accepted          | an exhaustive switch                                                                                                                         |
| S2: `removableAfter` resolves by `public_id` with no household                 | accepted          | it takes the scope; each program resolves inside the household                                                                               |
| S3: an FK inside the walk is exempt by order alone                             | accepted          | R3b-8 also requires every key inside the walk to abort (NO ACTION or RESTRICT)                                                               |
| V1: four checks can have another household's row behind them                   | accepted, docs    | the guide's trap says so; 3b-ii's runbook runs (a), (f), (g), (h) before a `no` is explained                                                 |
| V2: `assertNever` printed the target                                           | accepted          | it names the grain's kind only                                                                                                               |
| V3: `removable` read inside the erasure's transaction                          | accepted          | the dry run only; `null` under `apply`                                                                                                       |
| V4: the PR said nothing new is read                                            | accepted          | the description names `erase-athlete`'s new read                                                                                             |
| D3: two README rows quoted old assertions                                      | accepted          | `816` and `818` updated                                                                                                                      |
| X3: the kept copy is compared on three columns                                 | accepted          | it carries a description, and its whole row but the link is compared before and after                                                        |
| X4: `removable` proved against a sibling's session only                        | accepted          | a sibling's session, target and entry, each planted alone; `833`'s first red moves to the entry case                                         |
| X2: a block id past 2^53 rounds to another block                               | pushed back       | ids are identity columns from 1 and a restore keeps them; every grain carries ids as numbers, so a bound belongs to all of them, not this PR |
| `blocksIn` and `blockList` both build `IN (…)`                                 | accepted          | `blocksIn` uses `blockList`                                                                                                                  |
| `registry.ts`'s household-not-here wording branches on athlete                 | deferred to 3b-ii | the entry that reaches it there                                                                                                              |

Mutations `860`–`866` are erasure's block grown by appending (`erasure-20`: `860`–`869`; `850`–`859`
belong to another lane).

**Re-check of the fix diff** (`5979adcf..e514b89f`, Fable correctness, 2 · 1 · 3), fixed in the next
commits:

| Finding                                                                 | Verdict                  | Change                                                                                                                                                           |
| ----------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1 (P0): mutation `826` went red on the wrong assertion                 | accepted                 | its `.expect` and README row follow the renamed assertion (`3-i/3b`)                                                                                             |
| R2 (P0): `quality` red, `860`–`863` in no lane's block on `main`        | accepted, no change here | the lane-range check is already on `main`; `main` is merged in once `[860, 869]` is appended to erasure's block                                                  |
| R3 (P1): no refusal planted on the hidden program                       | accepted                 | a session and an entry on the hidden program's workout and prescription; mutation `864`                                                                          |
| R4: `removableAfter` answered yes for an id that is not the household's | accepted                 | each id resolves through `templateBlockIn` first and is left out if it does not; a bare program of household B and a random id prove it; mutation `865`          |
| R5: `removable` under `apply` unasserted                                | accepted                 | P6b asserts `null` on the athlete erasure's applied report                                                                                                       |
| R6: a plant is tied to its key by place only                            | accepted                 | each plant must add exactly one row to its key's child table, read from `pg_constraint`                                                                          |
| `copiesKeptOf` with a `deleted_at` filter stayed green                  | accepted                 | the kept copy is hidden; mutation `866`; a live copy in household B is planted beside the hidden one                                                             |
| `860`'s `.expect` matched all seven cases                               | accepted                 | it names household B's hidden copy                                                                                                                               |
| R3b-3 keys "never told to the requester" on `copies` alone              | accepted                 | any of the five checks can have another household's row behind it (V1); 3b-ii's runbook runs household pre-flights (a), (f), (g), (h) before a `no` is explained |
| X2's id bound                                                           | already filed            | the Tech-Debt sheet's row "Internal bigint ids are read as JavaScript numbers"                                                                                   |
| `registry.ts`'s wording                                                 | 3b-ii                    | named in 3b-ii's file row when it is built                                                                                                                       |

### As built · 3b-ii (2026-12-09)

Built as R3b-5 to R3b-7 say, with these decisions the plan left open or that the code settled:

- **The digest's program list is the parsed list.** The resolve is all or nothing and runs again
  under the lock, so the ids it resolved are the ids given; the copies are the report's
  `copiesKept`, read under the lock. `removalDigest` sorts each list, lower-cases, and joins them
  with a `--` line between.
- **A `no` names its check in `remove-programs`' own dry run, not in `erase-athlete`'s.** R3b-3 asks
  `erase-athlete` to print, for a `no`, the check and its count. 3b-i built `removable` as ids only,
  so that would need a second read per program in the erasure's dry run. After the erasure, the
  program's own dry run prints exactly those checks (`pre-flight (…) n`), since the athlete's rows are
  gone; the runbook reads the cause there, operator only. `erase-athlete` prints `removable: yes|no`
  on each program's own line (`REMOVABLE_MARK`), so the block cannot be pasted as the list (the
  parse refuses it), and `removable: n of m` where ids do not print.
- **The cross-household check before a `no` is explained** (V1) is the hand program case's STOP 1,
  which already covers the household pre-flights (a), (e), (f), (g) and (h) for one program.
- **NOT FOUND on the dry run.** The skeleton turns the core's `ErasureProgramNotInHousehold` with
  positions into a note, as the athlete's NOT FOUND is; `--apply` refuses it as before.
- **The entry also refuses a report of another grain** before the digest, beside `grainIssue`
  (which compares with the grain the entry asked for). `840`'s first red is still the survivor proof.
- **The not-here wording** in the skeleton's `--apply` branches on the household grain, so the
  program grain says "the household is not here" (the item deferred from 3b-i).
- `personalLines`' option is `countsOnly`, set from `!idsPrintable(url)`.
- **An ordinary request for a program nothing refers to** runs step 5a's procedure in a sitting of
  its own, with the hand case's 3-day branch (R3b-6), rather than a second runbook block.
- Mutations `839`, `840`, `847` and `848`, each red on its named assertion; `540` regenerated (the
  not-here line is its context).
- Q12's rename, the one-workout and the typed-item removals: the runbook now points them at 3c.

**Round 1 (#968: db-safety, privacy, security, Codex; correctness dropped at the cap).** Taken:

- A dry run that prints no id prints no digest and no apply values (Codex P1, db-safety P2-1): the
  read-back cannot be skipped by restating a copy's or the preview's run. Mutation `867`.
- The digest's program half has a proof of its own (db-safety P2-2): a program added since the dry
  run, with no copies, typed back with its own total, refuses (`868`); a stale total with the right
  digest refuses too (Codex P2). `erase-household` refusing the list has a mutation (`869`).
- A pre-flight or `no` whose STOP 1 is not 0 is `held: maintainer`: the household is told nothing and
  no 30-day clock starts (privacy P2-2). `refused: asked again` is for STOP 1 at 0 only.
- A removal's ledger is one entry per program (privacy P2-4, Codex P1): `OPS-3`'s restore reader
  (#966) takes one target per entry. The target line's form stays `OPS-3` PR 2's.
- The runbook: the household id from the requester's sign-in on an ordinary request (privacy P2-3);
  a program with a household target goes to the hand case (Codex P1); the list joined on one line
  before the hidden prompt (security P2); no migration note in step 5a's `unknown` read-back
  (db-safety NIT). The notice: the record's window is the one covering the removal (privacy P1).

Not taken: a digest over every deleted row's identity (Codex P1). A workout replaced inside a listed
program since the dry run is still that program's, which the household asked to remove; the total
catches a change in size, and the digest guards the two things that reach outside the list, the list
itself and the copies kept. No mutation for `erase-athlete` refusing the list, nor for the entry's
own `printIds` call site (security NIT, privacy P2-5): erasure's mutation block is full; both are
Tech-Debt rows, and their `db:verify` assertions can fail.

**Re-check of the fixes (privacy, db-safety):** every round-1 item closed. Its new P2s, taken by the
author: `--apply`'s pre-flight refusal follows STOP 1 as the dry run's does; a `held: maintainer`
removal is asked about again, neutrally, after 7 days, and the consent close-out lists it as pending;
a run's kept copies are recorded once, on its first entry; the sweep refuses every planted name.
Left for `OPS-3` PR 2: a held or refused entry's target line (a `pending` target refuses a restore of
that household while it lasts).

**Final-head pass on Fable (db-safety, security):** round 1 had run those two lenses on Opus, and an
erasure path earns Fable. No P0 or P1. Taken (runbook): step 5a in a sitting of its own applies step
2's rules (freeze, no `migrate.yml` run, values by hidden prompt, the ledger's host); a `pre-flight`
line names the check, not the program, so each id is dry-run alone to find it; a "clear that name"
answer is recorded and the write left to 3c (the hand `UPDATE` is keyed by report (3), which finds
nothing once the link is cleared); step 5a's read-back counts a late `COMMIT`. Filed: `erase-athlete`'s
counts-only run still prints its digest and apply values (security, outside this diff, from #942).

### Review-response log (refresh · PR 3b)

> Panel 2026-12-08 at `40770890e`, all Fable plus Codex: db-safety 0·3·5, correctness 0·5·3,
> privacy 0·4·3, security 0·3·3, Codex 0·1·7. No P0. One finding was raised by four lenses (the
> restatement). Codex's read: `mat-plan-board/beta-1/reviews/codex-3b-plan-40770890.md`.

| #   | Lens(es)                                  | Critique (short)                                                                                                           | Verdict                               | Resolution                                                                                                                                                                                                                               |
| --- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | DS P1-2, C P1-3, P P1-4, S P1-3, Codex P1 | `--apply` restates only a total; a copied next block has the same one                                                      | **accepted**                          | R3b-5's digest over ids and kept copies, checked under the lock; 847; the draft's rejection reversed                                                                                                                                     |
| B2  | S P1-3 fix 1                              | bind the list to the erasure's programs digest, with the keep answers                                                      | **rejected**                          | it needs the keep list re-entered and excludes an ordinary removal of an unassigned program; the dry-run digest plus the ledger read-back covers a wrong paste, and a swap before the dry run is undetectable either way (stated, R3b-1) |
| B3  | S P1-1, C P1-2                            | nothing proves the entry asks for the program grain; a wrong grain erases H                                                | **accepted**                          | exhaustive switch on a tagged target; `grainIssue`'s programs arm; a successful `--apply` proof; 840                                                                                                                                     |
| B4  | S P1-2                                    | the program grain's household boundary has no mutation                                                                     | **accepted**                          | 841, 843 (814, 816's analogs); 824's analog dropped at the re-check (RC1): the conjunct cannot change a result at this grain; the 818 analog rejected: the length check covers a block gone in the gap                                   |
| B5  | C P1-1, DS P2-4, Codex P2-2               | 830, 831, 832, 835, 836, 838 cannot turn their named proof red                                                             | **accepted**                          | every refusal asserts class and `check`; 830 expects the owner check; 836 the dry run; 835 a bare block; 838 a compound                                                                                                                  |
| B6  | DS P1-3, C P2-8                           | the `SET NULL` arms have no drop mutation                                                                                  | **accepted**                          | 844 (copies), 845 (sessions); `copies` reuses `workoutCopiesAcross`                                                                                                                                                                      |
| B7  | DS P1-1, C P1-4, Codex P2-4               | R3b-8 stays green when (c) lands; its third arm passes the dangerous case                                                  | **accepted**                          | R3b-8 rewritten as an exact-set over direct FKs with `PROGRAM_EDGES`, deriving the lock list                                                                                                                                             |
| B8  | C P1-5, DS P2-8                           | `removable` has no proof; P6's `except` is vacuous                                                                         | **accepted**                          | computed in `measure`; proved both ways before the erasure; 846; P6's sentence corrected                                                                                                                                                 |
| B9  | DS P2-5                                   | hidden rows unproven on the `SET NULL` arms                                                                                | **accepted**                          | the three planted hidden; 849                                                                                                                                                                                                            |
| B10 | P P1-1                                    | the removal's entry would expire (3 days) before the athlete's branch (7)                                                  | **accepted**                          | R3b-6: no second branch; kept to the athlete's window; replayed from the entry                                                                                                                                                           |
| B11 | P P1-2                                    | a refused removal leaves an open "remove" with no outcome or retention                                                     | **accepted**                          | R3b-6's outcomes; `refused: asked again` kept until answered, as `waiting` was; notice sentence; step 5 holds the removal, so withdrawal includes it                                                                                     |
| B12 | P P1-3                                    | the kept copy's name has no clearing path once the link is gone                                                            | **accepted**                          | the dry run lists the kept copies' ids (pinned only); the runbook asks keep / clear the name / remove                                                                                                                                    |
| B13 | DS P2-7, Codex P2-1                       | the `SET NULL` on in-H copies is an unlisted lock; two removals can deadlock                                               | **accepted**                          | named in R3b-4; the digest covers the copies; one removal per household                                                                                                                                                                  |
| B14 | DS P2-6, Codex P2-6                       | the reachable waiter is `copyWorkout` (raw `23503`); `reorderPrograms` misnamed                                            | **accepted**, fix **rejected for 3b** | R3b-4 corrected; `copyWorkout`'s thrown `23503` filed as a Tech-Debt (Beta 1) row (an app writer, outside this plan)                                                                                                                     |
| B15 | S P2-4, C also                            | the other two entries do not refuse the list variable; R2b-4 broken in one sitting                                         | **accepted**                          | R3b-5's both-ways refusal; step 5 unsets the athlete variables first                                                                                                                                                                     |
| B16 | S P2-5, C also                            | the seed gate's direction unstated                                                                                         | **accepted**                          | R3b-5: no seed gate, R3-6's reasoning                                                                                                                                                                                                    |
| B17 | S P2-6, P P2-7, Codex P2-7, C also        | ids-printable proved against the preview only; `BLOCKS_HEADING` reused                                                     | **accepted**                          | one `idsPrintable` for all three entries (closes row 62); `COPY_URL` proofs; `REMOVAL_HEADING`; 848                                                                                                                                      |
| B18 | P P2-5, Codex P2-7                        | R3b-6 misses text 3b makes false; notice cite wrong                                                                        | **accepted**                          | R3b-6 lists it, with the 3c pointers and `notice-content.ts`                                                                                                                                                                             |
| B19 | P P2-6                                    | a `no` caused by another household's row would be told to the requester                                                    | **accepted**                          | R3b-3: the check printed to the operator only; cross-household to the maintainer; never in the ledger                                                                                                                                    |
| B20 | C P2-6                                    | the null-means-household branches; the patch list is short                                                                 | **accepted**                          | R3b-2's tagged target; the files table lists the regenerated patches (completed at RC6)                                                                                                                                                  |
| B21 | Codex P2-5                                | B's own session and entry on A's program are untested                                                                      | **accepted**                          | planted separately in P6b                                                                                                                                                                                                                |
| B22 | DS also, C also                           | one-id lists only; no copy inside or between listed programs; ids not texts; empty list; case-folded duplicates; positions | **accepted**                          | P6b's fixture, the empty-list refusal, R3b-5's parse                                                                                                                                                                                     |
| B23 | P also                                    | an ordinary request for a never-assigned program; full copy offer; any `waiting` entry at ship                             | **accepted**                          | R3b-0, R3b-6                                                                                                                                                                                                                             |
| B24 | —                                         | size (about 2k lines)                                                                                                      | **split**                             | R3b-0: 3b-i (core) then 3b-ii (entry), as R3-0                                                                                                                                                                                           |
| B25 | DS P1-3 fix                               | merge 831 and 832 to pay for new numbers                                                                                   | **rejected**                          | erasure-18 granted 840–849                                                                                                                                                                                                               |
| B26 | DS also                                   | R3b-6 omits the `40P01`/`55P03` line                                                                                       | **accepted**                          | R3b-6                                                                                                                                                                                                                                    |

**Re-check (fix diff `40770890e..fed4dd107`, Fable correctness): P0 0 · P1 2 · P2 6.** The chain
stops if the next round has no new P1.

| #   | Critique (short)                                                                            | Verdict      | Resolution                                                                              |
| --- | ------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------- |
| RC1 | 842 (household conjunct dropped) cannot go red at program grain                             | **accepted** | dropped; 842 is now the empty-list refusal; R3b-2 says why the conjunct has no mutation |
| RC2 | 3b-i does not compile without `erasure-gates.ts`'s wording, arm and branch                  | **accepted** | moved to 3b-i (R3b-0, files table)                                                      |
| RC3 | 840's first red is the survivor proof, not `grainIssue`                                     | **accepted** | table corrected; the arm is unit-tested                                                 |
| RC4 | the digest is checked after the walk, before the commit; the lists need a separator         | **accepted** | R3b-5                                                                                   |
| RC5 | `verifyLocks` sat under 3b-ii; the derived-order assertion's home                           | **accepted** | moved under "Locks (3b-i)", in `verifyLocks`                                            |
| RC6 | the regeneration lists are short                                                            | **accepted** | 279, 814, 826 added; "and any other that no longer applies" on both rows                |
| RC7 | R3b-8's order arm read backwards                                                            | **accepted** | "earlier in the walk"                                                                   |
| RC8 | retention: a late adult removal; no bound on `refused: asked again`; `unknown`, `withdrawn` | **accepted** | R3b-6; the 30-day bound decided by the maintainer (erasure-19)                          |
| —   | also: a duplicated id in the core; `removable`'s read from 3b-i; 848's first red            | **accepted** | R3b-2, R3b-0, the table                                                                 |

**Re-check 2 (fix diff `fed4dd107..7ab07cc02`, Fable correctness): P0 0 · P1 0 · P2 4.** No new P1:
the chain stops. All four accepted: the duplicate refusal gets a field and a proof (R3b-2, R3b-7);
the report's checks are named `preflights` so 3b-i compiles alone (R3b-2); the successful apply runs
before the entry's refusals, so it is 840's first red (R3b-7); two wordings (R3b-8, R3b-6). It also
confirmed 842 is reachable, the split compiles, the 4-day rule has no gap, and the conjunct note.

## Refresh · PR 3c (2026-12-10): one workout, one typed item, and the two name replacements

> Drafted against `origin/main` `757521e1`, after 3b-ii (#968) merged; round 1's fixes applied the same
> day (log at the end of this section). _Decided (erasure-26, 2026-12-10, under the maintainer's
> delegation): the scripts remove only what no athlete's data refers to; the told-and-accepted case
> stays the hand transaction. erasure-27: one Codex read in round 1 on this text, beside the Fable
> panel, since 3c writes production._ Not on migration (c)'s path (erasure-17); (c) and 3c meet only
> at R3c-7.

**Why a refresh.** R3b-0 left four writes in the runbook as hand SQL, typed against production with
nothing in `db:verify` behind them (`runbooks.md:3537-3538`): removing one workout (`:3289-3343`),
removing one typed item (`:3345-3389`), replacing a typed item's name on its logs (Q12,
`:3391-3492`, whose near-twin check "no command runs yet", `:3414`), and clearing a kept copy's
"copied from" name after `remove-programs` (`:2980-2982`, a write 3b-ii recorded and left to 3c).
3c scripts all four on 3b's pattern: a guarded entry, a dry run first, the total and a digest over
the exact rows restated on `--apply`, and a `db:verify` proof with mutations.

**Unchanged:** the removal section's policy (Q7–Q12, the 2026-11-18 principle), the alternative
offered first, and the ledger's `target:` grammar (`runbooks.md:2492-2509`, which already has
`workout`, `item` and `renamed`). **Changed, and the maintainer's before 3c-ii merges:** what a
workout, item or rename entry holds and how long a refused or uncleared one is kept (R3c-6), so
the notice and the inventory change with it (lane/erasure/next-after-994: a sentence that changes
what we keep or for how long comes back to the maintainer).

### R3c-0. Scope, and three PRs

**The rule, one sentence for all three removal scripts:** a script removes only what no athlete's
data refers to; anything an athlete's target, session or entry points at refuses. **Every check
counts two halves, own and foreign** (V4):

- **own** (a row of H's): the household is told who and offered the alternative
  (`runbooks.md:3182-3192`), and on an explicit yes the hand transaction runs it. The entry's outcome
  is `refused: asked again`, with its 30-day bound, the bound set for a refused program removal
  (lane/erasure/refused-removal-bound), now for workout and item entries too in place of today's
  "deleted at once": decided (lane/erasure/3c-retention, maintainer, 2026-12-10).
- **foreign** (any other household's row): `held: maintainer`, the household told nothing until
  every stop reads 0 (`:2991-2993`, `:3158-3160`), as `remove-programs` does. The typed refusal says
  which half, never whose row; the ledger records neither. **When both halves are non-zero, foreign
  wins**: `held: maintainer`, and the household is told nothing yet (a P6 case each grain).

So after 3c the hand transactions are the told-and-accepted own cases only, and every request that
changes nobody's data runs a script.

- **3c-i, the two grains** (`db/priv-3-3c-i-workout-item-grains`): the workout and item grains of
  `eraseHousehold` (R3c-1, R3c-2), their checks, lock scopes, owner checks, catalog proofs, P6c and
  P6d, and their mutations. No entry: nothing new is runnable.
- **3c-ii, the two removal entries** (`db/priv-3-3c-ii-remove-workout-item`): `remove-workout` and
  `remove-item` (R3c-3), the entry proofs, the runbook's workout and item cases, and the notice and
  inventory sentences for their entries (R3c-6).
- **3c-iii, the two name replacements** (`db/priv-3-3c-iii-replace-names`): `rename-item` (Q12,
  R3c-4) and `clear-copy-names` (R3c-5), a small core and gate skeleton of their own, P6e and P6f,
  their entry proofs, and the runbook's Q12 section and step 5a's "clear that name".
- **Before 3c-iii, contract-shapes' integration PR** (lane/erasure/rename-key-share, erasure-28): the
  log path's name read takes `FOR KEY SHARE` (R3c-4 "A log in flight"). 3c-iii names it as a
  dependency.

3c-ii needs 3c-i. 3c-iii builds only on shapes already on `main` (`movementRefsIntoHousehold`,
`newItemSchema`, the 3b-ii gates) and that integration PR, so it needs neither 3c PR and may go
first; **whichever of 3c-ii and 3c-iii lands first carries `notice.md:361`'s field sentence** for its
own entries (R3c-6), and whichever of 3c-ii and
3c-iii lands second adds its variables to the other's one-target check, which is derived from
`ERASURE_TARGET_ENV`, not typed per entry (C8). _Rejected:_ one PR (well over 1k lines, most of it
proofs, as 3b's panel found for 3b).

### R3c-1. The workout grain (3c-i)

`{ kind: 'workout'; workoutPublicId: string }`: **one workout per run**, since each removal is one
ledger entry with one target line. The tagged target gains `{ kind: 'workout'; id; blockId }`, and
every `assertNever` switch (`erase.ts:455-778`) gains its arm, so a site that forgets it does not
compile. `ERASURE_WORDING`, `grainIssue` and `erasureRefusal` gain theirs (`erasure-gates.ts:564`,
`:945`, `:1134`); `erasureRefusal` is an `instanceof` chain, so its two new not-found classes get a
test each (not compile-forced), and the dry run's not-found note (`registry.ts:1718-1735`) gains them.

- **Resolve** through H's template programs: `workouts w JOIN program_blocks b ON b.id = w.block_id
WHERE w.public_id = $1 AND b.household_id = H AND b.kind = 'template'`, again after the lock (DF2).
  No row is a new typed error, `ErasureWorkoutNotInHousehold`, never printing the id. A `legacy`
  program's workout, another household's and a mistyped id all land there.
- **`WORKOUT_GRAPH`:** `prescription_quantities` (through its prescription), `prescriptions`
  (`workout_id = W AND block_id = B`), `block_day_workouts` (`workout_id = W AND block_id = B`),
  `workouts` (`id = W AND block_id = B`, exactly 1). Its tables are typed as a scope map that
  `satisfies` a record over `PROGRAM_GRAPH`'s tables minus `program_blocks` (C5), so a table added to
  `PROGRAM_GRAPH` does not compile until the workout grain scopes it. **`block_id = B` is implied
  three times**: in the two child predicates by the composite keys (`(workout_id, block_id)`,
  migrations 0023:73 and 0025:84), and in `workouts`' own by its primary key `id = W`. Each stays as
  defence in depth with no mutation, as R3b-2's implied conjuncts do (X9).
- **Checks** (`WORKOUT_PREFLIGHT_CHECKS`, refusals in both modes, no `deleted_at` filter), each own
  and foreign: `targets`, `sessions`, `entries` (any profile, hidden rows included), and `copies` in
  another household (foreign only; a copy inside H is kept, below). `programRefsRows`
  (`preflight.ts:259`) takes a scope, `{ blocks } | { workout }`; each arm passes both the block and
  the workout column, since `workoutCopiesAcross` hands its condition only the source's block
  (`:123-128`) and is shared with check (e) and the census (`:150`, `:179`), and its return type
  becomes a record per grain, since `assignments` has no workout form (`:263`) (C7).
- **No `assignments` arm, but the assignments are bound** (V3): the athletes on the program lose a
  slot from their week, not data. The dry run prints `on the program: n (adult a, child c)` from the
  open assignments, for the operator to tell the household who and each adult on their own channel;
  `remove-workout`'s digest covers those assignments' ids (R3c-3), so an athlete put on between the dry
  run and the apply refuses as a change ("a new answer to get", `runbooks.md:3188-3192`). The ids are
  read after the block lock, which `putOn` and `takeOff` both wait at: they call `lockProgram`, the
  block `FOR NO KEY UPDATE` (`writers/program/assign.ts:25-34`, `take-off.ts:65`; `putOn` at `assign.ts:174`).
- **A copy inside H is kept**, its link cleared by the `SET NULL` key and its `copied_from_program_name`
  left, and listed in `copiesKept` (R3b-3's rule). A copy inside the same program counts too.
- **Lock scope** (C1/D5): `rowsFor` throws for a table outside the grain's graph (`erase.ts:443-447`),
  and the block is in neither new graph. So each grain gets a **lock-scope map**, `satisfies
Record<Grain, readonly LockScope[]>`, that `rowsFor`'s lock statement reads: for the workout grain
  `program_blocks` (`id = B`), then `workouts`, then `prescriptions`, each `FOR UPDATE`. That is the
  program grain's order cut to one workout, so it is cycle-free against the same writers R3b-4
  checked: `saveWorkout` takes the block, then every workout of it (`save-workout.ts:131`, `:145`), and
  waits at the block. The runbook's "the app's writers lock the program, not the workout" (`:3327`)
  is wrong on that point and is corrected in 3c-ii. The kept copies' `SET NULL` is the one write
  outside the program, last, with R3b-4's `55P03`/`40P01` caveat and its answer: re-run from the dry
  run.
- **Owner check:** each `RETURNING` returns the row's workout (`prescription_quantities` through its
  prescription), and a row of any other is `ErasureForeignRow(table, 'workout')`.
- **Left as it is:** the week's `idx` gap (`runbooks.md:3339-3343`), a program with no workout left,
  and a device that later saves the removed workout: an edit answers `not_found`, but a create replay
  (`workoutPublicId: null` with W's client id) makes it again (`save-workout.ts:147-155`); the household
  is told to refresh its devices, as for a program.

### R3c-2. The item grain (3c-i)

`{ kind: 'item'; movementPublicId: string }`, one item per run. Resolve: `movements WHERE public_id
= $1 AND household_id = H`, so a shared-catalog row (`household_id IS NULL`) is never the target;
none is `ErasureItemNotInHousehold`.

- **`ITEM_GRAPH`:** `prescription_quantities` (of M's prescriptions), `prescriptions` (`movement_id =
M` on H's programs, every one hidden, since a live one refuses), `movement_equipment`,
  `movement_muscles`, `movements` (`id = M AND household_id = H`, exactly 1). The two join tables are
  scoped through `movements … household_id = H`, never `movement_id = M` alone (`runbooks.md:3383`).
- **Owner check** (D4): `ITEM_OWNER` returns each row's movement id (as `erase.ts:694-722` does for the
  program grain), and a row of another movement is `ErasureForeignRow(table, 'item')`.
- **Checks** (`ITEM_PREFLIGHT_CHECKS`), each own and foreign as R3c-0 says: `logs`, any entry naming M,
  live or hidden (STOP 2 and the entry half of STOP 4; Q10); `live`, a live prescription of M in H
  (own only, STOP 3: take it out in the app first); `foreign-prescriptions`, a prescription of M in
  another household's program (foreign only, STOP 4); `targets`, any target on one of M's
  prescriptions; and `logged-against`, any entry whose prescription is one of M's, whatever movement
  it names. The last two are rule R3c-0's: the hand case deleted a target on a hidden prescription
  after telling the household, and the script refuses it instead. **No `SET NULL` arm is left
  unchecked**, so a removal changes no log at all.
- **Lock scope:** the lock-scope map's item entry, `program_blocks` (the blocks holding M's
  prescriptions, id order), then `movements`, then M's prescriptions, each `FOR UPDATE`. Block first is
  the writers' order. A `saveWorkout` that would insert a prescription naming M waits at its block when
  that block already holds one of M's prescriptions, and otherwise at M's `KEY SHARE`; neither holds a
  prescription we wait on, so the order is still cycle-free. A log written against M or one of its
  prescriptions waits on the insert's `KEY SHARE` and fails `23503` once the removal commits. An app
  write that picks M after the commit (the picker offered it before the commit) also fails `23503`,
  raw, like `copyWorkout`'s (R3b-4); filed as a Tech-Debt (Beta 1) row by 3c-i, not fixed here.
- **Never `household_id = NULL`**, as `runbooks.md:3388` says: the core has no such statement, and a
  mutation that adds one turns P6d red.

### R3c-3. The entries `remove-workout` and `remove-item` (3c-ii)

```
read -rs ERASE_HOUSEHOLD_PUBLIC_ID; read -rs ERASE_REMOVE_WORKOUT; read -rs DB
… pnpm --filter @mat-plan/db db:correct remove-workout
… EXPECT_ERASED_ROWS=NNN EXPECT_REMOVE_WORKOUT=<digest> … --apply
```

`remove-item` is the same with `ERASE_REMOVE_ITEM` and `EXPECT_REMOVE_ITEM`. Both run on
`runHouseholdErasure` (`registry.ts:1683`) as `remove-programs` does, with the same database gate, pin,
migration note, catalog compare, `EXPECT_ERASED_ROWS`, no account block, no `ERASE_REQUESTER`, no seed
gate (R3b-5's reasons hold), the `redactedFailure` catch, and ids printed only where `idsPrintable`
holds.

- **One target per sitting:** both variables join `ERASURE_TARGET_ENV` (`erasure-gates.ts:51-55`).
  Each entry refuses while any other target variable is set, and the four existing entries refuse
  while either of these is. The value is one UUID, lower-cased; a list refuses.
- **The digest** is `removalDigest`'s construction (`erasure-gates.ts:1010`) over the household id and
  the exact rows: for `remove-workout` the workout id, its kept copies and the program's open
  assignments (V3); for `remove-item` the item id and its hidden prescriptions. Read under the lock and
  checked before the commit. **A dry run with any check non-zero, or one that prints no id, prints no
  digest and no apply values** (X8, 3b-ii's round 1); `--apply` refuses on the check, typed, as
  `remove-programs` does (`registry.ts:1736-1746`). The core and the registry are pinned separately.
  An in-place edit inside the listed workout (a `saveWeek` relabel) is still that workout, which the
  household asked to remove (X5, rejected as for 3b-ii).
- **Output, both modes:** the counts, each check's own and foreign halves, `copiesKept` as a count,
  and for a workout `on the program: n (adult a, child c)`. **Never a name**: not the workout's, not
  the item's, not the program's.
- **The entry** (V2) takes `remove-programs`' shape (`runbooks.md:3503-3510`): the household's
  `public_id` (so a replay never derives it from the target row, `:3143`), the target's `public_id`,
  the kept copies' answers, the outcome (`committed`; `unknown` and its read-back; `refused: asked
again`, own; `held: maintainer`, foreign; `withdrawn`), the digest, the target host and the dates,
  with `remove-programs`' retention for each outcome. Never which check refused or whose row it was.

### R3c-4. `rename-item`: Q12 (3c-iii)

An update, not a deletion, so it is not a grain of `eraseHousehold`: `renameItem(exec, scope, {
movementPublicId, newName, library, apply })` in a new `packages/db/src/erasure/replace-names.ts`,
which `clearCopyNames` (R3c-5) shares. It runs on its own gate skeleton in the registry, beside
`runHouseholdErasure` (which is wired to `eraseHousehold`, `registry.ts:1715`, `:1790`), with the
same database gate, pin, `idsPrintable` and `redactedFailure` catch (`redact.ts:68`) around the
preview, the apply and the post-commit read (X6, V7, C8); its mutations are the analogues of 800-804,
828 and 829.

- **Input:** `ERASE_HOUSEHOLD_PUBLIC_ID`, `RENAME_ITEM_PUBLIC_ID` and `RENAME_ITEM_NEW_NAME`, each by
  hidden prompt (the new name is neutral, but a prompt keeps it out of the shell's history beside the
  id). **The old name is never input, printed or recorded.** Both variables join `ERASURE_TARGET_ENV`.
- **Resolve M inside H** (D1): `movements WHERE public_id = $1 AND movementInHousehold(scope)`
  (`writers/ownership.ts:248`), before and after the lock; the `UPDATE movements` repeats the conjunct
  and checks `RETURNING household_id`. A catalog row, another household's item and a mistyped id are
  `ErasureItemNotInHousehold`, so the shared row is never written.
- **The name checks run in code**, with the app's own: `newItemSchema.shape.name`
  (`program/program-shapes.ts:605-609`: required, at most 100, no control characters, a non-empty
  match key), `typedMovementNameIssues` empty, and the name its own trim (C3, X10); `movementSlug`
  (`movements.ts:91`); no near-twin: `existingItem` (`program/pieces.ts:410`) over
  `movementOptions(exec, scope, library)` (`queries/program/movement-options.ts:58`) mapped by
  `matchableOption`, **with M removed from the options before the call** (X7: `existingItem` returns one
  winner, so M named `RDL` would otherwise mask the catalog's Romanian Deadlift alias), finds nothing.
  `library` is a parameter, as `newItem` takes it; the registry chooses it with `catalogLibraryNameFor`
  (`db-environment.ts:284`), the function the app's choice rests on (C3).
- **Who is affected** (V3, X2): the dry run prints the athletes whose logs change as counts, adult and
  child, never who; the operator gets who from the runbook's read-only STOP 2 query and tells each
  adult on their own channel (Q9) before the apply.
- **The stops** (refusals in both modes, counts only): the slug taken by another row in H or the
  shared catalog; `foreign`, another household's entry or prescription naming M, by the existing
  `movementRefsIntoHousehold` (`queries/movement-ownership.ts:134`), which is `held: maintainer` (C4,
  V4); and the free-text search. **The search** covers every spelling the item's logs hold **except the
  new name** (D3/C2), case-insensitively, by kind with a count, never the text: supersets (label,
  note, group), sessions (workout name, feel, day role, source), entries (notes, context, scheme,
  value text, `raw_load`, `raw_reps`), readiness notes (`runbooks.md:3430-3453`, widened, V5/D8), and
  **H's hidden program text** (hidden cards' notes, hidden week-slot labels, `copied_from_program_name`),
  which the household cannot see or edit in the app (`data-inventory.md:1216`, `:1218`). Live program
  text is still the household's to edit and is not searched. A non-zero search is the maintainer's
  question, as the runbook says.
- **Apply**, one transaction, `setLocalTimeouts(tx, '60s')`: `pg_advisory_xact_lock(
ADVISORY_LOCK.householdItems, hashint8(H))` first, as `newItem` takes it (`writers/locks.ts:10-13`),
  so no item is made with the new name meanwhile; then the `movements` row `FOR UPDATE`; then H's
  entries of M, `SELECT … ORDER BY id FOR UPDATE OF entries` (the join to `profiles` locks no
  profile row, which `clearDay` and `lockAthletes` take first; D7: `clearDay` locks a day's entries by id,
  `writers/hide.ts:585-591`); the stops again, **the near-twin check included, after the advisory lock**
  (C3: `newItem`'s order, `new-item.ts:103-113`); the digest; `UPDATE movements SET name, slug` where
  the name `IS DISTINCT FROM` the new one (0 or 1); `UPDATE entries SET movement_name … RETURNING id`
  for H's entries of M whose name `IS DISTINCT FROM` the new one, compared as a set with the locked ids
  that differ. The total is the rows changed (C2). Then the count of H's entries of M whose name is
  not the new one must be 0. `entries.updated_at` exists (`schema.ts:45`, `:459`); whether a
  server-side rename bumps it under ADR 0010 §5's client-clock LWW is settled in 3c-iii.
- **The restatement:** `EXPECT_RENAMED_ROWS` (the rows changed) and `EXPECT_RENAME`, a digest over the
  household id, the item id, **the exact new name** (not its slug, which folds case and spaces, X4) and
  the sorted `public_id`s of the entries the apply changes (X2), sorted by the one function both modes
  call, as `removalDigest` does (`erasure-gates.ts:1010-1016`), so a re-typed name that differs, or a
  same-count swap of whose logs change, refuses.
- **A log in flight** (X1/D2): `rowItem` reads `movements.name` unlocked (`row-steps.ts:167-172`), and
  `logRow`'s revive reuses that read (`log-row.ts:344`, `:417-424`), so a log that read the old name can
  land after the commit. **Decided (lane/erasure/rename-key-share, erasure-28):** contract-shapes'
  integration PR, before 3c-iii, makes the log path's read take `FOR KEY SHARE` as an opt-in on
  `rowItem`, taken only by `logRow`'s one call (`:252`), which precedes every entry lock (`:410`), so
  `logRow` locks M, then the entry, the rename's order. **`amendRow` never takes it**: it locks its
  entry first (`amend-row.ts:71`) and calls `rowItem` after (`:89`), so a lock there would deadlock
  against the rename; it uses only `trackingType` and never writes `movement_name`. The revive takes
  no second lock. The rename keeps its explicit `FOR UPDATE` on M (a plain name `UPDATE` does not
  conflict with `KEY SHARE`), so in-flight logs drain and later ones read the new name. P6e proves it
  with two connections: a log in flight then the rename, the rename then a log, and an amend against
  the rename in both orders, neither aborting. The post-commit read is a report, not the guard.
- **A re-run** takes a fresh dry run (its digest names the stragglers) and writes only the entries
  still differing. A run whose new name equals M's current name changes no `movements` row, and
  refuses unless `EXPECT_RENAME_RERUN=yes` is set and the operator has read an earlier `renamed`
  apply on the ledger (V6: an old name pasted at the prompt would otherwise rewrite every log to it);
  `EXPECT_RENAME_RERUN=yes` with a new name that differs from M's refuses, so it cannot stay set by
  habit.
- **A `23505`** on the `UPDATE movements` (another row took the slug meanwhile) prints a fixed
  sentence through the redacted catch, never the key: pick another name and start again.
- **Its ledger entry** takes `remove-programs`' shape (V2): the household's `public_id`, the item's,
  the existing `target: item <public_id> renamed`, the new name (neutral by construction), the
  `EXPECT_RENAME` digest, the adult and child counts told (the child count is new to an item entry:
  decided (lane/erasure/3c-retention, maintainer, 2026-12-10)), the outcome, the target host and the dates. A
  whole-database restore replays `rename-item` from it with a fresh dry run, since entries logged or
  erased since the restore point change the digest; the operator compares the typed name with the
  ledger's recorded name before the apply. **A per-household restore refuses on a `renamed` line** (`restore/ledger.ts:532-539`,
  `runbooks.md:2513`), and the runbook says so.

### R3c-5. `clear-copy-names` (3c-iii)

The "clear that name" answer for a copy `remove-programs` kept: `clearCopyNames(exec, scope, {
workoutPublicIds, apply })`, input `ERASE_HOUSEHOLD_PUBLIC_ID` and `ERASE_CLEAR_COPY_NAMES` (a list,
parsed as `parseAccountList` does), on `rename-item`'s gate skeleton. Every id must resolve to a
workout of H's template programs whose `copied_from_workout_id` is NULL (its source is gone);
anything else refuses by position, and **one already cleared** (name NULL) refuses with its own
reason, so an `unknown` commit can be read back as step 5a's can (C8). Lock: their programs, then the
workouts, `FOR NO KEY UPDATE` (a non-key write, so a log's `KEY SHARE` is not stalled), id order.
`UPDATE workouts SET copied_from_program_name = NULL`, exactly the list's length.

- **The restatement** (X3, D6): `EXPECT_CLEARED` (the count) and `EXPECT_CLEAR_COPY_NAMES`, a digest
  over the household id and the sorted copy ids, re-read after the lock, so a same-count list of
  other copies refuses. **Before the apply, the operator reads each id back against the
  `remove-programs` entry's `<public_id> clear the name` answers**, on the pinned host.
- **The ledger** (V1): the apply records `cleared: <date>` against those answers on the
  `remove-programs` entry, and that entry's 7 days 6 hours run from its last apply. _Decided (lane/erasure/3c-retention, maintainer, 2026-12-10):_ an entry with an unrun "clear the name" is kept until it runs,
  or until that copy is removed (its answer is then moot and the entry closes). _Also decided (lane/erasure/3c-retention, maintainer, 2026-12-10), and
  time-sensitive (erasure-29, item 3):_ entries holding such an answer, recorded since 3b-ii
  (2026-12-10), are held rather than deleted at 7 days 6 hours before the script exists. **The hold,
  its `notice.md:361` sentence and its inventory edit (`data-inventory.md:1281`, §8) travel
  together** in one docs PR, the first that carries the hold, **live before 2026-12-17** (the desk is told
  by 12-15 if it will not be), its notice and inventory sentences the maintainer's before it merges,
  so the notice is never behind what is kept (round 3's R3-1). If that PR has not merged by
  2026-12-17, the entry is deleted at 7 days 6 hours, as the notice says (round 4).
- **When:** at step 5a when the answer is already in, or later when it arrives; not "in the same
  sitting". **No branch is cut** (decided (lane/erasure/3c-retention, maintainer, 2026-12-10)): the write nulls one column the household asked to clear,
  and a branch would hold the very text being cleared; inventory's branch sentence
  (`data-inventory.md:1276`) says so (V8).

_Rejected:_ an optional list on `remove-programs`, applied in its transaction. It adds a mode to
that entry, and an answer that comes after the removal still needs a path. The name is the
household's own text, so the gap between the two commits changes no one's data.

### R3c-6. The runbook, the notice and the inventory

**Runbook (3c-ii):** "One workout" and "One typed item" open with the program case's sentence
(`:3254-3265`): when every check reads 0, run the script, in a sitting of its own under step 2's
rules, with this section's 3-day restore branch cut first, **unless the removal follows an athlete
erasure within 4 days**, which cuts none (`:3025-3027`, `:3519-3521`; C8). A non-zero own check goes
back to the household; a non-zero foreign check is `held: maintainer` (R3c-0). The hand transaction
stays for the told-and-accepted own case only. The workout case's lock sentence is corrected
(R3c-1). `:2577-2580`, `:3093-3095` and `:3537-3538` stop saying "manual until 3c". **3c-iii:** the
Q12 section runs `rename-item`; its picker workaround, its hand `UPDATE`s and its psql-history note
go, its stops stay as the runbook's account of what the script checks (widened as R3c-4 says), and
it says a per-household restore refuses on a rename. Step 5a's "clear that name" runs
`clear-copy-names` (`:2980-2982`), and the "One workout" case carries its kept copies' "clear that
name" answer.

**The 4-day branch rule** (Tech-Debt (Beta 1): "The runbook's 4-day new-branch rule names only a
program removal (step 5a), not a copy or item removal that follows an athlete erasure"), 3c-ii:
`:3025-3027` covers every removal that follows an athlete erasure, so step 5a's programs, and the
workout and item removals that step 1 recorded. Run more than 4 days after step 4, each cuts its own
branch and holds it 3 days.

**Notice and inventory** (V2, V1, V8), each sentence the maintainer's before its PR merges:

- **Whichever of 3c-ii and 3c-iii lands first:** `notice.md:361`'s record gains the household's
  identifier, whether the removal or rename ran, where, and how many athletes were told, for its own
  entries; the second adds its
  own if the first's sentence does not already cover them.
- **3c-ii:** a `notice.md:361` retention sentence (a refused removal is kept until the household
  answers, at most 30 days after it is asked again); `data-inventory.md:1302-1307`'s item entry takes
  `remove-programs`' fields and outcomes, and its "deleted at once on a refusal" becomes `refused:
asked again` (30 days) for an own refusal and `held: maintainer` for a foreign one; §8 gains a dated
  re-read line (`:26-64`), and `:1315` adds the workout grain's kept copies.
- **3c-iii:** `notice.md:326-328` offers "clear the name" as a third choice for a kept copy, and a
  `notice.md:361` retention sentence (an answer to clear a name is kept until the name is cleared or
  the copy is removed), unless the hold's PR (R3c-5) already carried it;
  §8 records the `cleared:` date and the uncleared-entry retention (R3c-5) and the rename entry's
  shape (R3c-4); `:1276` says a late clear cuts no branch.

### R3c-7. Migration (c)'s `workout_moves`

(c) adds `workout_moves.workout_id → workouts`, `NO ACTION` (`beta1-g1-chunk-1-migrations.md:418-446`),
an inbound edge on a `WORKOUT_GRAPH` table. R3b-8 already has (c) map it to a program check. **Whichever
of (c) and 3c-i lands second** maps it for the workout grain too (`moves`: a move of a listed workout
refuses, own or foreign), and R3c-8's catalog proof turns red until it does. Sent to the migrations
lane when 3c-i merges.

### R3c-8. Proofs and mutations

**Every refusal asserts the typed error's class, its `check`, its half (own or foreign) and the count,
in both modes.**

- **Catalog (3c-i):** the `satisfies` scope maps make a table added to `PROGRAM_GRAPH` a compile error
  for the workout grain (C5; a filtered deep-equal would be a tautology). Every FK into an
  `ITEM_GRAPH` table is from an `ITEM_GRAPH` table earlier in the walk, or its `conname` is in
  `ITEM_EDGES`, an exhaustive map to `ITEM_PREFLIGHT_CHECKS` (today: `entries_movement_id…` → `logs`,
  `prescription_targets_prescription_id…` → `targets`, `entries_prescription_id…` →
  `logged-against`); every check but `live` and `foreign-prescriptions` guards an edge, and those two
  guard the in-walk `prescriptions_movement_id…`, so they are P6d-only; the "in-walk keys are NO
  ACTION" assertion (`verify/erasure.ts:309-318`) is carried over, since the item walk deletes only H's
  prescriptions and B's must abort `23503`. The same for `WORKOUT_EDGES`. `verifyLocks` asserts each
  new grain's list is `['program_blocks', ...derived from the parent tables]`, with a lock-only scope
  `walkOf` cannot reach, and pins `replace-names.ts`'s locks from source; the advisory key equals
  `newItem`'s, read from `pg_locks` (`verify/program.ts:4437`) (D7).
- **Text columns (3c-iii, V5/D8):** an exact-set proof over every `text` column of the athlete-grain
  tables and H's program tables: each is searched by `rename-item`, or listed as excluded with a
  reason. A text column added later turns it red.
- **P6c, the workout (3c-i):** household A with W in a shared program, a sibling workout carrying its
  own target, session, entry and a copy in B (C6), a copy of W in the same program and one in another,
  a quantity and a week slot, and household B mirroring it; and a hidden W with hidden prescriptions,
  hidden slots and a hidden kept copy, the usual request. Removing W leaves zero rows of W in every
  `WORKOUT_GRAPH` table, every other row of A and B with the same row text, both copies with their link
  NULL and their name kept, and `copiesKept` their ids. Refusals, each planted alone and rolled back,
  each own then foreign: a target, a hidden session, a hidden entry, and a copy in B. An assignment
  added after the dry run refuses on the digest. `ErasureWorkoutNotInHousehold`: a legacy workout, B's
  workout, a mistyped id.
- **P6d, the item (3c-i):** M with a hidden prescription, its quantity, equipment and muscles rows;
  a sibling item of A's with a hidden prescription, a quantity and join rows, and a catalog row with
  join rows, all unchanged (D4); B's own item with the same slug. Refusals, own then foreign: an entry
  naming M (live, then hidden), a live prescription, B's prescription naming M, a target on M's hidden
  prescription, and an entry logged against it that names another movement.
  `ErasureItemNotInHousehold`: a shared-catalog row, B's item.
- **P6e, the rename (3c-iii):** every one of H's entries of M takes the new name, whatever its old
  spelling and whether hidden; B's entries and its item with the same slug are unchanged. Refusals: a
  catalog id, B's item and a mistyped id (D1); an empty, over-long, control-character and keyless name,
  a comma, an untrimmed name (X10); a slug taken in H, a catalog slug, a near-twin only `existingItem`
  finds (an alias), and M named so it would win over a catalog alias (X7); B's entry naming M
  (`held: maintainer`); each free-text kind, hidden program text included; the same slug with a
  different exact name on the digest (X4); a same-count swap of whose entry changes (X2); a re-run
  with the old name and no `EXPECT_RENAME_RERUN` (V6). A late old-spelling entry plus a note holding
  the new name: the re-run fixes the entry and the note does not stop it (C2/D3). Two connections, a
  log in flight then the rename, the rename then a log, and an amend against the rename in
  both orders, none aborting (X1, round 2's N1); they need a second real connection, so if `db:verify`'s
  PGlite cannot open one, they run in the embedded-Postgres integration tests. Errors carrying sentinel names in
  their message and cause, and a forced `23505`, print none of them (X6).
- **P6f, the copy names (3c-iii):** the listed copies lose their name, nothing else changes; a copy
  still linked, B's copy and a mistyped id refuse by position; one already cleared refuses with its own
  reason; a same-count list of other copies refuses on the digest (X3).
- **Entry proofs** (3c-ii, 3c-iii) through `withEnv`, as 3b-ii's: each variable missing or malformed,
  each beside another target variable; the preview, a preview with a check non-zero, and a copy on
  another host print counts only, and no digest and no apply values; first a successful `--apply`
  through the registry, then `--apply` without the pin, the total or the digest, and with a change
  since the dry run.

**Mutations:** erasure's blocks are full (860–869). 3c asks the desk for a block of 30 before 3c-i
opens. One mutation per check arm and half, per scope conjunct (not the composite-key-implied ones,
R3c-1), per lock list (one drops the block), per resolve conjunct, per restatement and per refusal the
entries add, each with its first red named in the PR, as 3b's table does. **Arm mutations already on
the shared join** (206, 833, 834, 844, 849, 864) go red first in 3b's P6 and P6b, so 3c-i regenerates
them, with 846 and 865 (call text) and 280-283 (helper and context), and names each first red again;
206's holds only while P6 runs before P6c (C6, C7).

### PR 3c's files

| Path                                                                           | PR        | Change | What                                                                               |
| ------------------------------------------------------------------------------ | --------- | ------ | ---------------------------------------------------------------------------------- |
| `packages/db/src/erasure/graph.ts`, `preflight.ts`, `erase.ts`                 | 3c-i      | EDIT   | the two grains, graphs, lock-scope map, edges, checks, errors and reports          |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts`                | 3c-i      | EDIT   | wording, `grainIssue` and `erasureRefusal` arms (the grain union compiles)         |
| `packages/db/scripts/verify/erasure.ts`, `scripts/mutations/`                  | 3c-i      | EDIT   | catalog, locks, P6c, P6d; mutations, and any patch on a rewritten line regenerated |
| `packages/db/scripts/corrections/registry.ts`, `erasure-gates.ts`, `README.md` | 3c-ii     | EDIT   | `remove-workout`, `remove-item`; target variables; digests                         |
| `packages/db/src/erasure/replace-names.ts`                                     | 3c-iii    | NEW    | `renameItem`, `clearCopyNames`                                                     |
| `packages/db/scripts/corrections/registry.ts`, `erasure-gates.ts`, `README.md` | 3c-iii    | EDIT   | `rename-item`, `clear-copy-names`, their gate skeleton                             |
| `packages/db/src/writers/day/row-steps.ts`, `log-row.ts` (contract-shapes)     | before    | EDIT   | the log path's name read `FOR KEY SHARE`, opt-in (erasure-28); not `amendRow`      |
| `packages/db/scripts/verify/erasure.ts`, `scripts/mutations/`                  | 3c-ii/iii | EDIT   | the entry proofs, text columns, P6e, P6f; mutations                                |
| `docs/runbooks.md`, `docs/privacy/notice.md`, `data-inventory.md`              | 3c-ii/iii | EDIT   | R3c-6                                                                              |
| `docs/features/erasure.md`, `docs/architecture.md`                             | each      | EDIT   | the grains (3c-i), the entries (3c-ii), the name replacements (3c-iii)             |
| this plan                                                                      | each      | EDIT   | as-built notes                                                                     |

**`ID-1`'s six keep-open items:** none touched. Operator scripts; no principal, no session, no
membership read; the scope is minted by `householdScopeByPublicId`; the adult and child counts read
`profiles.kind` as output, never as a permission; every check keys on rows, not on
`(household_id, profile)`. An athlete who later leaves with their history keeps the old text on their
logs: the `foreign` halves fail closed.

_Roadmap alignment (2026-12-10): advances `PRIV-3` 3c, the last of the runbook's hand removals that
touch no one's data; gates nothing (migration (c) does not wait on it, erasure-17); `RETIRE-1` and
`CLONE-1` are the in-app alternatives, not removals; checked against the private roadmap; nothing to
add here._

### Alternatives considered (3c)

- **Script the told-and-accepted case too** (erasure-26 option 2): the household's own targets
  deleted and its logs unlinked, with a digest over those rows so consent binds the apply. It would
  leave no hand transaction for a workout, but it needs a counted-and-consented kind of check beside
  the refusals and a digest over other people's rows. Not taken: one rule for all three scripts, and
  the alternative offered first keeps that case rare.
- **A list of workouts or items per run**, as `remove-programs` takes: one ledger entry has one
  target, and a household asks for one at a time. A second run costs a minute.
- **The item removal also handling Q12**: two different writes with different consent (Q10 refuses
  what Q12 rewrites). Kept apart.
- **A digest over each removed row's contents** (X5): catches an in-place edit inside the target,
  which the household asked to remove anyway; 3b-ii declined it for the same reason.

### Review-response log (refresh · PR 3c)

Round 1 at `6796750c`: Fable db-safety (D), privacy (V) and correctness (C), and one Codex read (X).
P0 0 · P1 15 distinct (Codex's three P0s held at P1: each changes only the household's own rows, after
its own request, before any code exists). Every P2 and NIT below is one sentence of plan text, so it
is folded in rather than filed (rule/review-leftovers); nothing goes to the Tech-Debt sheet from this
round beyond the row R3c-2 already names for 3c-i.

| Finding                                                                                | Sev     | Verdict      | Where it went                                                                |
| -------------------------------------------------------------------------------------- | ------- | ------------ | ---------------------------------------------------------------------------- |
| X1 = D2, C "also": a log in flight                                                     | P1      | holds        | R3c-4 "A log in flight"; erasure-28: contract-shapes' PR; P6e two-connection |
| X2: whose logs change not bound                                                        | P1      | holds        | R3c-4 restatement digest over entry ids; "Who is affected"; P6e swap         |
| X3 = D6b, V1: copy list and its ledger                                                 | P1      | holds        | R3c-5 digest, read-back, `cleared:`, retention; P6f                          |
| X4 = D6a: digest over the slug                                                         | P1      | holds        | R3c-4 restatement hashes the exact name; P6e                                 |
| X5: in-place edit inside the workout                                                   | P1      | rejected     | 3b-ii precedent; R3c-3 and Alternatives; the assignments are bound (V3)      |
| X6 = V7: text through the runner                                                       | P1      | holds        | R3c-4 gate skeleton and `redactedFailure`; R3c-3; P6e sentinel proof         |
| X7: target masks a catalog alias                                                       | P1      | holds        | R3c-4 M removed before `existingItem`; P6e                                   |
| X8: dry run with a blocker                                                             | P1 → P2 | held, folded | R3c-3 "no digest and no apply values"; entry proofs                          |
| X9: composite-key-implied conjuncts                                                    | P1 → P2 | held, folded | R3c-1 graph; R3c-8 mutations                                                 |
| X10: name checks weaker than the app's                                                 | P2      | folded       | with C3                                                                      |
| V2: entry shape; notice                                                                | P1      | holds        | R3c-3 entry; R3c-4 ledger; R3c-6 notice and inventory                        |
| V3: telling not bound to the apply                                                     | P1      | holds        | R3c-1 assignments; R3c-3 digest; R3c-4 counts                                |
| V4: own and foreign merged                                                             | P1      | holds        | R3c-0 halves; every check; P6c, P6d                                          |
| V5 = D8: free-text search and drift                                                    | P1      | holds        | R3c-4 search widened; R3c-8 text-column proof                                |
| V6: old name pasted as the new                                                         | P2      | folded       | R3c-4 re-run; P6e                                                            |
| V8: notice and inventory undercounted                                                  | P2      | folded       | R3c-6; R3c-5 "No branch"                                                     |
| D1: M not resolved inside H                                                            | P1      | holds        | R3c-4 resolve; P6e                                                           |
| C1 = D5: block lock outside the graphs                                                 | P1      | holds        | R3c-1 lock-scope map; R3c-2; R3c-8 `verifyLocks`                             |
| C2 = D3: re-run refused, count undefined                                               | P1      | holds        | R3c-4 `IS DISTINCT FROM`, spelling without the new name, re-run; P6e         |
| C3: name checks and near-twin placement                                                | P1      | holds        | R3c-4 `newItemSchema`, check after the lock, `library`; P6e                  |
| D4: item owner check, sibling fixture                                                  | P2      | folded       | R3c-2 `ITEM_OWNER`; P6d                                                      |
| D7: rename's locks unordered, unpinned                                                 | P2      | folded       | R3c-4 entries by id; R3c-8 `verifyLocks`, `pg_locks`                         |
| C4: two `foreign` shapes                                                               | P2      | folded       | R3c-2 `foreign-prescriptions`; R3c-4 `movementRefsIntoHousehold`; R3c-0      |
| C5: two catalog proofs cannot fail                                                     | P2      | folded       | R3c-1 `satisfies`; R3c-8 edge assertions                                     |
| C6: fixtures the mutations need                                                        | P2      | folded       | P6c sibling and hidden W; R3c-8 regenerated patches                          |
| C7: `programRefsRows` at a cost                                                        | P2      | folded       | R3c-1 checks; R3c-8 patch list                                               |
| C8: runbook and split loose ends                                                       | P2      | folded       | R3c-0 derived target list; R3c-4 gate skeleton; R3c-5; R3c-6 branch rule     |
| D NITs: create replay; saveWorkout wait; `FOR NO KEY UPDATE`; `23505`; one-target rule | NIT     | folded       | R3c-1 "Left as it is"; R3c-2 lock; R3c-5; R3c-4; R3c-4 input                 |
| C also: `instanceof` chain; `updated_at`                                               | NIT     | folded       | R3c-1; R3c-4 apply                                                           |

Round 2 at `19cbb323`, the same three Fable lenses on the fix diff only (Codex's findings
re-checked by them). Every round-1 finding closed; two new P1s, both holding, and nine P2s or notes,
each a phrase or a sentence, folded:

| Finding                                                                             | Sev  | Verdict | Where it went                                                                                            |
| ----------------------------------------------------------------------------------- | ---- | ------- | -------------------------------------------------------------------------------------------------------- |
| db-safety N1 = correctness N1: the name lock deadlocks `amendRow`                   | P1   | holds   | R3c-4 "A log in flight": opt-in on `logRow`'s read only, as erasure-28's answer requires; P6e amend case |
| privacy N1: notice false in the allowed order; new retentions only in the inventory | P1   | holds   | R3c-0 order; R3c-6 first-lander carries `:361`, a retention sentence per PR                              |
| privacy N2: "clear the name" answers expire before 3c-iii                           | P2   | folded  | R3c-5, proposed hold, the maintainer's                                                                   |
| privacy N3: uncleared entry with no exit; mixed refusal                             | P2   | folded  | R3c-5 exit; R3c-0 foreign wins                                                                           |
| privacy N4: retention sentences read as decided                                     | P2   | folded  | R3c-0, R3c-4 ledger, R3c-5 marked _proposed_                                                             |
| db-safety N2: `FOR UPDATE OF entries`                                               | P2   | folded  | R3c-4 apply                                                                                              |
| db-safety N3: `workouts`' own `block_id = B`                                        | P2   | folded  | R3c-1 graph                                                                                              |
| db-safety: `put-on.ts`; the `FOR SHARE` alternative                                 | note | folded  | R3c-1 assignments, the _Unverified_ resolved                                                             |
| correctness N2: replay cannot match the entry-id digest                             | P2   | folded  | R3c-4 ledger: fresh dry run, name compared                                                               |
| correctness: digest id; `EXPECT_RENAME_RERUN` with another name; "new grain's"      | note | folded  | R3c-4; R3c-8                                                                                             |

Round 3 at `fcac3bca`, db-safety and privacy on round 2's two fixes only. Both closed. db-safety: no
new finding. Privacy: one new P1 the N2 fold opened, which holds; the review cap (3) is reached with
it, so its re-check waits on the maintainer (rule/review-caps):

| Finding                                                           | Sev  | Verdict | Where it went                                      |
| ----------------------------------------------------------------- | ---- | ------- | -------------------------------------------------- |
| privacy R3-1: the proposed hold starts before its notice sentence | P1   | holds   | R3c-5: hold, notice and inventory in one PR; R3c-6 |
| privacy R3-2: two notice sentences narrower than the plan         | P2   | folded  | R3c-6                                              |
| db-safety: the two-connection proof's harness                     | note | folded  | P6e                                                |
| db-safety: `take-off.ts:41`                                       | NIT  | folded  | R3c-1                                              |

Round 4 at `320f0154` (pr/1006/caps raised the cap to 4), privacy on round 3's fix only: R3-1 and
R3-2 closed, P0 0 · P1 0. One new P2, folded (one clause): if the hold's PR has not merged by
2026-12-17, the entry is deleted at 7 days 6 hours, as the notice says. The five retention choices
were then decided by the maintainer (lane/erasure/3c-retention), so their "proposed" marks are gone.

### As built · 3c-i (2026-12-11)

- **The lock statement is unchanged.** `db:verify` pins it and `lockOrderOf`'s first three arms from
  the source, so `LOCK_SCOPES` reaches the lock through `lockOrderOf` and `rowsFor`: the workout and
  item grains' block is a lock-only scope `walkOf` never reaches. The household, athlete and program
  lock orders are byte-identical. `verifyLocks` pins each new grain's list as `program_blocks`, then
  the grain's tables, and P6c and P6d pin which blocks the lock-only scope takes.
- **The program grain keeps one half.** The own and foreign halves are the workout and item grains'
  (`workoutRefsRows`, `itemRefsRows`); `programRefsRows`' program form and `remove-programs` are
  unchanged. `ErasurePreflightRefused` gains an optional `half`; without one its text is 3b's.
- **`preflightNotes` prints no halves yet**: the entries are 3c-ii's.
- **Two proofs beyond R3c-8**, each added because a mutation stayed green without it: a target
  replaced between the resolve and the lock (PGlite has one connection, so a proxy deletes the row and
  writes one with the same `public_id` before the core's first `FOR UPDATE`; mutations 889, 890), and
  `ITEM_GRAPH`'s scopes read alone, before the core's household conjunct (mutation 895).
- **Mutations 870–899** (board, 2026-12-11), every one red on its `.expect`; 206, 833, 834, 844, 846,
  849, 864 and 865 regenerated with their first reds unchanged. 896's added statement also sets a
  `pattern`, since a `movements` CHECK requires one when `household_id` is null. **Not covered, the
  block being full:** an `ITEM_EDGES` entry removed (the same `grainEdges` check 899 proves for
  `WORKOUT_EDGES`), `movements`' exactly-1 (898 proves `workouts`'), the remaining scope conjuncts one
  by one (893 and 894 prove one each), and `halfRefused`'s loop order (885 proves the halves' order).
  Filed as a Tech-Debt (Beta 1) row.
- **Round 1 (#1055, 2026-12-12):** four findings held at P1 and were fixed here. (1) `openAssignmentsOn` reads
  the household's own athletes only, so another household's open assignment on the program is in
  neither `onProgram` nor `assignments` (a P6c plant). `assignments` is digest input, never printed or
  ledgered as a list. **Whether a foreign open assignment refuses is 3c-ii's decision**: R3c-1 has no
  `assignments` arm, and R3c-0 says a foreign row is the maintainer's. The hand case has the same gap
  (`runbooks.md`, "There is no assignment arm"). (2) Hidden `logged-against` (and target) plants, so a
  `deleted_at` filter on those arms turns P6d red. (3) P6c and P6d assert the ids each `FOR UPDATE`
  returns in a clean removal, so a lock-only scope that locks nothing turns red. (4) Mutations 893 and
  894 are re-cut to their scope hunk alone, so the owner check is their first red, as 830's is. The
  rest went to Tech-Debt (Beta 1): the two-statement halves and the kept copy's household under a lock
  (no writer moves a profile or a workout today), and `ITEM_EDGES`' two `entries` keys. The Tech-Debt
  row of uncovered mutations was widened to the full list, the two `prescriptions` scopes first.

### As built · 3c-ii (2026-12-12)

- **Names:** `remove-workout` and `remove-item` on `runHouseholdErasure`; target variables
  `ERASE_REMOVE_WORKOUT` and `ERASE_REMOVE_ITEM` in `ERASURE_TARGET_ENV`; digests
  `EXPECT_REMOVE_WORKOUT` and `EXPECT_REMOVE_ITEM`. Every entry's one-target rule is now derived from
  `ERASURE_TARGET_ENV` in both directions (C8), which regenerated 839 and 869.
- **The item report gained `prescriptions`**, the ids of the hidden workout items naming the item,
  read through `rowsFor` under the lock: digest input only, never printed.
- **`removalDigest` builds on a private `idsDigest(groups)`**, the same construction and output; 868
  was regenerated, its first red unchanged.
- **A blocked dry run prints counts only** (beyond R3c-3): no id block, no digest and no apply values,
  and the summary ends in `BLOCKED_SUMMARY`, so no apply values are ever copied from a run `--apply`
  would refuse. The halves print in both modes (`pre-flight checks (own/foreign): …`); the
  `--apply WILL refuse` line names the foreign half alone when both are non-zero.
- **The entry proofs run last in `verifyErasure`**, so no earlier mutation's first red moves.
- **The ledger entry holds no digest.** R3c-3 lists "the digest" among its fields while saying it
  takes `remove-programs`' shape, whose entry holds none (`runbooks.md` → "The ledger, at item
  grain"). Kept to `remove-programs`' shape: the digest is a check between two runs of one sitting,
  not a record.
- **Mutations 900–916** (board, 2026-12-12), each red on its `.expect`; 917–929 unused.
- **Another household's athlete assigned to the workout's program refuses** _(maintainer,
  2026-12-12)_, closing what 3c-i left open: the workout grain gains an `assignments` check, foreign
  only, `held: maintainer` (R3c-0's one rule). It is `programRefsRows`' program arm narrowed to the
  workout's block, so the two grains cannot select assignments by different rules, and it counts an
  open, closed or hidden assignment alike: the ruling names an open one, and every foreign
  assignment is the same state no app path makes (`putOn` refuses an athlete outside the
  household), so the check fails closed rather than deciding which is harmless. The household's
  own athletes on the program stay counted and told (`on the program:`), never refused (R3c-1). It
  guards no foreign key (the walk deletes no assignment), so the catalog proof lists it as
  `edgeless`, as the item's `live`. P6c plants an open, a closed and a hidden one alone, and one
  beside an own target (the foreign one wins); 915 drops the arm and 916 counts the household's own
  athletes in it. The runbook's STOP 1 gained the same arm.
- **Round 1 (#1076, 2026-12-12):** four P1s held, all in the runbook. (1) Report (3) selects the
  copies' `public_id`, which is what the dry run prints and the ledger records. (2) A workout copy's
  "clear that name" is not asked until 3c-iii, as R3c-6 places it, so no workout entry waits on an
  answer with no end date. (3) Who to tell on an own `targets` refusal is that case's STOP 1 `target`
  arm, and (4) on an item's own `targets` or `logged-against` refusal it is STOP 4's two arms, scoped to
  the household, so the hand transaction is never consented to blind. One-line P2s were folded: the
  notice's wording, the item's hidden-items count (it counted live ones on a blocked dry run), the
  deadlock and lock-timeout lines, the item's two fenced blocks, and the one-target sentences. The
  proof gaps went to Tech-Debt (Beta 1).

## Goal

Today a household deletion is a hand-typed procedure in [runbooks.md](../runbooks.md) → "Delete a
household and everyone in it (PRIV-1)" (`runbooks.md:1254-1756`): eight pre-flight queries and nineteen
DELETEs. The dry run, the check that the target is production, and the transaction all rely on the
operator's care. **Its order is proved by nothing.** _(History, before PR 1: P2 proves it now; see
§ Refresh · PR 2b, "Superseded elsewhere".)_ The row (`plan.md:2316-2318`) and the runbook
(`:1615`) describe a `db:verify` proof of it that does not exist; only steps 13→14
(`verify.ts:7377-7420`) and 9a→9b (`verify/schema.ts:873`) are checked. The athlete erasure is better
off: step 5 proved its list against the catalog and pinned the runbook to it
(`verify/schema.ts:2419-2436`), but it is still typed by hand.

This plan does four things:

1. **One committed list of per-household tables**, `HOUSEHOLD_GRAPH`, with the athlete-grain tables
   marked. Both erasures and `OPS-3`'s restore read it, and `db:verify` proves it against the live
   catalog: its tables, their order, which of them hang off `profiles`, and which foreign keys into it
   do not abort. Step 5's list becomes a filter of it.
2. **A delete core typed `OwnerScope`.** It locks every parent row, re-runs every pre-flight inside
   the transaction, and deletes in graph order. Any surprise fails closed.
3. **`erase-household`**, a dry-run-first correction over the core. It refuses on every precondition
   it can check mechanically and prints the rest as a checklist.
4. **`erase-athlete`**, the same for step 5's procedure, at athlete grain.

## Acceptance

From the row, verbatim: _"Wraps runbooks.md's procedure so the dry run, the target-host print and the
one-transaction wrapper come from a runner rather than an operator's care … no household id may be
committed … The `db:verify` proof is the point, not the polish: it is the only thing that catches a
19th per-household table escaping the runbook's hand-maintained delete order."_ (There are 19 now; the
proof catches the 20th.)

Done when:

- **PR 1.** `db:verify` fails, and a committed mutation proves it can, when:
  - a `public` base table is in neither `HOUSEHOLD_GRAPH` nor `REFERENCE_TABLES`, or in both;
  - a foreign key points into the graph from outside it, or a child is listed after its parent;
  - the athlete-grain set differs from the tables reachable from `profiles` (step 5's existing
    assertion, now fed by the graph);
  - a foreign key into the graph whose delete rule is not `NO ACTION` is missing from a committed
    allowlist that maps each one to its pre-flight;
  - a row of household A is also matched by household B's predicates, or a planted row is matched by
    any household but its own (P7).
- **PR 2a.** `db:verify` runs the core on a fixture with a row in every graph table (hidden rows
  included) beside a second household K. Each graph table loses exactly H's rows; K's id sets, the
  reference tables and the global `movements` rows are unchanged. Each pre-flight (a)–(h) refuses,
  **naming itself**, and rolls back.
- **PR 2b.** `db:correct erase-household` reads its target through a hidden prompt into
  `ERASE_HOUSEHOLD_PUBLIC_ID`. Its dry run prints the per-table counts, the pre-flight results, the
  household's Clerk ids under a privileged heading (each marked if it holds a live membership
  elsewhere), and the checklist. It writes nothing and never prints the target id. With `--apply` it
  refuses unless every gate passes, then calls the core. The runbook's hand SQL for steps 2–5 is
  replaced by commands.
- **PR 3.** `erase-athlete` takes **both** a household id and an athlete id, refuses an athlete
  outside that household, and runs the core at athlete grain. Step 5's runbook SQL is replaced the
  same way.
- **Throughout.** Nothing in the repo ever holds a real household or profile `public_id`. The erasure
  entries' Applied cells read **"standing — never dated"**: with one or two households, a date alone
  identifies one.

## Retention items: what this plan covers

`plan.md:2329-2339` lists three items:

| Item                                                 | Where                                                                                                                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Hard delete on request, per athlete and household | PRs 2a/2b (household), PR 3 (athlete)                                                                                                                                                       |
| 2. The purge window `N`                              | **PR 4, a deferred section of this plan.** ADR 0008 sets `N` "in that row's plan". Built after `V1-9b` B1-3                                                                                 |
| 3. What a departed household's data becomes          | The ledger half is in PR 2b: a `grain` field, the preview reset, and the core as the replay `OPS-3` calls. The policy half (a household that leaves **without asking**) is open question Q3 |

The retention bullet's re-statement for ADR 0009 is unchanged from the first draft and is in this PR's
`plan.md` edit.

## Design decisions

### D1. The target arrives through the environment, read by a hidden prompt, not a flag (Q1)

Three places say the deletion needs a `--household` flag: the row (`plan.md:2311-2313`), README rule 8
(`corrections/README.md:34-44`) and `beta-1.md:505-507`. They predate `household-claim-2026-10-25`,
which takes its targets from the environment for reasons the maintainer recorded
(`registry.ts:697-705`), one being that _"a command line is broadly visible via `ps`, while its
environment is readable only by its owner"_. That matters more for the id of a family that has asked to
be erased.

- **The runbook reads each value with `read -rs`** and passes it inline, never `export`ed, then
  `unset`s it. Shell history holds only the variable names.
- **There is no argv change.** The runner changes only for output (D4).
- **The names are one `as const` map in the erasure module**, and differ from the claim's
  `HOUSEHOLD_PUBLIC_ID`, so a value left over from a claim never reaches an erasure.
- If Q1 says flags instead, that becomes a PR 0: `node:util` `parseArgs` in strict mode, declared
  `targets` per entry, and the claim converted at its call sites.

README `:80-83` commits _"PRIV-3 converts this entry to flags … so the repo does not keep two
operator-input channels"_. The goal, one channel, is met under the env answer; the means is not. PR 2b
replaces the commitment with a **dated Amendment block**.

### D2. One directory, one guide: `packages/db/src/erasure/`

```text
packages/db/src/erasure/
  graph.ts      HOUSEHOLD_GRAPH, REFERENCE_TABLES, ATHLETE_GRAPH, the FK delete-rule allowlist   (PR 1)
  preflight.ts  one join fragment per shape, exposed as a census and as (scope, athlete?)       (PR 2a, 3)
  erase.ts      the core                                                                          (PR 2a, 3)
docs/features/erasure.md   owns that directory and scripts/verify/erasure.ts                 (PR 1)
                           + scripts/corrections/erasure-gates.ts(+test), with the file        (PR 2b)
```

`check-feature-guides.mjs:74-94` charges a file to its most specific owner, so this guide, not
`write-path.md`, owns the erasure's own files. It carries the invariants that live between them: graph
order follows the FK catalog, the `AND` predicates, pre-flights under the parent locks, never a
`deleted_at` filter, and the `OPS-3` interface. Outside it stay only the two new `ownership.ts` leaves
(`scope.test.ts:64-65` makes that the one module allowed to unwrap a scope) and the registry entries
(D4). The directory is **not** re-exported from the barrel; the Beta 1 self-serve deletion will add a
named export the way `src/index.ts:6-19` does.

```ts
// graph.ts — shape, not final code.
export type HouseholdGraphTable = {
  table: PgTable & { id: PgColumn }; // name via getTableConfig(table).name, never re-typed
  grain: 'athlete' | 'household'; // GRAIN, one `as const` in this module
  /** The rows to erase. `athlete` (a profile public_id) narrows an athlete-grain table to one
   *  profile *inside* the scope. NEVER a `deleted_at` conjunct (corrections README rule 8). */
  householdRows: (scope: HouseholdScope, athlete?: string) => SQL;
};
export const HOUSEHOLD_GRAPH: readonly HouseholdGraphTable[]; // order = runbooks.md:1570-1590
export const REFERENCE_TABLES: readonly PgTable[];
export const ATHLETE_GRAPH = HOUSEHOLD_GRAPH.filter((t) => t.grain === GRAIN.athlete);
/** Every FK into the graph whose delete rule is not NO ACTION, and what makes it safe. */
export const NON_ABORTING_EDGES: readonly { fk: string; guard: 'cascade' | 'e' | 'f' | 'g' }[];
```

The predicate is named `householdRows`, not the first draft's `rowsOf`, which `verify/harness.ts:191`
already exports to every verify module (passed back to `OPS-3`, which cited `rowsOf`).

_(History: the graph as first planned. The shipped graph has 21 tables; [the erasure
guide](../features/erasure.md) → The map.)_ **The 19 entries, in order**, with the leaf each predicate is built from:

| #   | Table                               | Grain     | `householdRows(H)`                     | Leaf                                     |
| --- | ----------------------------------- | --------- | -------------------------------------- | ---------------------------------------- |
| 1   | `entry_set_quantities` :567         | athlete   | entry_set ∈ entry_sets of 3            | via 3                                    |
| 2   | `entry_sets` :493                   | athlete   | entry ∈ 3                              | via 3                                    |
| 3   | `entries` :324                      | athlete   | profile ∈ 17                           | `profilesIn`                             |
| 4   | `supersets` :957                    | athlete   | session ∈ 5                            | via 5                                    |
| 5   | `sessions` :861                     | athlete   | profile ∈ 17                           | `profilesIn`                             |
| 6   | `day_readiness` :1003               | athlete   | profile ∈ 17                           | `profilesIn`                             |
| 7   | `ramp_targets` :1034                | athlete   | profile ∈ 17                           | `profilesIn`                             |
| 8   | `prescription_targets` :1433        | athlete   | profile ∈ 17 **AND** prescription ∈ 10 | `profilesIn` + via 10                    |
| 9   | `prescription_quantities` :1379     | household | prescription ∈ 10                      | via 10                                   |
| 10  | `prescriptions` :1248               | household | block ∈ 15                             | `programBlockInHousehold` (`:284`)       |
| 11  | `block_day_workouts` :1182          | household | block ∈ 15                             | `programBlockInHousehold`                |
| 12  | `workouts` :1125                    | household | block ∈ 15                             | `programBlockInHousehold`                |
| 13  | `program_assignment_weekdays` :1564 | athlete   | assignment ∈ 14                        | via 14                                   |
| 14  | `program_assignments` :1511         | athlete   | profile ∈ 17 **AND** block ∈ 15        | `profilesIn` + `programBlockInHousehold` |
| 15  | `program_blocks` :1068              | household | `household_id` = H                     | `programBlockInHousehold`                |
| 16  | `movements` :763                    | household | `household_id` = H                     | `movementInHousehold` (`:231`)           |
| 17  | `profiles` :211                     | athlete   | `household_id` = H                     | `profilesIn`                             |
| 18  | `household_members` :175            | household | `household_id` = H                     | `householdMemberInHousehold` (new)       |
| 19  | `households` :123                   | household | `id` = H                               | `householdRowIs` (new)                   |

This is step 4's order renumbered (its 8a, 9, 9a–9d, 10–14). **Filtered to athlete grain it is exactly
step 5's `ERASE_ATHLETE`, in order** (`verify/schema.ts:2218-2237`; checked by hand, and confirmed by
the DB-safety and correctness lenses). Every athlete-grain predicate goes through one private
`profilesIn(scope, athlete?)` = `inHousehold(scope) [AND public_id = athlete]`, so a raw profile-id
subquery never escapes the capability.

⚠️ **The neighbouring leaves are traps:** `templateBlockIn` / `liveTemplateBlockIn` (`ownership.ts:561,
575`) miss legacy and hidden blocks, and `movementIsAvailableTo` (`:265`) is the `IS NULL OR` form
difference 3 forbids.

**Four deliberate differences from the runbook's text:**

1. **`prescription_targets` (8) is `profile ∈ H AND prescription ∈ H`, not `OR`.** `OR` could delete
   another family's row instead of hitting an FK abort. With `AND`, a straddling row is left behind and
   the `prescriptions` or `profiles` delete aborts with `23503`: fail closed.
2. **`program_assignments` (14) is `profile ∈ H AND block ∈ H`, not 9d's `OR`.** Same argument: a stray
   assignment of another family's child to H's block is left, and `program_blocks` aborts. Pre-flight
   (h) refuses it first.
3. **`movements` stays `= H`**, never `IS NULL OR` (`runbooks.md:1634`).
4. **With `athlete` set, the core walks only `ATHLETE_GRAPH`.** Household-grain predicates ignore
   `athlete`, so walking them would erase the whole household.

**PR 1 brings the runbook into line** so the text people type and the graph agree from that PR on:
step 4's rows 8 and 9d become `AND` (two lines), and `:1615`'s claim of a proof is corrected to cite
P1/P2 for the graph and say the runbook table is replaced in PR 2b. No pin is added for a table PR 2b
deletes.

**Step 5's list becomes a filter.** PR 1 replaces `ERASE_ATHLETE` (`verify/schema.ts:2218-2237`) with
`ATHLETE_GRAPH`. `eraseAthlete` and `athleteCounts` stay as **interim** verify helpers generated from
it, and are deleted in PR 3, when step 5's sibling proof runs through the core instead (P6). Two
details of step 5's fixture must change with it: its prescription is taken `ORDER BY id LIMIT 1` from
the whole table (`verify/schema.ts:2945-2949`) and must be pinned to household A's blocks, or the `AND`
leaves it; and its "no row remains" check counts with the eraser's own predicates (`:3094-3098`), so P6
measures by raw `profile_id` instead.

`OPS-2` D10 planned to move `ERASE_ATHLETE` into an importable module. **PR 1 is that module**, so
`OPS-2` PR 2 imports `ATHLETE_GRAPH`. Its "refuses if any count is non-zero" must skip the `profiles`
row, which is the target itself (passed back to `OPS-2`).

**The interface for `OPS-3`:**

- `HOUSEHOLD_GRAPH`, walked forward to extract and reversed to re-insert.
- The restore target must already hold `REFERENCE_TABLES` **and every `household_id IS NULL`
  `movements` row that H references**.
- **The ledger replay** re-runs the core at each ledger entry's `grain` before serving the data. An
  athlete entry records only the profile `public_id` (`runbooks.md:1908-1912`), so the replay resolves
  the household **from the restored profile row**. No ledger field is added, and nothing pins an
  athlete to a household.

  > ⚠️ **Refreshed 2026-12-05:** § "Refresh · PR 3" (R3-10, erasure-9 Q2) adds the requesting
  > household's `public_id` to the athlete's ledger entry, and the replay uses it, not the restored
  > profile row; a replay after a move refuses.

- **`OPS-3`'s problems, not solved here:** identity columns (`OVERRIDING SYSTEM VALUE`), `public_id` and
  `client_id` collisions, re-applying the purge. The first draft's "a seed-id restore must replace its
  own tombstone" is **void**.

### D3. The core is `src/erasure/erase.ts`, typed `OwnerScope`

`scope.ts:67-70` promises that _"`PRIV-3`'s deletion inherit[s] the check by signature"_; the core keeps
it. The correction passes `ownerScope(householdScopeForScript(id))`, which returns `OwnerScope | null`
(`scope.ts:104`); `null` is a named refusal, never a crash. `household-scope-script.ts:25-31`'s caller
list gains the core and the `scripts/verify/*.ts` modules it already misses.

```text
eraseHousehold(exec, scope: OwnerScope, { athlete?, apply }) → ErasureReport
  BEGIN (one transaction, only when apply)
    SET LOCAL lock_timeout '5s'; SET LOCAL statement_timeout '60s'
    SELECT now(), pg_current_wal_lsn()      -- printed (D4); PGlite supports it (probed 2026-11-17)
    SELECT … FOR UPDATE on PARENT_TABLES' rows in the scope     -- derived, below
    pre-flights, H-relative (athlete grain: step 5's two)     -- non-zero → ErasurePreflightRefused
    count every walked table (count()::int, never rowCount)
    DELETE … RETURNING id, in graph order; each RETURNING length must equal its count
  COMMIT
```

**The lock set is derived, not listed.** `PARENT_TABLES` = every graph table that is the parent of a
foreign key (11 today: `households`, `profiles`, `sessions`, `supersets`, `entries`, `entry_sets`,
`program_blocks`, `workouts`, `prescriptions`, `program_assignments`, `movements`). P2 asserts the
derived set against the catalog, and a source pin asserts the mode is `FOR UPDATE`: `FOR NO KEY UPDATE`
does not conflict with the `KEY SHARE` an inserting child takes. At athlete grain the core locks the
same tables narrowed to P's rows (P's sessions, supersets, entries, assignments, profile) plus H's
`program_blocks` and `prescriptions` that P's rows reference. ⚠️ PGlite has one connection, so no proof
can show a concurrent insert waiting; the derivation and the pin are what is provable. A deadlock or
`lock_timeout` aborts the whole transaction, and the operator re-runs the dry run.

**Why the parents are locked first.** At READ COMMITTED each statement sees newly committed rows, so a
straddling row written after the re-check would otherwise be deleted or nulled silently. `FOR UPDATE` on
a parent conflicts with the `KEY SHARE` lock an inserting child takes, so no new reference to H's rows
lands while the transaction is open.

**The pre-flights, and which of them is the only guard.** Each refuses with a typed
`ErasurePreflightRefused { check, direction? }`, so P4 can tell a pre-flight from the FK backstop.

| Pre-flight (`runbooks.md`)                                  | If missed                                           | Backstop                 | Join today                                                      |
| ----------------------------------------------------------- | --------------------------------------------------- | ------------------------ | --------------------------------------------------------------- |
| (a) `prescription_targets` straddling, both ways :1408      | the `AND` leaves it, then `23503`                   | FK abort                 | `athleteRowsOnAnotherHouseholdsProgram` (`vs:2308`), one arm    |
| (b) an outside entry in H's session :1411                   | `23503` on `sessions`                               | FK abort                 | `strayEntriesInAthletesSessions` (`vs:2290`)                    |
| (c) an outside entry in H's superset :1413                  | `23503` on `supersets`                              | FK abort                 | the same                                                        |
| (d) ¬H → H movement :1421                                   | `23503` on `movements`                              | FK abort                 | `crossHouseholdMovementRefs` (`movement-ownership.ts:61`)       |
| (d) H → ¬H movement                                         | benign: passes                                      | —                        | the same                                                        |
| (e) another household's workout copied from H's :1435       | **`SET NULL` silently**; H's text left on their row | **none: the check only** | `crossHouseholdWorkoutCopies` (`vs:408`)                        |
| (f) another household's session naming H's workout :1447    | **`SET NULL` silently**; H's `workout_name` left    | **none: the check only** | `sessionsOnForeignWorkouts` (`vs:1167`)                         |
| (g) another household's entry naming H's prescription :1458 | **`SET NULL` silently**; H's snapshot left          | **none: the check only** | `entriesOnForeignPrescriptions` (`vs:1178`)                     |
| (h) an assignment across households :1471                   | the `AND` leaves it, then `23503`                   | FK abort                 | `assignmentsAcrossHouseholds` (`vs:2144`); the other arm of (a) |

(`vs` = `scripts/verify/schema.ts`.) **For (e), (f) and (g) there is no abort**, which is the first
draft's error corrected: the in-transaction re-check under the parent locks is what stops H's typed
text surviving in another family's rows. The set of such edges is exactly three today
(`schema.ts:392-394`, `:892`, `:1136`); P2's allowlist makes a fourth a red build.

**One join per shape, two views of it.** The joins above already exist and are proved to find planted
rows. Several are **censuses** over the whole database whose call sites assert "none anywhere"
(`vs:795, 868, 2786, 2854, 2882`), and `verify/day.ts:36-43` imports (f) and (g). So `preflight.ts`
holds one SQL fragment per shape and exposes it twice: the unscoped census (verify's existing exports
re-export it, so `day.ts` is untouched) and a `(scope, athlete?)` check built from the same fragment
plus `profilesIn` or the household filter. At athlete grain (b)+(c) is step 5's pre-flight 1 and
(a)+(h) is its pre-flight 2, so the athlete erasure uses the same functions, not a second set. (d)
follows the same rule inside `movement-ownership.ts`, whose header calls a second copy of that join a
defect (`:19`). The household shapes move in PR 2a; step 5's athlete-only helpers
(`blocksOnlyThisAthleteWasOn`, `othersOnTheseBlocks`) move only when their consumer lands (PR 3b), with
mutations 204 and 206.

**On a (d) ¬H→H refusal**, the runbook's repoint (`:1510-1516`) used to run inside the delete
transaction. Under the core it is its own guarded transaction first, by hand until `TEN-2c-1`
automates it; then the dry run is re-run. The refusal message names that path.

**No lock between erasure and restore.** `OPS-2` withdrew `SEED_HOUSEHOLD_WRITE_LOCK` and left any
such lock to these two tracks. Both are one operator's procedure, one transaction each, and the D4
checklist freezes merges to `main` for the duration. A restore and an erasure of the same household at
once is an operator error a lock would turn into a wait, not prevent.

**Checks that read zero by construction are not checks.** The first draft's final re-count is dropped.
In its place: each `RETURNING` length equals its pre-delete count, and the count of
`household_id IS NULL` `movements` rows is unchanged.

**Counts use drizzle `count()` or `::int`** (`movement-ownership.ts:67`). A raw `count(*)` comes back
from node-postgres as a string, and `'0'` would pass on PGlite but refuse on production.

### D4. What `erase-household` (PR 2b) enforces and prints

> ⚠️ **Refreshed 2026-12-03:** § "Refresh · PR 2b" supersedes this section's database gate, runner strings and printed checklist, and sharpens its seed-id and Clerk-id rows.

The entry sits in `registry.ts` with the others (`CORRECTIONS`, `:818`); its `run` calls
`src/erasure/`. The pure gates live in `scripts/corrections/erasure-gates.ts` with a colocated test.

| Guard                          | After PR 2b                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resolve by `public_id`         | `uuidSchema`, then an unfiltered `householdScopeByPublicId` (a hidden household is still erased). Not `requireLiveHouseholdScope`, whose error message carries the id (`registry.ts:96-102`)                                                                                                                                                                                                                                                                               |
| Right database                 | `correctionTargetUrl({ kind })` in `target-url.ts`, the one function that picks the database (`:4-18`), returns nothing under `kind: 'erasure'` without `DATABASE_URL_UNPOOLED`. The runner refuses on that, on `hasHostOverride` (`db-environment.ts:107`, exported by CAT-3 R0), and on `--apply` when `current_database()` names the preview (`namesPreviewDatabase`, `:122`). Messages use `DB_ENV_MESSAGE`'s builder (`:134`)                                         |
| **Seed id (precondition 2)**   | **Refuses** when the household's `public_id`, or a **live** profile's, is in `SEED_PUBLIC_IDS`: _"re-key first (`SEC-6`)"_. That is exactly `SEC-6`'s acceptance, "no committed constant equals a **live** production `public_id`" (`plan.md:1114-1116`). A hidden role-named fixture (`OPS-2` D10's) is erased like any row. The pure gate is unit-tested; a `db:verify` case proves the query feeding it                                                                 |
| Two targets in one environment | Refuses if `ERASE_ATHLETE_PUBLIC_ID` is set                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Pre-flight, lock, transaction  | The core (D3)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The rest                       | **A numbered checklist printed by the dry run**: `OPS-3` rehearsed, for an outside family only (Q7); **merges to `main` frozen and the last `migrate.yml` run green** (a merge mid-erasure would wedge its migration behind the row locks); the 7-day pause and re-confirmation; **a Neon restore branch cut immediately before `--apply`** (the printed LSN is extra precision: a missed branch can be cut at it within Neon's 6-hour window); Clerk deletion; the ledger |

`SEED_PUBLIC_IDS` is a set beside the constants in `packages/shared/src/seed-ids.ts` (✅ **created by RC**, #546, as CAT-3's R0 moved it; 2b reads it and does not add it), the pattern of
`MOVEMENT_SEED_PUBLIC_IDS` (`catalog-movements.ts:400-406`), with a `db:verify` assertion that every
household and profile row the seed writes is in it, so a fifth seed id cannot slip past. (A prefix test
was tried once and was wrong, `movement-ownership.ts:99-101`.)

**The Clerk ids.** `household_members` is unique on `clerk_user_id` only among live rows
(`schema.ts:190-195`), so one sign-in can be hidden in H and live in K (the "freed slot",
`runbooks.md:199-206`). Printing it for deletion would let the operator delete another household's
member. The dry run marks each id **yes/no: has a live membership elsewhere**, never which household,
and the checklist says not to delete those. Runbook step 0b has the same gap today; PR 2b fixes it
there too.

**The output never names the target**, nor a person. Drizzle 0.45.4's `DrizzleQueryError` puts the
bound parameters in its **message** (`Failed query: …\nparams: …`, `drizzle-orm/errors.js:10-13`), and
`correct.ts:107-114` prints `err.message`, `cause.message` and `err.stack`. So under `kind: 'erasure'`
the runner prints only an `ErasurePreflightRefused` or `ErasureTargetNotFound` (fixed text, the
pre-flight letter and a count) and, for anything else, only `cause.code` and `cause.constraint`. A unit
test feeds it a `DrizzleQueryError` whose params hold a UUID and asserts the output does not.

**Its own three runner strings** (`correct.ts:63-103`), following the `kind: 'report'` precedent
(`registry.ts:42-57`): dry run "would erase"; applied "erased; now do the checklist"; not found "NOT
FOUND — nothing erased (already erased, never here, or a mistyped id)", exit 0 on a dry run and
**non-zero under `--apply`**. The runbook makes a production dry run that **finds** the household a
precondition of `--apply`.

### D5. The Applied table and the rules

Unchanged. The entries are `erase-household` and `erase-athlete`, `issue: 'PRIV-3'`. README `:63-65`
gains a third Applied value, **`standing — never dated`**. Rule 6 gains "a standing entry is an
operation, not a record of a defect"; rule 8 the matching cross-reference; the `issue` docblock
(`registry.ts:41`) "or the row that owns a standing operation".

### D6. Seed ids: refused while live, re-keyed first (withdrawn: the tombstone)

`OPS-2`'s round-2 panel found that a tombstone contradicts the notice's _"permanently removed from the
database, not hidden"_ (`notice.md:275-276`), and that the first draft's scrub kept `birthdate`,
`avatar`, `pin_hash`, `kind` and timestamps. **The maintainer chose re-key first** _(2026-11-16)_. So:

- no tombstone writer, no `isSeedTombstone`, no proof P8, no notice or inventory change for one;
- a **live** seed-id target is refused (D4); `SEC-6` re-keys it first, and the family's rows are then
  hard-deleted like anyone's;
- old seed code run after such a deletion can at worst re-create role-named fixture rows under the seed
  ids, or throw: junk, not personal data, and `OPS-2`'s (its D8 and D10).

`SEC-6`'s plan owes `ID-1`'s "a `public_id` is the athlete's for life", for any re-key outside the fresh
start. _(Amended 2026-11-18.)_ At the fresh start no re-key runs; the seeded profiles' ids end once,
before any athlete identity is in use, and the starting athletes' notice sentence is changed by R2's
close-out ([plan](./priv-3-fresh-start-prep.md) D5), not by `SEC-6`.

### D7. The athlete erasure scripts step 5 (PR 3)

> ⚠️ **Refreshed 2026-12-05:** § "Refresh · PR 3" supersedes how this section is built (the core seam, the targets, the requester and seed gates, the pre-flights by letter) and splits PR 3 into 3-i and 3-ii; the policy below is unchanged.

Step 5 (`runbooks.md:1757-1910`) decided who may ask and the procedure _(maintainer, 2026-11-16)_. PR 3
turns its SQL into the core at athlete grain and **adds and restates no policy**:

- **The target:** `ERASE_HOUSEHOLD_PUBLIC_ID` **and** `ERASE_ATHLETE_PUBLIC_ID`, both by hidden prompt.
  The athlete must resolve inside that household with no `deleted_at` filter, or it refuses: step 2's
  "assert their household".
- **Who asked:** `ERASE_REQUESTER`, whose values are `HOUSEHOLD_ROLE.owner` and `PROFILE_KIND.adult`.
  Under the adult value it **refuses unless the profile's `kind` is `PROFILE_KIND.adult`**, step 2's
  assertion made mechanical. Unlike the first draft's `ERASE_CONFIRMED_ON`, which round 1 cut as
  theatre, it is checked against the database, not against the operator's word. The checklist **does
  not paraphrase** "Who may ask": it prints the runbook section's heading, a named constant in the gates
  module with a unit assertion that `docs/runbooks.md` contains it, and the instruction to follow it
  there, so nothing the maintainer decided (the household may cancel; for an adult, the
  owner confirms which profile is theirs, is told first and cannot cancel; the adult's copy goes to the
  adult) is restated in a second place.
- **Pre-flights:** (b)+(c) and (a)+(h) at athlete grain, the same functions as D3.
- **The report:** the dry run prints the blocks only P was on as `public_id`s under the privileged
  heading, for the household's keep-or-remove answer at the start of the pause.

  > ⚠️ **Refreshed 2026-12-05:** § "Refresh · PR 3" (R3-3) prints the blocks under their own heading,
  > not `PERSONAL_HEADING`.

- **Seed ids:** only the **target profile's** `public_id` is checked. An athlete added through the app
  in the seed household is erasable today (`notice.md:272-273`, `runbooks.md:1782-1785`), and stays so.
- **Sign-in:** an athlete erasure deletes no membership (`household_members` has no profile link,
  `schema.ts:175-186`) and prints no Clerk id, as step 0 and the ledger (`:1908-1912`) already say.

> ⚠️ **Refreshed 2026-12-08:** § "Refresh · PR 3b" supersedes how this paragraph is built.

**The optional program removal (step 4b) is PR 3b (Q6).** It runs as **its own guarded transaction
after the athlete erasure commits**, not inside it. The dry-run report cannot be recomputed after
the commit (P's assignments are gone), so what the correction checks is narrower and says so: each
listed block is **an H block with no assignment rows and no other references**; the others-check (`othersOnTheseBlocks`) loses its `profile_id <> P` arm. It walks graph rows 8–12 and 15
filtered to the listed blocks, under `FOR UPDATE` on those blocks, their workouts and their
prescriptions (`PARENT_TABLES` narrowed to the blocks, so the mode pin covers it), taken before the
re-checks with `SET LOCAL lock_timeout` and `statement_timeout`. It re-counts each to zero (the "removed, not hidden" proof for those
blocks), and reads `ERASE_REMOVE_BLOCKS` by hidden prompt. The core keeps two modes, and there is no
ordering trap before step 10. **Without 3b**, a household that answers "remove" means running the whole
athlete erasure by hand: 4b cannot follow a script that has already committed.

### D8. The fresh start's one-shot erasure (CAT-3 R0)

> ⚠️ **Refreshed 2026-12-03:** § "Refresh · PR 2b" supersedes "2b keeps `kind: 'erasure'` as planned here": 2b adds no `kind` either (R2b-3).

The seeded household is erased once, at the fresh start, by a dated entry with **no target**,
`erase-seeded-household-<date>`, through 2a's core. It refuses outside production and once the
household is gone, and its gate is pure and unit-tested. `erase-household`'s seed-id refusal (D4) and its
proof are **unchanged**: the one-shot entry does not call that gate, and no re-key runs first (K7
deletes the household, so a re-key would buy nothing). It redacts inside the entry, as RC's `create-household` does, adds no `kind` and leaves `correct.ts` untouched; 2b keeps `kind: 'erasure'` as planned here. **2b adopts RC's `corrections/redact.ts`** rather than writing its own (RC's plan). The design, its runbook (R1) and step 5's correction are in
[priv-3-fresh-start-prep.md](./priv-3-fresh-start-prep.md).

## File-by-file changes

Mutation numbers come from the block the FAM-1 board assigned to this track, **260–289** (2026-11-17),
taken in PR order. `verifyErasure` is a fifth module called **last** in `verify.ts:9864-9867` (**ruled 2026-11-17** by the roadmap thread, the harness owner since FAM-1 0c: one import and one
call, last, the block comment naming it; it deletes only its own fixture households or works inside
`rolledBack`; step 5's existing proofs are not moved out of `verify/schema.ts`; every edit to that file,
an `export` included, is lane A's to agree and the board's to order); last means step 5's assertions see an
athlete-grain defect first, so this plan's own mutations target household-grain tables and household
arms, and each `.expect` is confirmed by running `pnpm db:mutations` before it is committed.

### PR 1: `db/priv-3-1-household-graph` (about 420 lines, no migration)

| Path                                                                          | Change | What and why                                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/erasure/graph.ts`                                            | NEW    | `HOUSEHOLD_GRAPH`, `REFERENCE_TABLES`, `ATHLETE_GRAPH`, `NON_ABORTING_EDGES`, `GRAIN` (D2)                                                                                    |
| `docs/features/erasure.md`                                                    | NEW    | The guide (D2)                                                                                                                                                                |
| `packages/db/src/writers/ownership.ts`                                        | EDIT   | `householdRowIs`, `householdMemberInHousehold`. Lane A's file, `write-path.md`'s guide                                                                                        |
| `docs/features/write-path.md`                                                 | EDIT   | The two leaves                                                                                                                                                                |
| `packages/db/scripts/verify/erasure.ts`                                       | NEW    | P1, P2, P7, and `populateEveryGraphTable(exec, scope)` with its coverage guard, reusing step 5's builders (`mkKid`, `mkAssignment`, `mkTemplateBlock`)                        |
| `packages/db/scripts/verify.ts`, `verify/harness.ts:235`, `src/scope.test.ts` | EDIT   | The fifth module call; the harness's "four modules" text; `'erasure'` added to `scope.test.ts`'s by-name module list                                                          |
| `packages/db/scripts/verify/schema.ts`                                        | EDIT   | `ERASE_ATHLETE` → `ATHLETE_GRAPH`; step 5's fixture prescription pinned to household A's blocks (D2). Lane A's file                                                           |
| `packages/db/scripts/mutations/109-*.patch`                                   | EDIT   | Regenerated against `graph.ts`; same `.expect`                                                                                                                                |
| `mutations/NN-graph-forgets-a-table.*`                                        | NEW    | Drops `block_day_workouts` (household grain): P1 red                                                                                                                          |
| `mutations/NN-graph-parent-first.*`                                           | NEW    | Moves `workouts` before `prescriptions`: P2 red                                                                                                                               |
| `mutations/NN-edge-not-allowlisted.*`                                         | NEW    | Removes `sessions.workout_id` from `NON_ABORTING_EDGES`: P2 red                                                                                                               |
| `mutations/NN-predicate-drops-household.*`                                    | NEW    | Drops the household conjunct from row 15's entry **in `graph.ts`** (never the shared `programBlockInHousehold`): P7 red                                                       |
| `mutations/NN-pa-and-becomes-or.*`                                            | NEW    | Widens row 14 to `OR` only when `athlete` is unset: P7's straddle red                                                                                                         |
| `mutations/NN-pt-and-becomes-or.*`                                            | NEW    | The same for row 8: P7's target straddle red (109 widens by prescription at athlete grain, a different defect)                                                                |
| `mutations/README.md`                                                         | EDIT   | The rows; 109's file                                                                                                                                                          |
| `docs/runbooks.md`                                                            | EDIT   | Step 4's rows 8 and 9d to `AND`; `:1615` corrected; a pointer to the graph                                                                                                    |
| `docs/privacy/data-inventory.md` §1                                           | EDIT   | §1a's per-column table **stays** (it is the notice's evidence); one line says P1 proves its table set against the graph; a dated re-read                                      |
| `docs/architecture.md`                                                        | EDIT   | A flowchart: graph → core (locks, pre-flights, deletes) → the two corrections → ledger → `OPS-3` replay, with the athlete-grain tables marked. Copied into the PR description |
| changelog fragment                                                            | NEW    |                                                                                                                                                                               |

### PR 2a: `db/priv-3-2a-erase-core` (about 330 lines, more than half proofs; household grain only)

| Path                                                | Change | What and why                                                                                                                                                                                   |
| --------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/erasure/erase.ts`                  | NEW    | The core at household grain (D3); the `athlete` option arrives in PR 3                                                                                                                         |
| `packages/db/src/erasure/preflight.ts`              | NEW    | The fragments for (a)–(h); censuses and `(scope)` checks (D3)                                                                                                                                  |
| `packages/db/src/queries/movement-ownership.ts`     | EDIT   | (d)'s household-relative view, from the existing join                                                                                                                                          |
| `packages/db/src/writers/household-scope-script.ts` | EDIT   | "Who may call it". `write-path.md`'s guide                                                                                                                                                     |
| `packages/db/scripts/verify/schema.ts`              | EDIT   | The census helpers re-export from `preflight.ts`; call sites and `day.ts` unchanged. Lane A's file                                                                                             |
| `packages/db/scripts/verify/erasure.ts`             | EDIT   | P3, P4, P5, on households built for each proof                                                                                                                                                 |
| `packages/db/scripts/verify.ts`                     | EDIT   | **Proof (5) at `:7377-7420` is deleted**: P2's allowlist (which names `household_members`' NO ACTION FK by omission) and P3 subsume it                                                         |
| `mutations/{201,205}-*.patch`                       | EDIT   | Regenerated against `preflight.ts`; same `.expect`                                                                                                                                             |
| `mutations/NN-erasure-respects-soft-delete.*`       | NEW    | Adds `isNull(entries.deletedAt)` in `erase.ts`'s walk, **only when `athlete` is unset**, so step 5 cannot see it once PR 3 routes through the core: P3 red (wrapped in `assert.doesNotReject`) |
| `mutations/NN-erasure-skips-preflight-{e,f,g}.*`    | NEW    | Three: each drops one `SET NULL` check, so P4's planted pointer is nulled, not refused                                                                                                         |
| `mutations/NN-erasure-skips-preflight-h.*`          | NEW    | Drops (h): the FK still aborts, but P4 asserts `check: 'h'`, so it goes red                                                                                                                    |
| `mutations/NN-households-row-filters-hidden.*`      | NEW    | Adds `isNull(households.deletedAt)` to row 19: P5, measured by raw id, red                                                                                                                     |
| `mutations/NN-lock-mode-weakens.*`                  | NEW    | `FOR UPDATE` → `FOR NO KEY UPDATE`: the source pin red                                                                                                                                         |

### PR 2b: `db/priv-3-2b-erase-household` (about 230 lines of code, plus the runbook rewrite)

> ⚠️ **Refreshed 2026-12-03:** § "Refresh · PR 2b" supersedes this table ("PR 2b-i's files" and "PR 2b-ii's files").

| Path                                                                                  | Change | What and why                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/corrections/registry.ts`                                         | EDIT   | The `kind` union and the `erase-household` entry; `householdScopeByPublicId` is R0's (reused); the claim docblock (`:697-705`) as an Amendment                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/corrections/erasure-gates.ts` + `.test.ts`                       | EDIT   | R0 creates it; 2b adds the general seed-id gate, two targets and the redacted output                                                                                                                                                                                                                                                                                                                                                              |
| `packages/db/scripts/correct.ts`                                                      | EDIT   | `kind: 'erasure'`: the three strings and the redacted catch                                                                                                                                                                                                                                                                                                                                                                                       |
| `packages/db/scripts/corrections/target-url.ts` + `.test.ts`                          | EDIT   | `correctionTargetUrl({ kind })` and `targetIsLocalOrPreview()` are R0's (reused); `correctionTargetHost()` extracted from `correct.ts:47-53`                                                                                                                                                                                                                                                                                                      |
| `packages/shared/src/seed-ids.ts`                                                     | —      | Reads `SEED_PUBLIC_IDS` (RC created it, #546); no edit                                                                                                                                                                                                                                                                                                                                                                                            |
| `packages/shared/src/db-environment.ts`                                               | —      | `hasHostOverride` is exported by R0; no edit                                                                                                                                                                                                                                                                                                                                                                                                      |
| `packages/db/scripts/verify/erasure.ts`                                               | EDIT   | P5b; the seed-set assertion; the Clerk-id "live elsewhere" case                                                                                                                                                                                                                                                                                                                                                                                   |
| `mutations/NN-resolver-filters-hidden.*`, `NN-seed-query-drops-hidden-household.*`    | NEW    | P5b red; the seed query's `db:verify` case red                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/db/scripts/corrections/README.md`                                           | EDIT   | Rule 8 and `:80-83` as an Amendment, conditional on Q1; the Applied definition and rows (D5)                                                                                                                                                                                                                                                                                                                                                      |
| `docs/runbooks.md`                                                                    | EDIT   | Household steps 2–5 become `read -rs` → dry run → read the output → `--apply` → `unset`. **The hand SQL is deleted.** Step 0b gains the "live elsewhere" rule. Precondition 2 becomes "refused while live until `SEC-6` re-keys" (or edits `OPS-2` PR 1's rewrite of it). The (d) repoint becomes its own transaction. The ledger gains `grain`, the restore-point LSN, and "mat-plan-preview: database recreated (date)" (`runbooks.md:818-820`) |
| `docs/privacy/data-inventory.md`, `docs/plan.md`, `docs/milestones/beta-1.md:505-507` | EDIT   | §8's ledger fields; the step citations that pointed at the deleted SQL (`:35, 350, 363, 406, 410, 792`); the PRIV-3 row; a dated re-statement of "needs a flag"                                                                                                                                                                                                                                                                                   |

### PR 3: `db/priv-3-3-erase-athlete` (about 200 lines)

> ⚠️ **Refreshed 2026-12-05:** § "Refresh · PR 3" supersedes this table ("PR 3-i's files" and "PR 3-ii's files").

| Path                                                                                                                    | Change | What and why                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/erasure/erase.ts`, `preflight.ts`                                                                      | EDIT   | The `athlete` option; the `(scope, athlete?)` checks                                                                                                                                                                       |
| `packages/db/scripts/corrections/registry.ts`                                                                           | EDIT   | `erase-athlete` (D7)                                                                                                                                                                                                       |
| `packages/db/scripts/corrections/erasure-gates.ts` + test                                                               | EDIT   | The requester gate; the target-profile-only seed check                                                                                                                                                                     |
| `packages/db/scripts/verify/erasure.ts`                                                                                 | EDIT   | P6                                                                                                                                                                                                                         |
| `packages/db/scripts/verify/schema.ts`                                                                                  | EDIT   | `eraseAthlete`, `athleteCounts` and step 5's sibling proof (`:3041-3104`) deleted; the proof **moves** to `verify/erasure.ts` as part of P6, so it runs last. Step 5's catalog-completeness assertion stays. Lane A's file |
| `mutations/NN-athlete-walks-whole-graph.*`, `NN-athlete-resolver-drops-household.*`, `NN-requester-gate-ignores-kind.*` | NEW    | P6 red, each through its own typed refusal (`ErasureAthleteNotInHousehold` for the resolver, not the core's not-found)                                                                                                     |
| `mutations/200-runbook-order-drifts.{patch,expect}`                                                                     | DELETE | Its runbook table goes (next row); `runbookEraseAthleteLists` goes with it. The list's proof against the catalog stays                                                                                                     |
| `docs/runbooks.md`                                                                                                      | EDIT   | "Erase one athlete" steps 2–4 become commands; "Who may ask" is untouched                                                                                                                                                  |

### PR 3b (Q6): `db/priv-3-3b-remove-programs` (about 150 lines)

> ⚠️ **Refreshed 2026-12-08:** § "Refresh · PR 3b" supersedes this section (scope, shape, files, size).

The program removal (D7), and from 2026-11-18 the runbook's one-program, workout and item removal and
the Q12 rename, each with its proof: a correction, `blocksOnlyThisAthleteWasOn` and `othersOnTheseBlocks` moved
into `preflight.ts` with mutations 204 and 206 regenerated, proof P6b with one mutation, and runbook
step 4b replaced. An unlisted block's workouts and prescriptions keep the same id sets. A mutation
that drops the re-check's session arm turns P6b red.

### PR 4: the purge window `N` (deferred section, re-panelled before it is built)

Unchanged from the first draft. **Gated on `V1-9b` B1-3**, carrying V1-9b's three requirements
(`v1-9b-delete-and-restore.md:260-275`); ADR 0008 `:63` and `:157` require it to set `N` **and** the
restore window together, with the notice change in the same PR.

**Proposed: `N` = 30 days. The maintainer decides (Q2).** It covers a parent's missed weekly review with
margin (ADR 0008's design case), matches the common "recently deleted" convention, and covers one export
month for the on-request full copy. 14 days leaves too little margin after one missed review; 7 is
rejected for the same reason; 90 or more keeps a child's deleted data for a quarter for little gain.

**Requirements fixed now:**

1. Restorable ⇔ `deleted_at > now() - N`, and purgeable is its exact complement, both on the
   **database's** `now()`.
2. Restore re-checks the boundary inside its own `UPDATE`, with a typed refusal.
3. The purge covers the entry grain and its children, plus orphaned `sessions` / `supersets`, and says
   whether soft-deleted `household_members` rows are purged. **A hidden profile or household is never
   purged**: removing one goes through this plan's core and its ledger. FAM-1's hidden program rows are
   added to the list when PR 4 is re-panelled.
4. The first run purges rows hidden before PRIV-3; its dry run counts them.
5. `OPS-3` re-applies the purge after a restore.

## Test plan

All proofs run in `db:verify` (PGlite, also in CI) and `pnpm db:mutations`. Every destructive proof
builds its own households with `populateEveryGraphTable`, so no proof depends on another having run;
P3 and P6 commit (their erased households are gone, their K households stay, like any other fixture).

- **P1, partition (PR 1).** Over `information_schema.tables` (`public`, `BASE TABLE`): every table is in
  exactly one list; every entry exists; every table with a `household_id` or `profile_id` column is in
  the graph.
- **P2, catalog (PR 1).** Over `pg_constraint` (`contype = 'f'`), `workouts`' self-FK excepted:
  - a parent in the graph implies a child in the graph at a **lower** index;
  - the FKs into the graph with `confdeltype <> 'a'` deep-equal `NON_ABORTING_EDGES`;
  - `PARENT_TABLES` deep-equals the graph tables that are some FK's parent.

  The athlete-grain set against `tablesReachableFromProfiles` is **step 5's existing assertion**
  (`vs:2419-2423`), now fed by the graph; it is not repeated here.

- **P7, partition by household (PR 1; asked by `OPS-3`).** Inside `rolledBack`, because the database
  holds other households (`harness.ts:238-242`). Household B is given a row in every graph table:
  - **disjoint:** no row is matched by both `householdRows(A_SCOPE)` and `householdRows(B_SCOPE)`;
  - **planted coverage:** each planted row is matched by its own household's predicate only;
  - **straddles:** a `prescription_targets` row (profile A, prescription B) and a `program_assignments`
    row (profile A, block B, no weekdays) are matched by **neither**.

  "Matched by none" is P3's per-table zero-delta, not P7's.

- **P3, behavioural (PR 2a).** H holds a row in **every** graph table, hidden ones included (entry,
  profile, membership, block, workout, assignment), an owned movement, and a target and an assignment
  with both references inside H; K mirrors it. After the core: H's counts, as deltas around the
  fixture, are zero; **K's id sets** are identical table by table; the reference tables and the
  `household_id IS NULL` movements are identical. A second run is not-found. A variant plants a Clerk
  id hidden in H and live in K: the report marks it.
- **P4, refusals roll back (PR 2a).** Each of (a), (b), (c), (d) ¬H→H, (e), (f), (g) and (h), planted
  alone, refuses with `ErasurePreflightRefused` naming **that** check, with every id unchanged **and**
  the planted row's nullable pointer unchanged (what catches a `SET NULL`). (d) H→¬H does **not**
  refuse.
- **P5 (PR 2a).** The core, given a hidden household's scope, erases it; measured by raw id.
- **P5b (PR 2b).** `householdScopeByPublicId` finds a hidden household.
- **Seed (PR 2b).** Unit: a seed household id refuses; a live seed profile refuses; a **hidden** seed
  profile does not; at athlete grain, an app-added athlete in a seed household does not. `db:verify`:
  the query feeding the gate sees the household and its live profiles; the seed writes only ids in
  `SEED_PUBLIC_IDS`.
- **Output (PR 2b, unit).** A `DrizzleQueryError` with a UUID in its params prints no UUID; the
  not-found path exits non-zero under `--apply`.
- **P6 (PR 3).** ⚠️ _Superseded 2026-12-05 by § "Refresh · PR 3" (R3-8, R3-9): each letter planted
  alone, the owner check, the entry's survivor proof, and step 5's fixture households._ At athlete
  grain, through the core: the athlete's rows in every `ATHLETE_GRAPH` table
  are gone, measured by raw `profile_id`; a sibling athlete and K are untouched; H's program, movements,
  members and household row survive. **H's household id with K's athlete id refuses with `ErasureAthleteNotInHousehold`**; each of the two
  athlete pre-flights refuses; the adult requester on a child profile refuses.
- Run: `pnpm --filter @mat-plan/db db:verify && pnpm db:mutations && pnpm verify`.

**What none of this proves:** that production holds no pre-flight-shaped rows (the dry run measures
that), and that a concurrent insert waits on the locks (PGlite has one connection).

## Risks / rollback

| Risk                                                                     | Mitigation                                                                                                         |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| A predicate reaches another family's row                                 | `AND` on targets and assignments; parents locked before the re-check; P3 compares K's ids; P7                      |
| H's text survives in another family's rows through a `SET NULL` edge     | (e)–(g) re-run under the locks; P4 asserts the pointer; one mutation each; P2 makes a fourth such edge a red build |
| The proved list and the scripted list drift                              | One list; one join per pre-flight shape; step 5's helpers are interim and go in PR 3                               |
| A Clerk sign-in of another household is deleted                          | "Live elsewhere" marked; the checklist; P3's variant                                                               |
| The maintainer's household can never be erased                           | The refusal is the live set, the same set `SEC-6` re-keys; a hidden fixture is not refused                         |
| The target id leaks into pasted output                                   | Never printed; drizzle's message redacted, not only the stack; unit-tested                                         |
| A merge lands mid-erasure                                                | The checklist freezes merges and checks the last `migrate.yml` run                                                 |
| No restore point after an irreversible run                               | A branch cut before `--apply` is a checklist step; the LSN is the fallback inside 6 hours                          |
| PGlite and node-postgres behave differently                              | `count()` / `::int`; P3 runs the core as production does (`pg_current_wal_lsn()` works on PGlite)                  |
| `verify.ts` keeps growing (9,869 lines; DX-12's trigger, `plan.md:2508`) | Proofs in `verify/erasure.ts`; `verify.ts` loses proof (5)                                                         |
| A real erasure goes wrong                                                | The restore branch, plus `OPS-3` for an outside family (Q7)                                                        |

**Rollback.** PRs 1 and 2a add code and change no procedure beyond PR 1's two `AND`s. Reverting PR 2b
or PR 3 brings the hand-SQL section back from git history. A wrong **run** is recovered from the
restore branch, never from git.

## Alternatives considered

- **A `--household` flag.** Not recommended (D1); PR 0 if Q1 says so.
- **A separate `db:erase` command.** It would duplicate the runner's dry-run, refusal and pool handling
  for one consumer. The `kind` discriminator is the precedent's answer.
- **The core in `scripts/`.** The Beta 1 self-serve deletion would have to move it, and `scope.ts:67-70`
  would be rewritten.
- **The core under `src/writers/`** (the first draft). `write-path.md` would own it by prefix and its
  queue would carry every PRIV-3 PR; its own directory and guide do not.
- **Keep step 5's list in `verify/` and write a second in `src/`.** Two lists, one proved.
- **Scope the census helpers.** Their call sites assert "none anywhere"; a scoped form would weaken them.
- **Derive the delete order from the catalog at run time.** It cannot know how each table is scoped,
  and production would run an unreviewed sort. The catalog **proves** the list instead.
- **`ON DELETE CASCADE`.** It reports nothing; the counts are the proof.
- **`SERIALIZABLE` instead of `FOR UPDATE`.** It turns a concurrent app write into a retry. Explicit
  locks make the writers wait.
- **Refuse any profile carrying a seed id, hidden too** (this refresh's first text). No re-key reaches a
  hidden row, so the seed household could never be erased.
- **Tombstones for seed ids** (the first draft's D6). Withdrawn by `OPS-2` Q2.
- **The program removal inside the athlete transaction.** A third core mode and a step-10 ordering trap
  for an operation that is safe after commit (D7).
- **Keep the hand SQL as a fallback.** That is the unproven second path.

## Out of scope / deferred

- Deleting Clerk accounts through the Backend API. Step 6 stays manual, with the ids printed.
- Automating (d)'s repoint (`TEN-2c-1`), and the corrections that clear (e)–(h) rows.
- The self-serve deletion. It reuses the core; its UI, step-up and authority belong to its own row.
- `SEC-6`'s re-key, its `ID-1` answer and its notice edit.
- **Flagged, not owned here:**
  - the notice promises the 7-day pause but **no upper bound on how long a response takes**;
  - the notice says the original athletes cannot yet be erased but says nothing of the original
    household, which precondition 2 also blocks.

  Both belong to the `PRIV-1` sign-off pass.

## Maintainer decisions

All answered _(maintainer, 2026-11-17, relayed by the FAM-1 board)_ unless dated otherwise. Ids are
kept from the first draft.

1. **Q1. The target channel: the environment, read by a hidden prompt** (D1). No PR 0. PR 2b replaces
   README `:80-83`'s flag commitment with an Amendment, and re-states "needs a flag" in the row and
   `beta-1.md`.
2. **Q2. `N` = 30 days**, set in PR 4 with the restore window and the notice change.
3. **Q3. Nothing automatic during the beta** for a household that leaves without asking; the notice's
   ask-once-at-the-end stands. Revisit before self-serve sign-up.
4. **Q4. PR 3 ships in Beta 0** _(2026-11-14; confirmed 2026-11-17)_.
5. **Q5. Re-key first, then an ordinary hard delete** _(`OPS-2` Q2, 2026-11-16)_ (D6).
6. **Q6. Script the program removal as PR 3b** (D7).
7. **Q7. A deletion of the maintainer's own family's data does not wait for `OPS-3`'s drill**
   _(2026-11-18)_; the drill gates outside families only (#628).
8. **Q8. Removing one program, workout or item on request has no pause**; its restore branch is held 3
   days _(2026-11-18)_.
9. **Q9. An adult athlete on a removed program is told first, on their own channel, and cannot cancel**
   _(2026-11-18)_; before the apply they are sent their own full copy (their assignment rows and targets on
   it, which the in-app export does not hold; privacy lens on #632). **Q11:** the apply waits until the adult
   confirms they have their copy, at most 3 days after it was sent _(2026-11-18)_.
10. **Q10. A typed item a log still names is refused, and the household is told which athletes**
    _(2026-11-18)_.
11. **The principle, for every removal, in the runbook now and in the app later** _(2026-11-18,
    verbatim)_: _"we should not have one members change like this affect the others data in the long run
    - perhaps we could warn the adult/owner deleting that this may affect data and propose archiving or
      renaming it unless they are ok with changing the data and tell them who it affects. In the end, I
      would not want this to hurt eventual reporting"_. So: say who is affected, offer archive or rename
      first, remove only on explicit acceptance, and never delete or orphan another athlete's log rows.
      PR 3b's correction and any in-app removal are held to it. **"Orphan", confirmed** _(2026-11-18)_: clearing a log's link back to a removed
      program is not orphaning, since the log keeps its frozen names and set numbers. A program someone trained on
      can be removed once the requester, told who it affects, accepts. The one exception to "the log keeps its frozen names" is Q12.
12. **Q12. A typed item's frozen name may be replaced on the household's own logs, after consent**
    _(2026-11-18)_: the owner is told whose logs change and accepts; only the typed text changes, and the
    logs, sets and numbers stay. Every log of the item changes, whatever its spelling. An adult athlete
    affected is told (Q9), with no copy and no wait: nothing of theirs is deleted, and a copy would carry
    the text being removed (privacy lens on #640). The ledger keeps the new, neutral name for replay. The
    runbook does it by hand; PR 3b scripts it with the removal.

**Board and harness, 2026-11-17.** The fifth module is ruled (above). Lane A has no open PR on its
two files, so PR 1 is cut now; whichever of it and lane A's `VALIDATE` PR merges second merges `main`.
Lane E's #505 goes first on `runbooks.md`. **Still open, lane A's:** the `verify/schema.ts` edits PR 1
asks for (D2: `ERASE_ATHLETE` derived in place, the fixture pin, three exports). If lane A declines the
derivation while its own PRs are open, the interim is two lists tied by a deep-equal in `verifyErasure`,
with its own mutation and a tech-debt entry to collapse them. **Open until PR 3, with lane A:** whether
step 5's sibling proof calls the core (2R5); it stays in `verify/schema.ts` either way. 13. **A removed member's sign-in account is never deleted by a household's erasure** _(2026-12-04)_.
The question was whether an account marked `here: hidden` (someone removed from the household
before it is erased) is ever deleted by this procedure (R2b-6). It is not: it belongs to someone
who is not part of the family's request, the ledger records it as "kept: not part of the
request", and only that person's own request deletes it. This settles round 3's X5, which the log
left open to the maintainer.

## Review-response log (adversarial panel)

### Round 3 (2026-12-03, the PR 2b refresh)

> Lenses: privacy and correctness on **Fable** (erasure lenses, board 2026-12-01), DB-safety on
> Opus. The board named these three for the refresh; the four standing lenses reviewed the plan in
> round 2, and this round changes only 2b.
> Panel cost: privacy 205.2k · 8m43s; correctness 235.1k · 10m50s; DB-safety 151.1k · 6m00s.
> Re-review: privacy 22.4k · 1m18s; correctness 30.8k · 2m15s; DB-safety 24.1k · 1m12s.

Every finding was checked against the tree before its verdict. **Three BLOCKING, all accepted.** Ids:
3B / 3S / 3N; lens letters P (privacy), C (correctness), D (DB-safety).

| #    | Lens(es) | Critique                                                                                                                                                                       | Verdict              | Resolution                                                                                                                                                                            |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3B1  | P, C     | 🔴 "The apply's marks suffice" fails under K13: an adult of H with an unused create admission can make a household between step 4 and step 6, and step 6 deletes their account | **accepted**         | R2b-6: the `erasure-account-recheck` entry, built on `accounts.ts`'s helpers, runs immediately before the dashboard; `erase.ts`'s docblocks name it                                   |
| 3B2  | C, P     | Step 6 told to delete from two lists; 0b and 6 "kept as they are" while R2b-5 changed them; the withdrawal section still says delete every 0b id                               | **accepted**         | R2b-7's step table rewrites 0b, 4, 5b, 6; the withdrawal section's step 4, step 7 and store row are in 2b-ii's list                                                                   |
| 3B3  | D        | Deleting the hand SQL deletes the only way to locate a non-zero pre-flight's rows, while the remedies stay hand steps                                                          | **accepted**         | R2b-7 deletes only the executable SQL; the step table and a letters table (meaning, locate query, remedy) stay as reference                                                           |
| 3S1  | D, P, C  | Step 5's NOT FOUND passes on a mistyped id, the preview or a branch; `unset` at step 4 forces a re-typed id                                                                    | **accepted**         | One sitting, one shell; `unset` after step 5; `target:` must match; the apply's `✓ erased` line is the proof, step 5 a cross-check                                                    |
| 3S2  | D        | A checkout older than the database walks a graph without migration (c)'s table and nulls `moved_by` silently; the merge freeze is only a printed line                          | **accepted**         | R2b-2's migration check against `_journal.json`; mutation 758                                                                                                                         |
| 3S3  | D, P     | "An apply can be rehearsed on a Neon branch" contradicts the restore-branch rule and makes a wrong-target apply plausible                                                      | **accepted**         | R2b-1: not a supported target; the only branch is the restore branch, never given compute; apply rehearsal is PGlite only                                                             |
| 3S4  | D        | "The printed LSN" has no source: nothing prints it                                                                                                                             | **accepted**         | `--apply` prints the restore point line; proved in `verify/erasure.ts`                                                                                                                |
| 3S5  | D        | No path for a failed or ambiguous apply; `redactedFailure` says "nothing committed" even at `COMMIT`                                                                           | **accepted**         | Step 4b; `redact.ts`'s text made true for every caller                                                                                                                                |
| 3S6  | P        | The `PERSONAL` block drops R0's live/hidden distinction, so a removed member's account reads like a current one                                                                | **accepted**         | R2b-5's `here:` mark; R2b-6's rule; mutation 756                                                                                                                                      |
| 3S7  | P        | The pointer lines send a withdrawal to step 7's close-out, cite steps 5–8, omit step 1, and the test cannot catch a renumber                                                   | **accepted**         | R2b-8: the branch, step 1, and a test on each step label under its heading                                                                                                            |
| 3S8  | P, C     | The new file list drops the inventory sweep and the ledger table; many files cite the deleted step table                                                                       | **accepted**         | Keeping the step table (3B3) keeps most citations true; 2b-ii's list re-points the rest and edits the ledger and §8                                                                   |
| 3S9  | P        | The preview's justification ("seed data only") is false; `PERSONAL` would print dev-instance ids; "counts only" in a PR body rests on care                                     | **accepted**         | R2b-1's reason re-stated; the block prints counts on the preview; rule 9 extended; the maintainer runs the walk; no agent session runs an erasure against a remote database           |
| 3S10 | C        | Mutations 336, 337, 339 stop applying once their lines move                                                                                                                    | **accepted**         | REGENERATE row (with 338 and 540, which move with the shared skeleton); `.expect`s unchanged                                                                                          |
| 3S11 | C        | 755–758 cannot redden as listed: the preview arm falls to the observed check, 756 duplicates 541, 757 is equivalent on the household arm, 758 is caught by the compare         | **accepted**         | Re-defined: 755 asserts the preview message; 541 cited for P5b; 757 on a live seed profile in a non-seed household; the shared skeleton lets 338/540 cover 2b's compare and not-found |
| 3S12 | C        | Reading stored ids is not needed for spelling once `uuidSchema` lower-cases and rejects other forms                                                                            | **accepted**         | R2b-4 re-worded: parse, fixed-text refusal, stored ids for the profiles                                                                                                               |
| 3S13 | C        | The gate's behaviour is unspecified on the arms that differ; "production only" messages become untrue                                                                          | **accepted**         | R2b-1's truth table; the messages re-worded keeping R0's matched substrings; the dry run's `observed: null` stated as deliberate                                                      |
| 3S14 | D, C     | The hand pre-flight (i) leaves with the SQL, and migration (c) re-uses the letter while code comments cite the old one                                                         | **accepted, partly** | R2b-7 retires it with the reason. The new letter is the migrations lane's: asked of the board, chunk 1's plan not edited here                                                         |
| 3S15 | D        | Run the (d) repoint as a guarded correction                                                                                                                                    | **rejected**         | Its shape depends on another household's rows, unknown until located; the runbook writes a `BEGIN … ROLLBACK` rehearsal, the lens's own alternative                                   |
| 3S16 | P        | Compare the `target:` host with production's in the Neon console at step 4                                                                                                     | **rejected**         | Step 4 must match step 3's host, and no other copy has compute in the sitting (3S3); a console read adds a step that proves the same thing                                            |
| 3N1  | D, C     | The global catalog "printed, not gated" rests on a wrong reason; a compare is unit-testable                                                                                    | **accepted**         | R2b-2's before/after compare refuses a decrease; 318/319 cited; `sharedRows` grows; mutation 759                                                                                      |
| 3N2  | D        | Timeouts and transaction shape left implicit; the dry run reads with no timeout and no snapshot                                                                                | **accepted**         | R2b-2's order; the dry run in one `REPEATABLE READ READ ONLY` transaction                                                                                                             |
| 3N3  | all      | Citation drift; "(d)" means two things; "two-targets gate" undefined; Round 3 missing; D1/D6/Acceptance/Test plan contradictions unflagged; 2b over 400 lines once fixed       | **accepted**         | Fixed; letters disambiguated; R2b-4 defines it; this round; the "Superseded elsewhere" paragraph; R2b-0's split                                                                       |

**Re-review (one light pass per lens on the revised text).** All three: **no remaining blocker.**
New items from the rewrite, all accepted and in the text:

| #   | Lens(es) | Critique                                                                                                                    | Resolution                                                                                                                          |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 3R1 | P, C     | The account re-check, as a plain report, reads any database, and a wrong one answers `no`, the answer that permits deletion | R2b-6: the erasure gate, production only; `accountIssue`'s shape check; ids pasted from the ledger; `target:` matches; its mutation |
| 3R2 | C        | The `here:` mark has no source: the core's report carries no `hidden`                                                       | R2b-5: the core's `members` gains `hidden` (one select); live wins for an id with both                                              |
| 3R3 | C        | Mutation 759 has no proof that can redden                                                                                   | The `AFTER DELETE` trigger proof inside `rolledBack`                                                                                |
| 3R4 | C        | 5b's account set depends on the re-check that runs after it                                                                 | The re-check runs at the start of 5b and again before the dashboard                                                                 |
| 3R5 | P, C     | "Counts only on the preview" has no proof                                                                                   | `personalLines` unit test; the preview dry-run case in `verify/erasure.ts`                                                          |
| 3R6 | D        | Locate queries for (a)–(d) do not exist; "never a hand write" contradicts 3S15                                              | 2b-ii writes them in full from `preflight.ts`'s shapes; the wording names (d)'s exception                                           |
| 3R7 | D, C     | The journal count is stricter than drizzle's guard and unread on production; where the total parse sits                     | A production read in 2b-i's PR body; mismatch guidance; both directions in 758's proof; the parse stays before `BEGIN`              |
| 3R8 | P        | Rule 9's extension lands a PR after the output it governs; a branch with compute is unchecked                               | Rule 9 in 2b-i; the "no branch with compute" pointer                                                                                |

**Found outside the diff, recorded, not fixed here:** the corrections README lists the three
fresh-start entries as `pending` (`README.md:95-97`) though they ran on 2026-11-26; their dates are
the maintainer's to give, and 2b-i asks.

**`ID-1`'s six keep-open items** (`plan.md:1521-1558`):

| #   | Item                                                          | This refresh                                                                                                                                                         |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                     | Not touched: operator scripts, no session, no column                                                                                                                 |
| 2   | Every access decision goes through `getHouseholdScope()`      | Not touched: the scope is minted by `householdScopeByPublicId` → `householdScopeForScript` (`registry.ts:1105-1115`)                                                 |
| 3   | "Two memberships throws" is Beta 0's invariant, not the model | **Answered:** both marks and the re-check assume an account may hold memberships in several households, live or hidden, and step 6 keeps any account that does (3B1) |
| 4   | Nothing pins an athlete to a household                        | Answered: the seed gate reads the household's live profiles through the scope; no key or ledger field; migration (c)'s new pre-flight prints by letter (R2b-9)       |
| 5   | No age-based permission logic                                 | Not touched: 2b encodes no requester rule; the withdrawal's "an owner" is a role                                                                                     |
| 6   | Household roles stay a shared const plus a CHECK              | Not touched                                                                                                                                                          |

**Independent general read (Codex, at `9ed0f867`, 2026-12-03).** Not a lens: the privacy,
correctness and DB-safety lenses stay above. No P0; five P1s and four P2s, every one accepted.

| #   | Sev | Critique (short)                                                                                                                  | Verdict      | Resolution                                                                                                                                                                                  |
| --- | --- | --------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | P1  | The re-check reads with `observed` null; nothing proves it queried production, and an empty remote database answers `no`          | **accepted** | R2b-6: `current_database()` read and passed as `observed`, the migration check, a refusal on no household, the households note and the Neon-console host check; the branch residual named   |
| X2  | P1  | Step 4b treats NOT FOUND as proof of a commit whose acknowledgement was lost, and the runner's banner says it rolled back         | **accepted** | 4b records the outcome as unknown and reconciles on four facts before anything outside the database; the runner's banner and `redactedFailure` allow for a failure at `COMMIT` (R2b-3)      |
| X3  | P1  | No redaction when the re-check's read fails; `liveMembershipsOf` binds the Clerk ids                                              | **accepted** | R2b-6: its `catch` goes through `redactedFailure`, with a proof that a failing read carrying a `user_` id prints none                                                                       |
| X4  | P1  | 0b takes its list from step 3; "never pasted" against ids pasted from the ledger; step 5 unsets the string the re-checks need     | **accepted** | 0b is done at step 3, from the last dry run before `--apply`; the heading says where the block may not go, and the hidden prompt is the one way out; the string stays set until step 6 ends |
| X5  | P1  | 5b's consent-form deletion hangs on account eligibility; step 6 is unclear whether a decision may delete a `here: hidden` account | **accepted** | 5b splits: the form is unconditional, the per-account part follows step 6. A hidden account is never deleted by this procedure (R2b-6), a choice the maintainer may overturn                |
| X6  | P2  | (d)'s locate query cited `preflight.ts`, but its joins are in `movement-ownership.ts`                                             | **accepted** | R2b-7 cites `movement-ownership.ts:114-123` and `:134`; every locate query returns the counted rows, hidden ones included                                                                   |
| X7  | P2  | Retiring (i) overstates what (b) covers                                                                                           | **accepted** | R2b-7 says which case (b) finds and why the others do not stop an erasure; (i)'s query stays as a diagnostic; the letter question closed as `j` (board)                                     |
| X8  | P2  | Step 5 compares a catalog note the NOT FOUND path never prints                                                                    | **accepted** | Step 5 drops the catalog compare (the apply's guard is the check) and compares the households note, which the not-found path now prints (R2b-3), with a proof                               |
| X9  | P2  | The Goal and D2 still describe the pre-PR-1 state as current                                                                      | **accepted** | Both marked as history in place; "Superseded elsewhere" names the shipped P2 proof and the 21-table graph                                                                                   |

**Re-review of the fix commit (`c17903bd`, erasure and privacy lens, Fable, 2026-12-03).** X1–X9
resolved. One P1 and five P2s, all accepted:

| #   | Sev | Critique (short)                                                                                       | Verdict      | Resolution                                                                                                                        |
| --- | --- | ------------------------------------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Y1  | P1  | The keep rules make the notice's "Your sign-in accounts are deleted too" untrue; no 2b-ii row edits it | **accepted** | 2b-ii's files gain `notice.md:337-338` and `runbooks.md:2135`, wording put to the maintainer; holds whichever way erasure-2 goes  |
| Y2  | P2  | The no-household refusal leaves no path when H was the last household                                  | **accepted** | R2b-6 and step 5: a zero households note means the refusal is expected; the accounts go to the maintainer, recorded in the ledger |
| Y3  | P2  | The re-check's new refusals have no named mutation; two sentences disagree on the count                | **accepted** | Four patches named in 2b-ii's `verify/erasure.ts` row; the paragraph below says four                                              |
| Y4  | P2  | "Nothing committed" is also pinned in `accounts.test.ts:121` and quoted in `runbooks.md:1165`          | **accepted** | Both named in 2b-i's row                                                                                                          |
| Y5  | P2  | An account whose answer flips from `yes` to `no` between the two runs skips 5b's account part          | **accepted** | R2b-6 and the 5b row: it goes back through 5b's account part before step 6                                                        |
| Y6  | P2  | The membership read is not said to run in the checked transaction                                      | **accepted** | R2b-6's list gains item 5                                                                                                         |

### Round 2 (2026-11-17, the refresh)

> Lenses: correctness, scope, architecture, reuse (the four standing), DB-safety, privacy. All on
> **Opus 5.5**, not Fable: the account's Fable spend limit applies until 2026-11-19 _(maintainer,
> 2026-11-16)_. The FAM-1 board asked for Fable after the reset on a plan this consequential; that
> re-run is offered, not done.
> Panel cost: correctness 154.5k · 9m28s; scope 100.0k · 3m42s; architecture 153.8k · 9m03s; reuse
> 158.6k · 7m14s; DB-safety 163.9k · 8m24s; privacy 130.8k · 6m26s.

Every finding was checked against the tree before its verdict. **Six BLOCKING (four distinct), all
resolved.** Ids: B = blocking, S = should, N = nit; lens letters C, Sc, A, R, D, P.

| #    | Lens(es)   | Critique                                                                                                                                                                           | Verdict                       | Resolution                                                                                                                                                                                                                         |
| ---- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2B1  | P, A       | 🔴 The seed refusal counted **hidden** profiles; `SEC-6` re-keys only **live** rows and `OPS-2` D10 hides the fixture athlete, so the maintainer's household could never be erased | **accepted**                  | D4 refuses the household id and **live** profiles only, the same set as `SEC-6`'s acceptance; D7 checks only the target profile; unit cases for both; order pinned: `OPS-2` PR 2 applied, then the re-key                          |
| 2B2  | P          | 🔴 A Clerk id hidden in H can be live in K; the dry run would print it for deletion                                                                                                | **accepted**                  | "Live elsewhere: yes/no" beside each id; the checklist; P3's variant; runbook step 0b fixed in PR 2b                                                                                                                               |
| 2B3  | D, C       | 🔴 P7 read whole tables through `A_SCOPE`/`B_SCOPE` in a database that holds other households, so it is red on a clean tree                                                        | **accepted**                  | P7 is disjointness plus planted coverage, inside `rolledBack`; "matched by none" is P3's                                                                                                                                           |
| 2B4  | C, D, R    | 🔴 With `ERASE_ATHLETE` derived from the graph, step 5's assertions (run first) catch every athlete-grain mutation, so four new `.expect`s would name the wrong proof              | **accepted**                  | Mutations target household-grain tables and arms; the `OR` patch widens only with `athlete` unset; both `OR` patches widen with `athlete` unset; P2's grain clause dropped (step 5's is the one); each `.expect` run before commit |
| 2B5  | A          | 🔴 Lane A owns `verify/schema.ts` and `ownership.ts`; `write-path.md` owns `writers/`; the privacy docs are a FAM-1 seam. No queue was named                                       | **accepted**                  | § Where this sits: a guest in each queue, a seam-table row, after lane A's `VALIDATE` PR; `write-path.md` in the file tables; the `schema.ts` header pointer dropped                                                               |
| 2S1  | A          | The erasure is a feature: files in five places, owned by no guide or by `write-path.md` by accident                                                                                | **accepted**                  | `src/erasure/` and `docs/features/erasure.md` (D2)                                                                                                                                                                                 |
| 2S2  | Sc         | PR 2a shipped an athlete path and four mutation regenerations that nothing tested until PR 3                                                                                       | **accepted**                  | 2a is household grain only; the athlete option and step 5's helpers move with their proofs                                                                                                                                         |
| 2S3  | Sc         | Q6's alternative was misstated, its size understated, and its in-transaction form adds a mode and an ordering trap                                                                 | **accepted**                  | PR 3b, a separate transaction after commit; the alternative restated; ~150 lines with a mutation                                                                                                                                   |
| 2S4  | Sc         | PR numbering disagreed across the plan, `plan.md` and the fragment; the breakdown was written three times                                                                          | **accepted**                  | The plan's ids everywhere; the row gets one sentence and the link                                                                                                                                                                  |
| 2S5  | Sc         | `beta-1.md` row 8 still read "2 PRs, M + S"; `SEC-6` absent from the table                                                                                                         | **accepted**                  | Row 8 updated in this PR, with `SEC-6` as a dependency of the end-to-end run on the seed household                                                                                                                                 |
| 2S6  | Sc, R      | Three proofs each built "a row in every table"; P6 depended on P3 destroying H                                                                                                     | **accepted**                  | `populateEveryGraphTable`, reusing step 5's builders; each proof builds its own households                                                                                                                                         |
| 2S7  | R, A, C, D | (f) and (g) already have detectors; the two census helpers cannot be scoped without weakening their proofs; (d)'s new view would be a second copy                                  | **accepted**                  | One fragment per shape, census and scoped views; the pre-flight table names each existing join; (d) built inside `movement-ownership.ts`                                                                                           |
| 2S8  | R          | Household and athlete pre-flights are the same shapes twice                                                                                                                        | **accepted**                  | `(scope, athlete?)` on the same functions                                                                                                                                                                                          |
| 2S9  | R, C, D    | No list of seed ids; the gate's database half untested                                                                                                                             | **accepted**                  | `SEED_PUBLIC_IDS` with a seed-writes-only-these assertion; a `db:verify` case and a mutation                                                                                                                                       |
| 2S10 | R          | `eraseAthlete`/`athleteCounts` stay as a second walker                                                                                                                             | **accepted**                  | Interim; deleted in PR 3 when step 5's proof calls the core                                                                                                                                                                        |
| 2S11 | R          | Between PR 1 and PR 2b the runbook's `OR` and the graph's `AND` disagree                                                                                                           | **accepted**                  | PR 1 edits the two runbook lines; no pin for a table PR 2b deletes                                                                                                                                                                 |
| 2S12 | R, A       | The no-fallback URL rule in `correct.ts` is a second resolver; non-URL gates in `target-url.ts`                                                                                    | **accepted**                  | `correctionTargetUrl({ kind })`; gates in `erasure-gates.ts`                                                                                                                                                                       |
| 2S13 | R          | Name the leaves the predicates use, and the traps beside them                                                                                                                      | **accepted**                  | A leaf column in D2's table; the traps named                                                                                                                                                                                       |
| 2S14 | D          | The catalog proved the tables, not the delete rules (e)–(g) rely on; deleting proof (5) lost the one FK-rule proof                                                                 | **accepted**                  | `NON_ABORTING_EDGES` and P2's clause, with a mutation                                                                                                                                                                              |
| 2S15 | D          | Nothing proved the lock set; athlete-grain locks unstated                                                                                                                          | **accepted, partly provable** | `PARENT_TABLES` derived and asserted; a source pin on the mode, with a mutation; athlete-grain set written. Contention itself is unprovable on PGlite, stated                                                                      |
| 2S16 | D          | Rejecting a lock rested on a merge freeze no procedure states                                                                                                                      | **accepted**                  | A checklist item, with the reason (a merge's migration wedges behind the row locks)                                                                                                                                                |
| 2S17 | D, P       | The restore branch moved from "before" to "after, from the LSN, within 6 hours"                                                                                                    | **accepted**                  | Cut before `--apply`; the LSN is the fallback                                                                                                                                                                                      |
| 2S18 | D          | (d)'s repoint no longer fits the delete transaction                                                                                                                                | **accepted**                  | Its own guarded transaction, then a fresh dry run; the refusal names it                                                                                                                                                            |
| 2S19 | C          | (e) and (g) had no mutation                                                                                                                                                        | **accepted**                  | One each                                                                                                                                                                                                                           |
| 2S20 | C          | P4 could not tell a pre-flight from the FK backstop for (a)–(d), (h)                                                                                                               | **accepted**                  | `ErasurePreflightRefused { check }`; a mutation dropping (h)                                                                                                                                                                       |
| 2S21 | C          | PR 3 and P5 had no mutations                                                                                                                                                       | **accepted**                  | Three for PR 3, one for P5 (measured by raw id)                                                                                                                                                                                    |
| 2S22 | P, A       | "Prints only its message" prints drizzle's bound params                                                                                                                            | **accepted**                  | Typed refusals with fixed text; otherwise code and constraint only; a unit test                                                                                                                                                    |
| 2S23 | P          | An athlete in the seed household would be refused, contradicting the notice                                                                                                        | **accepted**                  | Merged into 2B1: target profile only                                                                                                                                                                                               |
| 2S24 | P          | D7 paraphrased step 5's rule and dropped parts of it ("the household may cancel"; the owner confirms which profile; the adult's copy)                                              | **accepted**                  | The checklist points at "Who may ask" instead of restating it                                                                                                                                                                      |
| 2S25 | P, A       | The `ID-1` table the alignment line cites did not exist                                                                                                                            | **accepted**                  | Below                                                                                                                                                                                                                              |
| 2S26 | P          | The athlete replay could not find its household from the ledger                                                                                                                    | **accepted**                  | It resolves from the restored profile row; no new ledger field                                                                                                                                                                     |
| 2S27 | P          | Turning inventory §1 into a pointer would delete the notice's evidence; step citations would dangle                                                                                | **accepted**                  | §1a stays with a P1 line; citations re-pointed in PR 2b                                                                                                                                                                            |
| 2S28 | A          | `corrections/erasure.ts` would import `registry.ts`'s private resolvers                                                                                                            | **accepted**                  | Entries stay in `registry.ts`; logic in `src/erasure/`                                                                                                                                                                             |
| 2S29 | A          | No architecture diagram for a new subsystem                                                                                                                                        | **accepted**                  | `architecture.md` flowchart in PR 1                                                                                                                                                                                                |
| 2S30 | A          | `kind` gate belongs in `@mat-plan/shared` beside `readsHouseholdProgram`                                                                                                           | **rejected**                  | One consumer, an operator tool in `scripts/`, not an app authority; it uses `PROFILE_KIND.adult` and is recorded in the `ID-1` table as a reader the policy module must absorb                                                     |
| 2N1  | Sc         | `ERASE_REQUESTER` is a typed value like the cut `ERASE_CONFIRMED_ON`                                                                                                               | **rejected, justified**       | It is checked against the database, not the operator's word (D7)                                                                                                                                                                   |
| 2N2  | Sc, A      | `includeSoftDeleted` contradicts `liveHouseholdScope`'s name; P5 proves a state nothing writes                                                                                     | **partly**                    | `householdScopeByPublicId`; P5 kept (a cheap guard against a future writer), measured by raw id                                                                                                                                    |
| 2N3  | Sc         | Cut the "What changed" table                                                                                                                                                       | **rejected**                  | Lane C and `OPS-3` reconcile against it; it is seven rows                                                                                                                                                                          |
| 2N4  | Sc         | The host-override refusal is redundant                                                                                                                                             | **rejected**                  | An existing helper; one line; it stops a URL that names production but resolves elsewhere                                                                                                                                          |
| 2N5  | R          | `rowsOf` clashes with `harness.ts:191`; `ProfilePublicId` does not exist; env names, grain and requester values as consts                                                          | **accepted**                  | `householdRows`; `string`; one `as const` each. Passed back to `OPS-3`                                                                                                                                                             |
| 2N6  | C, D       | Step 5's fixture prescription is unpinned; its "no row remains" reads zero by construction; count vs `RETURNING`; global movements unchanged                                       | **accepted**                  | All four in D2, D3 and P6                                                                                                                                                                                                          |
| 2N7  | C          | Retiring mutation 200 must delete its files                                                                                                                                        | **accepted**                  | PR 3 table                                                                                                                                                                                                                         |
| 2N8  | P, D       | `ERASE_REMOVE_BLOCKS` channel; `unset`; 4b's re-count; "project reset" is "database recreated"                                                                                     | **accepted**                  | D1, D7, PR 2b                                                                                                                                                                                                                      |
| 2N9  | A          | `ownerScope` returns `null`; 2a's wait on the drill unexplained; a later barrel export                                                                                             | **accepted**                  | D3; § Where this sits; D2                                                                                                                                                                                                          |
| 2X1  | probe      | Does PGlite support `pg_current_wal_lsn()`?                                                                                                                                        | **settled**                   | Yes (`0/16EF9D0`, 2026-11-17). No verify-only skip; round 1's P6 caveat is void                                                                                                                                                    |

**Re-review** (one light pass per lens that raised a BLOCKING, same agents, on `2b0d4d4f`). Every
earlier finding was confirmed resolved; no BLOCKING. New, all **accepted**:

| #   | Lens | Critique                                                                                                                       | Resolution                                                                                                                            |
| --- | ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 2R1 | A    | The guide would own `erasure-gates.ts` in PR 1, before the file exists, failing `guides:check`                                 | The entry arrives with the file in PR 2b                                                                                              |
| 2R2 | A    | The fifth module call is "the board's call" but unanswered; `scope.test.ts`'s by-name list; the seam-table file and full paths | Marked waiting on the board, recorded before PR 1 merges; `scope.test.ts` in PR 1; full paths                                         |
| 2R3 | P    | D7's pointer to "Who may ask" is unpinned, and PR 3 removes the only pin on that section                                       | The heading is a named constant with an assertion that the runbook contains it                                                        |
| 2R4 | D    | PR 3b deletes behind three `SET NULL` edges with no stated lock set; "re-checks the report" overclaims                         | `FOR UPDATE` on the listed blocks, workouts and prescriptions before the re-checks, with timeouts; the check restated; a P6b mutation |
| 2R5 | C    | Routing step 5's sibling proof through the core from `verify/schema.ts` (runs first) brings 2B4 back in PR 3                   | That proof moves into `verify/erasure.ts` as part of P6; the soft-delete patch applies only with `athlete` unset                      |
| 2R6 | C    | P7's target straddle had no mutation; 109 is a different widening                                                              | `pt-and-becomes-or`, household arm only                                                                                               |
| 2R7 | C    | Two mutations lacked a target precise enough to fail as claimed                                                                | Row 15's entry in `graph.ts`; a typed `ErasureAthleteNotInHousehold` for P6                                                           |

**Passed back.**

- **To `OPS-2`:** PR 2 imports `ATHLETE_GRAPH`, and its count must skip the target's own `profiles`
  row.
- **To `OPS-3`:**
  - the shared predicate is `householdRows`, not `rowsOf`;
  - there are no tombstones;
  - the athlete replay resolves its household from the restored profile row.
- **To `SEC-6`:**
  - it runs after `OPS-2` PR 2 is applied;
  - it owns the notice's "cannot yet" sentence.
- **To the FAM-1 board:** a fifth `verify` module call (an answer owed before PR 1 merges); guest turns for lane A, `write-path.md` and the
  privacy docs.

**`ID-1`'s six keep-open items** (`plan.md:1341-1370`):

| #   | Item                                                          | This plan                                                                                                                                                                                           |
| --- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                     | Not touched: an operator script, no session                                                                                                                                                         |
| 2   | Every access decision goes through `getHouseholdScope()`      | Not touched in the app. The script mints its scope through `householdScopeForScript`, the sanctioned script path, and the core takes `OwnerScope`                                                   |
| 3   | "Two memberships throws" is Beta 0's invariant, not the model | **Answered:** the Clerk-id report does not assume one household per person; it marks an id live in another household and the checklist keeps it (2B2)                                               |
| 4   | Nothing pins an athlete to a household                        | **Answered:** no new key, index or ledger field on `(household, profile)`; the replay resolves the household from the profile row (2S26)                                                            |
| 5   | No age-based permission logic; `birthdate` is `ID-1`'s        | **Answered:** the requester gate reads `profiles.kind`, never `birthdate`, applies the maintainer's 2026-11-16 decision, and lives in `scripts/`. It is a reader `ID-1`'s policy module must absorb |
| 6   | Household roles stay a shared const plus a CHECK              | Not touched: the requester values come from `HOUSEHOLD_ROLE` and `PROFILE_KIND`                                                                                                                     |

### Round 1 (2026-11-13, the first draft)

> Panel cost: correctness: 117.8k tokens · 220s; simplicity + reuse: 78.4k · 99s; architecture:
> 92.4k · 143s; privacy/security + DB-safety: 103.4k · 189s.

Eight BLOCKING, all resolved then. Lenses: C = correctness, S = simplicity/reuse, A = architecture, P =
privacy/DB-safety. Rows the refresh overtook are marked **(superseded 2026-11-17)** and kept.

| #   | Lens         | Critique                                                                                                                            | Verdict                              | Resolution                                                                                                                  |
| --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| B1  | C            | The athlete erasure had no household conjunct; `rowsOfProfiles(SQL)` bypassed the capability                                        | **accepted**                         | One `rowsOf(scope, athlete?)` through `inHousehold`; PR 3 requires both ids; P6 adds a cross-household refusal              |
| B2  | C, P         | The `prescription_targets` `OR` deletes other families' rows; P3's fixture contradicted pre-flight (a); the re-check was not atomic | **accepted**                         | `AND`, fail closed; `FOR UPDATE` on the parents before the re-check. The refresh extends it to `program_assignments`        |
| B3  | A, C         | "No runner change" was false: `correct.ts` would print "✓ applied 1 change(s)" for not-found                                        | **accepted**                         | `kind: 'erasure'` with its own strings                                                                                      |
| B4  | A            | The `OPS_3_REHEARSED_ON` code gate was circular with `OPS-3`'s own drill                                                            | **accepted**                         | Gate removed                                                                                                                |
| B5  | A, P         | Athlete erasures were missing from the ledger and the replay                                                                        | **accepted**                         | Ledger `grain`; replay at that grain                                                                                        |
| B6  | A, C         | The `OPS-3` interface omitted global movements and identity columns                                                                 | **accepted**                         | A stated precondition; identity and collisions named as `OPS-3`'s                                                           |
| B7  | S, A         | `scope.test.ts`'s `MINTED_SCOPES` guard was in no file table                                                                        | **accepted** (superseded 2026-11-17) | Then: a `MINTED_SCOPES` entry. Now: the proofs live under `verify/`, where a named const suffices (`scope.test.ts:435-437`) |
| B8  | S            | PR 2 at "~400 lines" was not credible                                                                                               | **accepted**                         | Split into 2a and 2b                                                                                                        |
| S1  | S, P         | `ERASE_CONFIRMED_ON` and `ERASE_EXPECT_HOST` are theatre                                                                            | **accepted**                         | Cut; server-reported checks instead                                                                                         |
| S2  | P            | The `OPS-3` gate "is a real control"                                                                                                | **rejected**                         | A control that blocks the drill meant to satisfy it is worse than the ordering plus the checklist                           |
| S3  | S            | PR 3 should wait for demand                                                                                                         | **partly**                           | Kept; Q4 since answered "Beta 0"                                                                                            |
| S4  | S, A         | `N` and other out-of-scope content belong elsewhere                                                                                 | **partly**                           | PR 4's deferred section of this file                                                                                        |
| S5  | S            | Reuse the host parse, `uuidSchema`, the resolver and the fixture builders; delete proof (5)                                         | **accepted**                         | Done, with citations                                                                                                        |
| S6  | S            | P1 should source-scan the predicates for `deletedAt`                                                                                | **rejected**                         | A text scan is brittle; the mutation proves the behaviour                                                                   |
| A1  | A            | The delete engine belongs in `src/writers`, typed `OwnerScope`                                                                      | **accepted**                         | D3                                                                                                                          |
| A2  | A            | The barrel leaks the new `ownership.ts` leaves                                                                                      | **accepted, stated**                 | Harmless predicates; the graph and core stay out                                                                            |
| A3  | A            | The Applied, rule-6 and `issue` definitions need editing                                                                            | **accepted**                         | D5                                                                                                                          |
| A4  | A            | Amendment form for the README commitment and the plan.md reasoning                                                                  | **partly**                           | The README commitment gets one; the plan.md bullet is an in-place re-statement                                              |
| A5  | A            | `REFERENCE_TABLES` as strings; the `householdIs` name                                                                               | **accepted**                         | `PgTable[]`; `householdRowIs`                                                                                               |
| P1  | P            | The target id and parameters reach pasteable output                                                                                 | **accepted**                         | Never printed; redacted catch                                                                                               |
| P2  | P            | The shell-history residual is avoidable                                                                                             | **accepted**                         | `read -rs`, no `export`                                                                                                     |
| P3  | P            | A preview dry run is vacuous                                                                                                        | **accepted**                         | Project reset only; `--apply` refuses a preview database                                                                    |
| P4  | P            | Two targets in one environment                                                                                                      | **accepted**                         | Each refuses when the other's variable is set                                                                               |
| P5  | P            | Athlete-grain membership was unproven; an athlete deletion keeps the sign-in                                                        | **accepted**                         | P2's catalog rule; the notice says it since step 5                                                                          |
| P6  | P            | Make the restore point exact                                                                                                        | **accepted**                         | LSN and `now()` printed. ⚠️ If PGlite lacks `pg_current_wal_lsn()`, verify skips only that line                             |
| P7  | P, C         | Purge rules                                                                                                                         | **accepted**                         | PR 4 requirements 1–5                                                                                                       |
| C1  | C            | Pre-flight (d) over-refuses                                                                                                         | **accepted**                         | A household-relative helper; only ¬H→H refuses                                                                              |
| C2  | C            | Mutation fails on `23503`, not on an assertion                                                                                      | **accepted**                         | `assert.doesNotReject`                                                                                                      |
| C3  | C            | `count(*)` types differ by driver; the final re-count reads zero by construction                                                    | **accepted**                         | `count()` / `::int`; the re-count dropped. The refresh corrects "the FK aborts are the real check" for (e)–(g)              |
| C4  | C            | P3 should compare ids; P1/P2 edge cases; P4 lacked (c)                                                                              | **accepted**                         | Test plan                                                                                                                   |
| X1  | `OPS-3` plan | PR 1 should prove every row belongs to exactly one household                                                                        | **accepted**                         | P7; with `AND`, straddles match zero households                                                                             |
| X2  | `OPS-3` plan | Order: PR 1 → `OPS-3` restore → drill → PR 2                                                                                        | **accepted**                         | Header                                                                                                                      |
| X3  | `OPS-3` plan | Shared names and idioms                                                                                                             | **reconciled**                       | `rowsOf` kept; `OPS_3_REHEARSED_ON` and `ERASE_EXPECT_HOST` dropped                                                         |
| R1  | re-review    | An athlete erasure would also walk the household-grain tables                                                                       | **accepted**                         | D2 difference 4                                                                                                             |
| R2  | re-review    | P5 tested a resolver that only lands in PR 2b                                                                                       | **accepted**                         | P5 tests the core; P5b in PR 2b                                                                                             |
| R3  | re-review    | P6 needs a new minted scope                                                                                                         | **accepted** (superseded 2026-11-17) | A named const under `verify/`                                                                                               |
| R4  | re-review    | A not-found under `--apply` exited 0                                                                                                | **accepted**                         | `ErasureTargetNotFound`, non-zero                                                                                           |
| R5  | re-review    | `entries` was not locked                                                                                                            | **accepted**                         | In the `FOR UPDATE` set                                                                                                     |
| X4  | `OPS-2` plan | Q2: tombstone or hard delete for seed ids                                                                                           | **superseded 2026-11-17**            | Then: tombstones (D6). Now: `OPS-2` Q2 (a), re-key first; a seed-id target is refused                                       |
| X5  | `OPS-2` plan | Replace the seed refusal with M4                                                                                                    | **superseded 2026-11-17**            | The refusal returns, keyed to the re-key, not to the lift check                                                             |
| X6  | `OPS-2` plan | Take `SEED_HOUSEHOLD_WRITE_LOCK`                                                                                                    | **superseded 2026-11-17**            | `OPS-2` withdrew the lock                                                                                                   |
| X7  | own finding  | A seed-id restore hits its own tombstone                                                                                            | **superseded 2026-11-17**            | No tombstones                                                                                                               |
| X8  | `OPS-3` plan | Export `isSeedTombstone`                                                                                                            | **superseded 2026-11-17**            | No tombstones; passed back to `OPS-3`                                                                                       |
| N1  | P            | `N` = 30 collides with other 30-day numbers                                                                                         | **rejected**                         | Not shared with an operator procedure                                                                                       |
