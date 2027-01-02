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

- **Beta 0 — the maintainer's household** (re-scoped 2026-11-14: nobody is invited until Beta 1).
  The thinnest slice that is _safe_: isolation, identity, privacy, and
  just enough self-serve to start. **≈ 20–25 PRs.**
- **Beta 1 — 3–5 groups, all the major features.** Program editing, schedules, streaks, invites,
  in-place correction. Its size is counted in its two specs: [gate 1](../specs/beta-1-g1-first-invited-family.md#chunks-in-order) and
  [gate 2](../specs/beta-1-g2-three-to-five-groups.md#sizing).

Everything after that is post-beta (offline, the engine, the MCP, NL logging).

⚠️ **Who it is for, decided 2026-12-16 (maintainer):** mat-plan is a training log for anyone 13 or
older. Only adults (18 or older) hold accounts. An adult adds athletes, all 13 or older, and a known
under-13 is never added. This holds from the first invite. In place of a signed consent form, each
adult will tick "I'm 18 or older, and everyone I add will be 13 or older" at setup or when they
join, its version and time stored (live at setup since 2026-12-23; not built for joining) ([spec D18](../specs/beta-1-g1-first-invited-family.md), § Delta
10). No birthday or age is asked. On screen, a household is a "Group" and its owner an "Admin"; the
code keeps its names. Beta 1 is therefore 3–5 groups. Dated text below that says "family" or "kid"
is kept as written: read it as a group, and as an athlete aged 13–17.

## Decisions

**Made (maintainer, 2026-09-30):**

| Decision         | Choice                     | Consequence                                                                                                                                                                                                                                                                                          |
| ---------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline logging  | **Online-only beta**       | v1.5's PWA/sync phase is the first milestone after beta. On bad wifi a tester may have to retry a save; per-item `client_id` + `ON CONFLICT` makes a retry of the same submit a no-op.                                                                                                               |
| Who signs in     | **Adults only (18+)**      | ⚠️ _Changed 2026-12-16 (maintainer; was "parents and coaches"):_ no child accounts, and every athlete is 13 or older. A 13–17 tapping their tile on an adult's phone **is** a minor using the service, so PRIV-1's review still applies. Only an adult creates a household or an athlete.            |
| Sign-in provider | **Google only, via Clerk** | Clerk was already the spec'd choice; this **pulls it forward from v1.5** (spec, plan and AGENTS.md "Stack" are amended in this PR). Facebook and email links wait for a tester to ask. **Sign-up is invitation-only** — an open Google sign-up on a public repo is an open beta, not an invited one. |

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

⚠️ **A snapshot of 2026-09-30, kept as written** (corrected 2026-12-09). Its "Today" column is that
day's: what has shipped since is in [status.md](../status.md) and [roadmap.md](../roadmap.md), and
Beta 1's first gate is scoped by [its spec](../specs/beta-1-g1-first-invited-family.md), not by
this table.

| Feature                    | Today (2026-09-30)                                | Beta 0                                                                                                      | Beta 1                                               |
| -------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Bodyweight log + correct   | ✅ V1-24 1a/1b                                    | —                                                                                                           | 1c/1d (duplicate cleanup + index)                    |
| Strength logging           | ✅, with **P0s V1-27, V1-30** open                | both P0s                                                                                                    | V1-24 3a/3b (correct a set)                          |
| Check-ins, life activities | ✅                                                | —                                                                                                           | V1-24 2 (correct a check-in)                         |
| Daily routine + editor     | ✅ (`/p/<id>/routine`)                            | —                                                                                                           | moot with one item (tech-debt: routine editor)       |
| History / day paging       | ✅ V1-15                                          | —                                                                                                           | —                                                    |
| **Delete / clear a day**   | ❌ only `db:correct`, run by the maintainer       | **V1-9b** — the only way a stranger undoes a mis-tap                                                        | —                                                    |
| **Athletes**               | ❌ created by the seed only                       | ~~**ONB-0** empty state~~ ✅ 2026-10-07; **PROF-1** create                                                  | PROF-1 rename + archive                              |
| **Programs**               | ❌ seed-only (`PROGRAM_SEED`)                     | **ONB-2** — a new household starts on The Daily Five (seeded under both A/B days, so no SCHED-1 dependency) | **V1-22** edit, **SCHED-1** which days               |
| **Sign-in + households**   | ❌ one shared access code, existence-only scoping | **TEN-1**, **AUTH-1**                                                                                       | invites, roles, step-up                              |
| Streaks                    | ❌                                                | —                                                                                                           | **MOT-1** (needs SCHED-1 so a rest day isn't a miss) |
| CSV export                 | ✅, CSV-1 open                                    | CSV-1                                                                                                       | —                                                    |

**Out of beta**, unchanged in the backlog: offline (v1.5), the engine and Ray's PPL (v2), the MCP/API
and LLM adapter (v3), NL logging (AI-1), the dashboard and charts (V1-16), DUALS, i18n, Facebook
login, child accounts, kid PINs.

## Beta 0 — the maintainer's household

⚠️ **Re-scoped 2026-11-14 (maintainer): Beta 0 is the maintainer's family only; nobody is invited
until Beta 1.** _"No one will use the app in this stage, until we can program our own workouts."_ So:

- **Beta 0** is the safety and correction work on the maintainer's own household. Every exit criterion
  below still applies; together they now mean **ready to invite**, not "invite family #1". The phone
  run-through is done by the maintainer on a fresh test household.
- **The invite moves to Beta 1.** The chart's `invite family #1` node is Beta 1's first step, and the
  two-week check-in in "Beta 1" below now runs **on the first invited family, on Beta 1**, before
  widening to 3–5.
  ⚠️ _Changed 2026-12-24 (maintainer):_ the invite is no longer the first step and has no date, and the
  two weeks run on the maintainer's own household, beside G2's build.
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
- [ ] An uninvited Google account cannot create a household. The maintainer's existing household is
      reachable after they sign in, and only by them.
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
- **Planned 2026-12-08:** `OPS-3`, the per-household restore drill
  ([plan](../plans/ops-3-restore-drill.md)). It left the trial week's path on 2026-11-18 and still
  gates the first outside invite.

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
3. **`PRIV-3`'s target comes from the environment, not a flag** (Q1, 2026-11-17; built in 2b-i) —
   no runner change; and no household id may be committed, because that plus the public Applied
   table would publish a register of who asked to be erased.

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

## Beta 1 — 3–5 groups, all the major features

### Beta 1 schedule (Gantt): the one chart, updated as work merges

_Started 2026-12-01 (maintainer)._ **This chart is Beta 1's canonical progress chart.** A Beta 1 PR
embeds it in its description per AGENTS.md → "Milestone PRs also embed a progress chart", with its
own bar marked `active` and `(this PR #NNN)` appended to that bar's label, in the description's copy
only: a Gantt chart has no `style` line, so the label is the only highlight a reader sees, and this
file's chart never carries a PR number. **Dates are forecasts, not commitments.** _Redrawn 2026-12-30_ from measured pace, and brought up to date on 2027-01-02: work merged since is marked done, and work still under way is drawn from that day:

- all lanes together merged about 18 PRs a day over the last two weeks (249 from Dec 16 to 29);
- one migration can be unapplied on `main` at a time, and seven were applied from Dec 10 to 30.

⚠️ **The migrations are the chart's weakest forecast.** Chunk 1 has five left (counting (h)–(i) and
(l)–(m) as one each), chunk 7 has five, the invites have one or two, and G2's spec counts 13 to 16. The
chart puts those 24 or more into about three weeks, against seven in the last three. If that pace
doesn't rise, S1 to S7 and the widening slip.

**Who edits the chart** (so that it is not a file every lane edits, `parallel-work.md` gate 6):

- **The contract owner,** at each slice boundary and when a forecast slips.
- **Any other PR, only to start a whole bar:** one line, the narrow exception `roadmap.md` already
  has. A lane's other PRs embed the chart and leave this file alone.
- **A bar is `done` only once its work is on `main`.** The PR that finishes a bar leaves it
  `active`, and the next chart edit marks it.

The PR counts are the spec's ([§ Chunks, in order](../specs/beta-1-g1-first-invited-family.md#chunks-in-order)).

```mermaid
gantt
  title Beta 1 — gate 1 (first invited family), then gate 2 (3–5 groups)
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  todayMarker on

  section Planning
  Alignment pass, Delta 2, chunk 0 plan (PRs 859, 860)  :done,   plan0, 2026-11-30, 2d
  refine-idea - G2's open questions                    :done,   ri,    2026-12-01, 1d
  Vertical slicing (Fable drafts, ChatGPT reviews)     :done,   slice, 2026-12-01, 4d
  Schedule chart, performance ledger                   :done,   gl,    2026-12-01, 4d
  Lanes refreshed, models set                          :done,   lanes, 2026-12-01, 1d

  section Chunk 0 - the contract (17 PRs)
  PR 1 0a-i origins and the day shape                  :done,   c01, 2026-12-01, 1d
  PR 4 0b-i ADR amendments (docs)                      :done,   c04, 2026-12-01, 1d
  PR 6 0c-i real-runner spike (6a, 6b)                 :done,   c06, 2026-12-02, 2d
  PR 2 0a-ii inputs, refusals, read-shape proof        :done,   c02, after c01, 1d
  PR 3 0a-iii setup shapes and constants               :done,   c03, after c02, 1d
  PR 5 0b-ii move and Change days shapes               :done,   c05, after c02 c04, 1d
  PR 12 0b-iii movable-occurrences read                :done,   c12, after c05, 1d
  PR 7 0d-i fixtures (7a, 7b)                          :done,   c07, after c03 c12, 1d
  PR 8a 0d-ii decideMove and the schedule rules        :done,   c08a, after c07, 1d
  PR 8b 0d-ii members and their fakes                  :done,   c08, after c08a, 1d
  PR 9 0d-iii copy and the copy guard                  :done,   c09, after c02, 1d
  PR 10 0e-ii board, ranges, RG register               :done,   c10, after c06 c07 c08, 1d
  PR 11 0e-i and 0f - the freeze                       :done,   c11, after c03 c09 c10, 1d
  PR 13 0e-iii - the freeze's fixes                    :done,   c13, after c10, 1d
  Contract frozen (Gate A)                             :done, milestone, ga, 2026-12-09, 0d

  section Ops and performance
  OPS-3 - the restore tool                             :done,   ops3t, 2026-12-09, 2d
  OPS-3 - the maintainer's restore drill               :active, ops3, after ops3t, 27d
  PRIV-3 2b, 3 and 3b - lane O                         :done,   priv3, 2026-12-04, 7d
  OSS-1 ref scan - built, the maintainer's sign-off left :active, oss1, 2026-12-08, 30d
  Maintainer - live Clerk email read (A3)              :done,   clerk, 2026-12-01, 1d
  PERF-3 - the faster tick                             :done,   perf, 2026-11-26, 5d
  PERF-3 - the maintainer's gym re-measure             :active, gym, after perf, 37d

  section G1a - the first release
  Maintainer confirms The Daily Five                   :done,   d5, 2026-12-01, 1d
  Lane B - privacy inventory, the missing columns      :done,   inv1a, 2026-12-01, 1d
  Lane O - O4's inventory test                         :done,   o4, 2026-12-05, 1d
  Lane O - O5's runbook entries, one PR                :done,   o5r, 2026-12-03, 1d
  Lane O - O3's test                                   :done,   o3t, 2026-12-03, 1d
  Lane O - documents and tests that need no contract   :done,   o0, 2026-12-01, 3d
  Chunk 1 - migration (a), seen applied                :done,   ma, 2026-12-10, 1d
  Chunk 1 - migration (d), admissions                  :done,   md, 2026-12-11, 1d
  Chunk 1 - migration (b)                              :done,   mb, 2026-12-15, 1d
  Chunk 1 - migration (c)                              :done,   mc, 2026-12-17, 1d
  Chunk 2 - the thin slice (slice 1)                   :done,   ts, 2026-12-12, 3d
  PURGE-1 plan - the scheduled purge                   :done,   pg1p, 2026-12-11, 1d
  Lane O - the setup screen (5a)                       :done,   o5, 2026-12-10, 1d
  Lane O - the starter screen, preview only (5a)       :done,   o5s, 2026-12-10, 1d
  Chunk 2w - household setup writer (slice 2)          :done,   w2h, 2026-12-16, 2d
  13+ - the direction's docs record                    :done,   a13d, 2026-12-17, 1d
  13+ - deletion and restore confirmed without a form  :done,   a13e, 2026-12-17, 1d
  13+ - notice and data inventory                      :done,   a13n, 2026-12-17, 1d
  13+ - screen copy, Group and Admin                   :done,   a13c, 2026-12-18, 1d
  13+ - migration, the tick's version and time         :done,   a13m, 2026-12-21, 1d
  13+ - the setup tick, with the setup screen          :done,   a13t, 2026-12-23, 1d
  Slice 2 - the setup screen goes live                 :done,   s2i, 2026-12-23, 1d
  JOIN-1 - sign-in returns to Settings                 :done,   rtn, 2026-12-30, 1d
  Chunk 8 - library fixes reach the app, rehearsed     :active, cat1, 2026-12-23, 11d
  13+ - create-household refuses, after the tick       :active, a13r, after s2i rtn cat1, 1d
  Contract owner - e2e admission seam (lane O's O-7)   :        seam, after rtn, 1d
  Slice 2 - lane O's e2e over the live screens         :        s2e, after seam, 1d
  Signing in with an invite creates a household, proved end to end :milestone, hh, after s2e o3t, 0d
  Prescribed-weight check - the contract owner's shapes :done,   pwc, 2026-12-24, 1d
  Prescribed-weight check - saving a workout (P8)      :done,   pw8, 2026-12-24, 1d
  Prescribed-weight check - putting someone on (P9)    :done,   pw9, 2026-12-25, 1d
  Prescribed-weight check - restoring someone (P10)    :done,   pw10, 2026-12-28, 1d
  Prescribed-weight check - the server's half (2 PRs)  :active, pw, 2027-01-02, 2d
  Chunk 2w - the reads show a move (slice 3)           :done,   w2r, 2026-12-26, 1d
  Chunk 2w - dated weekdays (slice 3)                  :crit, done, w2k, 2026-12-28, 1d
  Chunk 2w - Move day works (slice 3)                  :done,   w2d, 2026-12-30, 1d
  P3 - a missed workout moves from today (slice 3)     :done,   w2m, 2026-12-30, 1d
  Chunk 2w - extras, and edited sets marked (slice 4)  :done,   w2x, 2026-12-29, 1d
  Chunk 2w - an extra's distance and unit (slice 4)    :done,   w2u, 2026-12-29, 2d
  Chunk 1 - migration (e)                              :done,   me, 2026-12-26, 1d
  Chunk 2w - the starter can be copied (slice 5)       :done,   w2sw, 2026-12-29, 1d
  Chunk 2w - the starter goes live (slice 5)           :active, w2s, 2027-01-02, 2d
  Chunk 1 - migration (f)                              :crit, done, mf, 2026-12-29, 1d
  Each migration is tested against production's code   :crit, done, cd5, 2026-12-29, 3d
  Chunk 1 - migrations (g) to (i)                      :crit,   m1f, after mf cd5, 2d
  Chunk 2w - Change days (slice 3)                     :crit,   w2c, after m1f w2d w2x, 1d
  Second adult joins - JOIN-1 PRs 1 to 3, built ahead  :active, jnb, 2027-01-02, 2d
  JOIN-1 - the invites' migrations                     :crit,   jm, after m1f jnb, 1d
  Chunk 1 - migrations (j) and (k), behind the writers :crit,   m1j, after w2c w2x w2s w2u pw jm, 2d
  Chunk 1 - migrations (l) and (m), if adopted         :crit,   mlm, after m1j, 1d
  Lane L - the day page's screens, on the preview (3a) :done,   l3s, 2026-12-10, 3d
  Lane L - e2e over the live day page (3a)             :        l3, after w2d w2m w2x w2u w2s, 1d
  Lane P - the programs screens, on the preview (4a)   :done,   p4s, 2026-12-10, 3d
  Lane P - e2e over the live programs pages (4a)       :        p4, after w2c, 1d
  Chunk 6 - the maintainer's household uses G1a for a week :    iw, after w2s w2c mlm l3 p4 o0 o5s hh a13c a13t a13r pw, 7d

  section From MANUAL-1
  JOIN-1 PR 0 - the recent-sign-in check               :done,   stu, 2026-12-23, 1d
  Second adult joins - the rest of JOIN-1 PRs 1 to 6   :        join, after jm stu rtn, 3d
  MEMBER-1 - an adult is removed by hand, PRs 1 and 2  :active, mem, 2027-01-02, 2d
  Admit screen - the core                              :done,   admc, 2026-12-28, 1d
  Admit screen - operator gate, screen (2 PRs)         :        adm, after join, 1d
  Household rename - the server's half                 :done,   rens, 2026-12-28, 1d
  Household rename - the name shown                    :        ren, after join rens, 1d
  Deletion asked in the app - DEL-1 (7 PRs)            :        del, after ren stu, 4d
  MEMBER-1 - its invites, deletion and erasure (3 PRs) :        mem2, after mem join del, 1d
  PURGE-1 PR 1 - the scheduler                         :        pg1, after join, 1d

  section G1b - the weight work
  Chunk 7 - G1b migrations                             :        m7, after mlm, 5d
  G1b shapes and fixtures for the lanes                :        g1f, after m7, 1d
  Chunk 8 - a group renames an exercise it added       :done,   cat5, 2026-12-25, 1d
  Chunk 8 - catalog, the last three PRs                :        cat, after m7 cat1, 2d
  Chunk 9 - weights screens                            :        wt, after cat g1f pw, 4d

  section G2 - 3-5 groups
  G2 spec                                              :done,   g2s, 2026-12-23, 1d
  F0 - decision records and each screen's prototype    :done,   gfd, 2026-12-29, 1d
  One prototype of all of G2, on a phone               :crit, done, gp, 2026-12-29, 1d
  The maintainer walks it, gives feedback; it freezes  :crit, done, gok, 2026-12-29, 1d
  F0 - the shapes and the vectors (5 PRs)              :crit, active, gf0, 2027-01-02, 3d
  S1 - two pure rules and first tables, built ahead    :crit, active, gs1a, 2027-01-02, 3d
  S3 - the one rule for 30 days                        :done,   gs3a, 2026-12-30, 3d
  S4 - today's export pinned, the reads timed          :done,   gs4t, 2026-12-30, 1d
  S4 - movement history and weigh-ins, the reads       :active, gs4a, 2027-01-02, 2d
  S6 - shared lists and folders, no behaviour          :active, gs6a, 2027-01-02, 2d
  S1 - a streak number on Today (20 PRs)               :crit,   gs1, after gf0 gs1a w2c jm, 4d
  S2 - excuse, settle, explain (11-13 PRs)             :crit,   gs2, after gs1 stu, 3d
  S3 - History and corrections (27 PRs)                :crit,   gs3, after gs2 gs3a, 5d
  S4 - Progress (14-15 PRs)                            :        gs4, after gs2 gs4t gs4a, 3d
  S5 - Last time and the note (8-9 PRs)                :        gs5, after gs2, 2d
  S6 - programs (43 PRs)                               :crit,   gs6, after gs1 gs6a, 8d
  S7 - groups and roles (9-13 PRs)                     :        gs7, after gs2 join del, 2d
  X - drills, measurements, evidence (5-6 PRs)         :crit,   gx, after gs3 gs4 gs5 gs6 gs7, 2d
  Two weeks of use by the maintainer's household       :        use, after w2s w2c mlm l3 p4 o0 o5s hh a13c a13t a13r pw, 14d
  Invite family 1 - no date set, drawn at its earliest :milestone, inv, after iw ops3 clerk join adm del gx, 0d
  The maintainer's group uses it for a week            :crit,   gwk, after gx, 7d
  Widen to 3-5 groups                                  :milestone, wide, after gwk use adm inv mem2, 0d
```

**How to read and update it:**

- **Status words:**
  - `done`: merged and confirmed on `main`;
  - `active`: a PR is open, or work has started;
  - `crit`: on the critical path, or a gate held by the maintainer.
- **Dependencies are `after`,** so moving one bar's dates moves everything behind it. Every `after`
  names a bar above it. Chunk 0's are its plan's table (§ The PRs), edge for edge.
- **A `done` bar carries the date its work merged,** so it no longer moves with the bars before it.
- **The migration queue is one serial queue.** Its order is (a), (d), (b), (c), then the 13+ tick's
  migration (`a13m`, [plan](../plans/beta1-audience-13-plus-statement.md)), then (e),
  then (f), all applied. Next come (g) to (i), then the invites', then S1's first tables, with (j) to (m)
  once every writer is live, then chunk 7. Before (g), each migration PR starts to run the code in production
  against its new schema (`cd5`), which G2's migrations rely on. Change days comes after (i), so (g) to (i) are drawn
  apart from (j) and (k). The migrations for deleting in the app come after the invites' _(maintainer, 2026-12-29)_. G2's
  migrations join the same queue; the chart can't draw one queue shared by two sections.
- **"Signing in with an invite creates a household" is slice 2.** The writer, the 13+ tick and the
  setup screen are live (2026-12-23). The milestone still waits for its proof in a browser: the
  contract owner's test-only sign-in for an adult with no household, then lane O's e2e over it.
- **What the milestone rests on,** each a named test or a seen result:
  - O1's refusals, O3's test and O4's test green on `main`;
  - the A3 probe answered yes (lane O's plan, before Gate A; the chart does not draw it);
  - migration (d) seen applied, and the setup case green on both runners;
  - the integration PR merged (done), and lane O's e2e green on the live setup screen (not built).
- **The milestone proves the capability, with a test admission.** It is not leave to invite the
  first family. That still waits for every launch gate, among them O5's checklist and the 13+
  tick at setup, which replaced the signed form on 2026-12-16 (spec D18).
- **(l) and (m) are drawn as adopted.** If chunk 1's plan adopts the EXCLUDE, they are part of
  slice 3 and chunk 6 waits for them. If it does not, they do not exist: the bar is deleted,
  and what named it names (j) and (k).
- **One open PR still holds a bar on the way to the invite.** The library's fixes (`cat1`) passed their rehearsal
  against a copy of the database on 2026-12-29. They merge after the prescribed-weight check's server half.
  `create-household` refusing waits for them, and so do the catalog's retype and load classes (chunk 8's 8.3 and
  8.4). `JOIN-1`'s return to Settings after signing in is on `main` since 2026-12-30, so what waited for it can start.
- **The writer bars are drawn at their earliest, by [chunk 2w's plan](../plans/beta1-g1-chunk-2w-writers.md#decisions)'s
  "Waits for" column.** Move day, the extras and moving a missed workout from today are live. One smaller part is left beside them:
  the distance and unit on an extra. The server can copy the starter; its screen is not live yet. Change days comes
  after migrations (g) to (i). They share one builder's queue, so where bars overlap, the later ones slip.
- **The lane bars are [§ Lanes for Beta 1](#lanes-for-beta-1-vertical-slicing)'s.** L, P and O stay. L's and P's screens
  are built, and each part shows on the live pages once its writer is wired. What is left is each lane's e2e over them. A lane's screens start at the spec's Gate
  A, once the lanes are refreshed.
- **Only slice 2's going live is drawn,** because a milestone hangs on it. Every slice closes the
  same way, at its own Gate B, inside these bars: its integration PR takes a slot in the writer
  queue, and its lane's e2e follows. So there is no integration bar at the end.
- **The first invite has no date** _(maintainer, 2026-12-24)_. No family outside the maintainer's own
  household is admitted until a good part of the `MANUAL-1` work and Beta 1's features are done.
  Until then the household is the only user. The chart draws the invite at its earliest, after the
  join, the Admit screen, `DEL-1` and G2's build; how much of that is enough is the maintainer's
  call. It also keeps the gates it had: the writers, the migrations, the lanes, the 13+ direction's
  bars (spec § Delta 10), chunk 6's week, the `OPS-3` drill, The Daily Five, and chunk 9's check on a
  prescribed weight _(maintainer, 2026-12-23)_. That check asks the adult to confirm a weight far
  above an athlete's usual when a workout is saved, an athlete is put on a program or an archived
  athlete is restored. It needs the contract owner's shapes, which are on `main`, and none of chunk 7's columns. Its
  screens are three PRs (P8 to P10), and the server's half is two more after them. All three are on
  `main`, on the preview only: the live app asks once the server's half ships.
- **"From MANUAL-1" is what [`MANUAL-1`](../specs/manual-1-what-is-still-done-by-hand.md) moved into
  Beta 1** _(maintainer, 2026-12-16; spec § Delta 9)_. ⚠️ _Changed 2026-12-24:_ it was drawn after the
  invite and now comes before it. The widening still waits for the Admit screen, `DEL-1` and the
  second adult's join, and for neither the rename nor `PURGE-1`'s scheduler. The join
  ([`JOIN-1`](../plan.md#join-1), [plan](../plans/beta1-join.md)) is drawn first: G2's S7 needs it, and it
  re-hosts the admit core the Admit screen reuses. The rename, `DEL-1`'s household screen and the
  join's screen share lane O's settings surface, so they are drawn one after another. The
  recent-sign-in check, `JOIN-1`'s PR 0, is on `main`. `JOIN-1`'s first three PRs are being built ahead of
  their migration's turn. [`MEMBER-1`](../plan.md#member-1), removing an adult by hand, is drawn beside it: `JOIN-1`'s
  last PR waits for `MEMBER-1`'s part on invites, which itself waits for `JOIN-1`'s PR 3; the chart can't draw that,
  so the join may end a day later than drawn. The widening waits for all of `MEMBER-1`.
- **G1b and G2 hold nothing of each other's** (spec § Delta 2). No G2 bar waits for a G1b bar, and
  none the other way: each is drawn at its own earliest start. Where chunk 9 and a G2 bar overlap on
  a surface they share, the order book runs them one after the other, whichever is ready first.
  That order is a forecast in [§ Lanes for Beta 1](#g1b-and-g2-on-the-same-surfaces), never a
  dependency here.
- **G2's bars are the chunks of [its spec](../specs/beta-1-g2-three-to-five-groups.md#chunks-and-order),** approved at 103 to 130 PRs
  _(maintainer, 2026-12-23)_; S1 is now planned at 20, which makes it 110 to 134, the spec's Delta 2 makes it
  112 to 138 _(maintainer, 2026-12-27)_, and the plans of S3 to S6 make it 148 to 158, approved _(maintainer, 2026-12-29)_.
  ⚠️ _Changed 2026-12-24 (maintainer):_ the build starts once the maintainer has clicked through one
  prototype of all of G2 and confirmed it. It no longer waits for the two weeks of use, whose
  findings land during the build as new answers or rows. The cost is possible rework on slices
  already built. S1 also needs chunk 2w's move and Change days writers, so those and the migrations
  before them are on the critical path. ⚠️ _Redrawn 2026-12-30:_ the maintainer signed off the prototype on
  2026-12-29, so F0's shapes are under way. S1, S3, S4 and S6 have each started on the parts that need no screen, no
  migration on `main` and no other slice, drawn as their own bars; those PRs are part of each slice's count.
  The bars of S3 to S6 are longer than before, because their plans count more PRs. S2 needs `JOIN-1`'s recent-sign-in check, and S7 needs the
  join and `DEL-1`. S4 is drawn whole after S2, which its report needs; the rest of it can start
  sooner. S5 is drawn whole after S2 too, but its note ships only once S3's deleting and permanent
  erasing work in production _(maintainer, 2026-12-24)_. About two thirds of the PRs share the contract owner's queue or the migrations', so where
  bars overlap the dates are the earliest possible.
- **Two bars are calendar time and keep their length:** the household's two weeks of use, whose first
  week is chunk 6's, and the maintainer's group's week before the widening.

_Replaced 2026-11-30._ An ordering list written here on 2026-11-14 put Beta 1's rows in six groups.
The G1 spec, signed off on 2026-11-30, re-cut all of it, so the list is gone;
`git log -p -- docs/milestones/beta-1.md` has it. Beta 1's order now lives in three places:

- **What, and in what order:** the [G1 spec](../specs/beta-1-g1-first-invited-family.md) →
  § Chunks, in order, and [chunk 0's plan](../plans/beta1-g1-chunk-0-contract.md). Gate 1 is the
  first invited family, in two releases: G1a, the invite, and G1b, the weight work straight after.
- **Who builds what at the same time:** [§ Lanes for Beta 1](#lanes-for-beta-1-vertical-slicing).
- **When:** the chart above.

**Gate 2, 3 to 5 groups, is specified** in [its own spec](../specs/beta-1-g2-three-to-five-groups.md), approved at 103 to 130 PRs
_(maintainer, 2026-12-23)_, now 148 to 158 with S1 and S3 to S6 planned _(approved: maintainer, 2026-12-29)_, and not built.
⚠️ _Changed 2026-12-24 (maintainer):_ the two weeks of use are the maintainer's own household's, and they run beside G2's build instead of before it. The maintainer still reads the
feedback before widening.

**What the old list named, and where it is now:**

- **In gate 1:** parts of `ASSIGN-1`, `ONB-2`, `OPS-3`, `MOV-1`, `V1-32` and `CAT-3` A3 (the
  [`BETA1-G1`](../plan.md#beta1-g1) row).
- **Given to gate 2 by the spec's § Out of scope:** streaks and excused days (`MOT-1`), the history
  feed (the old list's `FEED-0`), in-app invites with roles and confirm-it's-you (⚠️ the join,
  revoke and step-up on invite moved out of gate 2, 2026-12-16), rotation, program copy
  and archive (`CLONE-1`'s remainder, `RETIRE-1`), the item note, "Last time", and the audit table.
  `HIST-1` stays deferred (spec § Delta 1).
- **Placed by nothing yet:** `PICK-1` PR 4, structured worn load (`GAP-3` PR 4b), `SCHED-1` 1b, 1d
  and 1e, `ASSIGN-READ`, `V1-22` A4-3c, A4-4 and chunk 3's verdict, `PROGS-1`, `PROGS-2`, `TGT-1`,
  changing a superset mid-workout, `ITEM-1` with `ACT-1`, `V1-16`, `CAT-4`, `CAT-5`, `PROF-1`'s
  rename and archive, `V1-24`'s in-place corrections and client-side Sentry. Self-serve deletion
  (`DEL-1`) is placed in "From MANUAL-1" (spec § Delta 9). Some of these may have shipped in Beta 0
  under another id; this PR did not check each one. Each keeps its row in [plan.md](../plan.md).
  ⚠️ _Changed 2026-12-23:_ G2's spec now gives each one a place, defers it or marks it done
  ([§ Scope register](../specs/beta-1-g2-three-to-five-groups.md#scope-register)). The older bullet list that sat under the
  ordering list went with it, on the same terms.

### Lanes for Beta 1 (vertical slicing)

_Drafted 2026-11-30, in the maintainer's order: the contract first (chunk 0), then this slicing,
then the lanes refreshed and their models set, then the build. It divides what is left of Beta 1
into tracks that can run at the same time. It adds no criterion and no shape. The
[G1 spec](../specs/beta-1-g1-first-invited-family.md) says what is built, and its `lane-*`
frontmatter is what `pnpm guides:check` reads. "The plan" below is
[chunk 0's plan](../plans/beta1-g1-chunk-0-contract.md)._

_Roadmap alignment (2026-11-30): orders the rest of `BETA1-G1` and names G2's first slice
(`MOT-1`); gates nothing new. Checked against `ID-1`'s keep-open items: no shape, column or screen
is added here, so none of them is decided. Checked against the private roadmap; nothing to add
here._

#### The decision: lanes stay by surface, and each slice is a vertical

G1a's screen work can be cut two ways.

- **By surface, as the spec has it.** One lane for each place a person looks: the day page (L), the
  programs pages (P), and setup with its documents (O). The contract owner holds everything under
  them: the schema, the writers, the DAL and the actions.
- **By feature.** One lane for each thing a person does: invite and setup, scheduling, logging,
  weights.

| Cut        | For it                                                                                                                                                                                                 | Against it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| By feature | One owner closes each feature. Each lane ends in something to show. No lane becomes the place every feature lands: Beta 0's day-page lane went from 9 of 46 planned PRs to 20 of 72                    | **Gate 1 refuses it.** Scheduling and logging both change shipped files under `apps/web/components/day/`: the accepted prototype opens the Move sheet from the workout's own card (`workout-card.tsx`) and puts "Move a missed workout…" under today's workouts, on the day screen. Both lanes would owe `day-page.md`. A lane guide relieves new files in a new directory only ([features README](../features/README.md#guides-for-work-run-in-lanes)), so the two would queue on the day page. **It gains little while the writers are held apart:** a vertical's point is one owner from column to screen, and G1a keeps the writers with the contract owner on purpose. **Chunk 0 is built on L, P and O:** the plan's PR 7 (the inventory), PR 9 (the copy modules), PR 10 (the ranges) and PR 11 (the dry run) all name them, and its first PRs are being built |
| By surface | Gate 1 passes today, mechanically. It is how FAM-1 ran: its screen lanes did their first six waves before any program data existed. Chunk 0's plan stands as written, and no lane's files change hands | A feature that shows on two surfaces is finished by two lanes, with nobody named to close it. The day page still carries the most                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

**Chosen: by surface (L, P and O), with the work ordered in vertical slices.** A lane says who may
change which files at the same time. A slice says what ships together, and in what order. Each slice
below is one feature cut through every layer: its migrations, its writers, the screens in whichever
lanes show it, and one rule that closes it. That keeps what the feature cut gets right. It also
answers the two points against the surface cut: each place a feature crosses lanes has a handoff
below, and lane L has two seats.

**Writers stay with the contract owner through G1a** (maintainer; spec § Lanes: two gates). Beta 0's
fake and real writers disagreed, and only review caught it. So no lane below owns a writer, a query,
the DAL or an action. A screen goes live through the contract owner's integration PR, and the
lane then proves it there.

#### The slices

**Household setup is slice 2, decoupled from the starter** (maintainer, 2026-12-01: the household
has to work as early as it can). The earlier draft had one last slice, "Invite and setup", which
held both and so waited for The Daily Five.

| Slice                                                                  | Criteria                                   | Chunk 1's letters                              | Contract owner (chunks 2, 2w)                                               | Lane L                                                                                          | Lane P                                                                                                     | Lane O                                        | Also needs, to close                      |
| ---------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------- |
| **1 · A set keeps where its numbers came from** (the thin slice)       | L3, L4, L5                                 | (a)                                            | Origins recomputed; the un-ticked read                                      | A set row that shows origins and holds an un-ticked set's numbers                               | —                                                                                                          | —                                             | Chunk 2 green on both runners             |
| **2 · Household setup:** signing in with an invite creates a household | O1; O3 and O4 as they touch setup          | (d)                                            | `setupHousehold`; the admission correction and its purge                    | —                                                                                               | —                                                                                                          | Setup and not linked yet; O3's and O4's tests | The A3 probe has answered yes             |
| **3 · Each athlete's own days, and moving one**                        | P1 to P4                                   | (b), (c); then (f) to (i); (l), (m) if adopted | Dated weekdays in the resolver and the ✓ check; `changeDays`; `moveWorkout` | The two "Moved" lines, Move back on a day, the card's Move day control, the missed-workout link | Put on with chosen days; the Move day, Change days and missed-workout sheets; Move back after a move there | —                                             | Crossing 1 live on both surfaces          |
| **4 · Extras, the weigh-in and the rest of the day**                   | L6, L7, L11, L12 (Simple), L13, L15 to L17 | none after (a)                                 | The extras' three writes (the 8% note needs none: spec § Delta 7)           | Extras; Previous; focus and announcements. Second seat: the weigh-in and the day nav            | P8, the picker's View, which needs no writer                                                               | —                                             | Nothing more                              |
| **5 · The starter**                                                    | O2; O5, checked before the invite          | (e)                                            | `copyStarter`, once The Daily Five is confirmed                             | "Try the starter" on the not-on-a-program page                                                  | —                                                                                                          | The starter screen; O5's documents            | Crossing 2 live; O5 checked. Then chunk 6 |

**One rule closes a slice: every shape in it has passed Gate B, and its screen is live and proved.**
For each shape, in this order:

1. **The spec's Gate B holds.** Its migration is seen applied in `migrate.yml`'s log; the thin slice
   is green; the producer's golden proof and fake/real parity pass; its replay case passes.
2. **The contract owner's integration PR** wires the real action, mounts the screen on its live page
   and takes it off the pending list.
3. **The lane's e2e over the live screen is green on `main`.**

A green writer test is step 1 only. It does not show that the real screen reads the writer's answer,
which is the drift Beta 0 had. The table's last column is what a slice needs beyond the rule, never
instead of it. **Slice 1 closes on its thin path.** Migrations (j) and (k), the origin CHECK and its
VALIDATE, wait for every writer that stores a value. They are tracked on the migration queue and
close no slice. **(l) and (m) follow chunk 1's plan:** if it adopts the EXCLUDE, they are part of
slice 3, which does not close without them. If it does not, they do not exist.

**Why this order.** The board's order book (the plan's PR 10) is the live record, and this is its
first entry.

- **Slice 1 is the spec's.** The contract is proved on one real path before anything widens it.
- **Slice 2 is household setup, because everything a family does starts there** (maintainer,
  2026-12-01). It is also the cheapest slice to put second: one new table, one writer, two screens,
  and no wait on The Daily Five.
- **Slice 3 has the longest tail, and it now starts one slot later.** Change days' Gate B waits for
  migration (i). Letters (f) to (i) each wait for the dated writer to be live, and then for the
  letter before to be seen applied. That tail moves back by the day (d) takes. It is the cost of
  slice 2.
- **Slice 4 needs no migration after (a).** Its writers and screens fill the time slice 3's letters
  spend applying.
- **Slice 5 is last because it alone waits for the maintainer:** `copyStarter` and the starter's
  first line wait for The Daily Five's confirmation.
- **What gates the invite without being on the path starts now:** lane O's documents, the `OPS-3`
  drill and the check of the spec's assumption A3 need no contract
  ([parallel-work](../parallel-work.md) → "Start the hidden gates early"). `PURGE-1` was one from
  2026-12-11 until 2026-12-16, when it left the invite's path ([row](../plan.md#purge-1)).

**The migration queue's order is (a), (d), (b), (c), `a13m`, (e), then (f) to (k).** The letters keep the
names the spec gives them; only the queue's order changes. **(d) can take any slot after (a):** it
is a new table that no other letter reads or alters, with no backfill and no deploy window, and the
spec's chunk 1 row ties it to O1 alone. (a) stays first because the thin slice waits for it, and
every slice's Gate B waits for the thin slice.

#### The lanes

|              | L · the day page                                                                                                                                                                                                                                                                         | P · the programs pages                                                                                                                                                                             | O · setup and ops                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Owns**     | `apps/web/components/day/`. In `app/p/[profileId]/`: the five `bodyweight-*` files, `day-nav.tsx`, `day-nav.test.ts`, `day-nav-live.tsx`, `day-nav-live.test.tsx`, `day-arrow.ts`. `e2e/day-page.spec.ts`, `e2e/day-navigation.spec.ts`, `e2e/bodyweight-receipt.spec.ts`. `day-page.md` | `components/program-builder/`. In `app/programs/`: `[programId]/`, `how-to/`, `layout.tsx`, `loading.tsx`, `not-found.tsx`, `page.tsx`. The two `e2e/program-builder*` specs. `program-builder.md` | `app/sign-in/`, `components/onboarding/`, `app/settings/`. No guide                                                        |
| **Reads**    | K4, K5, K8, K9, K12; `DayActions`. Also K6 and K14, for the "Moved" lines and Move back, which the spec's table leaves out                                                                                                                                                               | K6, K7, K14, K11, K12 (K10 in G1b); `ProgramActions`                                                                                                                                               | K11 to K13; `SetupActions`                                                                                                 |
| **Fixtures** | The plan's PR 7 inventory: Day logging; Extras; the day's side of Scheduling and Starter                                                                                                                                                                                                 | Scheduling                                                                                                                                                                                         | Setup; Starter                                                                                                             |
| **Exit**     | The L criteria marked G1a and P4's day lines, green on the case table and in e2e                                                                                                                                                                                                         | The P criteria marked G1a, green                                                                                                                                                                   | The O criteria green; O5 checked                                                                                           |
| **Gate**     | Gate A to build against fixtures. The slice rule above before a screen is live                                                                                                                                                                                                           | The same                                                                                                                                                                                           | The same for screens. **Its documents and tests need no gate**                                                             |
| **First PR** | First seat: slice 1's screen, on the preview route. Second seat: L14, the Today control on the day nav, which reads no new shape (shipped in #887, spec § Delta 7)                                                                                                                       | Put on with chosen days (P1), against the pending program view of an athlete's own weekdays                                                                                                        | Before Gate A: its plan, with the A3 probe. At Gate A: the setup and not-linked-yet screens against the four setup results |

- **Lane L has two seats, split by directory** (maintainer, 2026-12-01: E first, S second). The
  first works in `components/day/` and `e2e/day-page.spec.ts`, and owes `day-page.md`. The second
  works in the weigh-in and day-nav files, which no guide owns (L12, L13, L14, L17). They share no
  file. It is one lane with one queue and two builders.
- **Lane O's work before Gate A, named:**
  - **its plan, with the A3 probe:** a read-only check, against the pinned SDK, that the server can
    read a signed-in adult's verified primary email. The result goes on the board. If it fails,
    `setupHousehold` waits, and that is known before chunk 2w reaches it;
  - **O3's test,** a new file under `apps/web/test/`, where no guide owns the directory;
  - **O4's test,** a file of its own, on `main` before migration (a) opens;
  - **O5's runbook sections,** in one PR, before migration (c) opens (the table below says why);
  - **the tester guide and the incident page,** as new files.
- **A screen that is not live stays out of the app** by the spec's two means. A new screen file is
  pinned to the preview route until its Gate B (the plan's PR 10). A control inside a shipped file
  shows only once its optional member is wired (the plan § Who calls what).
- **Three lanes, and the count is not the constraint.** Chunks 0, 1, 2 and 2w are 31 to 38 of G1a's
  44 to 57 PRs, and the three lanes' screens are 12 to 18. A fourth screen lane would shorten
  nothing.

#### Every builder, its files and its guides

Gate 1 is about every builder that edits files at the same time, not only the three declared lanes.
Each one below has a file list and a rule for the guides it may owe. The contract owner's three
queues are named, because two of them run at once.

| Builder                                               | May change                                                                                                                                                                                                                                                                                                                                                                       | Guides it may owe                                                              | Rule                                                                                                                                                                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Contract owner: the writer queue** (chunks 2, 2w)   | `packages/db/src/writers/` and `queries/`; `scripts/verify/day.ts`, `day-plan.ts`, `program.ts`; `scripts/corrections/`; `apps/web/lib/dal/`; the action modules (`row-actions*`, `app/programs/actions*`, `setup-actions.ts`, `actions.ts`); `packages/shared/src/program/`, and outside it `setup-shapes.ts`, `soft-notes.ts`, `bodyweight.ts` and `values.ts`; the case table | `day-writers.md`, `program-writers.md`, `write-path.md`, `program-contract.md` | One PR at a time, in the order book's order                                                                                                                                                                                    |
| **Contract owner: the migration queue** (chunks 1, 7) | `packages/db/src/schema.ts`; `packages/db/migrations/`; `scripts/verify/schema.ts`; `src/erasure/` and `verify/erasure.ts`; its own `db:mutations` patches; `docs/privacy/`; the erasure sections of `docs/runbooks.md`                                                                                                                                                          | `erasure.md` only                                                              | Built by lane A, one migration at a time (maintainer, 2026-12-01). **A proof that belongs in `verify/program.ts` or `verify/day.ts` is the writer queue's PR, never this queue's,** so the two never owe one guide at once     |
| **Contract owner: integration**                       | The files in the table below                                                                                                                                                                                                                                                                                                                                                     | `program-contract.md`, `write-path.md`                                         | Between the writer queue's PRs, never beside them                                                                                                                                                                              |
| **Lane L, first seat**                                | `components/day/`; `e2e/day-page.spec.ts`                                                                                                                                                                                                                                                                                                                                        | `day-page.md`                                                                  | —                                                                                                                                                                                                                              |
| **Lane L, second seat**                               | The `bodyweight-*` and day-nav files; `e2e/day-navigation.spec.ts`, `e2e/bodyweight-receipt.spec.ts`                                                                                                                                                                                                                                                                             | `day-page.md`, invariant 25 only                                               | A string it needs in `day-copy.ts` is the first seat's edit. **It may edit `day-page.md` invariant 25** (L14's focus move on the day nav), and nothing else in that guide, although the first seat owns it (board, 2026-12-01) |
| **Lane P**                                            | Its list above                                                                                                                                                                                                                                                                                                                                                                   | `program-builder.md`                                                           | —                                                                                                                                                                                                                              |
| **Lane O, screens**                                   | Its three directories; O3's test                                                                                                                                                                                                                                                                                                                                                 | None                                                                           | —                                                                                                                                                                                                                              |
| **Lane O, documents**                                 | New files (the tester guide, the incident page); its O5 sections of `docs/runbooks.md`                                                                                                                                                                                                                                                                                           | None                                                                           | The runbook edit is ordered: the table below                                                                                                                                                                                   |
| **Tech Debt**                                         | Any file that is in no list above and owes none of the seven guides named in this table                                                                                                                                                                                                                                                                                          | Any other guide                                                                | **A fix that touches a listed file, or owes one of those seven guides, is ordered by that guide's owner.** Tech Debt still builds it, in the slot the owner gives                                                              |

**Shared files and seams, each with one owner.** A lane never edits these. It asks, and builds
against its fixture until the answer lands.

| File or concern                                                                                                                                                                          | Owner                                                    | How lanes are kept off it                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Composing pages: `app/p/[profileId]/page.tsx`, `app/p/page.tsx`                                                                                                                          | Contract owner, integration                              | A lane builds in its own files; integration mounts them                                                                                                                                                                                                                                                           |
| Live action wiring: `PROGRAM_ACTIONS` in `app/programs/actions.contract.ts`; the `dayActions` object the day's composing page builds                                                     | Contract owner, the writer's own PR                      | A route file in lane P's list passes the whole actions object, so wiring a member needs no route edit. If one does, it is an integration step, ordered with lane P                                                                                                                                                |
| The preview registry and the pending-screen list, under `app/design/program/`                                                                                                            | Contract owner                                           | ⚠️ A lane PR that added its screen here would owe `program-contract.md`, and all three lanes would. So the plan's PR 10 registers every G1a screen by path before the lanes start, from the dry run's lists. A screen found later is a contract request                                                           |
| `docs/privacy/` (the inventory and the notice)                                                                                                                                           | Contract owner, the migration queue                      | Each line rides with the migration that adds its column. O4's lines that have no column (the signed form as a processor, ⚠️ dropped 2026-12-16 by spec § Delta 10, an invitee's email at the sign-in provider, the waitlist's retention) ride with migration (d)                                                  |
| O4's test                                                                                                                                                                                | Lane O builds it; then the migration queue owns the file | It is a file of its own, merged before migration (a) opens, because every later migration PR edits its list. If it has to sit in `verify/erasure.ts`, the migration queue builds it instead                                                                                                                       |
| `docs/runbooks.md`                                                                                                                                                                       | Contract owner, the migration queue                      | One open PR at a time. Lane O's O5 sections merge first, in one PR, before migration (c) opens. After that only the migration queue edits it. A lane O section that misses that slot waits for (c) to merge. The admission correction's weekly-purge line is the contract owner's own edit, ordered with the rest |
| `day-page.reads.test.ts`                                                                                                                                                                 | Contract owner                                           | It pins the resolver's round trips, so a writer PR changes it. The plan's PR 11 moved it to `day-writers.md` with the rest (2026-12-09)                                                                                                                                                                           |
| e2e: `day-page.spec.ts`; the two `program-builder*` specs                                                                                                                                | Lane L; lane P (spec § Delta 3)                          | The contract owner's real-only cases go in spec files of their own                                                                                                                                                                                                                                                |
| Shared UI: `components/ui/`, `components/movements/`, `components/undo-line.tsx`, `lib/constants.ts`, `lib/a11y/`                                                                        | Contract owner, integration                              | Also `lib/program-routes.ts`, `lib/arrival.ts` (client state, never a Server Component's import) and `lib/date.ts`, moved out of lane P (chunk 0 PR 13). New G1a strings go to the three lane modules (the plan's PR 9). A change to one of these files is asked for                                              |
| Shared e2e and tooling helpers that import lane names: `e2e/steps.ts`, `e2e/contexts.ts`, `e2e/movement-picker.a11y.spec.ts`, `e2e/sheet-csp.spec.ts`, `scripts/screenshot-ephemeral.ts` | Contract owner                                           | A lane's new step lives in its own spec or a step module on its own list. A lane that renames an export one of these imports keeps the old name as an alias in its PR, so `quality` stays green; the contract owner's follow-up moves the importer and drops the alias (spec § Delta 7, decision 4)               |
| A contract test that imports a lane name: `lib/dal/program/picker.test.ts` (lane P's `editor-draft`)                                                                                     | Contract owner                                           | The row above's alias rule, in the same shape. It is the contract owner's through `lib/dal/` (`program-writers.md`)                                                                                                                                                                                               |
| Layout files that import lane names: `components/layout/nav-rail-memory.tsx`, `components/layout/app-shell.test.tsx`                                                                     | Tech Debt                                                | On no lane's list, so Tech Debt's by the lanes table's last row. The alias rule in the same shape: Tech Debt's follow-up moves the importer                                                                                                                                                                       |
| This file's chart                                                                                                                                                                        | Contract owner                                           | The chart's own rule, above                                                                                                                                                                                                                                                                                       |

**What each shared helper imports from a lane** (the reverse edges, read from `main` on 2026-12-14).
A lane that renames one of these exports keeps the old name as an alias, in the shape the rows above give:

- Lane L: `components/day/day-copy.ts`, imported by `e2e/steps.ts` and `scripts/screenshot-ephemeral.ts`;
  `components/day/weigh-in-copy.ts`, imported by `e2e/steps.ts`; `components/day/athlete-switcher.tsx`,
  imported by `components/layout/nav-rail-memory.tsx`.
- Lane P: `components/program-builder/builder-text.ts`, imported by `e2e/steps.ts`,
  `e2e/movement-picker.a11y.spec.ts`, `e2e/sheet-csp.spec.ts` and `scripts/screenshot-ephemeral.ts`;
  `move-copy.ts`, imported by `scripts/screenshot-ephemeral.ts`; `editor-draft.ts`, imported by
  `lib/dal/program/picker.test.ts`; `app/programs/loading.tsx`, imported by
  `components/layout/app-shell.test.tsx`, which also imports `builder-text.ts`.
- Lane O: `components/onboarding/onboarding-copy.ts`, imported by `scripts/screenshot-ephemeral.ts`.
- `e2e/contexts.ts` imports no lane module (only `lib/constants.ts`).

To check the list again, grep these files' imports for `components/(day|program-builder|onboarding)/`
and `app/programs/`. (`app/p/[profileId]/loading.tsx`, which `app-shell.test.tsx` also imports, is on no
lane's list.)

#### Where a feature crosses lanes: the handoffs

A lane never imports another lane's pending screen: the pending-screen guard would refuse it, and
rightly. Each crossing below is four steps with an owner each, and the cold dry run (the plan's PR 11) confirms the interface before the lanes are refreshed.

| Crossing                                                         | 1 · Who owns it, and what it exposes                                                                                                                                                   | 2 · Fixture ready                                                                                                                                                                                                  | 3 · The consumer builds                                                                                                                                                                                                                                                                                                      | 4 · Goes live                                                                                                                                                                         |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · The Move sheet** (the card, and "Who's on it")             | Lane P: one component that takes a move's facts and `moveWorkout`. The freeze dry run (chunk 0 PR 13) kept it with lane P, by "Who's on it", and did not give it to the contract owner | The plan's PRs 7 and 8 (Scheduling)                                                                                                                                                                                | Lane L adds the card's Move day control and the missed-workout link as a slot the card is handed. It imports nothing of lane P's. Lane P mounts the sheet on "Who's on it"                                                                                                                                                   | Integration fills lane L's slot with the sheet on the day page, at `moveWorkout`'s Gate B                                                                                             |
| **2 · Try the starter** (the not-on-a-program page, the starter) | Lane O: the starter screen, pending on the preview route, with an optional `athletePublicId?` prop it declares at O-8 (spec § Delta 7, decision 11)                                    | PR 7 (Starter: the stand-in view, three results). Contract owner's fixture step, before lane P: arrival note (`lib/arrival.ts`) carries an optional athlete (`takeArrivalAthlete`); `takeArrival` keeps its string | Lane L shows "Try the starter" only when it is handed `copyStarter`, which no live page passes yet. Lane P reads the arrival's athlete as untrusted: it matches it against the page's own candidates to offer "put them on it", else shows today's sheet; expiry and a reload fall back the same way. No athlete id in a URL | Integration adds the starter's live route and passes the member and the athlete, at `copyStarter`'s Gate B, after The Daily Five is confirmed; "Open your copy" notes the arrival too |
| **3 · The picker in "Add an extra"**                             | Contract owner: `components/movements/`, which is shipped and importable. Lane L's sheet picks one item and does not need lane P's `item-picker/`, which holds the builder's picks     | PR 7 (Extras)                                                                                                                                                                                                      | Lane L mounts the shared picker in its own sheet. A change to the picker is asked for                                                                                                                                                                                                                                        | Integration, at `addExtra`'s Gate B                                                                                                                                                   |

**Left for the dry run to settle, named so it is not found later:** the second seat's weigh-in work
(L12, L13, L17) has no row in PR 7's inventory, and lane L's Reads in the spec name no move shape.

#### The rubric, run on 2026-11-30 against every builder

[parallel-work.md](../parallel-work.md), gate by gate, read from `origin/main` at `93a7de35`,
which has #863.

| Gate                                 | Result                                                          | What was checked                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · Disjoint paths, guides included  | **Passes for all nine builders, once four owed items are done** | **Mechanical, for L, P and O:** `pnpm guides:check` prints "Lanes OK", with Delta 3's files in the lists. **By hand, for the other six,** from the two tables above: every pair's file lists are apart, and no two builders that run at once owe one guide. **Owed before Gate A, each with its owner:** (1) the plan's PR 11 moves `lib/dal/day/`, the `row-actions*` files, `lib/dal/program/` and `app/programs/actions*` out of the lanes' guides, and its refresh adds `day-page.reads.test.ts`; until then a writer PR owes a lane's guide. (2) PR 10 gives the migration queue a `db:mutations` range; it gives one only to the contract owner and to L, P and O today. (3) PR 10 registers every G1a screen on the preview route. (4) The board routes Tech Debt by guide: #837, #839, #845, #849, #855 and #857 each changed files in lane L's list on 2026-11-30. **Fixed here:** lane L's list was three files short after #855, and the e2e files had no lane (spec § Delta 3). **What stays manual:** the guard reads declared lanes only, so PR 11 re-runs the six by hand at the freeze |
| 2 · The contract is sufficient       | **Not yet. This is Gate A**                                     | Chunk 0 has not merged. The handoff test is the plan's: PR 7's inventory checked lane by lane at the freeze, and the cold dry run, which now also confirms the three handoffs and the two gaps named above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3 · Blocking work is observed landed | **Per shape, by the slice rule.** One item is already seen      | #845, which L6 rests on, is on `origin/main` (`b3f7bb4c`, with `kept-tap.test.tsx`). Each migration letter is read from `migrate.yml`'s log before the next one merges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 4 · The closed questions are written | **Passes**                                                      | Spec § Decisions already made (D1 to D21) and its Deltas; the plan's P1 to P12; § Decided, below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 5 · The human decisions are made     | **Passes for G1a, with one held**                               | The prototype was accepted on 2026-11-30, and the spec lists where it differs from it. Held by the maintainer: The Daily Five's confirmation, which gates `copyStarter` and not Gate A                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 6 · Shared files are sharded         | **Passes, with each shared file given one owner**               | One file per changelog entry, per board question and per RG id (the plan's PR 10); three copy modules, not one deck (PR 9). The files that cannot be sharded (`docs/runbooks.md`, `docs/privacy/`, this file's chart, the preview registry) each have one owner and an order, in the table above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

#### From today's lanes

Today's nine threads, what each built (FAM-1's lane table and the guides' `feature:` lines), and
where each goes. A thread is a session and its handoff note. The guides carry what it knew, and
eight of the last ten PRs in FAM-1's day-page lane were built by other lanes, from plans. So the
mapping goes by owed work and by path, and prefers fewer threads putting questions to the
maintainer.

| Today          | Built                                                             | Starting proposal           | Outcome                                              | In Beta 1                                                                                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------- | --------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract owner | The contract, its fixtures and fakes, the preview route           | —                           | Stays                                                | Chunks 0, 2 and 2w; the plans and reviews of chunks 1 and 7; every integration step; the board; G2's spec, after the freeze                                                                                                                 |
| A              | FAM-1's schema chain; `CAT-3`'s tables                            | The migrations helper       | **Decided** (maintainer, 2026-12-01)                 | Builds the migration queue: chunk 1's PRs, then chunk 7's, in the spec's letter order, one at a time, under the contract owner, which keeps each plan and reviews each PR. Not a declared lane. Its planned `CAT-3` A3 opens chunk 8        |
| S              | The bodyweight, life and clear-day files in `app/p/[profileId]/`  | L                           | **Decided** (maintainer, 2026-12-01)                 | Lane L's second seat: the weigh-in and day-nav files                                                                                                                                                                                        |
| E              | Day writers and reads; three of the old-forms PRs on the day page | L, or a second logging lane | **Decided: L's first seat** (maintainer, 2026-12-01) | `components/day/`. A second lane there would share a directory and a guide, which gate 1 refuses                                                                                                                                            |
| P              | Program writers and reads                                         | P                           | Kept, with a warning                                 | Lane P. ⚠️ The letter is the same and the paths are not. FAM-1's lane P owned `packages/db/src/writers/program/`. Beta 1's lane P owns the programs pages, which were lane B's. Its brief names paths, never the letter                     |
| Native Scaling | `PRIV-3`'s erasure core and the fresh start's erasure; `DX-18`    | O                           | Kept                                                 | Lane O. The roadmap still lists `PRIV-3` 2b, 3 and 3b and the `OSS-1` ref scan as open, and `OSS-1`'s plan names this thread as its builder. They stay ahead of the invite. Its privacy lines are the contract owner's to merge (the table) |
| B              | The program builder                                               | Fold                        | Kept                                                 | Folded. Lane P inherits its directory and `program-builder.md`. It is the order book's spare builder if a lane's load goes lopsided                                                                                                         |
| C              | The day page's workouts                                           | Fold                        | **Decided** (maintainer, 2026-12-01)                 | Folded. Lane L inherits `components/day/` and `day-page.md`. The same spare                                                                                                                                                                 |
| Tech Debt      | `LEGACY-1`, `PERF-3`, the `td-*` fixes                            | Not in it                   | Stays, routed by guide                               | The builder table's last row, and the [performance ledger](../performance-ledger.md)'s measurements                                                                                                                                         |

- **Why E and P take the screens, and B and C fold.** Through G1a the contract owner holds E's and
  P's own paths, so the two threads that know the real writers would wait. On the screens, they
  build against fakes of those writers, where that knowledge can challenge a fake from the
  consumer's side. It never stands in for the producer's golden proof.
- **What A's seat changes for the contract owner.** Before: it builds 31 to 38 PRs (chunks 0, 1, 2
  and 2w). After: it builds 20 to 25 and reviews the queue's 11 to 13. The count is not the saving.
  Migrations still apply one at a time, and each review stays with the contract owner. The saving is
  that a migration's building, and its wait to be seen applied, no longer hold the writer queue.

#### Models

Every seat builds on Opus. Fable is for plans and reviews only. **The repo's
[high-stakes policy](../../.claude/skills/README.md#when-a-lens-runs-on-fable) decides by what a
change touches, and it overrides this table:** a screen-lane PR that reaches privacy, authority or
loads gets Fable's lenses whatever its seat. ChatGPT gives a second opinion through the maintainer's
browser session, so each one costs the maintainer's time and is asked only where this table says.
Every review still records its `Models:` line.

| Seat                                            | Builds  | Plans and panels                                                            | Reviews                                | Second opinion                     |
| ----------------------------------------------- | ------- | --------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------- |
| Contract owner: chunks 0, 2, 2w and integration | Opus    | Fable (the contract, the write path, the DAL)                               | Fable lenses; a re-review pass on Opus | The freeze (0f); any Delta         |
| The migration queue: chunks 1 and 7             | Opus    | Fable (schema and migrations)                                               | Fable lenses                           | Chunk 1's plan, for (b)'s backfill |
| Lane L, both seats                              | Opus    | Opus: the UX panel and the engineering panel                                | Opus                                   | None as a rule                     |
| Lane P                                          | Opus    | Opus                                                                        | Opus                                   | None as a rule                     |
| Lane O                                          | Opus    | Opus for screens; Fable for the consent-withdrawal runbook, an erasure path | The same split                         | None as a rule                     |
| Tech Debt                                       | Opus    | By the policy's table, PR by PR                                             | The same                               | None                               |
| G2's spec and prototype (the contract owner)    | No code | Fable drafts                                                                | A Fable panel                          | Yes                                |
| This slicing                                    | No code | Fable drafted                                                               | One Opus lens                          | Yes: § Review-response log         |

#### G1b and G2 on the same surfaces

G1b is built beside G2 and, apart from the prescribed-weight check (2026-12-23), gates neither the
invite nor G2 (spec § Delta 2). Their release gates stay independent. Their screens do not: both land on the day page, the programs pages and settings.

| Surface            | G1b (chunk 9)                                 | G2                             | Lane |
| ------------------ | --------------------------------------------- | ------------------------------ | ---- |
| The day page       | Weight columns, the far-weight note, Detailed | The streak number; "Last time" | L    |
| The programs pages | Load class and weight authoring               | Program copy and archive       | P    |
| Settings           | The Detailed weigh-in switch                  | Member invites and roles       | O    |

**Chosen: one queue for each surface, in its lane, and no split of ownership.** Splitting would give
G1b and G2 a lane each inside `components/day/`, with a directory and a guide each, for work that
changes the same shipped rows and cards. That is the feature cut this section refused, for the same
reason. Sequencing changes nothing but the order book.

- **The rule is about editing at the same time, and it is the only rule.** A surface is never
  edited by G1b and G2 at once. Neither gate waits for the other: if chunk 9 is blocked, G2's next
  slice takes the surface's next free slot, and the reverse. G2's release, and the widening, never
  depend on chunk 9.
- **The order below is a forecast, not a dependency.** On the day page: the streak number, then
  chunk 9's weight screens, then "Last time". On the other two: chunk 9's work, then G2's. The board
  re-orders it whenever one entry is ready and the one ahead of it is not.
- **What runs beside G1b freely:** G2's spec, prototype and contract, and its new routes (History,
  Progress), each in a new directory with its own guide.
- **G1b's shapes need their own handoff** (K1 to K3, K10, `FAR_WEIGHT`, the new weigh-in contexts).
  They are not in chunk 0, and the spec puts them in chunks 7 to 9 without naming the step that
  hands lanes L and P their fixtures. That step is the chart's "G1b shapes and fixtures" bar, the
  contract owner's, and chunk 9 waits for it. Chunk 7's plan sizes it.
- **The Detailed switch is lane O's PR.** `app/settings/` is lane O's, and chunk 9 names lanes L and
  P only. It is forecast ahead of member invites on that surface.

#### G2

**[G2's spec](../specs/beta-1-g2-three-to-five-groups.md) is approved as sized, 103 to 130 PRs** _(maintainer, 2026-12-23)_, now 148 to 158 with S1 and S3 to S6 planned _(approved: maintainer, 2026-12-29)_. It holds the
order ([§ Chunks and order](../specs/beta-1-g2-three-to-five-groups.md#chunks-and-order)), who builds each part
([§ Lanes](../specs/beta-1-g2-three-to-five-groups.md#lanes)) and the size ([§ Sizing](../specs/beta-1-g2-three-to-five-groups.md#sizing)), so none of them is
repeated here. It replaces the provisional order this section held. What matters to the lanes above:

- **F0, G2's contract, is first,** and may run before the invite. ⚠️ _Changed 2026-12-24 (maintainer):_
  building starts once the maintainer has confirmed the one prototype of all of G2, not after two
  weeks of use. G1b does not hold it.
- **The first slice a person sees is S1, a streak number on Today.** It is not a small one, at 20
  PRs: the number is only right once every writer that can change a past day's plan records that
  day first. The calendar comes in S2, and Progress in S4.
- **A move is not an excuse,** and streaks count forward from a group's tracking start, which is set
  last in S1.
- **History and Progress are two new lanes,** H and R, each with its own directory and guide. The
  other slices land on lanes L, P and O's surfaces, one at a time on each.

#### Decided

Each was a question this slicing put, recommendation first. All five are answered (maintainer,
2026-12-01).

1. **Lane A builds the migrations,** as a serial queue under the contract owner.
2. **Lane L's seats:** E first, S second. C folds.
3. **The ✓'s "saved" budget starts at 1 s at p75,** and is tightened after the gym re-measure
   ([performance ledger](../performance-ledger.md)).
4. **The contract owner writes G2's spec, after chunk 0 freezes.**
5. **The plan's PR 11 drops its second chart.** It had said this file "gains gate 1's step chart";
   the schedule chart above is the one chart.

A sixth, made after the slicing merged (maintainer, 2026-12-01): **household setup is slice 2,
decoupled from the starter.** Migration (d) runs right after (a), and the starter is the last
slice, the only one that waits for The Daily Five.

#### Review-response log

**An architecture lens** (Opus) read the first draft before its commit. Its four blocking findings
were fixed there: the guide seam PR 11 leaves open, the migration queue's own seam, an invite week
that did not wait for migrations, and seven ids the old list named that the pointer had dropped.

**An external adversarial review** (ChatGPT) of #868 at `a394e526`: revise, with no P0, eight P1
and seven P2. Y1 to Y8 are its P1s and Y9 to Y15 its P2s.

| Id  | Finding                                                                                                  | Verdict       | Resolution                                                                                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Y1  | Gate 1 was shown for the three declared lanes, not for every builder                                     | **Accepted**  | § Every builder: nine builders, each with a file list and a guide rule. The rubric's gate 1 is re-run against all nine, with what stays manual said                                                                                                 |
| Y2  | The documents and the integration seams had no owner; `docs/runbooks.md` waited for two conflicts        | **Accepted**  | The shared-files table: one owner each. The runbook is ordered now. The e2e files join their lanes' lists (spec § Delta 3)                                                                                                                          |
| Y3  | A slice's "closed when" was three different things, none of them Gate B                                  | **Accepted**  | One rule: Gate B, then the integration PR, then the lane's e2e on the live screen. Slice 1 closes on its thin path; (j) and (k) close no slice                                                                                                      |
| Y4  | The chart dropped dependencies the plan has, among them PR 7 on PRs 3 and 5                              | **Accepted**  | Chunk 0's edges are the plan's table. The migration queue is six bars, the writers three, and the invite waits for every gate. Every `after` points upward                                                                                          |
| Y5  | A lane could not act on a crossing: lane L would import lane P's pending screen                          | **Accepted**  | § The handoffs: four steps with an owner each, and no lane imports another's pending screen. Lane O's and the second seat's first tasks, the A3 probe, O3's test and the preview registration are named                                             |
| Y6  | G1b and G2 were both given the day page, the programs pages and settings                                 | **Accepted**  | One queue for each surface, sequenced, with the reason a split was not taken. G1b's fixture handoff is a bar of its own                                                                                                                             |
| Y7  | The ledger had no privacy boundary                                                                       | **Accepted**  | Its rule 3: route templates only, no ids or names, a test household, raw recordings never committed, and nothing to a third party before its privacy review                                                                                         |
| Y8  | The budgets could not be tested the same way twice                                                       | **Accepted**  | Its protocol: a start and a stop event for each metric, the device and network, twenty taps, and the p75 computed. The two standings that claimed more than was measured are corrected                                                              |
| Y9  | Lane P's paths were shorthand; K14 was missing                                                           | **Accepted**  | The lanes table lists the spec's paths and adds K14                                                                                                                                                                                                 |
| Y10 | A PR count is not a critical-path saving                                                                 | **Accepted**  | The contract owner's load is given before and after, with what the saving is                                                                                                                                                                        |
| Y11 | The seat choices should be provisional until the maintainer answers                                      | **Overtaken** | The maintainer answered on 2026-12-01; § Decided records it                                                                                                                                                                                         |
| Y12 | The high-stakes policy should override the per-seat models                                               | **Accepted**  | Said above the models table                                                                                                                                                                                                                         |
| Y13 | The chart is a file every lane would edit                                                                | **Accepted**  | The chart has one owner and a narrow exception                                                                                                                                                                                                      |
| Y14 | Provisional and ratified budgets were not told apart                                                     | **Accepted**  | The ledger's Status column, and its rule 1                                                                                                                                                                                                          |
| Y15 | `working-with-agents.md` still said the contract-first approach had not been run                         | **Accepted**  | That row now says FAM-1 ran it                                                                                                                                                                                                                      |
| Y16 | Re-check at `e46d1019`: the ownership rules imply dependencies the chart did not draw                    | **Accepted**  | O4's test and lane O's runbook entries are bars with a milestone each; (a) waits for the first and (c) for the second. Chunk 7 follows the last G1a letter. (l) and (m) are stated once: part of the days slice if adopted, absent if not           |
| Y17 | Re-check: the chart made chunk 9 a prerequisite of G2's later screens and of the widening                | **Accepted**  | No G2 bar waits for a G1b bar, nor the reverse. The order on a shared surface is a forecast in prose; the one rule is that the two never edit a surface at once                                                                                     |
| —   | The review found marking the slicing `done` in the file correct, under the chart's rule as it then stood | **Not taken** | The bar is `active` until this PR is on `main`: `done` on an open branch reads as merged work. The chart's rule now says so for every bar                                                                                                           |
| —   | After the merge (maintainer, 2026-12-01): household setup is slice 2, decoupled from the starter         | **Decided**   | Five slices. Migration (d) runs right after (a). `setupHousehold` waits for the thin slice and (d), not for The Daily Five. The chart has a milestone for it. Y16's and Y17's rules are unchanged. The ledger allows the maintainer's own household |
| Y18 | External review of #869 at `357ad3f1` (P1): slice 2's going-live bar could run beside the days writer    | **Accepted**  | Two bars. The integration PR is in the contract owner's queue, and the days writer waits for it. Lane O's e2e follows, beside the days writer                                                                                                       |
| Y19 | The same review (P2): O3's test was not named in the household milestone's evidence                      | **Accepted**  | The chart's notes list what the milestone rests on, O3's test among it                                                                                                                                                                              |
| Y20 | The same review (P2): the milestone could be read as leave to invite                                     | **Accepted**  | It proves the capability with a test admission. The invite still waits for every launch gate and the signed form                                                                                                                                    |
| Y21 | The same review (P2): measuring in the maintainer's household must not rewrite real sets                 | **Accepted**  | The ledger's rule 5: ordinary logging or entries made for the purpose, never a real past set changed to time it                                                                                                                                     |

### Beta 1 exit criteria

_Updated 2026-11-30 to the G1 spec's gates. The six original boxes are kept, and each now says
which gate checks it and what the spec changed. Three are added from the spec: G1a's criteria with
its O5 checklist, the invite week, and the two weeks of use._

**Gate 1a. Invite the first family when:**

- [ ] Everything in Beta 0, still true.
- [ ] The spec's criteria marked G1a are green, and every item of its O5 checklist is done. The
      spec holds that list; it is not copied here.
- [ ] The maintainer's household has run the G1a build for a week (the spec's chunk 6).
- [ ] A good part of the `MANUAL-1` work and Beta 1's features are done, on the maintainer's word.
      ⚠️ _Added 2026-12-24 (maintainer)._

**Gate 1b, the weight work,** gates neither the invite nor gate 2 (spec § Delta 2), except its check
on a prescribed weight, which the invite waits for (maintainer, 2026-12-23). Its other criteria are
checked at its own release.

**Gate 2. Widen to 3 to 5 groups when** every criterion in [its spec's § Acceptance](../specs/beta-1-g2-three-to-five-groups.md#acceptance)
has evidence and its [§ Launch and rollback](../specs/beta-1-g2-three-to-five-groups.md#launch-and-rollback) conditions to widen hold. The
list below came first, and stays as the short form:

- [ ] The app has had two weeks of use, and the maintainer has read the feedback and decided to
      widen. ⚠️ _Changed 2026-12-24 (maintainer):_ the two weeks are the maintainer's own
      household's, not an invited family's.
- [ ] A household can edit its program and choose its days; streaks survive a rest day.
      ⚠️ _Changed 2026-11-30:_ each athlete's own days are G1a (P1). The streak is G2: first one
      number per athlete on the day page, counted from the day G2 ships.
- [ ] A second adult joins by invitation; the invite is single-use and expires; only an owner can
      invite, remove or delete; those actions and export require step-up. ⚠️ _Changed 2026-11-30:_
      at G1 the first family's second adult is bound by the `household-claim` correction, as an
      owner (spec D17). In-app invites, roles and confirm-it's-you are G2. ⚠️ _Changed 2026-12-16
      (spec § Delta 9):_ the join, revoking an invite and step-up on invite come in the first free
      slot after the invite. Joiners stay owners, and removing a member stays a guarded correction
      until G2's member slot (S7 in [its spec](../specs/beta-1-g2-three-to-five-groups.md#chunks-and-order)). That correction is still to be written
      (`MANUAL-1` A4).
- [ ] Every logged thing can be corrected or deleted in the app. ⚠️ _Changed 2026-11-30:_ a schedule
      change has no Undo (spec § Delta 2). The way back from a move is Move back, and from Change
      days it is Change days again.
- [ ] Client errors reach Sentry with no PII; the audit log records sensitive actions without
      values. ⚠️ _Changed 2026-11-30:_ the audit table is G2 (spec § Out of scope). The G1 spec does
      not place client-side Sentry; G2's spec does, in S7.
- [ ] Recovery and member-removal runbooks exist and were walked once. ⚠️ _Changed 2026-11-30:_
      account recovery is G1a (O5). Member removal arrives with in-app invites, at G2. ⚠️ _Changed
      2026-12-16 (spec § Delta 9):_ until G2's member slot, removing a member is a guarded correction,
      still to be written (`MANUAL-1` A4), so its runbook is that correction's.
- [ ] Every stopgap whose replacement has shipped is gone. ⚠️ _Added 2026-12-16 (maintainer):_ each
      stopgap retires with the feature that replaces it, and that feature's plan lists what it
      removes (the script, its runbook section, its tests) and its PR deletes them. The pairs are in
      [`MANUAL-1`](../specs/manual-1-what-is-still-done-by-hand.md) → "Stopgaps and what retires
      them".

## Risks

- **Scope.** Counted honestly, Beta 0 is ≈ 20–25 PRs and Beta 1 is several times that
  ([gate 1](../specs/beta-1-g1-first-invited-family.md#chunks-in-order), [gate 2](../specs/beta-1-g2-three-to-five-groups.md#sizing)) — most need a plan and a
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
