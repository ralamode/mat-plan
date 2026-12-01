# Beta — a family that isn't Ray's can use mat-plan

> **Status: proposed 2026-09-30, awaiting Ray's review.** A cross-PR milestone, not an implementation
> plan: every row still gets its own branch, PR, and (where significant) plan and panels. The rows are
> filed in [plan.md](../plan.md); this file orders them and defines "done". It was hardened by a
> scope, architecture and security panel before it was committed — see the review log at the bottom.

## The goal

Invited households — a friend's family, a coach — use mat-plan on their phones for a few weeks, and
Ray learns whether it is worth widening. A tester can:

1. sign in with Google and land in **their own household**, never seeing anyone else's;
2. add their athletes; a new household starts on a sensible default program;
3. log every day on a phone at the gym;
4. **fix their own mistakes** without asking Ray to run a script;
5. leave, and have their data deleted.

And Ray can sleep: one household's data is unreachable from another — proved by tests, not by
convention — and a bad write can be restored without rolling back everyone else.

It ships in two steps, because the full feature set is months away at ~4h/week and a real family's
feedback is worth more than another month of guessing:

- **Beta 0 — one invited family.** The thinnest slice that is _safe_: isolation, identity, privacy, and
  just enough self-serve to start. **≈ 20–25 PRs.**
- **Beta 1 — 3–5 families, all the major features.** Program editing, schedules, streaks, invites,
  in-place correction. **≈ 20–30 more.**

Everything after that is post-beta (offline, the engine, the MCP, NL logging).

## Decisions

**Made (Ray, 2026-09-30):**

| Decision         | Choice                       | Consequence                                                                                                                                                                                                                                                                                          |
| ---------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline logging  | **Online-only beta**         | v1.5's PWA/sync phase is the first milestone after beta. On bad wifi a tester may have to retry a save; per-item `client_id` + `ON CONFLICT` makes a retry of the same submit a no-op.                                                                                                               |
| Who signs in     | **Parents and coaches only** | No child accounts. But a kid tapping their tile on a parent's phone **is** a child using the service, so PRIV-1 still needs a real privacy review — see below. For beta, **only a parent creates a household or an athlete**; a coach joins by a parent's invite (Beta 1).                           |
| Sign-in provider | **Google only, via Clerk**   | Clerk was already the spec'd choice; this **pulls it forward from v1.5** (spec, plan and AGENTS.md "Stack" are amended in this PR). Facebook and email links wait for a tester to ask. **Sign-up is invitation-only** — an open Google sign-up on a public repo is an open beta, not an invited one. |

**To decide — before the work that depends on it:**

| Question                                                                                                     | Decide by                                                                                                                                                                         | Recommendation                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Household in the URL, or only in the session?** ([HH-1](../plan.md) decided "path", before OAuth was a P0) | ⏳ **Written: [ADR 0006](../decisions/0006-household-addressing.md)** (proposed 2026-10-07). Unsigned — TEN-1 is its chunk 0 and does not start until the decision box is filled. | **Session-only for beta**, keep `/p/<profileId>` as the address. The ADR owns the argument, the measured blast radius of the path option, and the sourcing of the two prior incidents — the numbers live there and are not copied here, so they cannot drift. It also settles **404, not 403**, on a wrong household. It reverses a decision the maintainer made, so it is the maintainer's call. |
| **"Household" or "club"?** (HH-1 raised it)                                                                  | AUTH-1's plan — the first authored write to `households`                                                                                                                          | Keep "household" for beta; rename later is a copy change if the schema stays generic.                                                                                                                                                                                                                                                                                                             |
| **Household = a Clerk Organization?**                                                                        | AUTH-1's plan                                                                                                                                                                     | Evaluate. Native, email-bound, expiring invitations and memberships would replace a hand-built invite flow, and SECURITY.md already assumes an org-scoped Clerk key for the later MCP token. The cost is vendor coupling on the tenancy model.                                                                                                                                                    |
| How many families, and who?                                                                                  | Before inviting                                                                                                                                                                   | One for Beta 0. It shapes whether deletion and invites can stay runbooks.                                                                                                                                                                                                                                                                                                                         |
| Do testers need CSV export?                                                                                  | Beta 1                                                                                                                                                                            | Keep it working (CSV-1) but don't promote it; it is shaped for Ray's Claude workflow.                                                                                                                                                                                                                                                                                                             |

## What "all the major features" means

Confirmed against the backlog. Most of the logging core already ships; the gaps are everything a
stranger needs _around_ it.

| Feature                    | Today                                             | Beta 0                                                                                                      | Beta 1                                               |
| -------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Bodyweight log + correct   | ✅ V1-24 1a/1b                                    | —                                                                                                           | 1c/1d (duplicate cleanup + index)                    |
| Strength logging           | ✅, with **P0s V1-27, V1-30** open                | both P0s                                                                                                    | V1-24 3a/3b (correct a set)                          |
| Check-ins, life activities | ✅                                                | —                                                                                                           | V1-24 2 (correct a check-in)                         |
| Daily routine + editor     | ✅ (`/p/<id>/routine`)                            | —                                                                                                           | confirm-on-remove, restore default                   |
| History / day paging       | ✅ V1-15                                          | —                                                                                                           | —                                                    |
| **Delete / clear a day**   | ❌ only `db:correct`, which only Ray can run      | **V1-9b** — the only way a stranger undoes a mis-tap                                                        | —                                                    |
| **Athletes**               | ❌ created by the seed only                       | ~~**ONB-0** empty state~~ ✅ 2026-10-07; **PROF-1** create                                                  | PROF-1 rename + archive                              |
| **Programs**               | ❌ seed-only (`PROGRAM_SEED`)                     | **ONB-2** — a new household starts on The Daily Five (seeded under both A/B days, so no SCHED-1 dependency) | **V1-22** edit, **SCHED-1** which days               |
| **Sign-in + households**   | ❌ one shared access code, existence-only scoping | **TEN-1**, **AUTH-1**                                                                                       | invites, roles, step-up                              |
| Streaks                    | ❌                                                | —                                                                                                           | **MOT-1** (needs SCHED-1 so a rest day isn't a miss) |
| CSV export                 | ✅, CSV-1 open                                    | CSV-1                                                                                                       | —                                                    |

**Out of beta**, unchanged in the backlog: offline (v1.5), the engine and Ray's PPL (v2), the MCP/API
and LLM adapter (v3), NL logging (AI-1), the dashboard and charts (V1-16), DUALS, i18n, Facebook
login, child accounts, kid PINs.

## Beta 0 — one invited family

⚠️ **Re-scoped 2026-11-14 (maintainer): Beta 0 is the maintainer's family only; nobody is invited
until Beta 1.** _"No one will use the app in this stage, until we can program our own workouts."_ So:

- **Beta 0** is the safety and correction work on the maintainer's own household. Every exit criterion
  below still applies; together they now mean **ready to invite**, not "invite family #1". The phone
  run-through is done by the maintainer on a fresh test household.
- **The invite moves to Beta 1.** The chart's `invite family #1` node is Beta 1's first step, and the
  two-week check-in in "Beta 1" below now runs **on the first invited family, on Beta 1**, before
  widening to 3–5.
- **`ONB-2` moves to Beta 1** with the invite it existed for: its job is that a stranger's first day
  is not the maintainer's program. Its dose sign-off waits with it.

The text below is kept as written; read "invite family #1" as Beta 1's first step.

⚠️ **Added 2026-11-14 (maintainer): Beta 0 ends with [`FAM-1` — the family program](./fam-1-family-program.md)**,
after the work in "The remaining path" below. It is the thinnest slice of the PROG-1 re-scope that
holds the household's real program, and it is the point at which the household starts using the app.
The draft recommends running the phone run-through and the `PRIV-1` sign-off **after** it, so they
cover the Today an invited family will see and the new tables.

```mermaid
flowchart LR
  ONB[ONB-0 · first run ✅] --> S
  PRIV[PRIV-1 · notice, consent, deletion ✅] --> P1[PRIV-2 PR 1 · correct + fill notice.md ✅]
  P1 --> P2[PRIV-2 PR 2 · serve /privacy ✅]
  P2 --> AU
  C[ADR 0006 · household addressing ✅] --> T[2 · TEN-1 scope seam + proofs ✅]
  T --> AU[3 · AUTH-1 ✅ · Clerk, invite-only, claim the maintainer's household<br/>1a ✅ 1b-bis ✅ 1c-pre ✅ 1b ✅ 1c-1 ✅ 1c-2 ✅<br/>1c-3a ✅ 1c-3b ✅ 1c-4a ✅ 1c-4 ✅ 1d ✅]
  T --> T2[TEN-2 · movements per household · FIVE rows<br/>2a ✅ 2b ✅ 2c ✅ 2d ✅ · 2c-1 no-op, re-measure]
  AU --> S[4 · PROF-1, V1-9b]
  S --> F[FAM-1 · the family program, to step 15 ✅]
  K[14 · CAT-3 · the movement library ✅] --> R[fresh start of the live app ✅ 2026-11-26]
  F --> R
  O2[1 · the seed split OPS-2 ✅] --> R
  O2 --> P3a[PRIV-3 2a · the erasure core ✅]
  P3a --> R
  F --> W[FAM-1 step 16 · the week of real use]
  R --> W
  W --> B0[phone run-through, PRIV-1 sign-off · Beta 0 ends]
  N[0 · PII scan, required checks DX-5a] --> B0
  O2 --> B0
  O3[1 · the restore drill OPS-3] --> P3[PRIV-3 · deleting a family, the rest]
  P3a --> P3
  O3 --> B0
  P3 --> B0
  B0 --> I[Beta 1 · ONB-2, then invite family #1]
  T2 --> I
```

_Redrawn 2026-11-17:_ the chart ended at "invite family #1" from step 4, which has not been the
path since 2026-11-14 (no family is invited before Beta 1, and Beta 0 ends with `FAM-1`), and it
drew neither `FAM-1` nor item 14, `CAT-3`. It also fed the open ops and gate work into `AUTH-1`,
which shipped without it: the seed split, the restore drill, deleting a family, the PII scan and
required checks are drawn where they are still owed. `CAT-3` waits for nothing in step 4, so it
starts its own line; its fresh start waits for `FAM-1` step 15, `OPS-2` PR 1 and `PRIV-3` 2a, and
**not** for the restore drill or the rest of `PRIV-3` (the maintainer's decision, item 14 below).
`FAM-1` itself waits for neither ops item (FAM-1 plan D10). **A `FAM-1`
PR takes its step ids from [the FAM-1 plan](../plans/fam-1-family-program.md) §5 to §7**, never
from a chart; `CAT-3`'s chunks are in [its spec](../specs/cat-3-movement-library.md). A `CAT-3` PR
marks node 14.

**This is the canonical chart.** Every PR in this milestone embeds it with its own step marked
(`AGENTS.md` → "Milestone PRs also embed a progress chart"), so a reviewer sees what is still between
that PR and the finish. If a PR's position disagrees with this chart, the chart is what gets fixed.

### Why `AUTH-1` chunk 1c is four PRs, in that order

1c as planned was **19 files** and it is the **one-way door**, so it is split by _what each piece
makes reachable_: **1c-1** the principal (dark) · **1c-2** the "no household" screen · **1c-3** the
call sites and sign-out (split again into **1c-3a** the test seam and **1c-3b** the session requirement) · **1c-4** the resolver.

🔴 **The order is the REVERSE of what the plan implies, and that is deliberate.** The plan lists the
resolver first; doing that breaks the app — if `getHouseholdScope()` goes membership-based while the
call sites still check only the gate, every gate-authenticated visitor **without a Clerk session**
resolves `null` and gets an empty picker. Call sites first is safe: a visitor must have a session
while the household still resolves the old way, which is correct for Beta 0's one household.

**1c-2 comes before both doors** because until it lands, a `null` scope renders `PickerEmptyState` —
_"adding an athlete takes a change to this deployment's seed data"_, plus a link into a public repo.
That must never be what an invited parent reads.

**Ordering obligations, so they are gates and not preferences:**

| Step      | Must not land before          | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅ **1d** | ✅ **1c-4 merged 2026-11-03** | **A security obligation, not a sequencing preference — and it held.** `1c-3b` made every entry point check the gate **AND** a session, in-process; `1d` deleted the gate half, **2026-11-05**. Until `1c-4` made the household scope membership-derived, a session alone meant _"anyone this Clerk instance admits"_, so deleting the gate first would have **widened** access. `SECURITY.md`: middleware is not the auth boundary. ⚠️ `1d` shipped as **three PRs, not one** — the sign-in screen (#333), the one-way door, and a guard rename — and was **not** the "pure delete" `1a` framed it as: the gate was what `landing.spec.ts`, `capture.ts` and both harnesses' readiness route were built on. |
| **1c-4**  | **1c-3 merged**               | 1c-4 is what makes the no-household screen reachable by a parent. `NO_HOUSEHOLD_COPY.wrongAccount` prescribes signing out, and **1c-3 is what makes that performable** — before it, signing out of Clerk leaves the gate cookie in place.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **1c-3**  | —                             | Deletes `NO_HOUSEHOLD_COPY.notYet` (the "signing out isn't in the app yet" line) in the same PR as the control, and owes `data-inventory.md` §7/§8 the Upstash rows. Any NEW `householdState()` call site must establish a principal first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **1c-4**  | —                             | Flips `notice.md`'s _"it is not switched on … nobody has an account"_ paragraph and §7's Clerk/Google cells to present tense **in the same PR**: `wrongAccount` becomes true at that commit, not before. Also re-reads `PICKER_EMPTY_COPY`, whose committed audience argument (_"the reader either deployed this or was handed the code by whoever did"_) becomes false once an invited parent can reach an athlete-less household.                                                                                                                                                                                                                                                                         |

⚠️ **`TEN-2` entered this chart on 2026-10-08, and it entered as a FINDING rather than a plan
change.** Step 2's own criterion said _"either TEN-1 proves the picker and the metadata stay per
household, or TEN-2 moves into Beta 0"_; TEN-1 chunk 1d proved the metadata does **not**, so the
sentence fired. It hangs off `TEN-1` and gates the **invite**, not `AUTH-1`: nothing can serve two
households before AUTH-1, so the exposure window opens the moment household #2 exists. §2 carries the
evidence and the reasoning.

⚠️ **Two rows moved out of step 4 on 2026-10-07, and the reason generalises.** Step 4 previously
bundled `ONB-0` and `PRIV-1` behind `AUTH-1`, which cost schedule for nothing:

- **`ONB-0` started now, and is ✅ done (2026-10-07).** First run was **broken today**, a P0, blocking
  nothing — so holding it behind the auth chain bought no safety and delayed a live defect. It fed step 4;
  it did not wait for it. **Work that is already broken and blocks nothing is pure throughput**, and this
  row is the evidence: it shipped the same day it was pulled forward. Its two hand-offs into step 4 are
  the "add an athlete" control (**PROF-1**) and `shot`'s neutral home (**ONB-2**).
- **`PRIV-1` starts now, because it gates `AUTH-1`.** The Google consent screen needs a
  privacy-policy URL (§3), so privacy is **upstream** of auth, not a sibling of onboarding. It is also
  the row this file says "should not be designed casually", which is the other reason not to reach it
  late. **A hidden gate — work that blocks the critical path without appearing on it — is the cheapest
  schedule win available and the most commonly missed, because the dependency graph does not draw it.**

Both patterns are now recorded in [parallel-work.md](../parallel-work.md) → "How many lanes?", because
they are how to schedule any milestone, not facts about this one.

### 0 · Now, independent

- 🔴 **The public repo must not serve anyone's children's data — every ref, not just `main`.** OSS-1
  rewrote the tournament roster out of `main`, but older refs kept it. **Done 2026-09-30:** the one
  branch still carrying it (`docs/onb-2-daily-five`) was deleted after its draft was rescued (#198);
  a scan of all 30 remaining branches is clean. **Still open:** the read-only PR refs **#152–#167**
  carry it, and only **GitHub Support** can purge PR refs and cached commit views — Ray files that
  request. Then re-scan every ref (branches + `refs/pull/*`) with gitleaks.
- **Open P0s:** V1-30, V1-27, CSV-1 (check prod for kg rows first), DAL-1, SEC-3.
- **SEC-2** (SHA-pin every action, #195) and **the shared redirect helper fix (SEC-4)** from #193's review —
  `safeInternalPath` must reject `\`, `%5C`, `//`, absolute and `javascript:` URLs **before** any
  sign-in or invite flow reuses it.
- **DX-5(a)** — required checks, up-to-date branches, no direct pushes. A repo-settings change. (Its CI
  half, DX-5(b), can follow.)

### 1 · Ops fit for other people's data

- **OPS-1 — previews hold neither production data nor production credentials.** Today every preview
  gets the prod `DATABASE_URL` (deploy.md). The fix is **not** a Neon branch of prod — that clones every
  family's bodyweight into every preview. Previews get a database built from the seed only, and the
  Preview environment holds no production secret: a separate Clerk development instance, a separate
  Upstash, no prod Sentry DSN. Verify Vercel's fork-PR protection is on (the repo is public).
- **OPS-2 — split the seed: reference data for prod, fixtures for dev/CI.** `migrate.yml` seeds prod on
  every push, and the seed both writes Ray's family (with public, fixed UUIDs) **and** re-creates them if
  they are ever deleted. But `PROGRAM_SEED` is also how Ray's real program reaches prod, so: split into
  `seedReference` (prod) and `seedFixtures` (dev, CI, e2e, PGlite); keep Ray's program flowing until
  V1-22 replaces it; scope the ramp-target expansion by household (today it writes to every kid in the
  database).
- **OPS-3 — restore one household, rehearsed.** The restore runbook is a TODO stub. A whole-database
  point-in-time restore rolls back every other family's writes and un-deletes deleted ones, so the
  runbook restores **per household** (branch → extract → copy) and re-applies a deletion ledger. One
  drill; delete the drill branch after, since it holds everyone's data.
  **Since 2026-11-18 (maintainer: "Yes move it.") this is not on the path to the family's trial
  week.** It is built and rehearsed before the first outside family is invited, and the two exit
  boxes below stay as gates on that invite. While one family uses the app, the whole-database
  restore rewinds nobody else; the rule that no outside family's data is deleted before the drill
  stands.
- **Speed Insights** (ADR 0001 deferred it to prod cutover; it needs the CSP nonce plumbing).

### 2 · TEN-1 — one household cannot see another ✅ DONE

`listProfiles()` used to return every profile in the database and every write was existence-scoped
("any known profile id writes to that profile"). Accepted with one family; a breach with two.
**Shipped 2026-10-08** across four chunks
([the plan](../plans/ten-1-household-scope.md), 1a–1d), folding in **DAL-2**.

- **The ADR first** — [ADR 0006](../decisions/0006-household-addressing.md) (household addressing,
  above). **Accepted: option A, session-only** _(the maintainer, 2026-10-07; #252)_: `/p/<profileId>`
  stays the address and a wrong household is a **404**. TEN-1 and AUTH-1 both build on its answer.
- **TEN-1 — one scoping seam.** A `cache()`d `getHouseholdScope()` in `lib/dal`; **every** DAL read and
  write scopes through it. Before AUTH-1 it resolves to the maintainer's household; AUTH-1 then swaps
  only its implementation to session → membership, so the sweep happens once. The hand-written
  live-profile predicate count is **zero** — one named predicate, with a **required positional**
  scope, so a missed call site is a compile error — and two structural guards hold it there
  (`packages/db/src/scope.test.ts` for the type's containment, `apps/web/lib/dal/scoped.test.ts` for
  the DAL's call sites, with two enumerated exceptions and no more).
- **The proofs are the point, and they are built:** `db:verify` drives two households through every
  scoped read, write, correction and export in **both** directions, and `pnpm db:mutations` runs five
  committed patches that must each turn it red — because a boundary test that cannot fail is worse
  than none.
- 🔴 **The one question this step asked and had to answer "no" to.** _"Either TEN-1 proves the picker
  and the metadata stay per household, or **TEN-2** moves into Beta 0."_ The **picker** is proved per
  household. The **metadata was not** (`TEN-2a`/`2b` have since given `movements` a scoped
  `household_id` and `TEN-2c` dropped the global `slug` UNIQUE; the read leak's residual closes at
  `TEN-2c-1`): at the time, `movements` had no such column, so chunk 1d
  proved — in both directions, against a real database — that one household is handed another's
  movement row, that whoever types a name **first** pins that slug's name / `is_bodyweight` /
  `unit_default` for everyone including on the other household's own correctly-scoped Today card, and
  that a session write the seam **refuses** has already committed the caller's text (a cross-tenant
  _write_ primitive surviving its own refusal).

  **So TEN-2 moves into Beta 0** — recommendation recorded with its evidence in
  [the plan](../plans/ten-1-household-scope.md) → _"1d as built — the catalog verdict"_, the
  maintainer's call. **Its deadline is step 4's invite, not AUTH-1's merge:** nothing could serve two
  households before AUTH-1 (the resolver **threw** on a second live household — removed at 1c-4), and
  the window opens
  the moment household #2 exists — which is AUTH-1's _"a new user gets a new, empty household"_ plus
  _"invite family #1"_. So **AUTH-1 is still next**; TEN-2's five rows ran beside AUTH-1's dashboard
  and runbook work, and ✅ **four of them have landed** — the fifth, `TEN-2c-1`, is a measured no-op
  held open as a pre-invite re-measure, so **TEN-2 no longer blocks the invite**.

  ✅ **The sharper invite precondition TEN-2a named is CLOSED, by `TEN-2c` (2026-10-12).** It read
  _"NO SECOND HOUSEHOLD MAY EXIST BETWEEN TEN-2b's DEPLOY AND TEN-2c's"_, and it was a different and
  worse failure than the leak: with TEN-2b's global-first resolver live and the non-partial
  `movements_slug_unique` still in place, household A typing a novel name inserted
  `(household_id = A, slug = 'x')`, and B typing the same name then **violated that global
  constraint**, which was not the arbiter — `23505` propagated out of `findOrCreateMovement` and **B's
  session write failed**. So in that window A could permanently deny B the ability to log any movement
  name A typed first: a cross-household **availability** primitive, inside the arc whose purpose is
  isolation. It was **structural** — both resequencings were considered and rejected (dropping the
  constraint in 2b fails every write from code deployed before 2b with `42P10`; moving the writer into
  2c just moves the boundary) — so the control was the **schedule**, with 2b's `23505` fallback
  degrading the denial into the pre-existing read leak. **Migration `0017` removed it structurally**:
  the two partial indexes are the only arbiters now, so B's own row simply inserts, and the window was
  never reachable in production (the scope resolver threw on a second live household — removed at
  1c-4).
  Reasoning: [TEN-2a's plan](../plans/ten-2a-household-movements.md) → _"The 2b→2c window"_.
  ✅ **And this settles the PR count: TEN-2 is FIVE rows, not three or four** — `2a`, `2b`, `2c`,
  `2c-1` (the split backfill) and `2d` (the `VALIDATE` plus the fallback's deletion), all filed in
  [plan.md](../plan.md). ✅ **`TEN-2d` — that blocker, the arc's only mechanical production-side gate
  — landed 2026-10-13.** With it discharged, **the invite waits on `AUTH-1` (step 3) and the
  self-serve step 4** (`PROF-1`, `ONB-2`, `V1-9b`), plus `TEN-2c-1`'s pre-invite re-measure.

- ✅ **TEN-2a has landed (2026-10-09):** `movements.household_id` + the two partial unique indexes,
  **dark** — no reader, no writer, the global `slug` UNIQUE untouched, every row proved still `NULL`.

- ✅ **TEN-2b has landed (2026-10-11):** the writer is **scoped and global-first**, the FK is
  `VALIDATE`d (migration `0016`), and `seedProgram` resolves the global namespace only.
  [Plan](../plans/ten-2b-scoped-movement-lookup.md). **Two of chunk 1d's three defects are closed**: a
  session write the seam refuses now leaves its row in the **caller's own** namespace (garbage, not a
  cross-tenant write), and the other household's Today card can no longer render another household's
  free text — `seedProgram` **refuses** loudly instead. 🔴 **The verdict read `LEAKS` here, deliberately
  and provably:** the non-partial `movements_slug_unique` forbade two households a row for one slug, so
  the second household to type a name was handed the first's row — chosen over failing a child's
  session write. ⚠️ **And `TEN-2b` measured a price `TEN-2a` had asserted away**: that fallback leaves
  a cross-household `entries.movement_id` which **aborts the household-deletion procedure** (`23503`),
  so `runbooks.md` pre-flight (d) carries a repair step and `schema.ts` no longer claims the reference
  is "prevented by construction".
  ⚠️ **TEN-2b deferred two items it was briefed to carry, each with a new backlog row rather than a
  note in a merged plan:** `TEN-2b-1` (move find-or-create inside the session transaction) and
  `TEN-2b-2` (the orphan-row correction). Neither blocks the invite on its own.

- ✅ **TEN-2c has landed (2026-10-12):** migration `0017` **dropped the non-partial
  `movements_slug_unique`** and added the end-state CHECK `movements_global_row_has_pattern`,
  `NOT VALID`. [Plan](../plans/ten-2c-drop-global-slug-unique.md). ✅ **The cross-household DENIAL
  window is closed** — two households now each hold their own row for one slug, so
  `findOrCreateMovement`'s `23505` fallback is unreachable; it survived one more PR for the deploy
  race and `TEN-2d` **deleted** it (below). **And the price `TEN-2b` measured is paid off, asserted
  rather than claimed:**
  `db:verify` proves `runbooks.md` pre-flight (d) reads **ZERO** across `entries` **and**
  `prescriptions`, and that step 11's `DELETE FROM movements` **completes** instead of aborting
  `23503` — both assertions **inverted rather than retired**, with `pnpm db:mutations` still 6/6 RED.
  ⚠️ **What it did NOT close, stated plainly because the plan's own first draft got this wrong:** the
  **pre-`TEN-2b`** rows still sitting at `household_id IS NULL` are served to every household by
  global-first. That is the **read** leak's residual, and it closes at **`TEN-2c-1`** (the split
  backfill); `0017` only stops it growing, via the new CHECK. Also: the seed's **shadow guard no
  longer throws** — it inserts the curated row and **warns**, with counts only (until `CAT-3` A2-i it named the seed slug) and never the
  household's free text, because `migrate.yml` publishes that message to a world-readable Actions log.
  ✅ **`TEN-2d`'s `VALIDATE` was the invite gate; it has since landed** (below).

- ✅ **TEN-2d has landed (2026-10-13):** migration `0018` ran `VALIDATE CONSTRAINT
movements_global_row_has_pattern` — **the arc's only scan of real production rows**, since
  `db:verify` runs on PGlite and never against prod — and **deleted** `findOrCreateMovement`'s `23505`
  `catch`. `db:verify`'s `convalidated` assertion flipped `false` → `true`.
  🔴 **The production census, 2026-10-13, measured BEFORE the migration:** 35 `movements` rows — **35
  global, 0 household-owned** — all 35 exact members of `MOVEMENT_SEED_PUBLIC_IDS`, so **0** non-curated
  global rows, **0** `TEN-2c-1` input, **0** `TEN-2b-2` input, **0** pre-flight (d) rows, and **0**
  global rows with `pattern IS NULL`, which is why the `VALIDATE` could not wedge. `0 household-owned`
  means **nobody has ever typed a free-text movement name in production** — **the hazard was latent for
  the whole arc.** That is not the same as the work being unnecessary: the defect was reachable the
  moment a second household existed, which is exactly what this milestone's invite creates.
  🔴 **So `TEN-2c-1` is a NO-OP on current data and is NOT closed** — ⚠️ a dated zero is not an
  invariant (`TEN-2a`'s own discipline). It becomes **"re-measure immediately before the invite;
  implement only if non-zero"**, and the now-validated CHECK prevents new ones. ⚠️
  [SECURITY.md](../../.github/SECURITY.md)'s three-row rule **still stands**, because `AUTH-1` has not
  landed.

- TEN-1 alone proves _consistent scoping_. Isolation is only _authorized_ once AUTH-1 lands — the exit
  criteria say both, and this is the single most likely thing to over-read about this step.

### 3 · AUTH-1 — Clerk, Google, invitation-only

**PLAN: [auth-1-clerk-google.md](../plans/auth-1-clerk-google.md)** — **six** chunks, hardened by a
seven-lens panel that moved one chunk boundary and found three chunks red by construction. It settles the two questions the decisions table above deferred to it (**Clerk
Organizations: recommended against for Beta 0**, with the cost of being wrong priced; **"household"
over "club"**), and it puts two things back to the maintainer. First, it recommends that _"a new user
gets a new, empty household"_ (below) **leave AUTH-1** for the invite row: that clause is what opens
`TEN-1` 1d's proven cross-tenant catalog write, and `TEN-2b` is what closes it. Second, it finds that
the _"existing export-enumeration test"_ named below is an export-**shape** guard that cannot carry an
auth assertion, so the enforcement is a **new** test rather than an extension.

- Clerk with **only** the Google strategy enabled and **sign-up restricted to invited emails**. The
  dashboard settings live nowhere in code, so they go in a runbook checklist — along with the
  production instance's own Google OAuth credentials, the consent screen's privacy-policy URL (**PRIV-2**
  first — it is the row that ships `/privacy`; this said PRIV-1 until AUTH-1's panel caught it), and the
  domain.
- A **`household_members`** table (migration + ERD): a user belongs to a household; the first user is
  its owner.
- **Ray's existing household is claimed, not inherited.** A guarded `db:correct` correction binds it to
  Ray's Clerk user, run **before** the gate goes. No code path may ever treat "the seed household" or
  "the first sign-in" as an owner — its ids are public. A new user gets a new, empty household (a
  TEN-1 proof).
- **The gate is retired; the session replaces it everywhere it was checked.** Every `'use server'`
  export, gated page and Route Handler rejects a caller with no session, enforced by extending the
  existing export-enumeration test so a new action without the check fails CI. `auth()` fails closed;
  the middleware matcher is not relied on (SEC-1's lesson).
- The per-user rate limit: the existing Upstash limiter re-keyed from IP to user id.

### 3b · Authoring — the program gets a write path

**Added 2026-10-06, [ADR 0005](../decisions/0005-programming-model.md).** Beta 0 previously scoped
self-serve as ONB-0 + PROF-1 + ONB-2 + V1-9b. That understated it: a household cannot be productive on
programming it cannot change, and today **changing one prescribed load means editing TypeScript and
deploying**. The model is settled; the milestone is V1-22's own smallest slice.

**The spec is the contract:
[docs/specs/v1-22-authoring-program-editing.md](../specs/v1-22-authoring-program-editing.md)** — 17
acceptance criteria, the `ProgramEditDTO` contract, and six chunks in an order its panel corrected. It
is the single home for that ordering; this section deliberately does not restate it.

Two things the panel changed about the shape of this milestone, worth recording here because they
reverse what this doc previously said:

- **It is additive-only after all.** The seed guard needs no column — a day-scoped existence check in
  `seedProgram` beats a marker and is the only option that survives a reorder that compacts.
- **The seed was never a gate for editing values.** `onConflictDoNothing` is insert-only, so a value
  `UPDATE` already survives a re-seed. The guard gates add/remove/reorder only, which puts three PRs
  rather than six between here and the pain being gone.

**Integration and exit criteria are in the spec**, under
[§Integration](../specs/v1-22-authoring-program-editing.md) — the six invariants that span chunks and
so belong to no single PR, each with the chunk that closes it. This milestone is the first to run
chunks in parallel across pillars, which is why it is the first to need them written down.

Alongside, independently shippable: **[UI-1](../plan.md)** (the form becomes the day) and
**[SET-1](../plan.md)** (preferred units). The routine picker's offer list and the wrestling drills
**left this milestone** as backlog rows — independent PRs sharing nothing with the write path — and
TEST-1's routine-editor spec left with them.

**Deferred to a scheduling ADR, after beta:** RRULE recurrence, rotation as data, `day_role` becoming
rows, workout creation, and the planned-occurrence row.

### 4 · Just enough self-serve

⚠️ **`ONB-0` and `PRIV-1` moved out of this step on 2026-10-07** (see the chart above). `ONB-0` runs
**now** — it is a live P0 that blocks nothing — and `PRIV-1` runs **now** because it gates `AUTH-1`.
Their deliverables are unchanged and still written below; only when they start has moved.

- **ONB-0 — starts now, not here.** An explained empty state; a new household no longer inherits the
  maintainer's routine. **First run is broken today**, so this is a live P0 and it waits on nothing.
- **PROF-1 (create)** — add an athlete. The first profile-creating endpoint: both panels, the full
  boundary-test set.
- **ONB-2** — a new **household** starts on [The Daily Five](../programs/daily-five-default.md)
  (#198, corrected in #199). Programs are per household, not per athlete. **Decided (Ray, 2026-09-30): the A/B
  stopgap** — the same rows seeded under both `strength_a` and `strength_b`, so there is no new day
  role, no CHECK migration and **no SCHED-1 dependency**. Accepted consequences: CSV `session_type`
  alternates `strength-a`/`strength-b`; it runs every day; the real per-household daily role waits for
  SCHED-1 in Beta 1. Its doses are model-drafted and need Ray's (or a coach's) sign-off before seeding.
  Beta 0 ships **fixed doses + first-run copy**; the per-movement tap loop and ramp wait for the engine
  (post-beta). The rows are written at household creation, never via `PROGRAM_SEED` under Ray's
  household (that would replace YDP).
- **V1-9b** — delete a logged item and clear a day.
- **PRIV-1 — starts now, because it gates `AUTH-1`. Privacy done as a review, not a checkbox.**
  §3's Clerk consent screen needs the privacy-policy URL, so this is upstream of auth.
  ✅ **The documents are written** ([plan](../plans/priv-1-privacy-review.md),
  [docs/privacy/](../privacy/)): the [notice](../privacy/notice.md), the retention policy, the
  deletion procedure ([runbooks.md](../runbooks.md)) with its residuals, the `AUTH-1` consent
  checklist, and SECURITY.md's threat model rewritten for many households, adults and coaches. The
  deliverables are not restated here — the documents own them.

  **What is left, and it is the half that gates `AUTH-1`:** `PRIV-2` (serve the notice at `/privacy`,
  which is where the consent-screen URL points) and `PRIV-3` (the deletion as a guarded script with a
  `db:verify` proof). Plus four blanks the notice names rather than guesses: the Neon / Sentry /
  Vercel retention windows and the contact route.

  ⚠️ Bodily measurements of minors may count as health data under some state laws. **This file is not
  legal advice; get a second opinion before inviting anyone** — the one open question PRIV-1 says
  nobody in this repo can close.

### Beta 0 exit criteria — invite family #1 when

- [ ] No ref on the public remote — branches **and** PR refs — contains third-party or child PII,
      verified by a scan over every ref.
- [ ] No open P0. DX-5(a) merge gates are enforced.
- [ ] Previews hold no production data and no production credential; fork protection is on (OPS-1).
- [ ] The prod seed writes reference data only and cannot re-create a deleted household (OPS-2; PR 1 is merged and applied, #592).
- [x] ✅ **2026-11-26.** The live app holds no test athletes (`CAT-3`'s fresh start; OPS-2 PR 2 is retired, since after the fresh start it has no target).
- [ ] A single household has been restored from backup without touching any other (OPS-3).
- [ ] `db:verify` proves that a second household cannot read, write, correct or export the first's data —
      every entry point, including the movement catalog (TEN-1).
- [ ] Every action, page and route handler rejects a caller with no session; a profile outside the
      session's household is a 404; per-user data is never cached across users (AUTH-1).
- [ ] An uninvited Google account cannot create a household. Ray's existing household is reachable after
      he signs in, and only by him.
- [ ] On iOS Safari and Android Chrome, with no help: sign in → add an athlete → log a day → delete a
      mis-logged entry.
- [x] ✅ **2026-11-26.** Privacy notice, consent and retention policy are live; household deletion has been run once end
      to end; the privacy review is **signed off by the accountable role, with a date** (PRIV-1).
      _2026-11-26: the household deletion has run end to end in production (the fresh start's
      erasure, every check zero), and the maintainer signed the notice off the same day (#827),
      ahead of the phone run-through by choice._
      _(Was "by a named person" — `AGENTS.md` forbids personal names in docs, which made this
      unsatisfiable as written. Amended by PRIV-1; same accountability, the form this repo permits.)_
      **Live** means `PRIV-2` has shipped `/privacy` on the app's own domain — a `docs/` file is not a
      URL a consent screen can point at. **And the notice ships with no blanks:** the Neon, Sentry and
      Vercel retention windows filled from their consoles, and a real contact route.
- [ ] `OPS-3`'s per-household restore has been rehearsed **before** any real household is deleted —
      until it exists, a mistaken deletion is not recoverable without rolling back every other family
      (PRIV-1).
- [x] ✅ **No minor's name in the tree** (2026-10-08): `OSS-1`'s rename is done — 57 files / 309
      occurrences down to **1**, a comment in an **applied** migration the forward-only guard forbids
      editing, recorded as a residual. Two sites were **scrubbed rather than renamed** (a per-athlete
      load table, and real rows quoted as CSV-contract examples), and two further classes the inventory
      had missed are closed: real bodyweight values quoted as examples, and two minors' ages and
      bodyweights ([data-inventory.md](../privacy/data-inventory.md) §9).
      ⚠️ **Forward exposure only** — `git log -S` still finds every prior value and the commit author is
      in every commit; history rewriting was out of scope and remains un-chosen. Log data in the tree is
      bounded by the same §9: dated weigh-in times survive in a correction's committed evidence,
      de-named.
- [ ] SEC-3 merged: server-side errors carry no bodyweight to Sentry.

## The remaining path to Beta 0 — sequence and sizing (2026-11-13)

🔴 **The headline: almost nothing left for Beta 0 is feature work.** The exit criteria above are
ops, privacy and one manual run-through. Meanwhile the lanes in flight — `UI-5`, `PICK-1` PR 4,
`V1-22` chunk 3, `PROG-1` — are **not in the gate at all**. That is not an argument against them;
it is an argument for knowing which is which.

### What the gate already has

Ticked but not crossed off above, verified 2026-11-13: `TEN-1` ✅ · `AUTH-1` ✅ (complete 2026-11-05)
· `OPS-1` ✅ (2026-10-09) · `PRIV-2` ✅ (2026-10-15) · `SEC-3` ✅ (2026-10-01) · `OSS-1` ✅
(2026-10-08) · `ONB-0` ✅ (2026-10-07).

### What is left, in dependency order

**Status on 2026-11-26.** `FAM-1`'s chart is merged (2026-11-20) and **`CAT-3`'s fresh start ran
on 2026-11-26** as an erase, the maintainer's choice over carrying a week of real data across: every
check zero, merges unfrozen the same day. That ticks "no test athletes" and runs the household
deletion end to end. The maintainer signed off `PRIV-1` the same day (#827). What is left
before the first invite:

- **The maintainer's:** the week of real use (`FAM-1` step 16, from 2026-11-26), the phone
  run-through; the ref scan's three steps; `DX-5(a)`; the sign-in
  provider's bot protection.
- **PRs, each with an approved plan:** four `CAT-3` PRs
  ([plan](../plans/cat-3-after-the-fresh-start.md)), `PRIV-3` 2b, 3 and 3b, and the ref scan
  ([plan](../plans/oss-1-scan-every-ref.md)).
- **No plan yet:** `OPS-3`, the per-household restore drill. It left the trial week's path on
  2026-11-18 and still gates the first outside invite.

**Status on 2026-11-19.** The table below is the picture of 2026-11-13, kept as written. Since then:

- **Rows 2 to 5 were re-scoped by FAM-1** ([its milestone](./fam-1-family-program.md), lane S). `V1-24` 3b
  shipped as the new day page, with bodyweight and practice and none of the old forms. `V1-9b` B1-3,
  the hide screen, was cut on 2026-11-15. B1-2 (#547) and B2-0 (#514) are merged, and B2, Clear this
  day, is lane S's one PR left. So the run-through's "delete a mis-logged entry" is now: un-tick a
  row, and clear a day.
- **Row 6, `OPS-3`,** gates the first outside invite, not the family's trial week (the maintainer,
  2026-11-18). It has no plan yet.
- **Row 7, `OPS-2`:** PR 1 is merged and applied (#592). PR 2 is retired.
- **Row 8, `PRIV-3`:** its first PR (#520) and the erasure core (PR 2a, #654) are merged. The household command,
  the athlete command and the program removal are planned in detail
  ([`priv-3-guarded-deletion.md`](../plans/priv-3-guarded-deletion.md)) and follow the fresh start. The purge window is after Beta 0
  (the maintainer, 2026-11-19).
- **Rows 9 to 12** are still to do. Rows 9, 11 and 12 are the maintainer's own steps; row 10, the PII
  scan over every ref, is one small PR with no owner yet.
- **Not in this table, and now the larger part of Beta 0:** [`FAM-1`](./fam-1-family-program.md),
  whose milestone says which of its steps are not planned in detail, and
  [`CAT-3`](../specs/cat-3-movement-library.md), the movement library, with the fresh start.

Sizes are **PRs**, calibrated against this repo's own measured distribution over the last 60 merges:
median **368** insertions, p25 **174**, p75 **906**. So S ≈ ≤200, M ≈ ~400, L ≈ ~900+.

| #   | Work                                                                                                                                         | Why it gates Beta 0                                                                                 | PRs               | Size     | Waits on                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------- | -------- | ------------------------------------------------------------ |
| 1   | **`V1-9b` B1-1** — the hide/restore writer, `packages/` only                                                                                 | The run-through requires "delete a mis-logged entry"                                                | 1                 | M        | ✅ B0 (shipped 2026-11-12)                                   |
| 2   | **`V1-9b` B1-2** — the entry actions and DAL                                                                                                 | same                                                                                                | 1                 | M        | 1                                                            |
| 3   | **`V1-24` 3b** — the removed-entries list                                                                                                    | B1-3's screen sits on it; **no plan file yet**                                                      | 1–2               | M        | —                                                            |
| 4   | **`V1-9b` B1-3** — the hide UI                                                                                                               | The run-through's "delete" step is this screen                                                      | 1                 | M        | 2, 3                                                         |
| 5   | **`V1-9b` B2** — clear a day                                                                                                                 | Completes the row; not strictly in the gate                                                         | 1                 | S–M      | 4                                                            |
| 6   | **`OPS-3`** — per-household restore, rehearsed, + the deletion ledger (before the first invite, no longer before the trial week: 2026-11-18) | _"Until it exists, a mistaken deletion is not recoverable without rolling back every other family"_ | 1 + a drill       | M        | —                                                            |
| 7   | **`OPS-2`** — split the seed into reference vs fixtures                                                                                      | The prod seed must not re-create a deleted household                                                | 1                 | M        | —                                                            |
| 8   | **`PRIV-3`** — household and athlete deletion as guarded scripts                                                                             | `PRIV-1`'s "deletion run once end to end" box                                                       | 4–5               | M ×3 + S | 6, 7, the `OPS-3` drill; on the seed household, also `SEC-6` |
| 9   | **`DX-5(a)`** — required status checks                                                                                                       | "merge gates are enforced"                                                                          | repo-admin, no PR | —        | —                                                            |
| 10  | **The PII scan over every ref**                                                                                                              | Branches **and** PR refs, not just `HEAD`                                                           | 1                 | S        | —                                                            |
| 11  | **The phone run-through**                                                                                                                    | iOS Safari + Android Chrome, unaided                                                                | manual            | —        | 4                                                            |
| 12  | **`PRIV-1` sign-off**                                                                                                                        | A dated decision by the accountable role                                                            | —                 | —        | 11                                                           |

**≈ 10–11 PRs plus two manual steps**, of which **5–6 are the `V1-9b` arc** and four are ops/privacy.

⚠️ _Added 2026-11-14:_ **13 · [`FAM-1`](./fam-1-family-program.md)** follows, ≈ 3–4 docs PRs + 23 code PRs
and a week of real use (its first program write waits on 7, and its logging and Today steps on 3–5). It owns
removing `PROGRAM_SEED` from production, which this table's item 7 (`OPS-2`) leaves open as its Q3.

⚠️ _Added 2026-11-17 (maintainer):_ **14 · [`CAT-3`](../specs/cat-3-movement-library.md), the movement
library**, moves here from Beta 1: its schema, an extensive catalog authored and reviewed in-house, and the picker's filters and fuzzy search. It runs beside
`FAM-1`'s lanes and ends with a **fresh start of the live app** (the seeded household is deleted
through item 8's erasure and the household signs in again), which comes **before** `FAM-1`'s week
of real use and replaces `SEC-6`'s re-key. By the maintainer's decision that fresh start is not a
normal deletion: it does not wait for item 6's restore drill (`OPS-3`), which stays an exit
criterion below. 27 to 34 PRs; its spec has the order.

### Three dependencies worth seeing before sequencing

1. 🔴 **`OPS-3` and the runbook stub are the same work.** `runbooks.md`'s restore section is
   `_TODO — document creating a pre-migration Neon restore point/branch_`. `V1-9b` B0's plan cited it
   as its rollback floor and the panel caught that it is unwired. Writing it discharges `OPS-3` **and**
   retroactively makes B0's rollback claim true. Highest leverage item on the list.
2. **`V1-24` 3b has no plan and sits in the middle of the `V1-9b` chain** (B1-3 waits on it). It is
   the one unplanned thing inside the gate.
3. **`PRIV-3` needs a runner change with its own plan** — `Correction.run` takes no target, so it
   needs `--household <public_id>`; and no household id may be committed, because that plus the public
   Applied table would publish a register of who asked to be erased.

### Velocity, measured — and why not to trust it too far

PRs merged to `main` per week: W40 **58** · W41 **62** · W42 **16** · W43 **13** · W44 **17** ·
W45 **33** · W46 **21** (partial). Recent sustained rate ≈ **20/week**; the October spikes were
documentation-heavy weeks.

⚠️ **PR count is a poor proxy for effort and the mix is what matters.** On 2026-11-12 five PRs
merged, ranging from a one-line eslint config to a migration with a production gate and a two-lens
review. At this list's mix — several M-sized PRs with panels, two needing plans, one needing a
production drill — the honest read is **2–4 working weeks of the ~4h/wk budget**, with items 6 and 8
carrying the most uncertainty because both touch production data for the first time.

**Do not read a date off this.** It is an ordering with sizes; a timeline needs the velocity figure
revisited against the actual mix, which is a separate exercise.

### What is in flight and NOT in the gate

`UI-5` (planned, panelled) → `PICK-1` PR 4 → `UI-3`; `V1-22` chunk 3's implementation; `DX-13`;
`PROG-1`'s order. All worth doing; none of it moves Beta 0 closer. **If the goal is to invite family
#1, items 1–12 above are the list.**

## Beta 1 — 3–5 families, all the major features

### Beta 1 schedule (Gantt): the one chart, updated as work merges

_Started 2026-12-01 (maintainer)._ **This chart is Beta 1's canonical progress chart.** A Beta 1 PR
embeds it per AGENTS.md → "Milestone PRs also embed a progress chart", marks its own task `active`,
and moves it to `done` in the same PR. **Dates are forecasts, not commitments.** They come from
measured pace:

- the contract owner alone ships about 3–5 PRs a day;
- several lanes together have shipped 25–60 a day;
- one migration can be unapplied on `main` at a time.

A forecast that slips is moved in the next PR that touches it, with no separate status PR. The PR
counts are the spec's ([§ Chunks, in order](../specs/beta-1-g1-first-invited-family.md#chunks-in-order)).

```mermaid
gantt
  title Beta 1 — gate 1 (first invited family), then gate 2 (3–5 families)
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  todayMarker on

  section Planning
  Alignment pass, Delta 2, chunk 0 plan (PRs 859, 860)  :done,   plan0, 2026-11-30, 2d
  refine-idea - G2's open questions                    :active, ri,    2026-12-01, 2d
  Vertical slicing (Fable drafts, ChatGPT reviews)     :        slice, after ri, 3d
  Gantt (this) and the performance ledger              :active, gl,    2026-12-01, 4d
  Lanes refreshed, models set                          :        lanes, after slice, 1d

  section Chunk 0 - the contract (11 PRs)
  PR 1 0a-i origins and the day shape                  :active, c01, 2026-12-01, 1d
  PR 4 0b-i ADR amendments (docs)                      :active, c04, 2026-12-01, 1d
  PR 6 0c-i real-runner spike                          :active, c06, 2026-12-01, 2d
  PR 2 0a-ii inputs, refusals, read-shape proof        :        c02, after c01, 1d
  PR 3 0a-iii setup shapes and constants               :        c03, after c02, 1d
  PR 5 0b-ii move and Change days shapes               :        c05, after c02, 1d
  PR 7 0d-i fixtures                                   :        c07, after c05, 1d
  PR 8 0d-ii members, fakes, decideMove                :        c08, after c07, 1d
  PR 9 0d-iii copy and the copy guard                  :        c09, after c02, 1d
  PR 10 0e-ii board, ranges, RG register               :        c10, after c08, 1d
  PR 11 0e-i and 0f - the freeze                       :crit,   c11, after c10, 1d
  Contract frozen (Gate A)                             :milestone, ga, after c11, 0d

  section G1a - the invite
  Chunk 1 - migrations, one at a time (11)             :        m1, after c11, 6d
  Chunk 2 - the thin slice                             :        ts, after c11, 2d
  Chunk 2w - writers and actions                       :        w2, after ts, 5d
  Lane L - logging screens (3a)                        :        l3, after lanes, 8d
  Lane P - programs screens (4a)                       :        p4, after lanes, 8d
  Lane O - onboarding and ops (5a)                     :        o5, after lanes, 8d
  Maintainer confirms The Daily Five                   :crit,   d5, 2026-12-01, 9d
  Chunk 6 - the invite week                            :crit,   iw, after w2, 7d
  Invite family 1                                      :milestone, inv, after iw, 0d

  section G1b - the weight work
  Chunk 7 - G1b migrations                             :        m7, after m1, 4d
  Chunk 8 - catalog                                    :        cat, after m7, 4d
  Chunk 9 - weights screens                            :        wt, after cat, 7d

  section G2 - 3-5 families
  G2 spec and prototype                                :        g2s, after slice, 6d
  G2 build - streaks, History, Progress, Last time     :        g2b, after inv, 21d
  Two weeks of use, then the feedback check-in         :        use, after inv, 14d
  Widen to 3-5 families                                :milestone, wide, after g2b, 0d

  section Ops and performance
  OPS-3 restore drill                                  :active, ops3, 2026-12-01, 7d
  PERF-3 finished, then the gym re-measure             :        perf, 2026-12-01, 5d
```

**How to read and update it:**

- **Status words:**
  - `done`: merged and confirmed on `main`;
  - `active`: a PR is open, or work has started;
  - `crit`: on the critical path, or a gate held by the maintainer.
- **Dependencies are `after`,** so moving one bar's dates moves everything behind it.
- **G1b doesn't hold G2** (spec § Delta 2). G2's build follows the invite, not chunk 9.
- **What the slicing changes:** the vertical slicing replaces the lane bars (L, P, O) with the
  vertical lanes it defines. G2's bars become G2's own chunks once its spec exists.

_The plan below (2026-11-14) is kept as written. The G1 spec and this chart now set Beta 1's order,
and the slicing PR rewrites what remains of it._

Starts after family #1 has used Beta 0 for two weeks **and Ray has read their feedback and decided to
widen.**
⚠️ _Re-stated 2026-11-14:_ family #1 is now invited **at** Beta 1 and uses Beta 1 for two weeks;
the feedback check-in decides the widening to 3–5 (see the note under "Beta 0"). That check-in is a step, not an afterthought — it is the reason for the beta.

⚠️ **Re-ordered 2026-11-14 (proposed, with [`FAM-1`](./fam-1-family-program.md); the maintainer decides).**
`FAM-1` takes the slice of PROG-1 that one household on one program needs; what it leaves moves
here, in this order:

⚠️ _Revised 2026-11-14 (maintainer): logging and scheduling come first_, so the household's own use
improves before anyone is invited, and the invited family gets per-athlete days on day one.
`FAM-1` now also takes supersets and per-row strength logging.

1. **Logging:** `FEED-0` · (`V1-24` 2b folded into `FAM-1` step 13b, 2026-11-14) · `PICK-1` PR 4 ·
   `MOV-1` · structured worn load (GAP-3 PR 4b).
2. **Scheduling:** `SCHED-1` 1b, 1d, 1e → `ASSIGN-READ` → `ASSIGN-1` (per-athlete days, Move,
   Change days, Undo; several programs and Take off moved into `FAM-1`, 2026-11-14) · rotation for created programs (R3) · **the nothing-due-day
   rule**, including optional workouts → `MOT-1`.
3. **Before the first invite:** `ONB-2`, re-scoped 2026-11-14 (proposed): a new household browses 2–3
   curated starters and tries one as an editable copy, or builds its own. **No default program ships** (maintainer, 2026-11-14) ·
   V1-22 A4-3c and A4-4 · `PROGS-1`. Then invite family #1.
4. **During the two weeks:** authoring depth: `TGT-1` · changing a superset mid-workout · the
   athlete's note (R8) · `ITEM-1` with `ACT-1` · `CLONE-1` → `RETIRE-1` → `HIST-1`, with V1-22 chunk
   3's verdict.
5. **Widen to 3–5:** household members by invitation, step-up, self-serve deletion, client-side
   Sentry, the audit log, the support runbooks.
6. `V1-16`, `PROGS-2` (`CAT-3` moved into Beta 0 on 2026-11-17). `CAT-4` (a catalog admin) and
   `CAT-5` (variations) joined on 2026-11-17: wanted before the pilot, not scoped, and not yet
   placed in this order.

Each group is planned, prototyped and signed off when Beta 1 is planned, after Beta 0's sign-off.

The list below is kept as written; the bullets above set the order.

- **Programs:** **V1-22** (edit a program — its plan sizes it at four PRs) and **SCHED-1** (which days
  a program runs; a fixed-weekday first cut is fine).
- **MOT-1** — streaks, on top of SCHED-1 so a rest day is not a broken streak. **Rule settled
  2026-11-14** ([MOT-1.5](../plan.md)): every counting workout due must be done; workouts count
  unless switched off; nothing counting due is neutral; excused days with a reason, no cap, shown in
  the streak.
- **Athletes:** PROF-1 rename and archive.
- **Household members:** a second parent, and a coach, join by invitation — Clerk Organizations or a
  hand-built link, decided in AUTH-1's plan. A hand-built link needs a ≥128-bit token stored hashed,
  short expiry, single use, revocable, owner-only minting, a confirm screen naming the household, and
  never a token in a logged URL path. **Roles:** owner vs member — who invites, removes, deletes,
  exports.
- **Step-up** (Clerk reverification) before delete-household, delete-athlete (PROF-1), invite, member removal and export — on a
  shared phone, the kid holds the parent's session.
- **In-place correction:** V1-24 2 (check-ins), 3a/3b (strength sets), 1c/1d (duplicates).
- **Self-serve household deletion**, behind step-up, replacing the beta-0 runbook.
- **Client-side Sentry** with its own scrubber, Session Replay off, an opaque user id only, a tunnel
  rather than widening `connect-src`.
- **The sensitive-action audit log** SECURITY.md describes: actor, action and resource ids, never values.
- **Support:** runbooks for "I logged the wrong thing", account recovery and member removal; a feedback
  link in the footer; a short tester guide.

### Beta 1 exit criteria

- [ ] Everything in Beta 0, still true.
- [ ] A household can edit its program and choose its days; streaks survive a rest day.
- [ ] A second adult joins by invitation; the invite is single-use and expires; only an owner can invite,
      remove or delete; those actions and export require step-up.
- [ ] Every logged thing can be corrected or deleted in the app.
- [ ] Client errors reach Sentry with no PII; the audit log records sensitive actions without values.
- [ ] Recovery and member-removal runbooks exist and were walked once.

## Risks

- **Scope.** Counted honestly, Beta 0 is ≈ 20–25 PRs and Beta 1 ≈ 20–30 more — most need a plan and a
  panel. At ~4h/week that is several months to Beta 0. If it must shrink, shrink Beta 1, never TEN-1's
  proofs, the PII purge, or PRIV-1.
- **TEN-1 is a sweep.** One missed scope is a cross-family leak, which is why the exit criterion is a
  proof per entry point.
- **Clerk is a new runtime dependency on the auth path,** and its scripts need a reviewed widening of the
  strict CSP. Its outage is the app's outage; acceptable for a beta, recorded in AUTH-1's plan.
- **Ray's household's ids are public** (the seed ids are committed). After AUTH-1 that is harmless —
  only the session authorizes — but it is why no code may ever use them for authorization.

## Review log (panel, 2026-09-30, before commit)

Scope, architecture and security lenses reviewed the first draft. What changed:

| Finding (lens)                                                                                                                | Response                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The PR estimate was ~2× low (scope)                                                                                           | **Accepted.** Counted per row; split into Beta 0 and Beta 1 with separate estimates.                                                                                                                                                                                                         |
| Ray's household would be orphaned, or claimable by a stranger, when the gate goes (scope, security)                           | **Accepted.** A guarded claim correction before the gate is retired, and an exit criterion.                                                                                                                                                                                                  |
| Open Google sign-up makes it an open beta (scope, security)                                                                   | **Accepted.** Invitation-only sign-up + exit criterion.                                                                                                                                                                                                                                      |
| Cut V1-22, SCHED-1, MOT-1 and in-place correction from the beta (scope)                                                       | **Partly.** Out of the _first-family_ gate (Beta 0), but kept as Beta 1's gate: Ray asked for "all the major features" and they are his P0 #5 and #7.                                                                                                                                        |
| Thin vertical slice to the first family (scope)                                                                               | **Accepted** — that is Beta 0.                                                                                                                                                                                                                                                               |
| Runbooks instead of self-serve deletion and invites for a handful of families (scope)                                         | **Accepted for Beta 0**; self-serve arrives in Beta 1 with step-up.                                                                                                                                                                                                                          |
| M2 depended on a decision M3 made — a cycle (architecture)                                                                    | **Accepted.** An ADR on household addressing comes first; moved from "Decisions" to "To decide".                                                                                                                                                                                             |
| TEN-1 had nothing to get a household from before auth (architecture)                                                          | **Accepted.** One scoping seam; AUTH-1 swaps its implementation.                                                                                                                                                                                                                             |
| OPS-2 would cut off Ray's program and re-create a deleted household (architecture)                                            | **Accepted.** Seed split into reference vs fixtures; `PROGRAM_SEED` keeps flowing until V1-22.                                                                                                                                                                                               |
| Catalog scoping mis-described as a hard failure, and under-sized (architecture, scope)                                        | **Accepted.** It silently shares; TEN-1 proves it or TEN-2 (3 PRs) moves into Beta 0.                                                                                                                                                                                                        |
| Clerk moving out of v1.5 contradicts spec/plan/AGENTS.md (architecture)                                                       | **Accepted.** Amended in this PR.                                                                                                                                                                                                                                                            |
| Rows claimed filed that weren't; new `docs/milestones/` unlisted; two priority lists (architecture)                           | **Accepted.** Rows filed; AGENTS.md lists `milestones/`; plan.md's priority section points here.                                                                                                                                                                                             |
| A Neon branch per preview would clone prod data; preview env holds prod secrets (security)                                    | **Accepted.** OPS-1 rewritten: seed-only preview DB, no prod credentials, fork protection verified.                                                                                                                                                                                          |
| Isolation proof missed "no session"; path must never authorize (security)                                                     | **Accepted.** Exit criteria for unauth-reject on every entry point, path-never-authorizes, no cross-user caching.                                                                                                                                                                            |
| Shared phone: the kid holds the parent's session (security)                                                                   | **Accepted for Beta 1** (step-up, roles); Beta 0 has no destructive self-serve action for a kid to reach.                                                                                                                                                                                    |
| Invite link had no security properties (security)                                                                             | **Accepted.** Properties listed; Clerk Organizations to be evaluated.                                                                                                                                                                                                                        |
| "Delete" undefined; a restore resurrects deleted data (security)                                                              | **Accepted.** Defined deletion with stated residuals; per-household restore with a deletion ledger.                                                                                                                                                                                          |
| COPPA argument assumed parents are the only users (security)                                                                  | **Accepted.** PRIV-1 is a signed-off review; only parents create households/athletes in beta.                                                                                                                                                                                                |
| Open redirect would carry into the sign-in flow (security)                                                                    | **Accepted.** Fixed in section 0, before AUTH-1.                                                                                                                                                                                                                                             |
| **Live, outside the doc:** a stale branch and PR refs still carry the minors' roster (security)                               | **Verified 2026-09-30.** Branch deleted (draft rescued, #198); PR refs #152–#167 await a GitHub Support purge. Section 0, first item.                                                                                                                                                        |
| Client Sentry is a gate-quality item, not a beta blocker; DX-5(b) and docs-truth too (scope)                                  | **Accepted.** Moved to Beta 1 / follow-ups.                                                                                                                                                                                                                                                  |
| ADR 0001 deferred only Speed Insights, not client Sentry; DAL-1 listed twice (architecture)                                   | **Accepted.** Corrected.                                                                                                                                                                                                                                                                     |
| ONB-2 claimed "daily, no schedule needed", but no `daily` day role exists and Today's role is global A/B parity (#198 review) | **Decided (Ray, 2026-09-30): the A/B stopgap.** Same rows under both `strength_a` and `strength_b`; no SCHED-1 dependency, so ONB-2 stays in Beta 0. CSV `session_type` alternates `strength-a`/`strength-b`; the real daily role is deferred to SCHED-1 (Beta 1). Default is per household. |
