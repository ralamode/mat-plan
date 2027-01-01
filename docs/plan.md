# mat-plan — Phased Plan & PR Backlog

Each phase is small, shippable, and dogfoods CI + Playwright. **v0 and v1 are broken into
individually-reviewable PRs** (reviewed PR-by-PR to learn the codebase). **This file is the backlog — the full scope and acceptance of every
row.** For the forward-looking view of what is in flight and what is next, by pillar, see
[roadmap.md](./roadmap.md); it points back at these ids. Architecture + standards are
in [spec.md](./spec.md); agent/PR/CI rules in [../AGENTS.md](../AGENTS.md); per-PR checklist in
[definition-of-done.md](./definition-of-done.md). Each PR is one branch → one PR → squash-merge; reference the id (e.g. `V0-1`).

## ⭐ Current priority order (Ray, 2026-09-30 — the repo is now PUBLIC)

Making the repo public reframed the backlog: **"someone who is not Ray can use this"** stopped being
a v1.5 concern and became the headline. The list below is Ray's, with the sequencing findings that
came out of writing it down.

> **Sequenced as a milestone:** [Beta](./milestones/beta-1.md) orders these rows (plus the ops,
> tenancy and privacy work a second family needs) into **Beta 0** (one invited family) and **Beta 1**
> (3–5 groups since 2026-12-16; it said families), with exit criteria. When the two disagree on order, the milestone wins.

### P0

| #   | What                                                                                                         | Row(s)                    | State                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Anything blocking**                                                                                        | ~~V1-14b~~ ✅             | Merged (#169): a full day round-trips the real export. Nothing blocks; the exit criterion is now a real logged day, not a PR.                                                                                                                           |
| 2   | **Open bugs**                                                                                                | **V1-24 / V1-26 / V1-30** | Planned + panelled. A bodyweight set is uncorrectable and the form ignores the catalog — the pair that caused the 09/28 data loss.                                                                                                                      |
| 3   | **Logged forms look complete**                                                                               | **V1-25 §3**              | UX pass done; planned jointly with V1-24 ([plan](./plans/v1-24-form-is-the-day.md)). 1a ✅ #180 · 1b ✅ #192 · 1c ✅ #200 · **1d next**.                                                                                                                |
| 4   | **Athlete editor** — add/remove from the dashboard, new households start on The Daily Five ([ONB-2](#onb-2)) | **PROF-1 + ONB-2**        | ONB-2's default program is drafted (#198).                                                                                                                                                                                                              |
| 5   | **Edit programs, and choose which days they run**                                                            | **V1-22 + SCHED-1**       | The authoring half of onboarding. Model settled in [ADR 0005](./decisions/0005-programming-model.md); V1-22 A2/A3 is the Authoring milestone, specified in [docs/specs/v1-22-authoring-program-editing.md](./specs/v1-22-authoring-program-editing.md). |
| 6   | **OAuth login (Google / Facebook)**                                                                          | **new — AUTH-1**          | Replaces the shared access code.                                                                                                                                                                                                                        |
| 7   | **Streaks on the athlete card**                                                                              | **MOT-1** (picker half)   |                                                                                                                                                                                                                                                         |

### P1

| What                                                                        | Row          | Note                                                                                             |
| --------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------ |
| **Scaffold set count** — settable in the edit screen _and_ at scaffold time | **V1-25 §1** | Two surfaces, one value. The editor is its home (P0 #5); the scaffold-time input is the interim. |

### Everything else — the existing backlog below, unchanged in relative order.

---

### ⚠️ Three sequencing findings, from writing the list down

**1. P0 #4/#5/#6/#7 are one feature, not four.** Adding an athlete, giving them a program, logging
in, and seeing a streak are the single story _"a stranger opens mat-plan and starts using it."_
Shipping any one alone leaves a dead end — an athlete editor with no auth means anyone can add a kid
to your household; OAuth with no editor means you log in and still cannot add yourself.

**2. OAuth (#6) changes the HH-1 decision, which was already made.** HH-1 put the household in the
**path** (`/<household-id>/…`), decided 2026-09-28 _before_ OAuth was a P0. With real auth the
household can come from the **session** instead, and the two answers have different costs:

|                                        | Path (`HH-1` as decided) | Session (what OAuth enables) |
| -------------------------------------- | ------------------------ | ---------------------------- |
| Shareable link between two parents     | ✅                       | ✅ — same household¹         |
| Wrong-account-wrong-kids fails         | loudly                   | loudly on a deep link¹       |
| Touches every route + `revalidatePath` | ✅                       | ❌                           |
| Works before auth lands                | ✅                       | ❌                           |

¹ **Corrected by [ADR 0006](./decisions/0006-household-addressing.md).** Rows 1 and 2 originally read
❌ / **silently**; both were wrong for the case they are about. See the ADR's "shared-link question"
and "what fails loudly, and what does not" for the mechanism and the residual.

**They are not exclusive** — the path can be the address and the session the authorization, which is
the combination HH-1 actually described. But **#6 should not be built assuming session-scoping**
without revisiting HH-1, or the two will disagree about what a URL means.

⚠️ **This question is now owned by [ADR 0006](./decisions/0006-household-addressing.md)** (proposed
2026-10-07), which measures the path option's blast radius rather than asserting it.

**3. Public repo ⇒ the access gate is now the only thing between the internet and two kids' data,
and it is one shared password.** The code being public does not weaken it (the secret is in env, not
in the repo) — but it does mean the gate's shape is now readable by anyone, and a single shared
credential has no revocation story per-person. That is an argument for **#6 sooner rather than
later**, and it is the first time auth has had a security rationale rather than a convenience one.

## v0 — thin slice (3 tables, one seeded profile, NO catalogs, NO auth, access-gated)

| ID    | Scope                                                                                                                                                                                          | Acceptance                                                                | Concept                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------- |
| V0-1  | pnpm workspace + Next.js App Router/TS-strict/Tailwind; empty `packages/*`; `AGENTS.md` + thin `CLAUDE.md`/`.cursor/rules` pointers; husky + lint-staged + commitlint + prettier + PR template | `pnpm dev` serves a page; lint/typecheck pass; hooks fire                 | Monorepo + App Router + agent rules      |
| V0-1b | shadcn/ui init + design tokens (CSS vars) + `DESIGN.md` (adult-first, kid-ergonomic); one styled sample component                                                                              | A shadcn button/card renders themed; DESIGN.md documents tokens           | Design system + theming                  |
| V0-2  | GH Actions CI: lint + typecheck + build + gitleaks on every PR; branch protection with required checks                                                                                         | Green check on the PR; direct push to `main` blocked                      | CI gating early                          |
| V0-3  | Vercel connect + deploy hello page                                                                                                                                                             | Public URL renders; PR preview deploy                                     | Vercel + previews                        |
| V0-4  | `lib/env.ts` (@t3-oss/env-nextjs) zod validation + `.env.example` + access-gate stopgap + security-headers/CSP middleware                                                                      | App refuses boot on missing env; URL access-gated; headers present        | Env discipline + deliberate auth stopgap |
| V0-5  | Neon + Drizzle (dual strings, `pg`/pooler/Node-runtime + `attachDatabasePool`) + first migration (profile, entry, entry_set) + idempotent seed; DAL skeleton (`lib/dal`, server-only)          | `drizzle-kit migrate` builds schema; seed inserts profile; Squawk gate on | Drizzle schema + migrations + SQL + DAL  |
| V0-6  | Migrate-on-deploy wiring (GH Actions is the single migrator, unpooled string)                                                                                                                  | Fresh deploy auto-applies pending migrations; never in Vercel build       | Migration/deploy discipline              |
| V0-7  | Today view as RSC reading the DB via the DAL (empty state)                                                                                                                                     | Deployed page shows "no entries today" from DB                            | RSC server data fetching                 |
| V0-8  | Log bodyweight: Server Action + form + zod (`packages/shared`), `client_id` stamped                                                                                                            | Submit weight → Neon row → shows in Today                                 | Server Actions + zod + revalidate        |
| V0-9  | Log one strength entry (per-set) → entry + entry_set in one transaction                                                                                                                        | Log squat 3 sets → rows persisted + rendered                              | Transactional nested writes              |
| V0-10 | Shared loading/empty/error primitives + error boundary                                                                                                                                         | Kill DB → error state, not a crash                                        | Error handling as a primitive            |
| V0-11 | CI Postgres (Docker service) + Playwright smoke ([plan](./plans/v0-11-ci-postgres-playwright.md))                                                                                              | `playwright test` green in CI logging a weight vs ephemeral PG            | E2E + the CI-DB cliff, explicit          |
| V0-12 | One unit + one integration test + finalize `DoD.md`                                                                                                                                            | Tests run in CI; DoD documented                                           | Test pyramid + Definition of Done        |

_Exit: one feature works UI → Server Action → Drizzle → Neon in prod, CI-gated with a real DB, behind an access stopgap._

## v1 — online kids logger (generalized model; still no offline, no login)

| ID                                                                                                       | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Acceptance                                                                                                                                                                                                                                          | Concept                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1-1                                                                                                     | Generalize schema (household, activity_type, movement, metric_definition, session); forward-migrate v0 rows ([plan](./plans/v1-1-generalize-schema.md); split a/b/c/d — a/b merged, **V1-1c relaxes `kind` NOT NULL** to unblock metric-only entries + adds the `activity_type_id` discriminant; **V1-1d** drops the legacy `kind`/`movement_name` columns)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Migration runs forward on a Neon branch, v0 data preserved                                                                                                                                                                                          | Non-trivial migration + backfill                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| V1-2                                                                                                     | Seed catalogs (kid activities + Ray's real PPL) + coverage test ([plan](./plans/v1-2-seed-catalogs.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Idempotent seed; test asserts every activity maps, no bespoke column                                                                                                                                                                                | Reference-data discipline                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| V1-3                                                                                                     | Profile tiles (no auth); scope Today to profile ([plan](./plans/v1-3-profile-tiles.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Tap tile → Today scoped                                                                                                                                                                                                                             | Per-profile routing/state                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| V1-4                                                                                                     | Bodyweight + measurement entries on generalized model (read path) ([plan](./plans/v1-4-weigh-ins.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Log a weigh-in via generalized entry                                                                                                                                                                                                                | Mapping UI to a tagged union                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| V1-5                                                                                                     | Checkins/habits form driven by metric_definition ([plan](./plans/v1-5-checkins-form.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Log a brush-teeth day + habit checkboxes                                                                                                                                                                                                            | Dynamic forms from reference data                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| V1-6a                                                                                                    | Calisthenics inputs + daily totals ([plan](./plans/v1-6a-calisthenics-totals.md)) — accumulate reps per bout, sum/max rollup card. No migration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Log push/pull/v-sit totals                                                                                                                                                                                                                          | Aggregation semantics (read side)                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| V1-6b                                                                                                    | Calisthenics ramp targets + adherence — `ramp_target` table + migration + weekly SQL adherence ([b-1 plan](./plans/v1-6b-calisthenics-ramp.md) · [b-2 plan](./plans/v1-6b-2-adherence-ui.md)). Split → **V1-6b-1** (table + migration `0004` + seed mechanism + `db:verify` adherence proof; schedule ships `[]`; DB-only, no app code) + **V1-6b-2** (read DAL + `<progress>` "This week" UI; adherence query single-sourced in `packages/db`, run by both the DAL and `db:verify`). **Adherence computed → closes at V1-6b-2.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Adherence computed vs weekly targets                                                                                                                                                                                                                | Target rows + SQL adherence                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| V1-6c                                                                                                    | Timezone / local-calendar-date correctness ([plan](./plans/v1-6c-timezone-local-date.md)) — "today" follows the active IANA local calendar date (not UTC); date & weekday always agree; historical dates stable across travel; exact timestamps stay UTC. Cookie-delivered tz + `localDayIso`; all three writers thread the rendered day (shared ±1 bound). No migration, no new dep. **Prerequisite of V1-6b-2.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Afternoon in PT shows today's workout, not tomorrow's                                                                                                                                                                                               | Calendar dates vs instants (the tz seam)                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| V1-7                                                                                                     | Life activities (timing/boolean): wake, wrestling practice — one-tap ([plan](./plans/v1-7-life-activities.md)). Wake = a `timing` event (`event_at` + local-minutes in `value_num`, rendered tz-free); practice = one-tap `practice_minutes` (default 90). **No migration** — `event_at`/`value_text` + catalog rows already exist; reuses the V1-5 write path (+1 optional `eventAt`). The generality proof.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | One-tap "wrestling practice" logged                                                                                                                                                                                                                 | The generality proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| V1-7a                                                                                                    | _(deferred from V1-7)_ Wrestling-practice **minutes input** — a numeric field (default 90, `inputmode="numeric"`) to override the one-tap default _before_ logging (club sessions are ~90 min but times/clubs vary). Reuses the V1-7 action's item shape + the `VALUE_NUM_MAX` clamp + `entry-label` default; no migration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Type "75" then tap Wrestling practice → logs 75 min                                                                                                                                                                                                 | Optional override on a one-tap log                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| V1-8                                                                                                     | Kids' strength via session (+ light superset), per-set ([plan](./plans/v1-8-strength-sessions.md) · [ADR 0003](./decisions/0003-superset-log-grouping.md)). **Superset model must support arbitrary adult PPL pairings — v2 reuses it; spec.md §4.** Split → **V1-8-1** (`supersets` table + `entries.superset_id`/`superset_order` migration `0005` + `db:verify` proof; DB-only; ✅ #53) + **V1-8-2** (flat multi-movement session write path + form; write core single-sourced in `packages/db`; ✅ #54) + **V1-8-3a** (session read **grouping** — sessions render as blocks; ✅ #55) + **V1-8-3b** (session **feel**) + **V1-8-3c** (superset **write core** — schema + writer + `db:verify`) + **V1-8-3d** (superset **UI** + read bracketing). 8-3 split 3a + 3b/3c/3d per its panels; [remainder plan](./plans/v1-8-3-remainder-feel-and-supersets.md). Significant migration PR (own plan + DB-safety panel).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Log a full S&C strength day                                                                                                                                                                                                                         | Session model                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| V1-8a                                                                                                    | _(future)_ Weighted calisthenics + max-strength metrics: log a calisthenics bout with an optional added load (weighted vest/belt — "8 pull-ups @ +10 lb"), **reusing the `entry_set` reps+weight shape (the strength/PPL model)** — no new structure. Derive/surface max-strength metrics (max pull-ups, max-by-weight) onto the **already-seeded `pullup_max` metric (aggregation=max)**. **NOT user-facing initially** — surfaced later on a dashboard.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Weighted bout persists reps + added load; `pullup_max` reflects the max                                                                                                                                                                             | Metric reuse over new structure                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| V1-9                                                                                                     | Fix-a-set / edit UX (LWW update) ([plan](./plans/v1-9-edit-set.md)) — inline-edit a logged strength set's reps/weight; ownership-scoped UPDATE single-sourced in `packages/db`; numeric sets only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Mistype a set → correct it → Today reflects fix                                                                                                                                                                                                     | Mutable-row edit model                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| V1-9a                                                                                                    | Per-exercise notes: optional free-text note per logged entry — **collapsed by default, revealed by a per-row toggle icon** — on the check-in and strength log forms. Reuses the **existing `entries.notes` column (no migration)**; **GAP-3 depends on this** — its `is_band` boolean records _that_ a band was used, and this note records _which_; applies to both check-in metrics and strength movements.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Toggle a row's note, type it → persists + shows on Today                                                                                                                                                                                            | Progressive-disclosure UI on an existing column                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| V1-9b                                                                                                    | ◐ **B0 SHIPPED 2026-11-12** (the `client_id` arbiters); **B2 SHIPPED 2026-11-20** (B2-prep #730, B2-i #731, B2-ii #740, the screen: Clear this day on today, Restore all on today and yesterday; [plan](./plans/v1-9b-delete-and-restore.md) § B2 as amended); **B2-0 SHIPPED 2026-11-17** (`entries.hide_reason`, migration `0030`, `clearDay` / `restoreClear`; #514); **B1-2 SHIPPED 2026-11-17** (Restore all and the banner's read; no caller until B2; plan § B1-2 as amended; #547); a check-in submit refuses a repeated `client_id` and the race retry proves a third phone (2026-11-19, [plan](./plans/v1-9b-checkin-distinct-ids.md)); **B1-1 SHIPPED 2026-11-13** in two halves — the check-in writer moved to `packages/db` where `db:verify` can reach it (#385), then the hide/restore core, the tombstone reader and the six-reader audit ([guide](./features/delete-and-restore.md)). **Next: B2**, Clear this day and its banner, the first half a person can see (after FAM-1 12c). 📐 **Planned (2026-10-23): [plan](./plans/v1-9b-delete-and-restore.md), [CRUD-1](./milestones/crud-1-fix-it-yourself.md) steps 3–5; deleted in place, not from a list (M26).** Delete / clear-day — **soft-delete** an entry from the day's "Logged entries" list (a per-row delete affordance), and **clear an entire day** behind a destructive-action guard: a confirmation dialog that only enables "Clear" once the user **types "delete"** (the GitHub-style typed-confirm, since clearing a day is irreversible-feeling + bulk). Reuses the existing `entries.deleted_at` **soft-delete** column — no migration; a profile+day-scoped Server Action, idempotent, `revalidatePath`. 📐 **Model: [ADR 0008](./decisions/0008-deletion.md)** — a delete is a **hide** that is **restorable until it is purged at `N`** (`PRIV-3` item 2 sets both), NOT a tombstone, and it is hidden from **the whole household** (there is no `deleted_by` column). ⚠️ **Re-scoped 2026-11-15** ([Amendment](./plans/v1-9b-delete-and-restore.md)): **B1-3 is cut**; B2 clears a day (B2-0 stores the event kind); single values are only edited. The rest of this row is older than this note. ⚠️ **Restore is fallible**: a hide frees its natural-key slot, so if a live row took it the restore owes a typed `slot_taken` refusal, never a `23505` ([runbooks.md](./runbooks.md) records this for the weigh-in index). ✅ **Nine slots, not fourteen, since B0 shipped** (2026-11-12) — `client_id` left the freed set in all five graph tables. **Entry grain only** — `entry_sets.deleted_at` exists but set grain stays unbuilt. The **typed-"delete"** guard is specifically for **clear-the-whole-day**, which restores as **one** event. **OWES in the same PR:** the `notice.md` per-item-deletion sentence, the entry→set live-parent `db:verify` proof (`verify.ts:2655-2682` covers only set→quantity), ✅ **the freed-`client_id` decision is MADE and shipped as B0** (2026-11-12, migration `0021`): the five arbiters are non-partial, so a hide frees a slot and never an offline identity, and replaying a hidden write is a refusal rather than a twin — strength and bodyweight keep the throw (Decision 7 cut a typed replay-of-hidden; #387 gave check-ins and life theirs), and the export path for hidden rows. | Delete a mistaken entry → gone from Today; "Clear day" → type "delete" → the day empties                                                                                                                                                            | Reversible destructive writes + a typed-confirm guard                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| V1-10                                                                                                    | **Programming — the day's program on Today** ([slice-1 plan](./plans/v1-10-1-programming-schema.md) · [seed plan](./plans/v1-10-1b-seed-real-program.md) · [slice-2 plan](./plans/v1-10-2-strength-prefill.md)): program blocks + weekday auto-select + this kid's suggested loads (the LLM never authors loads). Model per spec.md §4 (`program_block → prescription → prescription_target`). **PR 1** (#66) = the data model + migration `0007` + shared schemas + a dedicated `DAY_ROLES` enum + an EMPTY seed mechanism + `db:verify`, ships dark; **PR 1b** (#67) = Ray's real Kids S&C Foundation block (3 strength days, 21 prescriptions, per-kid loads/reps; migration `0008`); **PR 2** = the payoff — a weekday → `day_role` → **read-only "Today's program" reference card** above the UNCHANGED strength form. The panel unanimously rejected an editable prefill: ~90% of the authored loads are text ("BW"/"band"/"~75-85") a numeric field can't hold, and pre-filling the required weight field would let a PRESCRIBED load log as a PERFORMED one without a human typing it. Editable prefill is re-openable only after the log path can store TEXT loads (`rawLoad`) — its own slice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Open Today on a Monday → that day's programmed movements + this kid's loads render above the form                                                                                                                                                   | Prescription data + a read-only program surface                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| V1-11                                                                                                    | Copy-set-to-other-kid                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Copy a set to sibling's session                                                                                                                                                                                                                     | Cross-entity convenience write                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| V1-12                                                                                                    | **A11y + tap-target/numeric-keypad pass** ([plan](./plans/v1-12-a11y-pass.md)) — makes the AGENTS.md a11y bar EXECUTABLE rather than prose: an axe (`wcag2a`+`wcag2aa`, zero-tolerance) scan of `/`, Today and the routine editor at 390px in the existing `e2e` job, plus a bespoke ≥44px tap-target assertion (axe cannot do this — its `target-size` rule is `wcag22aa` and its threshold is 24px). `min-h-11` moves into the `buttonVariants` BASE, deleting 18 literal copies across call sites and making the rule structural instead of opt-in. Fixed: 3 sub-44 buttons, the check-in label's 28px vertical target, and a `gate-form` copy of `INPUT_CLASS`. `inputMode` was already complete — this pins it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | axe clean; every control ≥44px, asserted in CI; numeric inputmode                                                                                                                                                                                   | Accessibility, enforced                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| V1-13                                                                                                    | **CSV export** re-aggregating to the live legacy schema — **[contract](./csv-export-contract.md)** (authoritative; supersedes spec.md where they differ). Four files at `data/<type>/<athlete>/<YYYY-MM>.csv`, one per kid per month, no athlete column. **Not RFC-4180**: zero quoted fields exist, one real row carries bare `"` inch marks and another an unescaped comma — join raw, never use a CSV library. One row per MOVEMENT (aggregate the per-set rows; collapse a uniform slash-list to a scalar). `prescribed` is the plan and is NEVER reconciled with the actuals. Bodyweight must export as TEXT (`92` vs `92.0` must survive) — a data-model consequence. CI asserts the golden diff **plus** that `sets` equals any slash-list's element count, which the diff alone cannot catch. **PLANNED 2026-09-24** — [v1-13-csv-export.md](./plans/v1-13-csv-export.md), two panels before implementation (engineering + a dedicated contract-fidelity lens that read the real sample bytes). **Nine blocking findings; two would have silently corrupted the workflow.** (a) The app emits `front_squat` where legacy is `front-squat`, so **every movement forks into two series** and the workflow's grouping returns nothing. (b) A `kg` load exports as a bare number the workflow reads as lb — a **2.2x error in the column that drives load progression**; the exporter now REFUSES rather than converts. Also: `SKIPPED` comes from `entries.status` not `entry_sets.status`; `sub-failure` is a 12th shape that was missed; **38% of seeded prescriptions contain a comma** and would split the row; `numeric` returns a string so every load reads `70.000`. Re-scoped to one file at a time — **13a = strength-log end-to-end**, 13b = bodyweight/checkins + zip. **Resolved by Ray:** the `<athlete>` directory is **`profiles.public_id`** — no slug, no migration. A readable directory was only ever needed to keep app exports contiguous with the paper-era tree, and Ray retired that requirement (_"the past data does not matter that much at this point"_), so the stable id the schema already has wins on every remaining axis. Legibility comes back via the importer (**IMP-1**), which maps the old named directories onto the right profile — and Ray's point that **the old named data is the importer's test fixture**. `profiles.slug` cancelled (#145 closed). Bodyweight trims trailing zeros. `calisthenics-log` cut → **V1-13a-fu**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Output diffs clean vs the committed golden files, and slash-list arity matches `sets`                                                                                                                                                               | Data transform + golden-file test                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| V1-13a-fu                                                                                                | **`calisthenics-log` CSV — the one schema the app DEFINES rather than matches.** Cut from V1-13 by Ray (2026-09-24) as a fast follow, because defining it is its own decision with three unanswered questions, each a silently-wrong column: ~~the program prescribes `leg_raises`, which has no column~~ — **resolved 2026-09-24 (Ray): leg raises are an ordinary REP MOVEMENT**, so they belong in `strength-log` beside the other per-set movements, not in this file's daily-scalar shape. Two questions remain: the program tracks `reps_per_set` across up to 10 sets while the CSV column is a **single daily scalar** (sum? max? undefined); and **`vsit_skill_step` (1-5) has no representation in the data model at all**. Also collides with the contract's `0`-vs-empty rule — the program's `"empty_set_means": "not_performed"` is exactly the ambiguity [csv-export-contract.md](./csv-export-contract.md) L49-50 forbids. Header is fixed by the contract; the mapping is not. Nothing exists on disk, so the app also creates the directory + a README mirroring the other two.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A calisthenics day exports a row the Claude workflow can read                                                                                                                                                                                       | Export schema definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| V1-14a                                                                                                   | **Hardening** ([plan](./plans/v1-14a-hardening.md)) — rate-limit the ACCESS GATE (the app's only unauthenticated password oracle) keyed by the Vercel-set client IP, fail-open; Sentry error reporting via `withServerActionInstrumentation` **with a unit-tested PII scrubber** (the documented wiring would ship the `mp_gate` cookie, a kid's bodyweight, and the plaintext access code to a third party); Dependabot cooldown. Mutation rate limits deferred to Clerk/v1.5 — `profileId` is caller-supplied, so a limit keyed on it would constrain only the household. Every var OPTIONAL: absent ⇒ no-op, which is what local dev and CI run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Gate blocks past the limit with a typed envelope; a thrown error reports to Sentry with no cookie/PII; CI unchanged without credentials                                                                                                             | Operational hardening                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ~~V1-14b~~ ✅                                                                                            | **Full-day E2E + CSV diff** — log a full day through the real UI, download the real export, open it with the system `unzip`, assert the bytes. `apps/web/e2e/export-full-day.spec.ts`. **Deliberately NOT a committed golden file:** a golden is a fixture _we_ wrote, which is exactly the insufficiency V1-13's risk table names, and it would pin a date the test cannot control. The expected bytes are derived from the day the app itself declares (`input[name="day"]`) and the values typed into the form. Proven by mutation: breaking `csvMovement` and `collapse` each fail it, while every pre-existing test — including `export-csv.spec.ts` — stays green.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | E2E green in CI                                                                                                                                                                                                                                     | Full-flow E2E                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ~~V1-15~~ ✅                                                                                             | Day navigation — view previous days (prev/next paging + tappable date; history **read-only** to dodge the V1-6c ±1 write bound). Turns the Today route's day into a URL param and **reuses `listEntriesForDay` + the current view** (factor the Today `<main>` body into a shared day-view). RSC-per-day, **no speculative prefetch** ("don't hammer the API"). Then a "this-week" 7-dot strip; then a month calendar (one bounded `DISTINCT activity_date` query). Forward/programmed days deferred until the ramp schedule is seeded + V1-10. ([brainstorm](./plans/day-navigation-and-dashboard-brainstorm.md)) **NEW EVIDENCE 2026-09-24:** a dated route has a second consumer — the TEST SUITE (the scaffold a11y check self-skipped 4 days in 7; #141 works around it with a timezone shift). GAP-3 also made `listEntriesForDay` two seeks, so re-verify the "no new queries" claim. See the [brainstorm](./plans/day-navigation-and-dashboard-brainstorm.md) → "New evidence". **PLANNED 2026-09-24** — [v1-15-day-navigation.md](./plans/v1-15-day-navigation.md), two panels before implementation. Two findings reshaped it: (1) blanket read-only history was **stricter than the server** — `declared-day.ts` already accepts yesterday (`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | diff                                                                                                                                                                                                                                                | <= 1`) and `editStrengthSetAction`has no day bound at all, so it would have regressed V1-9 on every past day for no safety gain; the writable window now mirrors the server. (2) The **week strip moves into v1** — two chevrons cost 9 taps to reach last Tuesday at 4-7 queries each; the strip is pure date arithmetic (zero new queries) and makes it 2. Also cut: the promised`PROGRAMMED_TZ` deletion, which contradicts read-only history and would turn the scaffold a11y test red. | Page back to Tuesday, see that day's log; reload stable | Day as route param; read-mostly nav |
| V1-16                                                                                                    | Progress dashboard — range view (week/month/3mo/year) with restrained Recharts. A series is just **`foldAggregation` per time-bucket** (pure kernel reuse, coarser `GROUP BY`). v1 tiles: bodyweight trend (line, every adult), calisthenics volume + movement picker (bars), stretch max-progression (line — the home V1-8a was waiting for). One range fetch per tab; clamp date span; per-profile `revalidateTag`. Ramp-adherence + strength/est-1RM tiles land as their upstream data does. ([brainstorm](./plans/day-navigation-and-dashboard-brainstorm.md)) Timing its reads: [plan](./plans/v1-16-timing-run.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Pick "month" → see bodyweight trend + a movement's load over time                                                                                                                                                                                   | Aggregation-over-buckets; motivating viz                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| V1-17                                                                                                    | _(Ray, post-V1-8)_ Logged-entries list in **performed order (oldest-first)** ([plan](./plans/v1-17-performed-order.md)) — flipped `listEntriesForDay` to `asc(created_at), asc(id)` so the day reads top-down in the order the kids did things (wake → bodyweight → rice bucket). Pure read change, no migration; oldest-first default (a toggle is a fast-follow). `COALESCE(event_at, …)` was cut by the panel as gold-plating.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Log reads top-down in performed order                                                                                                                                                                                                               | Read ordering by activity time                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| V1-18                                                                                                    | _(Ray, post-V1-8)_ **Per-kid routine builder** ([brief](./plans/v1-18-routine-builder-brief.md) · [eng plan](./plans/v1-18-eng-plan.md)) — REFRAMED from "reorder the 4 sections" into a **per-kid ordered checklist of the activities that kid actually does** (weigh-in pinned first, then their sequence — rice bucket, brush teeth, strength if programmed, finishers…). Per-kid _selection_ AND _order_ — the front half of **V1-10 (programming)**; day-conditional strength defers to V1-10. Hybrid picked via a 4-phase design→eng investigation. **PR 1a** (`db/v1-18-routine-config`, #63) = the migration + shared `routineConfigSchema` + seed, ships dark; **PR 1b** (#64) = render-from-config; **PR 2** (`feat/v1-18-routine-config-ui`, #65) = the coach editor (checklist + ▲▼ + Save), which **folds in PR 3** (unchecking a check-in key IS the per-kid allowlist); copy-from-kid deferred to a later slice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Kid A's Today shows their routine in their order; Kid B's differs; weigh-in first                                                                                                                                                                   | Per-kid routine / programming (V1-10 overlap)                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| V1-19                                                                                                    | _(Ray)_ **"Start today's program" — one tap builds the log form.** The V1-10 card shows the day's movements; the athlete then hand-types every movement name and adds a set row per set (see the card+form screenshot). This adds a button that POPULATES the strength form from the program: one movement card per prescription, `sets`-count of blank set rows, superset grouping pre-applied where prescribed — **movement names and set STRUCTURE only. Loads and reps stay BLANK.** That boundary is the whole design: the V1-10 panel rejected pre-filling loads because a PRESCRIBED value would log as a PERFORMED one with no human typing it, and ~90% of Ray's authored loads are text (`BW`, `band`, `~75-85`) a numeric field cannot hold. Neither objection touches names or set counts — which is also exactly the cheaper alternative the V1-11 panel proposed when it recommended deferring copy-to-sibling. Reuses the existing `getProgramDay` read; no new query, no migration. Needs a decision on re-tap after a partial log (replace / append / disabled). **PLAN: [v1-19-start-todays-program.md](./plans/v1-19-start-todays-program.md) (2026-09-21) — panels revised this row twice. (1) **Superset pre-grouping is CUT**: `prescriptions` has no superset column, so a prescribed pairing is not expressible; supersets are a PERFORMED concept only. (2) **Structure only — reps prefill is CUT too**, reversing the 2026-09-16 revision below: the V1-10 panel's reason (2) was the CONFIRM-GATE (a blank `required` field IS the human confirmation), which applies to reps identically, and its reason (3) rejected parsing `target_reps` outright. Re-tap replaces with Undo; scaffolded cards render COLLAPSED (7 movements = ~6,600px of blank inputs otherwise). **Superseded 2026-09-16 revision follows:** **Revised 2026-09-16** by [logging-speed-brainstorm.md](./plans/logging-speed-brainstorm.md): reps and loads do NOT share a risk profile — a wrong load is an injury, a wrong rep is a data bug — and `prescription.reps` is free text (`programming.ts:100`), so of Ray's 7-movement Strength B day only **2 of 7** rep prescriptions are clean integers (4 of 7 after GAP-3). Revision: **loads stay blank with a tap-to-fill chip** (S1-legal — the origin is the parent's readable rule, not a model), **clean-integer reps prefill**, and **discovered reps (`AMRAP`, `to failure`, `8-10`) stay blank and get MARKED** as the set that matters. The no-authored-loads boundary is enforced more precisely, not relaxed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Tap "Start today's program" → the form is pre-built with the day's movements and blank set rows; typing only the numbers logs the session                                                                                                           | Program → form scaffolding (no authored values)                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| V1-20                                                                                                    | _(Ray)_ **Coach editor: discoverable + cross-athlete.** `/p/[profileId]/routine` (V1-18 PR 2) is **URL-only today** — nothing links to it. Add a visible entry point per athlete, and — the actual ask — a way to edit **both athletes together**, since the programming order is usually changed for both at once. Two shapes to weigh: a shared editor writing N profiles in one submit, vs. per-kid editors plus "apply to \<sibling\>" (the copy-from-kid affordance V1-18 PR 2 deferred). Note the URL-only entry is currently the ONLY thing limiting who can edit a routine — it is not a security control, but making it discoverable removes that friction, so it should land with or after Clerk, or knowingly accept the gap ([tech-debt](./tech-debt.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A link reaches the editor for each athlete; one edit can apply the same order to both                                                                                                                                                               | Coach authoring surface                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| V1-21                                                                                                    | _(Ray)_ **Interaction-design review of the entry UI, then comps to choose from.** NOT an implementation PR — a design deliverable. Phase 1: a detailed human interaction-design critique of the logging flow as it stands (the card→form gap, set-row entry on a phone mid-set, superset grouping, one-handed reach, glanceability between sets, error recovery). Phase 2: rounds of wireframes/comps at **mobile / tablet / desktop** for Ray to review and pick the patterns to build. ~~Explicitly upstream of V1-19~~ — **amended 2026-09-21 (V1-19 plan, D10): V1-19 now lands FIRST.** V1-19 is app-only, no migration, revert-able in one commit; V1-21 is a design deliverable needing rounds of comps and Ray's review, a far larger commitment at ~4h/wk — and no athlete has used the app yet, with the dogfood test blocked on exactly the interaction V1-19 fixes. V1-19's collapsed-card work is also EVIDENCE for V1-21 (does disclosure solve the length problem?) rather than waste. V1-21 still asks whether the form-with-set-rows model is the right shape at all. Output: a committed design doc + comps; implementation PRs follow from Ray's choices.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Ray reviews comps at 3 widths and picks the interaction model to implement                                                                                                                                                                          | Design investigation (decide before building)                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| V1-22                                                                                                    | **Program editor — author programming without a deploy** (**spec: [v1-22-authoring-program-editing](./specs/v1-22-authoring-program-editing.md)** · chunk plans: [1 ✅ the snapshot column](./plans/v1-22-1-prescribed-snapshot.md) · [2 ✅ the renderer + writer](./plans/v1-22-2-renderer-and-writer.md) · [3 the backfill](./plans/v1-22-3-backfill.md) · [scope-A plan](./plans/v1-22-program-editor.md) · model: [ADR 0005](./decisions/0005-programming-model.md)) — _(Ray, 2026-09-23.)_ `PROGRAM_SEED` → `seed.ts` is the **only** writer of `prescriptions`/`prescription_targets`; there is no write path in `apps/web` at all, so **changing one load means editing TypeScript and deploying**. V1-18's editor covers the daily ROUTINE, not the program. Adds `/programs` + `/programs/[block]`: edit a block's movements, sets, target reps, and per-athlete loads, and assign it to one athlete or several. ~~Supersedes V1-20's authoring half~~ — **corrected by the panel: V1-20 is about the ROUTINE editor, which V1-22 does not touch.** V1-22 claims only the program surface and links itself from Today; V1-20 remains cross-athlete _routine_ editing. **Panelled 2026-09-23** (3 lenses incl. DB-safety + the required UX panel) — route corrected to `/p/[profileId]/program` (every BOLA guarantee derives from a profile public id), block _creation_ hard-disabled in A (it would silently hijack every athlete's Today card via `id DESC LIMIT 1`), and A split A1–A4 at ~1,200–1,600 lines. Two scopes: **A** = CRUD on the shipped tables, no migration; **B** = A plus assignment + a third schedule shape + GAP-3 measurement shapes — needed before the [youth daily A/B program](./samples/youth-daily-program/README.md) can be authored at all. Needs BOTH panels (new screen + first config-mutating endpoints). **Scope widened 2026-09-24:** GAP-3's child table makes a movement's **load-slot set** (`vest`/`ankle`/`wrist`) something a coach must declare — slots are **movement-declared, never added per-set by the athlete**, which is what keeps the child table invisible on a 360px log row. That authoring surface lands here ([GAP-3 §7.2c](./plans/gap3-typed-measurements.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A coach changes a kid's programmed load without a deploy                                                                                                                                                                                            | Authoring surface / config CRUD                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| CAT-1                                                                                                    | **The routine picker stops offering a metric that duplicates a movement.** _(Left the Authoring spec 2026-10-05 — independent of the write path.)_ `pushups` / `pullups` / `vsit_crunch` (`activity-metric-map.ts`) twin the `push-ups` / `pull-up` / `v-sit_crunches` movements, so the same work is loggable two ways and adherence double-counts. ⚠️ **Three traps the panel found.** (1) Narrow `routineCatalogItems()` only — `ROUTINE_CATALOG` is also the **membership set** and the **write-side** validator, and `resolveRoutine` drops a non-member **silently**, so the editor's unconditional write then persists the loss (acceptance: a stored off-catalog key round-trips). (2) The **default** order is `buildDefaultRoutine(ROUTINE_CATALOG)`, so every NULL-config profile still renders the duplicate and a coach who removes it **can never re-add it** — a one-way door; the default needs the criterion too. (3) `routine-editor.tsx` degrades an off-catalog key's label to the raw key, so the row and its `aria-label` read "Move checkin:calisthenics:pushups up" — split the offer list from the **label map**. The exclusion set is a named const beside `CALISTHENICS_METRIC_KEYS`, not an inline filter: `vsit_skill_step` has **no** movement twin, so "exclude calisthenics" over-excludes. `SEED_ATHLETE_TWO_ROUTINE` also authors one of these keys. **One spec of TEST-1** (the routine editor's add/remove/reorder/persist) is the untested surface this touches.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | A movement is loggable one way, and adherence stops double-counting                                                                                                                                                                                 | Catalog / routine config                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| CAT-2                                                                                                    | **The wrestling drills become movements** (seed). _(Left the Authoring spec 2026-10-05 — gated on the movement-list review, not on code.)_ ✅ **Not gated on scheduling — [ADR 0007](./decisions/0007-scheduling-model.md) checked and says so**: a drill seeded as a movement is prescribable into a `day_role` today and into an authored workout row later, and the seed is `ON CONFLICT DO NOTHING` on `movements.slug` either way. `docs/roadmap.md` had claimed this row was waiting on that ADR; it was not. The catalog collision from the other side: drills logged as free text today cannot be programmed or charted. Gated on the human approve/deny pass over the proposed movement library, then a `movements` seed with `ON CONFLICT DO NOTHING`. Needs its own acceptance criteria — it had none in the spec, which is why it left.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A drill is a first-class movement, programmable and chartable                                                                                                                                                                                       | Movement catalog / seed                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| <a id="cat-3"></a>CAT-3                                                                                  | **The movement library: equipment, primary and secondary muscles, and a reviewed catalog, so the picker can filter and search well.** _(maintainer, 2026-10-24; **moved into Beta 0 on 2026-11-17**, "schema now, data next".)_ **Spec: [cat-3-movement-library](./specs/cat-3-movement-library.md)**, which is the source of truth for this row. Plans: [A1, the tables](./plans/cat-3-a1-catalog-tables.md), [B3, browse by kind](./plans/cat-3-b3-browse-by-kind.md), [P11-ii, the option read](./plans/cat-3-p11-ii-option-taxonomy.md), [A2-i, the catalog seed](./plans/cat-3-a2-i-catalog-seed.md). `movements` has `pattern`, `unit_default`, `is_bodyweight` and `tracking_type` (`packages/db/src/schema.ts` → `movements`) and nothing a person filters by; the picker groups 35 seeded rows in shared code keyed by slug. **Shape:** reference tables seeded from `packages/shared` const arrays (AGENTS.md → enums), never `pgEnum`: equipment and muscles, a movement's required equipment set, its primary muscle and secondaries; a `modality` (strength, conditioning, mobility, skill) and an optional supervision label on the row. Aliases stay in the shared const. **Tracking type** is FAM-1's seven (`TRACKING_TYPES`), set once per item; this row adds none (an earlier wording listed pairs that predate FAM-1). **"No equipment" is computed** from an empty required set and never stored. **Search:** today's matching unchanged, plus typo-forgiving near matches when nothing else matches, in shared TypeScript; a filter narrows, never reorders. **Data:** an extensive library authored and reviewed in-house: every entry is written here and reviewed by the maintainer in batches (this takes in `CAT-2`'s wrestling drills); nothing is imported. **Then a fresh start** of the live app before FAM-1's trial week, on the maintainer's go. **Gated on** nothing: PICK-1's PRs 1 to 3 and FAM-1 step 9 are the picker it filters. **Owes** per-PR plans with the DB-safety lens, a prototype and a UX panel for the filters.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| <a id="cat-4"></a>CAT-4                                                                                  | **Catalog admin: see and correct every library movement in the app, and review its quality.** _(maintainer, 2026-11-17; not scoped; wanted before the pilot.)_ An admin (the maintainer to start) opens any movement of the shared library and **sees every field [`CAT-3`](#cat-3) holds for it** (name and other names, kind of training, lift pattern, tracking type, default unit, the bodyweight flag, equipment, primary and secondary muscles, supervision label, instructions, the media pointer) **and can change all of them but the tracking type.** The maintainer's examples: an uneven carry works more than grip, so add the obliques; fix a wrong category; add more tags; check each movement over and mark it reviewed. 🔴 **Decided _(maintainer, 2026-11-17)_: its scope is the shared catalog only.** It never shows or changes any household's programs, logs, athletes or own movements. The only thing it may show across households is a **count** of how much a library movement is used, before a rename or a retirement, never which households. Its plan decides how small a count may be shown, since a movement only one household uses would point at that household. **Not decided, and each is a design question for its plan:** (1) **a curator role for the shared catalog**, with its own authorization check, an allowlist and an audit log, separate from a household's roles (`household_members.role`), checked against [`ID-1`](#id-1)'s six keep-open items; (2) **how it meets `CAT-3`'s reviewed file and its approvals that only grow** ([spec](./specs/cat-3-movement-library.md) rule 3, D3): a tool that opens a pull request against `catalog/data/`, or a database-backed catalog with the same trail. Today the file is the source of truth, and other names, the label and instructions live only there (rule 11); (3) **a tracking type is set once** (FAM-1 plan D25): another way to log is a new movement (`CAT-5`), never an edit; (4) **adding, removing or renaming an equipment or muscle word**: after `CAT-3`'s tables ship those words are stored data, so each is a migration; a removal or a rename keeps every program and log that names a movement using the word; and the muscle list is held stable for a planned body map (`ID-1`, keep-open item 5), so a new muscle is a decision of its own. Depends on `CAT-3`. The privacy and security lenses apply to its plan. _No pillar in [roadmap.md](./roadmap.md)'s table: the movement library is shared reference data, as `CAT-3` is; the roadmap lists it under its release._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | The maintainer corrects a movement's muscles, equipment or text without hand-editing code; every change is reviewed and recorded; no household's data is shown or changed, and the only figure across households is a count, never which households | Movement catalog                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| <a id="cat-5"></a>CAT-5                                                                                  | **Variations: make a new library movement from an existing one.** _(maintainer, 2026-11-17; not scoped; wanted before the pilot.)_ **From a library movement, never from a household's own**, start a new one with its fields copied: its own name and key, its own tracking type if it is logged differently, and the same review as any entry (`CAT-3` D3). The maintainer's examples: a banded push-up beside the weighted one, banded and weighted pull-ups, plank knee-to-elbow, spiderman push-up. **Optional, to decide in its plan:** a "variation of" link, so the picker can show a movement's variations together. Not [`CLONE-1`](#clone-1), which copies a program. Until this exists, common variations are written by hand in `CAT-3`'s batches. Depends on `CAT-3`; whoever may use it is `CAT-4`'s curator role, under `CAT-4`'s scope. _No pillar in roadmap.md's table, as `CAT-4`._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | A missing variation is added from the library movement it varies in a few minutes, and reviewed like any other entry                                                                                                                                | Movement catalog                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| <a id="cat-6"></a>CAT-6                                                                                  | **Withdraw one library movement.** _(maintainer, 2026-12-01; after the invite.)_ A guarded, dry-run-first correction, the contract owner's, that takes one shared catalog movement out of use when it turns out unsafe or wrong. Today nothing can: CI's append-only catalog guards refuse removing a shipped slug, the seed only inserts, and nothing may set `movements.deleted_at` (`schema.ts`). Its plan decides what the resolver, the picker, the day page and the export do with a withdrawn movement, and how it meets the append-only guards. Until it exists, [runbooks.md](./runbooks.md#a-library-movement-is-withdrawn-beta1-g1-o5) tells households not to use the movement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| V1-23                                                                                                    | **Today, focused** ([plan](./plans/v1-23-today-focused.md)) — _(Ray, 2026-09-26, from using the app.)_ **Three PRs.** The panels found the requested changes made the session LONGER (~53 → ~55 taps) and surfaced the real sink: `PROGRAM_SEED` is `open()` on **11 of 13** prescriptions (`sets: null`) and `clampSetCount(null)` returns **1**, so every open movement scaffolds ONE set row — **~10 "Add set" taps a session, ~20% of the total** — while the `0/1` counter lies about progress. **PR 1: a null prescription scaffolds 3 rows** (structure, not a prescribed value — `ScaffoldRow` still carries no load). **PR 2: the day on the date line** (`Today · Fri, Sep 26 · Day B`) + the routine-editor link, relabelled and placed below the logged entries — V1-20's discoverability half; the editor ALREADY removes individual check-in rows, only the link was missing. The day-role select **stays in the form**: it is zero-tap (`resolveDayRole` is total), and position — after the movements, before submit — is what makes the GAP-1 P0-1 provenance assertion real, so a header copy would be the hidden input that note forbids with decorative rendering. **PR 3: the program card collapses** via `<details>` (the anti-`<details>` note is `required`-specific and the card has no controls). **D4 (check-in accordion) CUT** — Radix unmounts on close and the check-in number inputs are uncontrolled, so tidying a group after typing silently drops the value and still reports success. **Follow-ups:** `targetReps` on the movement card (never `load`); remembered set count; the editor's missing confirm + restore-default, and that a kid can remove `strength` and make the session unloggable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Fewer taps to log a real session; the day is answerable at a glance                                                                                                                                                                                 | Scaffold defaults + page orientation                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| BUG-1                                                                                                    | **A form submit is silently lost** ([dossier](./bugs/e2e-lost-form-submit.md)) — the click yields no server request, no row, no error. Surfaces as the check-ins e2e flake (first seen 2026-07-24, 12+ CI runs; has falsely reddened 3 unrelated Dependabot PRs). Server timings are 1–26ms, so NOT performance. Five hypotheses killed. Next step is one measurement: attach `page.on('request'/'requestfailed')` and capture a failing iteration to determine whether a POST is made at all. **Suspected real user-facing defect** — a lost tap with no feedback.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | A failing run is explained by a captured request trace; then a fix                                                                                                                                                                                  | Client/server submit race                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| BUG-2                                                                                                    | ~~**CLOSED** — (a) by GAP-1 P1-1b, (b) by P1-1c.~~ **Latent defects that GAP-1 P1-1 made reachable** — neither bites today, both do the moment a non-`done` status is writable. (a) **V1-9 edit leaves a stale status:** `isEditableSet` is `weightLabel === null && reps !== null && weight !== null`, so a numeric `sub_failure` set passes as editable — correcting its reps 3→5 leaves `entry_sets.status='sub_failure'` intact and the set still exports as `sub-failure`. Needs the client guard **and** a mirrored `eq(status,'done')` in `updateStrengthSetById`'s WHERE (that function's docblock requires the two guards stay identical). (b) **A skipped card is silently dropped on submit:** `isUntouchedMovement` returns `m.movementName.trim() === '' && m.sets.every(…)`, and `[].every(…)` is **vacuously true** — so a movement marked Skipped (which carries zero sets) with a blank name is discarded by `dropUntouchedMovements` with no "Enter a movement." message, contradicting its own "ANY field typed is a partial entry" contract. Fix each in the PR that activates it; recorded here so neither is lost if P1-1 slips.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Editing a sub-failure set clears its status (or is refused); a Skipped card with a blank name shows a validation error instead of vanishing                                                                                                         | Status/edit interaction; vacuous-truth guard                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| GAP-1                                                                                                    | **Close the CSV recording gaps** ([analysis](./csv-recording-gaps.md) · [P0-2 plan](./plans/gap1-p02-text-loads.md) · [P0-1 plan](./plans/gap1-p01-persist-day-role.md) · [P1-1a skipped](./plans/gap1-p1-1a-skipped-write.md) · [P1-1b sub-failure](./plans/gap1-p1-1b-subfailure-write.md)) — the app cannot record several shapes the CSVs express. P0: `session_type` can only ever be `strength` (`day_role` is never persisted); text loads (`BW`/`band`/`30in`) and timed sets are unwritable, so a bodyweight movement exports `0` instead of `BW`. P1: `SKIPPED` and per-set `sub-failure` are **closed** (P1-1a/b/c — writable, reachable from the form, and badged in the log); `prescribed` needs a logged-entry→prescription link; bodyweight `context` never written. P2: input sanitisation (a movement name containing a comma corrupts the row). Sequenced in the analysis. Note P0-2's text-load path is **partially reversed by GAP-3** ([ADR 0004](./decisions/0004-typed-measurements.md)) — the V1-10 prefill it unblocked is now specified as a **placeholder, not a value** (ONB-1 R8), and P0-2's `PRESCRIPTION_SHAPE` guard is kept and load-bearing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The app can log every shape the contract expresses                                                                                                                                                                                                  | Write-path fidelity                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| GAP-3                                                                                                    | **Typed measurements — kill the free-text load** ([ADR 0004](./decisions/0004-typed-measurements.md)) — _(Ray, 2026-08-26)_ No field in the log path holds letters. `parseLoad` already blocks the dangerous shapes (`~75`, `35-45/hand`, ranges) but has a permissive fallthrough, so `75 x 4` and `seventy five pounds` are storable — and a single `load` string has to encode three different physical quantities (`30in` a height, `20s` a duration, `123 (50ft)` a weight **and** a distance). Replaced by typed columns, sited by the **varies-per-set test**: weight/reps/duration/band on the **set**; distance/height/per-side on the **prescription** with a nullable set-level override (prescription-only would break ad-hoc logging; folding into movement identity would fragment history exactly as ONB-1 R12a forbids). `band` is its own boolean (not exclusive with bodyweight); which band goes in `entries.notes` via **V1-9a**. **Absorbs UNIT-1:** units come from the reference table, the movement declares the dimension, the household sets the magnitude, and the **resolved unit is stored ON THE ROW** — a household-preference-only design silently reinterprets all history when the preference changes (45 lb → 45 kg). A `units.dimension` column makes `lb`-in-a-height-field unrepresentable rather than discouraged; `UNIT_CODES` has **no length dimension at all** today. Partially reverses GAP-1 P0-2 on purpose. **UNBLOCKED** — the legacy CSV samples landed (#121) and the **shape census** is written: [gap3-typed-measurements.md](./plans/gap3-typed-measurements.md) (#126) inventories all 12 `load` shapes and all 12 `prescribed` shapes with per-shape counts at two grains. Headline for the design: **nothing appears thirty times** — the head is bare `BW` + the per-set slash list (20 of 44 rows), **seven of twelve `load` shapes rest on a single authored cell**, box-jump **height migrates between the two columns** across the two months, and the em dash is a `notes`-only concern. V1-13 should export from the new model rather than have its formatter written twice. **PLANNED + BUILT 2026-09-23** — [gap3-pr3-entry-set-quantities.md](./plans/gap3-pr3-entry-set-quantities.md),                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| hardened by a five-lens adversarial panel (correctness · DB-safety · simplicity · architecture · reuse)  |
| whose two BLOCKING findings both landed: `primary` could not be pinned to `mass` (`broad_jump` and       |
| `hollow-body_hold` are already seeded and measure a length and a duration), and the migration aborted    |
| because drizzle emits a composite FK before the `uniqueIndex` it targets — **one fix for both**, a       |
| `(code, dimension)` primary key. **The six-PR arc is now two**: prod's `entry_sets` is empty (verified), |
| so the backfill and contract PRs were deleted and migration `0011` creates the typed tables and drops    |
| `weight_num`/`weight_label`/`seconds` together. Remaining: the form/UX rewrite, which needs the full UX  |
| panel and V1-22's movement-declared slot sets.                                                           | No free-text load is representable; a weighted box jump needs no special case                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Typed measurement model + unit safety                                                                                                                                                                                                               |

_Exit: kids log a real full day online; CSV keeps the Claude `/retro` workflow alive._

## DUALS — tournament day sheets (parent-facing, data-driven)

A surface aimed at a **wrestling parent on a gym floor**, not at logging. Reusable by design: a
tournament is a JSON dropped into `apps/web/lib/duals/events/`, not new code.

| ID      | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Acceptance                                                                                        | Theme                                       |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| DUALS-1 | **Day sheet + weight-by-weight matchups** ([plan](./plans/duals-1-public-day-sheet.md)) — _(Ray, 2026-09-25.)_ `/duals/[event]` and `/duals/[event]/[team]`: a team's pool, its round-by-round opponent order and mat, each round expanding to the weight-by-weight roster pairing. Ships the **2026 Tyrant Columbus Day Duals** (9 home-club + Wrestling Chix squads, 55 teams, 836 wrestlers). Static JSON, no DB, no DAL, **no migration** — tournament data is public and household-less, so it must not enter the household-scoped schema (D1). Stays **behind the existing access gate** (D4 option 2): a share for the club's own families, not a publication — the data-rights question for a public launch is deferred and recorded. Teams join on **source UUID, never display name** (the bracket truncates "All I See Is Gold Academy Stripes ES6" to a name shared with another team). | A parent opens a link, sees their squad's round order and mats, and taps a round for the matchups | Parent-facing surface / reusable event data |
| DUALS-2 | _(Next.)_ Live results during the event; a public route (reopens D4); a second event JSON to prove the drop-in contract against a differently-shaped tournament.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                                                   |                                             |

<a id="crud-1-prog-1"></a>

## CRUD-1 and PROG-1 — rows the spec added (2026-10-23)

The [CRUD-1 spec](./specs/crud-1-fix-it-yourself.md) split the work into two milestones, [CRUD-1](./milestones/crud-1-fix-it-yourself.md) (fix it
yourself) and [PROG-1](./milestones/prog-1-programs-and-scheduling.md) (programs and scheduling), and found five pieces of work with no row. Each is planned
and panelled; the milestones order them.

<a id="wp-1"></a>

- **WP-1 — every Server Action module is in the boundary matrix, and new actions go in per-feature
  modules.** ([plan](./plans/wp-1-shard-actions.md), [CRUD-1](./milestones/crud-1-fix-it-yourself.md) step 0.) No behaviour change; it is what lets the
  action-adding steps stop colliding on one file.

<a id="mov-1"></a>

- **MOV-1 — a household renames (and later merges) its own mis-typed movement.** ([plan](./plans/mov-1-rename-movement.md),
  updated by [Beta 1 G1b chunk 8](./plans/beta1-g1b-chunk-8-catalog.md) § PRs 8.5 and 8.6;
  [CRUD-1](./milestones/crud-1-fix-it-yourself.md) step 7.) _2026-12-24:_ built: the writer and the reads
  (8.5), and the screen, `/settings/movements` (8.6). The merge is not scheduled. Relabels past rows by rename and by merge _(maintainer, 2026-10-23, spec M42)_.

<a id="assign-1"></a>

- **ASSIGN-1 (with ASSIGN-READ) — put an athlete on a program on chosen weekdays; move, change days,
  take off.** ⚠️ _2026-12-09:_ no Undo of a move or of Change days; the way back is Move back or
  another change ([BETA1-G1](#beta1-g1)'s spec, § Delta 2). ([plan](./plans/assign-1-assignments.md), [PROG-1](./milestones/prog-1-programs-and-scheduling.md) steps 4–5.) ASSIGN-READ makes
  Today and the export read the athlete's assignments instead of the newest block, which changes CSV
  bytes and needs Insight's sign-off. ⚠️ _2026-11-13:_ re-scoped — an ordered list of workouts per day
  from the program's week template, beside rotation ([re-scope](./specs/crud-1-fix-it-yourself.md#prog-1-re-scope-2026-11-13) R2–R5); the CSV sign-off is moot
  under ADR 0009. ⚠️ _2026-11-14:_ a thin cut moves to **Beta 0** in [FAM-1](./milestones/fam-1-family-program.md) (Today reads an athlete's
  open assignment; "Start using this program", no Undo). The rest stays Beta 1.

<a id="tgt-1"></a>

- **TGT-1 — typed per-athlete targets: the movement's own quantity, one weight, and a note.**
  ([plan](./plans/tgt-1-typed-targets.md), [PROG-1](./milestones/prog-1-programs-and-scheduling.md) step 10.) Ranges allowed (spec M41); lengths stored in
  inches (M40). ⚠️ _2026-11-14:_ only `prescriptions.note` (the instructions, R8) moves to **Beta 0**,
  in [FAM-1](./milestones/fam-1-family-program.md) step 4; the typed targets stay Beta 1.
  _2026-11-17:_ **a rep range on a program row is this row's.** FAM-1's row takes one whole number
  for reps, so a range is entered as its low number with the range in the instructions (found while
  writing `CAT-3`'s spec). _2026-11-28 (maintainer):_ the household's first real programs in the
  builder hit this on almost every item: rep ranges (3 × 5–6) and hold ranges (20–30 s) went in as one
  number with the range in the instructions, and a starter program ([ONB-2](#onb-2)) needs the same.
  A range on the movement's own quantity (seconds, distance) belongs here as well as a rep range.

<a id="act-1"></a>

- **ACT-1 — household activities picked from a generic starter set.** No plan yet; starts with an
  edge-case brainstorm. The activities editor stays hidden until it ships (spec M30, M33). In neither
  milestone. ⚠️ _2026-11-13:_ converges with `ITEM-1` — a household activity becomes an item with a
  tracking type ([re-scope](./specs/crud-1-fix-it-yourself.md#prog-1-re-scope-2026-11-13) R6).
  **Owed to its brainstorm** _(maintainer, 2026-12-07; [plan](./plans/td-routine-editor-authz.md) §
  Owed)_: (a) a save never silently replaces a concurrent one, and a replay of the same save is
  success; which refusal it uses is the surface's own (ADR 0010 §5). (b) What retires
  `updateProfileRoutine` and the stored `routine_config`, including whether activities have a default.

<a id="item-1"></a>

- **ITEM-1 — every item has a tracking type, chosen when it is created.** _(maintainer, 2026-11-13;
  [re-scope](./specs/crud-1-fix-it-yourself.md#prog-1-re-scope-2026-11-13) R6–R8.)_ A closed menu: **Check** · **Duration** · **Count** · **Reps** ·
  **Weight × reps** · **Time per set** · **Distance**. Every item can be checked off whatever its type,
  and ✓ on an untouched item accepts what was prescribed. The type is locked once the item has
  history. Movements and household activities (`ACT-1`) become one picker of items (`PICK-1`). "Write
  it" numbers are Count items. Per item, the author writes instructions and chooses whether the athlete
  gets a note field (default off). Builds on the existing quantity slots and `activity_types.input_shape`.
  **Pillar:** Logging & Measurement. **Needs a spec section or plan** before code; PROG-1, Beta 1.
  ⚠️ _2026-11-14:_ **moves to Beta 0 in part**, as [FAM-1](./milestones/fam-1-family-program.md) step 3 (the type and the menu) and its
  d2 spec section. The activity convergence (`ACT-1`) stays Beta 1.
  **After Beta 0, an eighth type: reps and distance** _(maintainer, 2026-11-19: "I think ultimately we
  want reps + distance, but we can punt this for after beta 0 and just go distance for now")_. A
  broad jump is prescribed as a number of jumps ("× 5") with a distance. Until then such a movement
  is a **Distance** item.
  ⚠️ **A type is set once**, so the plan for this type must say how an item, and a library entry,
  that was made as Distance moves to it, and what happens to what was logged against it. No row of
  its own yet; it is not Beta 0 work.

<a id="superset-1"></a>

- **SUPERSET-1 — supersets defined in the program, as defaults the log inherits.** _(maintainer,
  2026-11-13; [re-scope](./specs/crud-1-fix-it-yourself.md#prog-1-re-scope-2026-11-13) R9.)_ Today a superset exists only on logged entries (ADR 0003), so it
  is rebuilt every session. The program groups prescriptions; the log form starts from that grouping.
  **Later add-on:** change a superset during a workout and choose whether it is saved back to the
  program. **Pillar:** Authoring & Scheduling. PROG-1, Beta 1.
  ⚠️ _2026-11-14 (maintainer):_ the program-defined grouping moves **into [FAM-1](./milestones/fam-1-family-program.md)** (steps 4b, 8b, 11b, 13b), so Beta 0. The later add-on stays Beta 1.

<a id="pick-1"></a>

## PICK-1 — the movement picker

> 📐 **Planned and panelled (2026-10-23):** [plan](./plans/pick-1-movement-picker.md), [CRUD-1](./milestones/crud-1-fix-it-yourself.md) steps 6a–6b.

- **PICK-1 — the only way to name a movement is to type it, and a near-miss mints a catalog row
  nothing can remove.** _(the maintainer, 2026-10-06.)_ V1-19's `fillFromProgram` builds the strength
  form from the day's prescriptions in one tap, and that is the whole of the help: for anything the
  program did **not** prescribe — a substitution ("the rack was busy, so Bulgarians"), an extra
  movement, a thing a kid did that nobody planned — **Add movement**
  (`apps/web/app/p/[profileId]/strength-form.tsx:579`) gives a blank card whose **Movement** field is
  a plain `<input type="text">` with `autoComplete="off"` and no catalog behind it (`:812`–`:823`).
  Whatever is typed goes to `findOrCreateMovementId` (core: `packages/db/src/writers/movement-catalog.ts` →
  `findOrCreateMovement`), an
  `INSERT … ON CONFLICT DO NOTHING` keyed on `movementSlug(name)` — so "Bulgarian Split Squats"
  against a catalog holding "Bulgarian Split Squat" is a **second row**, that movement's history is
  split across both, and with no delete action in the app the fix is a `db:correct` correction. **This
  is Logging & Measurement's next item**, and it is deliberately **not a P0**: the hazard is latent,
  not live — what is missing is a capability.

  ⚠️ _2026-11-19:_ `strength-form.tsx` was deleted by FAM-1 12f PR 1 (#725), and **Add movement**
  and its text box went with it. What is left of this row (PR 4) needs re-scoping against the day
  page ([day-page](./features/day-page.md)) and the workout editor's item picker
  ([program-builder](./features/program-builder.md)).

  ⚠️ **One correction to the framing that opened this row**, recorded because the rest of it depends
  on the distinction: the ad-hoc case is **not** unreachable. It is reachable only by typing, on a
  phone, between sets, over a silent and unrecoverable catalog hazard. There is no **picker**; there
  has always been a text box.

  **Acceptance, stated so a test can fail it.** On a day whose program does not prescribe it, an
  athlete selects a movement and submits a set for it, and (1) the stored row resolves to the
  **existing** catalog movement rather than a near-duplicate minted by `findOrCreateMovementId`
  (core: `packages/db/src/writers/movement-catalog.ts` → `findOrCreateMovement`, unrecoverable through the UI — there is no delete action), and
  (2) **no magnitude arrives prefilled**, the same boundary V1-19's structural test already pins for
  the scaffold.

  **The evidence, measured against the production database 2026-10-06.** 49 live entries — **23
  metric, 19 movement-arm, 7 neither-arm**. The 19 movement-arm entries name **8 distinct movements,
  and all 8 are movements the program prescribes**: **zero ad-hoc entries**, which is zero instances of
  the case AI-1 exists for — _"everything NOT in the program"_, its own Goal
  ([plan](./plans/ai-1-nl-logging.md)). Catalog reach: **35 movements in the live `movements` table, 25
  prescribed, 8 ever logged** (the AI-1 plan's "36" counts `slug:` lines in
  `packages/shared/src/catalog-movements.ts`, a different source). And `entries.notes`,
  `entries.context`, `entries.scheme` are **0, 0 and 0 non-empty out of 49** — entirely unused, and
  they are exactly the fields that would carry the context a sentence expresses and a picker cannot
  ("did Bulgarians instead, the rack was busy").

  ⚠️ **The honest limit, because it is the first thing a reader should test.** Movement-arm logging
  spans **two days**, 2026-09-28 → 2026-09-29, 19 entries. The data cannot distinguish _"ad-hoc never
  happens"_ from _"the only path to it is the text box, so it goes unlogged"_ — and zero ad-hoc entries
  against a catalog that is 35 rows wide while 25 are prescribed is consistent with both. That limit
  argues **for** this row, not for the parser: the picker is what makes the ad-hoc case cheap enough to
  observe at all, and only after it ships can anyone say whether typing a sentence still beats tapping.

  **Why it comes before the parser, on the parser's own terms.** AI-1's safety rule — correctly —
  forbids the model from emitting any magnitude: `extractedSessionSchema` has no numeric field but
  `reps`. So once the safety design has done its work, the model's entire output is _which movements_
  plus _how many sets of how many reps_ — a selection from a closed catalog, plus two small integers.
  The AI-1 plan already accepts the consequence (_"a 30-second plank extracts as one set of one rep and
  the human types the 30"_), which means a sentence saves taps on movement **identity**, not on the
  data entry that actually hurts. A picker plus a set-count control and a reps shorthand produces the
  same prefilled form with no API key, no vendor, no spend bound, no Sentry scrubbing, no
  prompt-injection surface through the movement catalog, and no eval harness as a prerequisite.

  **A plan comes later, in its own PR.** This row is the _what_ and the _why it is next_; it does not
  design the control. Read first:
  [strength-logging](./features/strength-logging.md) · [write-path](./features/write-path.md).

<a id="pick-2"></a>

- **PICK-2 — a type-ahead that suggests real words before a new movement is created.** _(Maintainer,
  2026-10-08.)_ PICK-1 makes choosing an **existing** movement the easy path. This row covers the
  path that remains: a name that is not in the catalog. Before `findOrCreateMovementId` creates a row,
  the field suggests (1) the closest catalog movements, so "Bulgarian Split Squats" offers "Bulgarian
  Split Squat", and (2) correct spellings for misspelled words, so "Bulgarain" offers "Bulgarian".
  Suggestions never block: movement names are full of jargon a dictionary does not know ("Zercher",
  "Copenhagen plank"), so the athlete can always keep what they typed.
  - **English only.** Translating the word list waits on the [i18n](#i18n--externalize-strings-post-mvp-near-the-bottom)
    work, and the maintainer judged it probably not needed.
  - **Performance is a design constraint**, not polish: a full English word list shipped to the
    browser would cost LCP on a phone. Whether matching runs server-side or against a trimmed list
    is a question for this row's plan.
  - **Also the program builder's "+ New item" name field** _(maintainer, 2026-11-16, said while
    answering a wording question on FAM-1 step 9: "eventually we should also have a typeahead where
    it filters and shows that as an option (fuzzy search, forgiving of typos)")._ As a parent types
    a new item's name, the field shows the existing items that match, typos included, so a
    duplicate is seen before Create. FAM-1 step 9 guards that field for an exact name or an alias
    only (`existingItem`, [program-contract](./features/program-contract.md) invariant 15), which is
    the floor this builds on; the fuzzy matching itself is `CAT-3`'s (the backlog table above). Not
    in FAM-1's scope.
  - **Not covered:** movements that are already misspelled. Those are still fixed with a `db:correct`
    correction; this row only stops new ones.
  - **Gated on PICK-1**, whose picker this extends. **Owes** a plan, the engineering panel, and a UX
    panel (suggestions on a phone, mid-set, must not cost a tap when the name is right).

## AI-1 — NL logging ([plan](./plans/ai-1-nl-logging.md))

⏸ **PARKED 2026-10-06 — off P0, pending `PICK-1` usage data.** _(the maintainer.)_ 49 live entries
carry **zero** ad-hoc movements, so the case this row exists for has not been observed once;
[PICK-1](#pick-1) is next instead, and it is the only thing that can produce the evidence, because
while the only path to an ad-hoc movement is a free-text box, "ad-hoc never happens" and "nobody will
type it" are the same measurement. **The plan and its panel findings stay on file** — eleven
blocking findings across three lenses (correctness, scope, security), recorded in the plan's
§ "Parked 2026-10-06" ([plan](./plans/ai-1-nl-logging.md)) — because the re-grounding work remains
valid and the findings are the reason parking beat fixing.

NL logging via Anthropic structured outputs → human-confirm chip → write, with a 15-case golden eval

- CI accuracy assertion; two separate gates (accuracy is scalar, the never-emits-a-load invariant is
  binary — plan **S4**). The confirm-chip flow **never auto-writes a load.**
- **No longer "pull forward."** It needed "the entry schema + a write path (both present after v1)" —
  both are present, neither is settled. **[ADR 0004](./decisions/0004-typed-measurements.md) replaces
  the measurement columns AI-1 extracts into**, so AI-1 sequences **behind GAP-3**: legacy CSV samples
  → GAP-3 plan + panels → GAP-3 → V1-13 → AI-1. Rationale + the two rejected alternatives: plan **S5**.

## SCALE — Beta 0 scale-readiness (2026-11-16)

_Roadmap alignment (2026-11-16): scale-readiness hygiene for Beta 0; gates nothing in FAM-1; the
time-zone and identity questions belong to `ID-1`; the native API layer is unscheduled and these
items keep it a second transport, not a rewrite._

Four small items from a research pass on decisions that get expensive to undo if the app grows
(native apps, more of the US, later the UK). None adds a feature or changes a screen. Each is cheap
now and dearer once FAM-1's lanes have written their actions and reads, or once more data exists.
**Only these four are Beta 0.** Their order, and where each waits on a FAM-1 queue, is in
[roadmap.md → In flight](./roadmap.md#in-flight).

- <a id="scale-1"></a>**SCALE-1 — one rule for every new action (docs).** A short rule in AGENTS.md →
  "Server conventions", in two parts. **(a) Every new mutation follows the FAM-1 contract pattern:** an
  object input parsed by a zod schema in `packages/shared`; a typed result (`{ ok: true, … } |
{ ok: false, reason }`) that never throws for a refusal; the response shape a zod schema in
  `packages/shared`, not a TS type in `lib/dal`; `FormData` converted to that object at the edge.
  Reference: `packages/shared/src/program/actions.ts` and `day-shapes.ts`. **(b) The DAL and the
  writers take the day and the time zone as inputs:** the route or the action resolves the zone once
  (`getActiveTimeZone`) and passes it down; nothing below reads the `tz` cookie. That is true of the
  code today (the two readers are `app/p/[profileId]/actions.ts` and `page.tsx`); the rule keeps it
  true. **Why:** a native app cannot call a Server Action and has no cookie, so a later `/api/v1`
  handler should be a second transport over the same functions. **Out of scope:** retrofitting the
  old actions (FAM-1 step 12f removes them); a time-zone column (no consumer yet; when one lands it
  belongs on the athlete with a household default, `ID-1` keep-open item 4). _(Beta 0.)_
- <a id="scale-2"></a>**SCALE-2 — pin the function region beside the database, and record every
  vendor's region.** **(a)** A manual step: the maintainer reads the Neon project's region (and
  Upstash's) in each console. **(b)** Pin Vercel functions to the matching region (for example Neon `us-east-1`
  ↔ Vercel `iad1`) in a new `vercel.json` `regions` entry, not a `preferredRegion` constant. **(c)**
  Add **region** and **processor agreement / transfer mechanism** columns to the processor table in
  `docs/privacy/data-inventory.md` and fill them for Neon, Vercel, Clerk, Sentry and Upstash, from
  the consoles, not from the setup docs' advice. **Why:** nothing in the tree pins a region today,
  and a Neon project's region cannot be changed after creation. Owes the privacy lens ("a change to
  who receives data, or where, updates the inventory in the same PR"). Confirm the region in the
  Vercel dashboard at the phone run-through (✅ `iad1` only, the maintainer's read, 2026-11-16).
  _(Beta 0; a manual-step row like `DX-5(a)`.)_
- <a id="scale-3"></a>**SCALE-3 — a statement timeout on the runtime pool.**
  `packages/db/src/client.ts` creates the pool with a connect timeout only. Bound a statement at
  about 10–15 s so a runaway query cannot hold a pooled connection. ⚠️ **Prove the mechanism against
  the pooled connection string on the seed-only preview before choosing**, because the runtime goes
  through PgBouncer in transaction mode: (1) a role-level `ALTER ROLE … SET statement_timeout`,
  shipped as a migration; (2) node-postgres's client-side `query_timeout`; (3) `SET LOCAL` inside an
  existing transaction. ⚠️ **If it is (1), check what else runs as that role:** a role-level timeout
  also bounds the migration runner, `db:seed` and any backfill, which need their own session-level
  override on the unpooled connection. A second attempt owes a `docs/lessons.md` entry. A migration
  owes the `db-migration` skill and the db-safety lens. _(Beta 0.)_ **Plan:**
  [scale-3-statement-timeout.md](./plans/scale-3-statement-timeout.md) (the role-level default; probe
  results in the plan; the seed gets no override, reasoned there).
- <a id="scale-4"></a>**SCALE-4 — the rules that are written down but not wired (one docs PR).** Eight
  places where a doc states something the code does not do (nine until the export's rate limit, 2026-11-19). For each, fix the claim (mark it "planned,
  not wired yet" with its owner row) or fix the code; almost always the claim. The eight: `Intl`
  formatting (`docs/principles.md` §8); Sentry `enableLogs` (AGENTS.md, Server conventions); cursor
  pagination for any list that can grow (`docs/principles.md`: the export loads every month); the
  `Idempotency-Key` header (AGENTS.md, Backend rules 6: idempotency is the body's `clientId` plus a
  UNIQUE, which is fine, so the claim changes); last-write-wins on a client `updated_at` (AGENTS.md,
  Schema "Time": deferred to v1.5); "request and response change ⇒ shared zod schema" (`SCALE-1`
  sets it going forward); the household time-zone override in `apps/web/lib/active-timezone.ts`'s
  comment; and `ramp_targets.week_start`'s "ISO-week Monday (UTC)" comment in `schema.ts`, which is
  **left for FAM-1's lane A** (its file while its chain runs). More drift found on the way joins the
  list. **Why:** AGENTS.md says never to cite an unwired gate; this is that rule applied to prose.
  _(Beta 0.)_

**Explicitly not Beta 0, and not planned here:** adding `household_id` to `entries`, `entry_sets` or
`sessions` (it would break `ID-1` keep-open item 4; a partition key would be `profile_id`); a
time-zone column, `/api/v1`, an i18n library, a load test, read replicas (each has a later trigger);
a consent record, a retention policy and a purge window (they gate the first outside family, Beta 1).
Nothing in Beta 0 should assume there will never be a consent table.

## v1.5 — offline (the local-first / distributed-systems phase, isolated)

> **Auth moved out of v1.5** (2026-09-30): Clerk login is pulled forward to [AUTH-1](#auth-1) in
> [Beta 0](./milestones/beta-1.md). The Clerk step below is kept for history.

PWA manifest+SW → Dexie append-outbox → TanStack Query offline reads → per-event-UUID `POST /api/sync`
(LWW comparing client timestamp) → sync-status badge → **Clerk household login** (`pin_hash` column
seeded, no PIN UI) → offline E2E (log a day offline, sync, assert no dupes across two devices). Each a PR.
⚠️ **Owed by `/api/sync`** (rules: [ADR 0010](./decisions/0010-api-transports.md) §5–§6): `writeCheckinEntries` throws on a repeated or non-hyphenated `client_id`
(a precondition, [plan](./plans/v1-9b-checkin-distinct-ids.md)), so the handler collapses identical
replays and refuses different items sharing an id per item before calling it, with a test for each.

## v2 — Ray's PPL + progression engine (still all-TS)

Superset model (Ray's real PPL pairings — DB Bench + OHP, Dips + Lateral Raises — **reusing** the
arbitrary-pairing model from V1-8, not a new one); session-grain feel/next-day-soreness; **pure-TS
engine** in `packages/engine` with golden vectors; ladders/rungs + in-UI suggestions; engine
unit-tested. (No FastAPI here.)

## v3 — AI depth + API/MCP (+ optional Python)

In-app retro/summary; LLM progression **adapter** (explain-why first); expand evals; **MCP/REST API
so Claude fetches from the app** (exposes logs _and_ block/program state); optional Python/FastAPI +
pgvector where they earn it. Each AI capability is its own PR; pgvector stays gated.

## OSS-1 — open-source readiness (gate before the repo is made public)

> ### ⛔ BLOCKER, 2026-09-30 — the audit below is STALE and one finding is disqualifying
>
> **The audit was performed 2026-08-11, ~45 merges ago.** It predates DUALS-1, the legacy CSV
> samples, the YDP seed, and the kids' first real logged sessions. Do not treat it as current.
>
> **What it missed, because it did not exist yet:** `apps/web/lib/duals/events/` carried a roster of
> **986 named minors who are not Ray's** — first **and** last name, weight and actual weight, across
> Elementary 4th, Elementary 6th, Girls K-12, Middle School and High School — captured from a
> bracketing site with no consent chain. Categorically different from this audit's findings, which
> concern Ray's own family.
>
> **The files are removed** (2026-09-30), and every route is gated again — the `/duals` public-path
> exemption went with them.
>
> ⚠️ **DELETION FROM `HEAD` IS NOT ENOUGH.** The roster remains in **7 commits** of history, and
> publishing the repo publishes its history. Going public therefore requires **rewriting history**
> (`git filter-repo` / BFG) to purge the blob, then a force-push and a re-clone by anyone who has a
> copy. That is the gate, not the deletion.
>
> **Before flipping visibility, also:**
>
> 1. **Re-run the full audit** — it has not seen ~45 merges of new commits.
> 2. **Sweep `gitleaks` over the ENTIRE history**, not just PR diffs. It gates changes; it has never
>    swept the past.
> 3. **Confirm `.env.local` was never committed** — it is gitignored now; that is not the same claim.
> 4. **Decide about the kids' own data deliberately.** First names, a real bodyweight time series, a
>    birthdate column, and now real logged sessions. Ray's call, but it is a minor's health data and
>    publishing is irreversible.

The repo is going public as a portfolio artifact. This section records a **full audit of committed
personal data performed 2026-08-11** and the (small) work that audit actually justifies.

### Audit findings — what is and isn't in the repo

> 🔴 **Superseded 2026-10-07 by [privacy/data-inventory.md](./privacy/data-inventory.md) §9, which is
> now the live inventory of committed personal data.** `PRIV-1` re-walked the tree and the picture is
> broader than this audit, which was already flagged stale in its own blocker box above — **and its
> Assessment is now factually wrong.** Two things changed:
>
> - **~50 files, not 29**, in five classes this audit does not separate: names bound to per-child
>   prescribed loads in shipped source, a whole per-minor program table in `docs/programs/`, real log
>   rows quoted verbatim as documentation examples, dated incidents about a named minor in an
>   **applied migration** and a **shipped component**, and names as **exported API symbols** (so a
>   rename is an API change across a workspace boundary, not a string edit).
> - **"No log data" is no longer true.** A correction merged 2026-10-01 — **after** this audit —
>   committed three live `entries.public_id` values with exact weigh-in timestamps for one named
>   minor (`packages/db/scripts/corrections/registry.ts`). No bodyweight _value_, deliberately. But
>   weigh-in dates and clock times for a named child are log data.
>
> **PRIV-1 raised this to P0 and moved the rename from a follow-up to a Beta 0 blocker.** The tables
> below are kept as the historical record of what was believed on 2026-08-11; **do not cite them as
> current.**

Audited across all 221 commits, not just the working tree.

**Present:**

| #   | What                                                                                                                                                                                       | Where                                                                                                                                    | Severity                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | Two kids' **given names** — no surnames. ✅ **Removed from the working tree 2026-10-08** (see the names question below); the role names `Athlete One` / `Athlete Two` stand in their place | 123 refs across 29 files: `packages/db/src/seed.ts`, `packages/shared/src/{seed-ids,programming}.ts`, tests, e2e, and ~14 `docs/plans/*` | Low                                  |
| 2   | The kids' **prescribed S&C program** — sets/reps/loads, transcribed verbatim (`BW`, `BW +5-10`, `65`, `60`, `30`, `25`, `20/DB`, `15/DB`; reps like `4, last AMRAP` vs `5, last AMRAP`)    | `packages/shared/src/programming.ts`, `docs/plans/v1-10-*`                                                                               | Low                                  |
| 3   | One **bodyweight fixture value** — `72.5` lb                                                                                                                                               | `apps/web/lib/entries/entry-label.test.ts` (×2, a label assertion)                                                                       | Negligible                           |
| 4   | Ray's own full name                                                                                                                                                                        | `docs/plans/v1-10-two-week-program-source.md` frontmatter (`author:`)                                                                    | None — desirable on a portfolio repo |
| 5   | Ray's own PPL movement templates                                                                                                                                                           | `packages/shared` catalog seed                                                                                                           | None                                 |

**Confirmed absent** (each checked, not assumed):

- ❌ **No birthdates.** `profiles.birthdate` exists as a column but is explicitly _reserved_ — never seeded, never written, no UI.
- ❌ **No real logged training history.** Actual entries live in the Neon database, not the repo. The repo ships schema + catalog seed + fixtures only.
- ❌ **No screenshots.** `.screenshots/` is gitignored — `git ls-files` returns **0** tracked files.
- ❌ **No data dumps.** Zero committed `.csv` / `.sql` / dump files; no deleted-then-recoverable data files anywhere in history.
- ❌ **No contact data.** No emails, phone numbers, addresses, or photos.
- ❌ **No secrets.** The only file ever committed under `.local-secrets/` is its `README.md`, which deliberately documents _which_ files are gitignored without containing any of them. `.env*` was never committed. `gitleaks` runs on every PR (`.github/workflows/ci.yml`).

### Assessment

> ⚠️ **This Assessment is wrong as of 2026-10-07 and is kept only as the record of what was believed.**
> Read [privacy/data-inventory.md](./privacy/data-inventory.md) §9 instead. The specific sentence that
> failed is the one about log data, and it failed because a correction landed _after_ this was
> written — which is the argument for the inventory being a live document with a staleness command
> rather than a dated audit.

**The exposure is two first names plus a youth strength program.** ~~There is no measurement history, no
date of birth, no health record, and no log data.~~ There is **no date of birth** (still true) — but
there _is_ committed log data: weigh-in dates and clock times for a named minor, in
`packages/db/scripts/corrections/registry.ts`, plus per-child prescribed loads bound to names in
shipped source and in `docs/programs/`. Earlier planning notes described this as "minors'
health data"; this audit dismissed that as **inferred from the schema's capability rather than from
what is actually committed**, and on the narrow question of bodyweight _values_ that dismissal still
holds. On the broader question it does not.

The one real (and modest) consideration: the repo will be linked from a resume and LinkedIn under
the maintainer's real name, so publishing creates a permanent, searchable association of the form _"<the maintainer>'s
kids are named <these two>, and this is their training program."_ That is a mild disclosure, but
unlike mentioning it at a meet it does not decay. Whether that matters is a judgment call, not a
security finding.

### Tasks

| #   | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Required?                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| 1   | ✅ **DONE 2026-10-08** — the names question was decided (option **(c)**, below) and the sweep landed: the two given names are out of the working tree, replaced by the role names `SEED_PROFILE_NAME` / `SEED_PROFILE_2_NAME` (`Athlete One` / `Athlete Two`). `db:verify`, the golden vectors and e2e stayed green, and the A≠B routine contrast survives as `SEED_ATHLETE_TWO_ROUTINE`. Two sites were **scrubbed, not renamed** — see [data-inventory](./privacy/data-inventory.md) §9. | **Done**                  |
| 2   | Change the `72.5` bodyweight fixture to an obviously-synthetic value.                                                                                                                                                                                                                                                                                                                                                                                                                      | Nice-to-have              |
| 3   | **Public-facing `README` rewrite** — the current one is written for Ray. Lead with the architecture, the migration discipline, and the AI-1 eval harness: the parts that carry portfolio signal.                                                                                                                                                                                                                                                                                           | **Yes**                   |
| 4   | **Add a `LICENSE`.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Yes**                   |
| 5   | Confirm no Neon / Vercel / Clerk project identifiers, deploy URLs, or org slugs leak via docs or CI config.                                                                                                                                                                                                                                                                                                                                                                                | **Yes**                   |
| 6   | Ensure the AI-1 15-case golden eval fixture uses synthetic data from the start.                                                                                                                                                                                                                                                                                                                                                                                                            | **Yes** (when AI-1 lands) |

### The names question — RESOLVED 2026-10-08, option (c)

> ⚠️ **"It's binary" was wrong**, and the framing below is kept only as the record of what was believed.
> It assumed the only value of a rename is removing the name from history. The third option the framing
> missed — and the one taken — is to rename in the working tree **for the forward exposure alone**: every
> future commit, screenshot, preview and PR diff is then clean **by construction**, which is what matters
> once another family is invited in (`TEN-1`). It buys nothing against `git log -S`, and the PR said so.

A working-tree-only rename does not reach history: `git log -S` on either removed name still finds it
across 221 commits, and the commit author is in every commit regardless. The original framing:

- **(a) Leave the names.** Justified by the audit — the exposure is genuinely small.
- **(b) Rename _and_ rewrite history** with `git-filter-repo`, then verify against a fresh clone.
- **(c) Rename the working tree only** — ✅ **TAKEN.** Closes the forward exposure, leaves history
  untouched, and does not pretend otherwise. History rewriting stays available and un-chosen.

⚠️ **`git-filter-repo` rewrites every commit SHA.** With branch protection on `main` this means a
force-push and a re-clone. The ~40-PR incremental narrative survives a filter-repo (unlike a squash,
which would destroy it — squashing is _not_ recommended for this repo, since that history is itself
portfolio evidence).

**Recommendation: (a).** The marginal privacy gain does not justify rewriting 221 commits, and the
risk of botching the rewrite is real. Revisit only if the names turn out to matter to Ray.

### ✅ Audit revision — 2026-09-18 — RESOLVED before merge (supersedes findings #2 and #3, and the Assessment)

> **Outcome first: the exposure below never reached `main`.** Option (c) was taken — the samples were
> **synthesised on the PR branch before merge**, so findings #2 and #3 revert to their original
> severities and no history rewrite is needed. The analysis is kept because it is the reasoning that
> produced the fix, and because it records _why_ the audit's own logic had to be re-derived.

The audit above was performed **2026-08-11** and was accurate then. **Landing the legacy CSV samples
([`docs/samples/legacy-csv/`](./samples/legacy-csv/README.md), PR #121) falsifies four of its
load-bearing claims.** The original is kept verbatim above as the dated record; this revision is what
holds.

**What the samples changed:**

| Original claim                                                                             | Now                                                                                         |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| ❌ "No real logged training history… the repo ships schema + catalog seed + fixtures only" | **False.** 44 rows of real logged sessions, two named athletes, June–July 2026              |
| ❌ "No data dumps. Zero committed `.csv` / `.sql` / dump files"                            | **False.** 8 committed CSVs                                                                 |
| #3 "One bodyweight fixture value — `72.5` lb" · **Negligible**                             | **14 real dated weigh-ins** (7 per athlete) with `context` — a _time series_, not a fixture |
| Assessment: "no measurement history… no log data"                                          | **False on both.**                                                                          |

**Re-rated findings:**

| #         | What                                                                                                                                                                                                                                                                          | Severity                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 3 _(rev)_ | **A named minor's bodyweight time series** — 14 dated weigh-ins, plus **both athletes' ages**, stated in `bodyweight/README.md`. ✅ Both scrubbed before merge (values and ages replaced/removed); the ages were restated in THIS row until `OSS-1`'s sweep took them out too | **Medium** _(was Negligible)_ |
| 2 _(rev)_ | The prescribed program, **plus 44 rows of what was actually performed** — loads, failures, `SKIPPED`, coaching notes naming each kid                                                                                                                                          | **Low–Medium** _(was Low)_    |

**The assessment's central argument no longer holds.** It dismissed the "minors' health data" framing
explicitly:

> _"that was **inferred from the schema's capability rather than from what is actually committed**, and
> the audit does not support it."_

That reasoning was sound on 2026-08-11 and is now simply out of date — the data is committed. Whether
a child's bodyweight series is "health data" in a regulatory sense is a separate question; what matters
here is that **the stated grounds for dismissing the concern are gone.**

**What is now jointly disclosed**, which is the thing to weigh: Ray's real full name (desirable, #4) +
two first names + **both ages** + a dated bodyweight series + complete training logs. That is a
materially different object from "two first names," and it is the combination — not any single
field — that makes it so.

### The revised decision — and it is time-sensitive

The original "names question" framed this as binary: leave it, or rewrite 221 commits. **The samples
open a third option that did not exist before, and it is the cheapest of the three.**

- **(c) Synthesise the samples. _(Recommended.)_** Their job is to be **evidence for GAP-3's column
  design** — and that value lives entirely in the **shape vocabulary** (`BW`, `BW+8 (vest)`, `30in`,
  `20s`, `123 (50ft)`, `65/65/65`, `sub-failure`, `SKIPPED`), not in which child weighed what on which
  date. Replace names, dates and values; **keep every distinct shape and its frequency** — frequency
  matters, since ADR 0004's whole worry was "a `distance_unit` for one sled row while missing something
  that appears thirty times." The shape taxonomy is already extracted (this README and PR #121), so the
  synthesis is mechanical and loses nothing.
- **(a) Leave everything.** Still defensible for findings #1/#2 in isolation; much weaker now that ages
  and a weight series are in the set.
- **(b) Rename + `git-filter-repo`.** Unchanged, and now strictly larger — it would have to cover the
  CSVs too.

✅ **Done — (c) was taken, 2026-09-18, before merge.** Athlete names, dates and bodyweight values are
replaced; **all 44 strength rows and 14 weigh-ins are kept**, and a **68-shape taxonomy** across `load`,
`reps`, `sets`, `prescribed` and `session_type` was extracted before the scrub and diffed after —
**byte-identical**, so the GAP-3 evidence is intact. Frequency was preserved as well as presence, which
is what ADR 0004 actually asked for. See
[samples/legacy-csv/README.md](./samples/legacy-csv/README.md).

**Net effect on this audit:** findings #2 and #3 return to **Low** and **Negligible** — not because the
original assessment was re-argued, but because the data it was re-rating is no longer in the repo. The
2026-08-11 assessment's conclusion stands; the samples never became a counter-example to it.

**The names question (#1) is untouched** and its recommendation **(a)** still holds on its own merits.

**Note (a) and (c) are independent.** (c) removes the new exposure without touching the names question;
the original recommendation of (a) for findings #1/#2 can stand on its own merits.

### Sequencing

Land **AI-1 first**, then OSS-1, then flip visibility. AI-1 is the reason the repo is worth
publishing; publishing before it lands ships the artifact without its headline.

**Amended (AI-1 plan S5):** AI-1 still precedes OSS-1, but it is no longer the _next_ thing — it sits
behind GAP-3, which sits behind the four legacy CSV samples. The samples are therefore the gate on
going public, not just on V1-13.

**Amended again (2026-10-06):** moot, both ways. OSS-1 landed and the repo is public, and **AI-1 is
parked** off P0 pending [PICK-1](#pick-1) usage data. Kept for provenance.

## OSS-2 — a public landing screen at `/`

- **OSS-2 — a public landing screen at `/`.** _(Ray, 2026-10-01, after OSS-1 made the repo public.)_
  An unauthenticated visitor — the link on Ray's resume — gets a page that says what mat-plan is and a
  link to the source, instead of a bare password prompt. **The profile picker moves to `/p`.** The gate
  is unchanged and still guards every other route.
  [Plan](./plans/oss-2-public-landing.md) (eight-lens panel; two blocking defects found before any code
  — see its review-response log).

  **Three PRs, in this order:**

  1. ✅ **§A — the public route** (#216): `/` public, picker → `/p`, copy + one link into the README's
     own "what's interesting here", `app/loading.tsx` → `app/p/loading.tsx`, the gate matcher's
     unanchored lookahead fixed, a `pages-need-a-session` test, `/` and `/gate` axe-scanned un-gated for the
     first time, and every `'/'`-means-the-app-home literal routed through `APP_HOME_PATH`.
     **Built from mockups, with Ray's copy cuts:** the landing is the mark + name, one lead sentence,
     the origin line and the two stacked CTAs. Ray removed the README hook and the gate-explanation
     line after reviewing the UX-panel mockups; `/gate` loses "Private preview."; the CTA reads "See
     how it's built on GitHub". Deviations from the plan are listed in the PR.
  2. ✅ **OSS-1 follow-up — the seed fixtures no longer carry the household's given names** (2026-10-08).
     Decided by the maintainer 2026-10-01; re-scoped and raised to a Beta 0 blocker by PRIV-1
     (2026-10-07). PRIV-1 said three files; the real surface was **57 files / 309 occurrences**, across
     the five classes §9 inventoried **plus a sixth §9 missed** — real **bodyweight values** quoted as
     contract examples, which is the one class [SECURITY.md](../.github/SECURITY.md) singles out as
     privileged. All now **0** except one, listed below. The fixture identities are role names behind
     `SEED_PROFILE_NAME` / `SEED_PROFILE_2_NAME` in `packages/shared/src/seed-ids.ts`, so the next
     rename is two lines rather than another fifty-file sweep, and `db:verify` pins the literal once so
     a real name cannot come back unnoticed.
     - **The exported symbol took a clean break, not an alias:** the second profile's seeded-routine
       export is now `SEED_ATHLETE_TWO_ROUTINE`. All three consumers are in-workspace and `@mat-plan/db` is
       `private: true`, so there is no downstream to deprecate for — and an alias would have left the
       name in the API surface, which is the thing being removed.
     - **Two sites were scrubbed, not renamed** (a rename only de-labels real training data): the
       per-athlete load/rep columns in `docs/programs/kids-sc-foundation-archived.md` are **deleted**,
       and the CSV contract's example rows now quote the already-scrubbed
       [`docs/samples/legacy-csv/`](./samples/legacy-csv/README.md) corpus verbatim. Reasoning in
       [data-inventory](./privacy/data-inventory.md) §9.
     - ⚠️ **One deliberate residual:** `packages/db/migrations/0012_bodyweight_one_per_day.sql` carries a
       given name in a **comment**. It is an **applied** migration, and the forward-only guard allows only
       **added** files under `packages/db/migrations/` — editing it is the one thing the DB rules forbid
       outright, for a comment. Left, and recorded in §9.
     - ⚠️ **A rename is not a removal:** `git log -S` finds every prior value and the commit author is in
       every commit. What it achieves is the **forward** exposure — every future commit, preview and PR
       screenshot is clean by construction. History rewriting was not in scope and was not done.
     - ⚠️ **Live databases keep the names they were seeded with.** The seed is `onConflictDoNothing` on
       `public_id`, so a rename reaches **fresh databases only**. Production holding the household's own
       names is correct; it is their data. The **OPS-1 preview project** was migrated and seeded
       (runbook step 3, 2026-10-08) from the OPS-1 branch **before** this rename merged, so it still
       carries the old fixture names. It is disposable and takes the rename by being **reset** (delete
       the project's data, then re-run step 3 from `main`), not corrected.
  3. **§B — the hero image.** Deliberately last: 🔴 **`next/image` on a `public/` asset is broken in
     this app today** — measured, 400 for every caller, gated or not, because the optimizer's internal
     fetch re-enters the proxy with no cookie. §B un-gates `public/landing/`, scopes
     `images.localPatterns`, sets `metadataBase`, and narrows `ci.yml`'s inert-file allowlist so an
     image that is now **served content** can no longer auto-skip the smoke.

  ⚠️ **Does NOT include sign-in.** The "Sign in with Google" half of the original ask is
  [AUTH-1](#auth-1), which is several PRs behind the household-addressing ADR
  ([beta-1](./milestones/beta-1.md) orders it `ADR → TEN-1 → AUTH-1`). The landing fixes the resume link
  on its own; an env flag that merely turns the gate **off** is rejected — with no auth behind it, its
  only reachable state publishes two children's logged health data.

## OBS-1 — observability, after beta launch

- **OBS-1 — observability, and a study of what modern observability actually looks like.**
  _(maintainer, 2026-10-05)_ **A milestone, sequenced AFTER beta launch** — but the design decisions it
  depends on have to be made before, which is the point of filing it now.

  **The study comes first, and it is not tooling shopping.** Four questions it has to answer with
  evidence rather than vendor copy: what is worth measuring on a three-household app; what changes at
  thirty; which of it is _system health_ (vendor's job) versus _product metric_ (ours, from Postgres);
  and what the privacy posture is for an app holding minors' training data, where sending behavioural
  events to a third party is a decision and not a default.

  🔴 **The blocker is already known and it is one thing: the CSP.** `proxy.ts` ships a nonce-based
  policy with `connect-src 'self'`, and `next.config.ts:24` records the consequence —
  _"the front-end SDK isn't shipped (the CSP's `connect-src 'self'` would block its ingest POST
  outright)"_. So **client-side JavaScript errors are invisible in production today**, and
  [ADR 0001](./decisions/0001-observability-and-web-vitals.md) defers Speed Insights to the prod
  cutover for an entangled reason. One decision — a same-origin tunnel route versus widening
  `connect-src` — unblocks client errors, Core Web Vitals RUM, and any analytics. Make it once.

  **What is already wired:** Sentry server-side, with `withServerActionInstrumentation` mandatory on
  every Server Action (AGENTS.md), source maps deliberately disabled so frames are minified
  ([tech-debt](./tech-debt.md)).

  **No event bus.** Kafka and friends solve fan-out to independent consumers with replay, at a
  throughput a database cannot absorb. This app writes a few rows per athlete per day; Postgres is the
  event log, and `entries` already is the event stream. Revisit only if an independent consumer needs
  replay — not before.

- **OBS-2 — synthetic monitoring: live flows, verified against the deployed system.** _(the maintainer,
  2026-10-05.)_ The Playwright smoke proves the code works at merge. It cannot see a bad env var, an
  expired key, a failed migration or a provider outage — only a test running against the deployed
  system can. Two personas at minimum: **first run** (no athletes → add one → default workout → first
  log) and **returning household** (history, streaks, export).

  ⚠️ **The design consequence lands long before this milestone.** A synthetic household lives in
  production and its rows must be excluded from every aggregate — adherence, streaks, export,
  dashboards — or the monitor quietly pollutes the numbers it exists to protect. Retrofitting that is a
  `WHERE` clause added to every query, which is the kind of thing that gets missed in exactly one
  place. **TEN-1 carries the flag as a column** — `households.synthetic`, shipped dark in its chunk
  1a (migration 0014) — so OBS-2 does not pay for a migration.

  ⚠️ **Two corrections from TEN-1's panel, 2026-10-07, that OBS-2 must not re-derive.** (a) The flag
  is **not** a field on TEN-1's `HouseholdScope`, and "honoured at one seam" does not work as written:
  `getHouseholdScope()` resolves _the household of this request_, so a per-request single-tenant scope
  cannot exclude a household from a **cross-household** aggregate — which is what adherence, streaks,
  export and dashboards are. OBS-2 reads the column where it needs it. (b) **A synthetic household
  must not exist in production before AUTH-1**, and OBS-2 is therefore strictly post-AUTH-1. ⚠️ **The
  reason recorded here is gone as of `AUTH-1` 1c-4:** it was that `getHouseholdScope()` resolved THE
  single live household and threw on ≥2, so creating one took the app down and the mistake announced
  itself. The resolver counts a principal's memberships now, so a second household is ordinary and
  creating one is **silent**. The constraint stands on its own terms — a fixture household in
  production is a real row a real principal can end up a member of — but nothing enforces it except
  `seed.ts` refusing to insert when a live household exists, which closes only the automated creator.
  So OBS-2 owes this a check of its own rather than inheriting one. The seed must also never name the column — on a fresh or restored database it inserts
  the real household's row, so a seeded value would label a real family's data a test fixture.

  The first-run persona writes real rows on every run, so it either targets a non-production
  environment or is self-cleaning by construction. Decide that in the OBS-2 plan, not in the runner.

- **TEST-1 — every major workflow has a smoke test.** _(maintainer, 2026-10-05)_ Audited 2026-10-05: nine
  spec files cover the gate, bodyweight (log, amend, receipt), day navigation, the scaffold submit,
  export, prefetch and a11y. **Four shipped write surfaces have no functional spec at all:**

  | Surface                                | Today                              | Why it matters                                                                              |
  | -------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
  | **Routine editor** (`/p/<id>/routine`) | a11y scan only                     | A whole write path — add, remove, reorder, persist — with no end-to-end proof.              |
  | **Life activities** (`life-form.tsx`)  | nothing, anywhere                  | One-tap logging, entirely untested.                                                         |
  | **Supersets**                          | a11y scan only                     | Its own module and schema shape; grouping is the most intricate thing in the form.          |
  | **Check-ins**                          | reached only via `export-full-day` | And `docs/lessons.md` carries an **unresolved** dossier on a silently-lost check-in submit. |

  An a11y scan proves a page renders and is reachable by keyboard. It proves nothing about whether a
  save works. Each gap is one spec on the existing `e2e:local` harness; no new infrastructure.
  **Do this before the authoring milestone**, because Milestone 1 rewrites the routine editor and the
  form, and a rewrite without a regression net is how a shipped behaviour disappears unnoticed.

- **TEST-2 — fixture personas with varying datasets, derived from production SHAPES, never its data.**
  _(maintainer, 2026-10-05)_ **No to a production
  proxy, and the repo already ruled on it:** [beta-1](./milestones/beta-1.md) OPS-1 rejects a Neon
  branch of prod precisely because it _"clones every family's bodyweight into every preview"_. A proxy
  also makes tests non-deterministic — the data moves under them, so a failure is not reproducible.

  **What is actually wanted is the variety, not the data.** Census production for its _shapes_ — mixed
  `kg`/`lb` households, duplicate weigh-ins on a day, partial sessions, long gaps, a year of history,
  an empty household — and encode each as a named, deterministic fixture. GAP-3's shape census
  ([the census](./plans/gap3-typed-measurements.md)) is the precedent: it inventoried twelve real
  `load` shapes and designed against them without copying anyone's numbers.

  The idiom exists: `screenshot-ephemeral.ts`'s named `--state` seeders, and the `--use-live-db`
  opt-in guard that makes touching real data a deliberate act rather than a default. Personas extend
  that, one level up.

- **UI-2 — restyle the UI with a motion component framework (Aceternity UI / Magic UI / similar).**
  ✅ **DECIDED 2026-10-07: take the token path, not the framework path.** _(maintainer.)_ The reskin
  happens in the OKLCH tokens (**UI-3**) and the theme switch is its own row (**UI-4**). No
  `framer-motion`, no copy-paste component library, on the logging path. The **landing page**
  (`app/(landing)/`, OSS-2) is the one surface where the question stays open — if it is revisited there
  it needs its own prototype and panel, and nothing from it leaks into `app/p/`. The rest of this row
  is kept as the reasoning behind that decision, because the costs it records are the reason.
  _(maintainer, 2026-10-07.)_ Requested as a backlog item, not a decision. Both are Tailwind +
  **Framer Motion** component collections distributed copy-paste in the shadcn-registry style, so
  adopting one is not a dependency swap — the components become **our** code, and `framer-motion`
  becomes a runtime we did not have (today `apps/web` carries only `tw-animate-css`, which is CSS, not
  JS).
  **First, split the question, because "restyle" has two very different answers here.**
  [design.md](./design.md) is explicitly token-driven and already answers one of them: _"Components
  never hardcode colors; they use the semantic tokens below. **To reskin, change the tokens, not the
  components.**"_ So:
  - **A reskin** — palette, typography, spacing, radius, density — is a change to the OKLCH tokens in
    `apps/web/app/globals.css` plus the type scale. No new runtime, no new client components, no a11y
    risk, and it is reversible in one file. If what is wanted is "it should feel different", this is
    the cheap path and it should be tried **first**.
  - **New component archetypes** — animated beams, spotlight/aurora backgrounds, marquees, meteors —
    is what these libraries actually sell, and it is a different proposition with real costs below.
    **Where it is plausibly a yes:** the **public landing page** (`app/(landing)/`, OSS-2). That is a
    marketing surface, it is the one screen whose job is to impress rather than to be used between sets,
    and it carries none of the logging app's constraints. A showcase aesthetic belongs there.
    **Where the default answer is no, and why — each of these is a standing rule, not a preference:**
  - **`AGENTS.md` → Design: "adult-first, clean — NOT a kid aesthetic."** These libraries' signature
    components are glow/aurora/meteor effects built for landing pages. On a logging form they read as
    decoration, and decoration is the thing that rule excludes.
  - **RSC-first, minimize `'use client'`** (`AGENTS.md` → Architecture rules). Framer Motion
    components are client components by necessity, so a broad adoption pushes the logging path
    client-side — the opposite direction from the stated architecture.
  - **The CWV budget is first-class**: LCP < 2.5s · INP < 200ms · CLS < 0.1, **p75 mobile**
    ([ADR 0001](./decisions/0001-observability-and-web-vitals.md)). Framer Motion is ~100KB+ gzipped
    before tree-shaking, and INP is the budget animation spends first. ⚠️ **Nothing measures this
    budget today**, so "it still feels fine" would not be evidence.
  - **The actual use context.** Kids log on a **phone, on a gym floor, between sets**. Motion that
    delays a tap is a direct cost there, and `prefers-reduced-motion` has to be honoured throughout.
  - **A11y regression risk.** Animated and absolutely-positioned components routinely break
    focus-visible, ≥44px targets and the 360px layout. `e2e/a11y.spec.ts` gates tap targets and 360px
    overflow on three routes only, so most of the surface has no automated guard — the reviewer is it.
    **Acceptance (what would make this decidable, rather than arguable):** a prototype on **one** real
    screen at all three widths, with a measured before/after bundle delta and an INP figure on a
    mid-range phone, reviewed by a **UX panel before any broad adoption** (`AGENTS.md` → UI PR rules).
    If the token-only reskin satisfies the want, this row closes as "answered more cheaply".
    **Sequencing:** this is a **seam** — it touches every pillar's UI — so per
    [roadmap.md](./roadmap.md) it does not parallelize and must land before, not beside, the pillars
    that consume it. The _decision_ belongs in `docs/decisions/` as an ADR; the _implementation_ is
    cross-pillar. It is **not** a P0: nothing is broken, and PICK-1 and the Beta 0 milestone are ahead
    of it.

- **UI-3 — reskin in the tokens, with real options instead of the default.** 🎨 _(maintainer,
  2026-10-07.)_ The chosen half of **UI-2**. The ask in the maintainer's words: make it _"feel less out
  of the box and cookie cutter."_
  ⚠️ **That is literally accurate, and measurably so: every colour token is `oklch(L 0 0)` — chroma
  exactly zero — in both `:root` and `.dark`.** Even `--primary` is a dark grey
  (`oklch(0.205 0 0)`). This is shadcn's stock neutral theme, unmodified, which is exactly why it reads
  as a template. [design.md](./design.md) describes the zero-chroma base as a deliberate choice
  ("calm and grown-up"), and it was — but "restrained" and "uncustomised" have been the same thing so
  far, and they do not have to be.
  **The levers, all token-level, no new runtime:**
  - **Give the neutrals a hue bias.** A grey with a slight chroma pull toward the accent reads as
    chosen; `chroma 0` reads as a default. This alone is most of the effect.
  - **Commit to a type pairing.** Currently the stack default. A display/body pairing via `next/font`
    (no FOUT, no layout shift) is the single biggest change to how a page _feels_.
  - **Pick a density and radius signature** — spacing scale and `--radius` — so the app looks like one
    product rather than assembled parts.
  - **An accent that carries meaning**, kept separate from semantic good/warn/destructive.
    **Acceptance: more than one option, reviewed side by side.** Produce **three** distinct token sets,
    each applied to the same two real screens (Today and the strength form, the two that matter),
    captured at **mobile / tablet / desktop** and in **both themes** — which is why **UI-4 lands
    first**. A UX panel picks one or sends them all back (`AGENTS.md` → UI PR rules). Not a single
    take-it-or-leave-it proposal, and not a mood board — real screens with real data.
    ✅ **UI-4 built most of the apparatus** ([plan](./plans/ui-4-theme-switch.md)): the switch, plus
    **`/design/tokens`** — gated, `noindex` — rendering **four candidate sets** (a control that
    declares nothing, plus Forge / Tatami / Clinch, each with a hue-biased ramp, a committed accent
    and a radius + density signature) against the app's real components, with **measured** WCAG
    ratios on the page and asserted in the fast test tier. `screenshot:ephemeral --theme light|dark`
    now exists, so the both-themes × three-widths capture is one flag.
    **What this row still owes, stated so it is not lost:** the harness renders the **real**
    `ProgramReference` and the **real** `SetRepsWeightFields`, but not Today and the strength form
    _as pages with seeded data_ — that mechanism (a validated `?tokens=<id>` on `app/p/`, plus
    `--tokens` on the capture script) is UI-3's first step, deliberately not built in UI-4 because it
    would have put candidate CSS on the hottest route in the app.
    ⚠️ _2026-11-19:_ **FAM-1 12f PR 1 removes the preview's two demos**, "Strength set row" and
    "Day card" ([plan](./plans/fam-1-12f-retire-old-forms.md)). They mounted the old set row and
    the old day card (`SetRepsWeightFields`, `SetModeToggles`, `ProgramReference`), and 12f deletes
    those components. From then the harness renders neither. **Rebuilding the two demos on the new
    day components (`apps/web/components/day/`) is this row's work**, with its first step.
    **Two acceptance lines added by the UX panel:** (1) before choosing, open the preview on the
    phone the logging actually happens on, in gym light **and** daylight, in both themes, and record
    the device and lighting in the decision — three of the four rationales appeal to a physical
    environment that is unfalsifiable from a desk; (2) **this row's PR deletes `app/design/tokens/`**
    and its entry in `e2e/a11y.spec.ts`'s `ROUTES`. A harness kept past its decision is a CI cost
    paid forever for a choice made once.
    ⚠️ **Inputs UI-4 measured and could not fix** (fixing them means changing `:root`, i.e.
    changing the live app's look, which UI-4 ruled out): `muted-foreground` on `muted` was **4.34:1**
    in light (fixed as tech debt on 2026-11-20: L 0.54, 4.64:1); the `destructive` button variant is **3.99:1** light (it has zero call sites, which is
    the only reason CI is green; dark on a card clears AA at 4.63:1, measured as a browser composites
    it, #774); and hairlines miss SC 1.4.11's 3:1 in both themes (**1.26:1** light, **1.32:1** dark). All four candidate sets clear AA on every text
    pair in both themes, and Clinch clears 3:1 on hairlines too. Pinned in
    `app/design/tokens/token-sets.test.ts`, so fixing one tells you to delete its row.
    **Constraints that do not move:** contrast ratios stay AA, `MIN_TAP_TARGET_PX` stays, the 360px
    layout stays, and the kid-ergonomics defaults in [design.md](./design.md) stay. A reskin that breaks
    `e2e/a11y.spec.ts` is not a candidate. **Reversible in one file** — that is the whole appeal of the
    token path, and the reason it beats UI-2's framework path on risk as well as cost.
    **Not a P0.** It is a **seam** (every screen), so it does not parallelize. PICK-1 and Beta 0 are
    ahead of it.

- **UI-4 — a light/dark theme switch, which the tokens are already paid up for.** ✅ **SHIPPED**
  ([plan](./plans/ui-4-theme-switch.md)). 🌓 _(maintainer, 2026-10-07.)_ Requested alongside UI-3, and
  it landed **first**, because reskin options have to be reviewable in both themes.
  ⚠️ **Dark mode is fully defined and completely unreachable today.** `globals.css` carries a
  **33-line `.dark` OKLCH palette**, and: nothing ever sets `.dark` (no `next-themes`, no provider, no
  toggle — zero matches in `app/`, `components/`, `lib/`), and there is **no `prefers-color-scheme`
  fallback either**. So the dark palette has never rendered for anyone. [design.md](./design.md):64
  says this honestly — _"A theme toggle lands in a later PR; the tokens already support both"_ — but
  its opening line claims components _"adapt to light/dark **automatically**"_, which is not true while
  nothing sets the class. **Fixed in this PR**; the row is what makes it true.
  **What it takes:** a provider that sets the class on `<html>`, a toggle, persistence, and
  **`suppressHydrationWarning` plus a pre-paint script so there is no flash of the wrong theme** — the
  one genuinely fiddly part, and the reason this is a row and not a one-liner.
  **Decisions the row owes:** three states or two (system / light / dark — **system should be the
  default**, so a viewer's OS preference is honoured before anyone touches anything); where the toggle
  lives on a phone, where header space is scarce; and whether it is per-device (`localStorage`) or per
  profile (a DB column). ⚠️ **Per-device is the right default** — a theme is a property of the room you
  are in, and the gym is lit differently from the kitchen.
  **Acceptance:** both themes pass `e2e/a11y.spec.ts` (axe AA contrast is checked, so the dark palette
  gets its first real audit), no flash on load, the choice survives a reload, and screenshots at three
  widths in both themes. Small, self-contained, genuinely useful, and it unblocks UI-3's review.
  **What shipped, against that:** three states with **Auto** as the default, per-device
  `localStorage`, the control on the **profile picker only** (the panel priced a root-layout bar at
  ~52px on every screen — Today already spends ~300px above the first logging surface at 390px), and
  **both themes pass the a11y scan on all four routes**: the dark palette's first audit is clean.
  "No flash" is asserted by mechanism, not end state — the nonce on the rendered script must match
  the response's CSP header and the first class mutation must land at `readyState === 'loading'` —
  and a negative control (nonce removed) was run to prove both go red. Three sub-AA pairs in the
  **light** palette were found on the way and are recorded below.

- **UI-5 — an app shell that uses the width: a nav rail, the page, and a context rail.** _(maintainer,
  2026-10-24.)_ Every screen today is one phone column centred on a wide screen, so a desktop or tablet
  shows the same ~400px of content with empty margins. The maintainer wants the big screen to be for
  **planning and logging both**: a parent builds next week's program and logs a missed day from the
  same laptop.
  - **Shape:** one responsive shell. At `lg` and up it has three regions: a nav rail, the page, and a
    **context rail** whose content each page supplies. Below `lg` it is today's single column, with the
    rail's content reached through U0's sheet. The rail is a slot, not a second app: the same component
    renders in the rail on desktop and in the sheet on a phone.
  - **First uses:**
    - the program editor's rail is PICK-1's movement picker, always open;
    - Today's rail is this week's schedule and what's next;
    - an athlete's rail is their calendar and a per-movement chart.
  - **Sequencing:** land it before PICK-1's PR 4 (the picker in the form), so the picker ships as a rail
    on desktop from day one rather than being moved into one later. It is a **seam** (every page), so it
    does not parallelize with UI-3. **Constraints that do not move:** the 360px layout, ≥44px targets,
    and phone-first design. The rail adds to the phone layout and never changes it.
  - **Owes** a plan, a UX panel (full, three lenses), and screenshots at three widths. Not a P0. Native
    apps are a later, separate question; this row is the web app only.
  - 📐 **Planned 2026-11-13: [ui-5-app-shell](./plans/ui-5-app-shell.md)**, panelled by seven lenses
    (the four standing ones plus the UX panel at full depth). ⚠️ **The panel moved the context rail
    out of this row's first PR** — a page-level `rail` prop cannot host `PICK-1`'s picker, which
    lives inside a client form, so the slot lands in PR 4 with its first real consumer. `UI-5` ships
    the grid and the nav rail. ⚠️ **And the rail wants `xl`, not `lg`:** measured, three regions at
    1024px leave the strength form 336px — narrower than a 390px phone. The open question (is the
    nav rail the athlete switcher?) was answered **yes** _(maintainer, 2026-11-13)_.
  - ✅ **The shell and the nav rail shipped 2026-11-13.** Two regions at `lg`, the single column
    below it, and the landmarks collapsed into one file. Three things the plan did not predict:
    **`/p` renders no rail** (it is itself the athlete switcher, so a rail there linked every athlete
    twice — found by the e2e suite's own `selectProfile` on the first run); **no inline link became
    `lg:hidden`** (`/p` is more than switching — it is the only home of sign out, the theme toggle,
    Add an athlete and the archived count, so hiding the way there would strand all four on a
    laptop); and the footer's `/sign-in` suppression was **deleted** rather than kept, since the
    footer left the root layout and that screen no longer mounts it at all.
  - **Still open, and now `PICK-1` PR 4's to land:** the **context rail** — the third grid track,
    with the movement picker as its first real consumer.
  - ⚠️ _2026-11-19:_ `strength-form.tsx` was deleted by FAM-1 12f PR 1 (#725), so the form `PICK-1`
    PR 4 was to mount the picker into is gone. PR 4 and the context rail need re-scoping against
    the day page ([day-page](./features/day-page.md)) and the workout editor, where the picker is
    mounted now ([program-builder](./features/program-builder.md)).

- ✅ **UI-6 — a 404 page that renders under the production CSP.** _(maintainer, 2026-11-15; shipped
  2026-11-15.)_ The app
  has no `app/not-found.tsx`, so every unknown URL gets Next's built-in fallback
  (`HTTPAccessErrorFallback` in `next/dist/client/components/http-access-fallback/`). It is styled
  with inline `style` attributes and an un-nonced `<style>` element, and production's
  `style-src 'self' 'nonce-…'` (`proxy.ts` → `buildCsp`) blocks both, so a 404 renders without its
  layout styles and logs CSP errors. Found 2026-11-14 while chasing a CSP report: a capture that hit a
  wrong route logged the attribute violations.
  - **Fix:** an `app/not-found.tsx` built from the app's own components and Tailwind classes, saying
    the page doesn't exist and linking home, plus an e2e check that a 404 logs no CSP error. Not
    `'unsafe-hashes'` or a relaxed `style-src`: the nonce policy stays as it is.
  - **Owes** a small UX panel (one lens) and screenshots at three widths; no plan (one new file).
  - **Not** `/design/tokens`, which also uses inline style attributes but is a dev-only demo that
    UI-3 deletes.

- **UI-1 — the form is the day: the program card becomes the rendered form.** _(maintainer,
  2026-10-06.)_ Today shows a read-only program card listing the day's movements, then a button that
  scaffolds those same movements into the form below — **the same list twice**, and `PROGRAM_SEED` is
  `open()` on 11 of 13 prescriptions, so for most rows the card shows a bare name the form repeats.
  Replace both with the form itself: the day's movements rendered as **collapsible drawers**, the
  prescription as text on each summary line, the form as the single source of truth for what was
  performed.

  **This does NOT need scheduling.** `programDayRows` already returns the day's prescriptions — it is
  what the scaffold button already consumes. What needs schedules is _which_ workout lands on a day,
  not whether the form can render one. (An earlier draft of ADR 0005 conflated the two and deferred
  this; that was wrong.)

  **The mechanism is already shipped**: `strength-form.tsx` collapses scaffolded cards to a one-line
  summary, one open at a time (V1-19, against the ~6,600px of blank inputs a flat scaffold renders at
  360px). This makes that the default instead of hiding it behind a tap, and puts `target_reps` on the
  summary — the V1-23 follow-up, which never carries `load`.

  ⚠️ _2026-11-19:_ `strength-form.tsx`, `program-reference.tsx` and `strength-section.tsx` were
  deleted by FAM-1 12f PR 1 (#725), so the mechanism above and the docblock below are gone. The day
  page now shows each workout's items as the rows an athlete ticks, with no program card
  ([day-page](./features/day-page.md)). This row needs re-scoping against it before any work.

  ⚠️ **One trap, and one stale reason not to worry about it.**
  - `program-reference.tsx` says the card sits outside the form because "the form remounts on
    `key={gen}` after every logged session, so a React-state disclosure inside it would RE-EXPAND on
    every log." **That is now stale** — `strength-section.tsx` keys the form on `strength-${day}`, so it
    remounts on a day change only. Drawer state already survives a save. Fix the docblock in the same PR.
  - The live trap is the other one: a `<details>`-hidden **`required`** input deadlocks the native
    submit with an invisible "not focusable" error. Drawers containing required fields cannot be native
    `<details>`; the shipped collapse keeps inputs mounted, which is why it works.

  **Derive the drawer state from progress** rather than persisting it: saved movements collapse, the
  next one opens. More useful than restoring whatever happened to be open, and nothing to store.

  **Parallelizable** with onboarding once its deck is reviewed, because the data contract is small and
  stable: `(the household's default unit, the day's prescriptions, what is already logged) → the form`.

- **SET-1 — settings: the household's preferred units.** _(maintainer, 2026-10-06.)_ There is no
  settings surface and no household unit preference; `DEFAULT_BODYWEIGHT_UNIT` is an app constant.
  ⚠️ **GAP-3 already decided the shape and it is the part that matters:** the household preference is a
  **default for new rows only** — the resolved unit is stored ON the row, because "a
  household-preference-only design silently reinterprets all history when the preference changes
  (45 lb → 45 kg)". A settings screen writes a default; it never reinterprets anything already logged.

- **OBS-3 — analytics and consent, as one optional milestone.** _(maintainer, 2026-10-06.)_ They are one
  decision, not two: the app sets **one** cookie, `tz`, and it is **strictly necessary**, which needs no
  consent; a banner only becomes required when tracking cookies appear.
  ⚠️ **Corrected 2026-11-06:** this read "the app's two cookies (`mp_gate`, `tz`)". `AUTH-1` 1d
  **deleted** the access-code cookie — every surviving `mp_gate` reference under `apps/web` is a
  tombstone, a comment or a test, and `proxy.ts:18` only ever _clears_ it. The published notice had
  already been corrected (`notice.md:160`); this row had not. The conclusion is unchanged and in fact
  stronger: one strictly-necessary cookie, still no banner.
  🔴 **And the bar is higher than "optional", because the notice already promises it.**
  [notice.md:138](./privacy/notice.md) tells people _"**No tracking.** No advertising network, no
  analytics product, no social buttons, no third-party fonts."_ So adopting a behavioural analytics
  product is not a free choice later — it makes a **published statement false**, which is the
  `privacy-reviewer`'s P0 class (AGENTS.md → Privacy). Any future version of this row re-signs the
  notice in the same PR, or does not ship.
  🔴 **SCOPED 2026-11-06** _(maintainer)_: **"I do think we should track eventually — it doesn't mean
  we need the granularity of kids' private data, just the interactions."** So this row is no longer
  "analytics, probably never". It is **first-party, aggregate interaction counts**, and the narrowing
  is what makes it compatible with the notice rather than a breach of it:
  - **What it is:** which screens and controls get used, and how often. Counts, in this app's own
    Postgres.
  - **What it is NOT, and the line is the point:** no third-party product, no `profile_id` on an
    event, no values (never a load, a bodyweight or a name), no per-child behavioural stream, no
    session replay, no cross-site identifier. "Which screens get used" is a different artifact from
    "what this child did".
  - **It still moves the notice, which is the work.** `notice.md:138`'s "no analytics product" stays
    **true** — a first-party counter is not a product. But `notice.md:86`'s _"no analytics about
    you"_ becomes false as written and needs the honest replacement: _we count which screens get
    used, never who used them_. Same PR, plus a `data-inventory.md` row (`PRIV-1`'s rule), and the
    maintainer re-signs.
  - **Order of operations:** the derive-from-`entries` route above is still **first** — funnel, entry
    rate and completion % need no new storage at all, so they are free and already lawful. Interaction
    counts answer what those cannot: a control nobody taps leaves no row behind, and that absence is
    the signal. Build them when a specific question needs one, naming the question.
  - ⚠️ **Independent of the CSP decision.** First-party counts post to this app's own origin, so
    `connect-src 'self'` already allows them — unlike client-side Sentry or Vercel RUM, this does not
    wait on `OBS-1`. **Optional by design** —
    and the cheapest version may be to never need it: the onboarding funnel, entry rate and workout
    completion % are all answerable from `households`, `profiles` and `entries` timestamps, which are
    already stored lawfully to deliver the service. First-party rows, no third party, no banner, and no
    consent dialog sitting in the middle of the funnel being measured. Exhaust that before reaching for a
    library. See [OBS-1](#obs-1) for the system-health half, which is a separate concern.

- ✅ **SEC-5 — the production audit is a CI gate.**
  _(maintainer, 2026-10-06.)_ `audit --prod --audit-level high` lived inside `pnpm verify`, and **no CI
  job ran `pnpm verify`** ([tech-debt](./tech-debt.md)), so an advisory reached `main` with CI fully
  green **four times** — and all four were found by accident:

  | Advisory                                                       | Severity            | How it was caught                                                  |
  | -------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------ |
  | GHSA-vcvr-r3jv-pc5j (`next` RCE)                               | critical            | a local `verify` during unrelated work, 2026-09-30 (#182)          |
  | GHSA-68fv-2mgg-jv7q (`source-map-js` DoS)                      | high                | a local `verify` during unrelated **docs** work, 2026-10-06 (#222) |
  | GHSA-hrr3-gc8f-f4qj (`fast-uri`) + a **critical** `proxy-addr` | moderate / critical | a sweep during unrelated work, 2026-10-06 (#227)                   |
  | GHSA-wq5f-xc86-pv6w (`sharp` → librsvg)                        | high                | unrelated **feature** work, 2026-10-06 (#235)                      |

  Four accidents, and each earlier fix patched the advisory rather than the gate.
  ✅ **Implemented:** `pnpm audit:check` (`.github/scripts/check-audit.mjs`) is the single definition,
  run identically by `pnpm verify` and by `ci.yml`'s `quality` job, failing on any `high` or `critical`
  in the `--prod` tree; its 19-case self-test runs before the install so a broken guard fails in
  seconds. The rule is stated once, in [SECURITY.md](../.github/SECURITY.md) → Supply chain.
  **PLAN: [sec-5-verify-in-ci.md](./plans/sec-5-verify-in-ci.md)** — five adversarial lenses cut it
  from ~450 implementation lines to ~120. They found a permanent-green bypass (one line of committed
  config emptied the advisory list while leaving the counts intact), killed the leniency branch the
  first fix had made dead code, and moved two whole sub-features out to their own rows below. What
  survived: **could-not-check is two exit codes**, because only one of them may ever be advisory — a
  registry outage warns on a PR that changes no dependency input, and an unparseable, incoherent or
  disarmed report never does. **No escape hatch** shipped: the answer to an unfixable production
  advisory is fix it, re-classify it as dev if that is honest, or merge red (SEC-5c when that stops
  being enough).

- **SEC-6 — the seed `public_id`s have no entropy, and a shipped comment relies on the opposite.** 🔴
  _(found 2026-10-07 while writing [ADR 0006](./decisions/0006-household-addressing.md); filed as its
  own row rather than folded into AUTH-1, because it is live today and independent of addressing.)_
  `packages/shared/src/seed-ids.ts` defines `019826b4-0000-7000-8000-000000000001` / `…0002` / `…0010`
  and the seed upserts them into **production**, so `…0003` is a guess rather than a search.
  ⚠️ **`apps/web/lib/rate-limit.ts` declines to rate-limit the six mutating Server Actions on exactly
  the premise those ids falsify** — _"real ids are non-enumerable UUIDv7 … and therefore unreachable by
  guess."_ **Scope of the exposure today, stated honestly:** the actions still re-verify the gate and
  the gate itself is rate-limited, so this needs the shared code first; and households created through
  the app get real UUIDv7s from `newId()`, so only the seeded rows are guessable. The defect is the
  **false premise**, because it is load-bearing for a decision that gets revisited the moment the gate
  is retired for sessions (AUTH-1).
  **Fix:** rotate the seeded `public_id`s to real UUIDv7s (a guarded, idempotent `db:correct`
  correction — the ids are referenced by `PROGRAM_SEED`, both screenshot scripts and the e2e
  constants, so this is a sweep, not a column edit), and correct or remove the premise in
  `rate-limit.ts`'s docblock either way. **Acceptance** _(narrowed by CAT-3 R0, 2026-11-19)_: no
  live production **household, profile or movement** carries a committed seed constant as its
  `public_id`. After the fresh start (R2) that holds by deletion (`erase-seeded-household-…`), and R4
  checks it. The `rate-limit.ts` docblock clause keeps its owner here: the rationale must state only
  what is true (a docs-only follow-up).

- **SEC-5b — the daily scheduled audit.** _(maintainer, 2026-10-06; cut out of SEC-5 by its scope
  lens.)_ SEC-5's gate only fires when something is pushed, so an advisory published against a
  dependency nobody touches is caught by nothing in this repo except `dependabot.yml`'s security PRs.
  A `schedule:`d workflow auditing the **full** tree closes that. **Gated on one unanswered question:**
  nobody has confirmed that a failed scheduled run reaches a human — force a failure and watch for the
  notification **before** wiring it, or it is a gate whose output nobody reads. When built:
  **no install step** (measured — `pnpm audit` reads the lockfile, not `node_modules`),
  `persist-credentials: false` (a daily unattended checkout should not sit beside a token),
  `cancel-in-progress: false` (a cancelled run notifies nobody), and the full-tree report must route
  **through the guard** in a report-only mode rather than a bare `pnpm audit` — a second bare audit
  re-states the threshold and is subject to every config bypass SEC-5 just closed. Note the full tree
  cannot pass at `high` today ([tech-debt](./tech-debt.md)), so this reports, it does not gate.

- **SEC-5c — the expiring audit allowlist.** _(maintainer, 2026-10-06; cut out of SEC-5 by its scope
  lens.)_ ✅ **Built 2026-11-17** ([plan](./plans/sec-5c-advisory-exceptions.md)), the day picomatch
  GHSA-fc5q-39xc-vjpf (no published fix) reached the `--prod` tree; the maintainer chose it over merging
  red or pausing merges. The original reasoning follows. **Build it the first time an unfixable `high` actually lands in the `--prod` tree** — not
  before. SEC-5 shipped without it on purpose: `audit --prod` is clean, so the file would ship empty,
  and in the draft it was 60% of the guard and 17 of its 26 test cases. The reviewed design is
  preserved in the plan's history (#237) and is worth re-reading then — in particular that **V10 is
  load-bearing for V11**: without a check that an entry's severity still matches the advisory's, an
  advisory later re-scored to `critical` is still silently suppressed by a `high` entry. Carried over
  with it: an expiry needs a stated timezone basis (reuse `check-status-touched.mjs`'s local-date
  convention, which this repo already got wrong once), the `90`/`14` day numbers need names, and V8
  should reuse the exported `cleanPath` rather than re-implement it. The precedent that makes this row
  real rather than theoretical: `braces@3.0.3` was a `high` **in the production tree** until
  2026-10-03, and its advisory names a patched version that has never been published.

## Later — ideas captured, not scoped

- <a id="practice-1"></a>**PRACTICE-1 — an athlete names their own practice.** _(maintainer, 2026-12-27, an idea, not
  scoped.)_ In Beta 1's second gate only wrestling practice can stand in for a workout
  ([spec](./specs/beta-1-g2-three-to-five-groups.md), Delta 3, item 2). Later an athlete or their group names the
  practice, so any sport's practice can. Needs a decision on who names it and whether one athlete can have several.

- **SIDE-1 — log left and right separately.** _(found 2026-11-17 while writing `CAT-3`'s spec; not
  scoped.)_ A row has no side: a movement done one side at a time has "each side" in its
  instructions and one logged row covers both. That is enough to follow a program and not enough to
  see a left/right difference. Needs a decision on whether a side is a property of the item, of the
  row, or two rows.

- <a id="card-1"></a>**CARD-1 — a streak card an athlete can post.** _(maintainer, 2026-11-19, not
  scoped. Recorded only: nothing here is built or prototyped before Beta 0 ships.)_ A branded image
  of an athlete's streak, made for the phone's share sheet, so it can go on a social app and lead
  people back to us through a short link or a QR code on the card. Likely the cheapest of the growth
  ideas recorded: it is built only from data the household already has, and it shows nobody else's.
  Needs `MOT-1` (the streak) first.
  **Rules proposed by the plan owner, for the maintainer to confirm when it is scoped:** a first
  name or a nickname only; never a bodyweight for anyone, which is stricter than
  [`ID-1`](#id-1)'s rule; never a club, a place or a time of day; and **the link is the same on
  every card**: it opens a public page about the app and carries no token for an athlete, a card or
  a household, so nothing on that page or in that address is about the athlete.
  **Open question (maintainer):** may a child share their own card once a parent approves, or do
  only parents share? If only parents share, this row does not need `ID-1`. A child sharing with
  approval is the tier `ID-1` owns (the athlete acts and a guardian approves) and waits for it.
  **What a plan must say:** a posted card is out of our hands, so PRIV-1's defined deletion cannot
  reach it; the card can only ever say what the family chose at that moment. `PUB-1` already
  covers publishing a streak and calls it a behavioural signal about a child, so the two rows share
  one answer. A card is "something made publicly visible", which is the privacy notice's own
  trigger for a re-review. Gets the `privacy-reviewer` lens on every PR.

- <a id="swap-1"></a>**SWAP-1 — adapt a day to the equipment at hand.** _(maintainer, 2026-11-19,
  not scoped. Recorded only.)_ An athlete training somewhere else (a hotel, another gym, home) swaps
  a movement for one they can do there.
  ⚠️ **It reopens a closed decision, and the maintainer has not yet said so in those words.**
  `ONB-1`'s PRD records "Ever suggest movements? No" (its Q11 and R5,
  [PRD](./plans/onb-1-self-serve-onboarding-prd.md)). The half of R5 that followed from it, that
  equipment is never modelled, is already overtaken by `CAT-3`. Listing candidates for a swap is
  suggesting movements. The plan owner reads the 2026-11-19 request as reversing Q11 for this one
  case (a person asks, the app lists, the person picks); **the maintainer confirms that before any
  plan.**
  **A framework first, not a model.** Once `CAT-3`'s library is in, every movement carries its
  equipment, its muscles and its lift pattern, so "what can I do here instead" is a filter: the same
  pattern and primary muscle, limited to the equipment at this place. It is deterministic, and it
  can say why it offered each candidate.
  **It never invents a load** ([principles](./principles.md): the model never authors loads, and
  neither does a filter): a swapped-in movement starts with a blank load, or with the athlete's own
  last one for that movement.
  **What it needs:** a list of equipment per place (home, gym, travel), which is also what `CAT-3`'s
  later "needs nothing beyond these" filter needs; and a record that a logged movement replaced a
  prescribed one for that day only. A substitute can already be logged as an extra movement on the
  day (`PICK-1`'s ad-hoc case); nothing says what it stood in for, and `CAT-3`'s spec lists
  substitutions as out of scope.
  A model could later rank or explain the candidates. That is a second step with its own row.
  **Widened, and the manual swap comes first** _(maintainer, 2026-12-01)_: an athlete with a sore
  lower back sees back squats on today's workout and swaps them for bodyweight Bulgarian split
  squats. The same need covers equipment that isn't there.
  - **The person picks the substitute** from the movement picker. The app suggests nothing, so this
    first step does not reopen Q11; listing candidates stays the later filter above, still waiting on
    the maintainer's confirmation.
  - **A reason, optional:** injury or soreness, no equipment, or other, plus a short note.
  - **Temporary, not an edit to the program:** for today only, or until the athlete switches it back,
    for someone on a long program. The prescription is unchanged; the log records which movement the
    substitute stood in for.
  - **The substitute starts with no load,** or the athlete's own last one for that movement.
  - **Privacy:** an injury reason is health data, and for a child it is a minor's health data. Who
    can see it, and whether it ever leaves the household, needs the `privacy-reviewer` lens and an
    inventory line before it is built.
  - To refine alongside `BLOCK-1` and `TIMER-1`.

- <a id="import-1"></a>**IMPORT-1 — draft a program from a photo, a screenshot or pasted text, then
  review it.** _(maintainer, 2026-11-19, not scoped. Recorded only.)_ A parent brings the program
  they already have: a printed workout sheet, a screenshot from another app, or text pasted from a
  document or a spreadsheet. A model reads it and drafts the program, and a review screen lets the
  parent check that we have the program right before anything is saved.

  **Most of this is already scoped in `ONB-1`'s PRD** ([PRD](./plans/onb-1-self-serve-onboarding-prd.md)):
  paste and CSV import is its phase 3 and photo import its phase 4, which it calls a separate, later
  problem. What this row adds is the sources (a screenshot, a printed sheet) and **a review screen
  that shows every line beside its source**, each matched to a library movement or flagged as
  unmatched. `ONB-1`'s scope rule holds: a program, never a family's logged history.

  ⚠️ **The review screen reopens two closed decisions, and the maintainer has not yet said so in
  those words.** The PRD records "no bulk confirm screen": confirmation is deferred to first use
  (R8a, its closed question 4). It also records that verification after import is loads-only, and
  that nothing asks the coach to re-read the whole plan against the paper (R16a, its closed
  question 5). A screen that shows every line beside its source before saving is that re-read. The
  2026-11-19 request was for "a screen to review and ensure that we have their programs correct".
  **It can be built two ways, and the maintainer chooses before any plan:**
  - **Inside R8 (the plan owner's recommendation).** Every risky value the screen shows (which
    movement a line is, a rep count, a distance) is still fixed source text beside an empty field,
    filled one tap at a time; the screen is where those taps happen. Loads stay with R8a, at first
    use. This reverses R8a and R16a for the non-load values only, and leaves R8 whole.
  - **Reopening R8 as well.** The draft arrives with movements matched and rep counts filled in,
    and the parent corrects what is wrong. That is a bulk confirm of values R8 calls risky, so it is
    a third reversal.

  **Still open in the PRD (its open question 5, not the closed one):** how long an uploaded image is
  kept, and where. Proposed by the plan owner: processed and discarded, never kept and never used
  for anything else, because a sheet can carry a child's name and numbers, and other children's.

  **What it needs settled before any plan:** the two answers above (`privacy-reviewer` lens on
  every PR); a test set of **synthetic** sheets in real formats (`SYNTH-1`), never a real family's
  sheet, with the expected result for each, so accuracy is measured and not claimed; and what the
  screen does with a line it cannot read. Depends on `CAT-3` (the matching) and on FAM-1's builder
  (the draft is an ordinary program).

  **Binding here from the PRD.** R7 is a requirement of the PRD; R7a, R8 and R8a are the
  maintainer's decisions of 2026-08-20:
  - **R7:** the extractor emits only what the source literally states. Anything else is empty,
    never inferred.
  - **R7a:** free-form prose is refused, that fragment only, and routed to a form. Text pasted from
    a document falls under this.
  - **R8:** a risky value (a load, a height, a distance, a rep count, which movement it is) is never
    written by the model. The sheet's value is shown as fixed source text beside an **empty** field
    and one tap fills it, one value at a time. There is no "fill all" and no bulk confirm, ever.
  - **R8a:** an imported load is filled at the moment of use, the first day that movement comes up,
    which is what makes R8's one tap safe. If the review screen is built, it is never where loads are
    accepted, and it accepts any other risky value only one tap at a time unless the maintainer
    reopens R8.

- **LIFE-1 — the Wake button on a past day writes TODAY's wake, and can write a second one.**
  _(found by a UX panel during `V1-9b` B1-2, 2026-11-14; not scoped.)_ `logLifeActivitiesAction`
  derives Wake's `entryDay` from `new Date()` regardless of the day being viewed (Wake is a "now"
  event — day, clock minutes and `event_at` all from one instant), while the day page renders the
  life buttons on **any writable day**, which includes yesterday. So: open yesterday, tap Wake, and
  the row lands on **today** — yesterday's page shows nothing changed, and nothing stops a second
  Wake being written for today.
  - **Why it surfaced now.** It is pre-existing (the "now" semantics came with `V1-7`, the day nav
    with `V1-15`), and until `B1-2` an accidental `client_id` collision sometimes masked the
    duplicate. B1-2 mints a fresh id per day — correctly, it fixes a different lost write — which
    removes the mask. **B1-2 widened a hole it did not dig**, which is why this is filed rather than
    folded in.
  - **The decision is a product one**, which is why it is not a bug fix in `B1-2`: render Wake inert
    on a day that is not today (with what explanation?), omit it entirely, or let a past-day Wake
    declare the viewed day and stop being a "now" event. The third changes what Wake MEANS, so it is
    not a tidy-up.
  - ⚠️ `wrestling_practice` is unaffected — it already resolves the **declared** day from the form.

- **SYNTH-1 — a synthetic household generator, and EVAL-0 grown into the eval harness every AI
  feature reports into.** _(captured 2026-10-12, not scoped.)_ [EVAL-0](./plans/eval-0-gate-before-model.md)
  is planned as AI-1's two gates: accuracy, and a binary never-emits-a-load invariant. Every AI row
  below needs the same harness with different fixtures, and every fixture must be **synthetic**,
  because this repo is public and holds minors' data (`docs/plan.md` → AI-1 already requires it).
  - **The generator** produces realistic fake households: athletes across ages, logs with gaps and
    mis-taps, practice weeks, typed-in notes and short voice clips. It is seeded and deterministic, so
    every fixture is reproducible. It replaces hand-written cases and also seeds previews and demos
    without a real family's data.
  - **The harness** carries three gate kinds: **accuracy** (scalar threshold per field),
    **invariants** (binary, 100%, such as never-emits-a-load, never answers outside the approved
    corpus, never writes without a confirm), and **budget** (cost and latency per case, so a prompt
    change that triples spend fails CI like a broken test). An LLM judge is used only where no exact
    answer exists, and the judge itself is checked against a small hand-labelled set.
  - **Order:** the EVAL-0 phases as planned, then the generator, then each AI row brings its own
    fixtures. Nothing here calls a model in CI on a PR without a cost cap. Owner pillar: Platform.

- **MCP-1 — an MCP server so Claude reads the app's data directly.** _(captured 2026-10-12, not
  scoped.)_ The v3 row's "MCP/REST API so Claude fetches from the app", given an id. Today the
  maintainer's Claude workflow reads **CSV exports** ([csv-export-contract.md](./csv-export-contract.md));
  an MCP server replaces the export round-trip with live, scoped reads.
  - **Resources (read):** a household's athletes, a date range of entries with typed quantities, the
    program and its prescriptions, and (later) ladder positions. Shapes come from the existing DTOs,
    never raw rows.
  - **Tools:** typed, household-scoped queries (`get_entries(profile, from, to)`, `get_program(...)`),
    never free-form SQL. **Writes:** none at first. SECURITY.md allows "reads + one narrow write", and
    that write is spent deliberately later, if ever.
  - **Auth:** a separate, revocable, least-privilege token per household, never the human session
    (SECURITY.md → MCP). Kid bodyweight is excluded by default. Every call is logged with the token id.
  - **Transport:** Streamable HTTP from a Route Handler (the read path), rate-limited, Node runtime.
  - **Privacy:** data leaves to the token holder's Claude client, and so to Anthropic under that
    account. The notice and [data-inventory.md](./privacy/data-inventory.md) must say so before it
    ships. `privacy-reviewer` on every PR. **Depends on AUTH-1** (an identity to issue tokens to).
    Owner pillar: Insight (it is the export's successor).

- **VOICE-1 — per-set voice logging, extraction only.** _(captured 2026-10-12, not scoped.)_ The
  [AI-1](#ai-1--nl-logging-plan) idea fitted to the real constraint: an athlete with taped fingers and
  20 seconds between sets. Press and hold, say "ten, ten, eight", and the set rows fill. One tap
  confirms.
  - **Pipeline:** speech-to-text → Anthropic structured output into the **existing** set schema (typed
    quantities from GAP-3) → confirm chip → the existing writer with its `client_id` idempotency.
    Nothing new on the write path.
  - **Rules:** it **records what was done and never suggests what is next** (the no-loads rule). It
    never writes without the confirm tap. A low-confidence parse shows the uncertain field highlighted
    instead of guessing.
  - **Evals (SYNTH-1):** field-level precision/recall on synthetic clips, including gym noise, accents
    and corrections ("ten, no, nine"). The never-emits-a-load invariant from EVAL-0 applies unchanged.
  - **Privacy:** audio is a new data class. Transcribe and discard; the clip is never stored. The
    processor goes in the notice.
  - **Order:** behind AI-1's own gate, which is **PICK-1 usage data** (AI-1 is parked until ad-hoc
    logging is shown to happen). Voice may change that calculus, because typing was the barrier. That
    is the question to answer first, not assume. Owner pillar: Logging & Measurement.

- **SENTINEL-1 — a safety sentinel: rules decide, the model explains, the parent is told.**
  _(captured 2026-10-12, not scoped.)_ Deterministic checks on data the app already holds: bodyweight
  loss rate against the high-school weight-management limit (about 1.5% per week), a sudden spike in
  training volume, and (with height logging) growth-spurt awareness, when technique and load
  tolerance drop. The model's only jobs are classifying free-text notes ("knee hurts") and writing the
  alert in plain language.
  - **Never advice:** no diet, no cut plan, no medical claim. It flags and points to a coach or
    clinician. Parent view only, never on a child's screen.
  - **Privacy:** bodyweight is privileged data. Rules must be opt-in per athlete, and the inventory
    gains whatever height logging adds. `privacy-reviewer` on every PR. Owner pillar: Insight.

- **ASK-1 — "ask the playbook": grounded Q&A over coach-approved content.** _(captured 2026-10-12,
  not scoped.)_ A parent who is not a coach will ask questions anyway ("can he lift the day after a
  tournament?"). Answers come **only** from signed-off documents, with the source shown under the
  answer. If nothing approved answers it, the reply is "ask your coach", by design.
  - **Evals (SYNTH-1):** answer faithfulness against the cited passage, and a **refusal** invariant on
    out-of-corpus and unsafe questions.
  - **Content first:** without a signed-off corpus there is nothing to ground in. The same sign-off
    convention as the Daily Five. Owner pillar: Insight.

- **LADDER-1 — Strength Ladder: an adaptive calisthenics progression.** _(captured 2026-10-11, not
  scoped.)_ Ordered ladders of steps per movement family, a current step per athlete, a placement
  test, and a deterministic "two clean sessions + a human form check → advance" rule, with volume that
  flexes with mat load and a standalone (no-wrestling) mode. **Feasibility:
  [specs/ladder-1-strength-ladder.md](./specs/ladder-1-strength-ladder.md)**: viable, and it is the
  `ladder`/`rung`/`progression_state` sketch in [spec.md](./spec.md) §4 that the v2 row already names,
  but most of what it leans on is unbuilt (`packages/engine` is empty, nothing writes day load, no MCP).
  Ladders get their **own typed tables** rather than reusing `prescriptions`, whose verbatim-text
  invariant a machine-checkable standard would break. **The model drafts ladder definitions for coach
  sign-off; it never places, advances or regresses an athlete.** Needs an ADR before any plan, and sits
  behind Beta 0 and ideally SCHED-1. _2026-11-28 (maintainer):_ **a candidate first ladder set.** The
  household's 24-week core plan ("Bulletproof Core v2.0") already has this shape: six movement
  families (rollout, side plank, Pallof press, trunk flexion, Copenhagen adduction, rotation), each
  with ordered rungs P0 to P3 and an adult extension, a week-0 placement screen, and the same rule of
  two clean exposures before changing one variable. Two children and an adult run it at different
  rungs, with youth set caps and review weeks, so it would exercise placement, per-athlete steps and
  the caps at once. Until this ships it runs as fixed workouts with each slot's ladder in the item's
  instructions, and a rung is changed by editing the item.

- **PUB-1 — a public household page, with per-field visibility.** _(captured 2026-10-07, not scoped.)_
  ⚠️ **Bodyweight has a rule already** ([`ID-1`](#id-1), the maintainer, 2026-11-19): it never
  appears on a child's feed, and an adult may choose to publish their own. This row's plan says
  how it keeps that.
  Visit a household at a public, human-meaningful address and see only what it chose to publish —
  a streak, or the movements of a workout without the logged values, or more. Needs its **own
  deliberately-unauthenticated namespace** (`/h/<handle>`), not the private `/p/<profileId>` address;
  [ADR 0006](./decisions/0006-household-addressing.md) records why that is true under either addressing
  option.
  **What it needs settled before any plan**, recorded now so it is not rediscovered late: a public page
  is **indexed and cached by third parties**, which collides with PRIV-1's promise of a _defined
  deletion_ — a retraction cannot reach Google's cache or archive.org. The tiers are not equally
  sensitive: a streak is a behavioural signal about a child, movements-without-values is close to a
  program share, and a full log publishes a minor's training history. Default off, per field, parent
  controlled. A handle is **chosen, never derived from a family name** — a surname would be a
  permanent, guessable public identifier for a household with children, and it cuts against this
  repo's own naming rule. Gets the `privacy-reviewer` lens on every PR. Depends on PRIV-1 and AUTH-1.

- **SHARE-1 — share a program, and copy one into your own household.** _(captured 2026-10-07, not
  scoped.)_ Hand a program to another household, who can copy it and then edit their copy.
  ⚠️ **It makes `TEN-2` a prerequisite rather than an option.** `movements.slug` is globally unique
  (`packages/db/src/schema.ts:422`) while `program_blocks` is household-scoped, so a copied program's
  movement references are **shared rows** — the recipient silently inherits the source household's
  unit and bodyweight flags, which is the `findOrCreateMovementId` defect TEN-2 exists to fix.
  **No longer a prediction:** TEN-1 chunk 1d proved exactly that inheritance, in both directions,
  and moved TEN-2 into Beta 0 — so by the time this row is scoped the prerequisite is already met.
  **The product rule to write down first: copy the structure, drop the loads.** The inviolable rule in
  this repo is that the model never authors loads, because a bad load is an injury risk. A copy feature
  puts one household's prescribed loads onto another household's athlete — the same risk with a
  different author. `5×5 Back Squat` is safe to copy; `5×5 @ 135lb` is a coaching decision someone has
  to make for _that_ athlete.

- **SOCIAL-1 — follow an athlete, and compare streaks.** _(captured 2026-10-07, not scoped.)_ Follow
  athletes in other households, get notified of their streaks, and optionally compete on them. The
  cross-household grant and the notification system are **the same mechanism `COACH-1` needs** (below)
  and should be designed once, not twice.
  ⚠️ **Bodyweight has a rule already** ([`ID-1`](#id-1), the maintainer, 2026-11-19): it never
  appears on a child's feed, and an adult may choose to publish their own. This row's plan says
  how it keeps that.
  **What it needs settled before any plan:** a streak becomes **a scoreboard rule people can game** the
  moment it is comparable, which makes [ADR 0007](./decisions/0007-scheduling-model.md)'s nothing-due-day
  rule load-bearing — and that rule has to be settled before the first verdict row is written, because
  retrofitting it rewrites history. Following also creates an **adult-follows-child** path: who may
  follow, whether approval is required, and whether a notification reveals a schedule pattern
  (_"trained at 3pm every weekday"_ is a time-and-place pattern about a minor). Same privacy posture as
  `COACH-1`: the `privacy-reviewer` lens on every PR.
  **A first step, recorded 2026-11-19 (not scoped).** The maintainer's idea: following sits behind
  sign-in, so wanting to follow is a reason to join. Proposed by the plan owner, on top of that: the
  request goes to the athlete's guardian, and the ways in are a shared program (`SHARE-1`) or the
  app itself after sign-in. A streak card is not a way in: its link names no athlete
  ([`CARD-1`](#card-1)). It still waits for [`ID-1`](#id-1): it is the adult-follows-child path
  above, and a guardian has to be the one who answers.

- **COACH-1 — a coach sees athletes across households, by permission.** _(maintainer, 2026-10-06.)_ A
  club coach is granted access to outcomes for athletes in other households, and gets notified of
  streaks and who did or did not train yesterday. The simpler case is the same mechanism with one
  household: the account owner watching their own athletes.

  🔴 **This is the sharpest consent question in the project, and it should not be designed casually.**
  Everything else here keeps minors' health data inside one household. This deliberately moves it
  across a household boundary, to an adult who is not the parent. Before any plan: who consents, how it
  is revoked, what the coach sees (outcomes only, or the underlying weigh-ins), whether the athlete is
  told, and what happens to the grant when the athlete leaves the club. It depends on TEN-1 (a scope
  seam that can express "not mine, but shared with me") and AUTH-1 (identity to grant it to), and it
  gets the `privacy-reviewer` lens on every PR.

  Notifications are a second system with their own consent and retention questions, and they are the
  first thing in this app that would reach a person who is not holding the phone.

- **DASH-1 — dashboard metrics.** _(maintainer, 2026-10-06.)_ Streaks; week-over-week, month-over-month
  and year-over-year on reps, bodyweight and total load; PRs and PRs-with-streaks; leaderboards within a
  household, or across athletes a coach has been given access to.

  **Everything here is answerable from rows this app already stores** — `entries`, `entry_sets`,
  `entry_set_quantities` — which is the argument [OBS-3](#obs-3) makes for not reaching for an analytics
  vendor. Two dependencies worth stating now rather than discovering later: a **streak** needs to know
  which days were scheduled, so it waits on the scheduling ADR and on the skip/complete facts
  ([ADR 0005](./decisions/0005-programming-model.md) §6); and a **PR** is only comparable across rows
  whose unit is known, which is why GAP-3 stores the resolved unit on the row.

  ⚠️ **Leaderboards between children are a product decision, not a feature.** Ranking siblings by
  bodyweight or load has obvious failure modes in a house with two kids of different ages. Worth
  deciding deliberately whether comparison is opt-in, household-only, and which metrics are ever
  rankable.

<a id="id-1"></a>

- **ID-1 — one athlete for life: guardians as relationships, and an athlete who can take their own
  history.** _(maintainer, 2026-10-24, not scoped.)_ Today an athlete is a `profiles` row owned by one
  household (`profiles.household_id`, `packages/db/src/schema.ts:157`), and the household is the
  authorization root. The maintainer wants an athlete who lives in a household while young, then, at an
  age the policy sets, claims the profile with their own login, keeps their history and may leave the
  household. Until then a guardian acts for them: who may follow them, which coach or club sees their
  data.
  - **Likely shape (not decided):**
    - The profile's `public_id` stays the athlete's identity for life.
    - Households and guardians become relationships to that profile, and a profile can later link to a
      login of its own.
    - What a person may do is derived in **one** policy, from birthdate (and later jurisdiction), never
      from `age >= n` checks scattered through the code. Under 13 is the strictest case (COPPA). A
      middle tier, where the athlete acts and a guardian approves or is told, is worth considering.
    - At the threshold, former guardians lose automatic access, and nothing becomes public by default.
  - **Already on our side:** `entries` reference `profile_id`, not a household, so the log follows the
    athlete. **Not yet:** custom movements (`movements.household_id`, `schema.ts:558`) and programs
    (`program_blocks.household_id`, `schema.ts:790`) belong to the household, so "take your history"
    must decide what happens to the movements that history names. After a rename (`MOV-1`) a log
    still holds the name it was logged with, while the household's screens show the current one, so it
    must also decide which name a moved history shows.
  - ⚠️ **What AUTH-1 keeps open, from 1c on.** None of these costs work today. Each is a thing not to
    do, so that this row stays an additive change rather than a rewrite of the auth boundary:
    1. **The principal is a login, never a profile.** Add no column that ties a profile to a login, and
       nothing that assumes a profile can never have one.
    2. **Every access decision still goes through `getHouseholdScope()`** (enforced by
       `packages/db/src/scope.test.ts`), so a guardian or athlete-self grant later widens one function.
    3. **AUTH-1 state D (two memberships throws) is a Beta 0 invariant, not the model.** Nothing outside
       the resolver may rely on "one household per person".
    4. **Nothing pins an athlete to a household:** no key, unique index or cache key built on
       `(household_id, profile)` that moving a profile to another household would break.
    5. **No age-based permission logic** (`profiles.kind`, `profiles.birthdate`) in any auth chunk. The
       age policy arrives with this row, in one place.
       🔴 **And so does the BIRTHDAY ITSELF — asked during `PROF-1` a-r, 2026-11-07, answered here.**
       `profiles.birthdate` exists (`schema.ts`) with **zero readers and zero writers**, and
       [notice.md](./privacy/notice.md) currently tells people _"there is no age and no date of
       birth"_ and explains the empty column. So the first write is not a form field — it is a **new
       category of personal data about a minor**: the notice bullet becomes false, the inventory and
       the retention table each owe a row, and the regulatory floor rises (a date of birth is what
       makes COPPA's under-13 tier knowable, and what turns a name from "Kid 1" into a person).
       ⚠️ **Nothing in the app needs it yet, and that is the point.** `kind` already answers the one
       behavioural question there is — _does this profile read the household's program_
       (`readsHouseholdProgram`) — and **supervision is answered by `household_members.role`, not by
       age**: the authority model decided 2026-11-06 is _anyone in the household records and
       corrects; the owner decides who belongs to it_. Holding a child's date of birth to re-derive
       an answer two shipped mechanisms already give is storage with no consumer.
       **So: this row owns it, and the ordering is ADR → age policy module → first write.** Adding
       the field to a-1's add form instead would scatter the policy into a form, which is exactly
       what keep-open item 5 exists to prevent.
       _2026-11-17 (maintainer):_ **a birthday and a gender are not collected in Beta 0 or in
       Beta 1; the maintainer revisits both after Beta 1.** When they are revisited, start from the
       feature that would use the value and from its coarsest form: a birth year or an age group
       before a date; sex or gender identity chosen by what the feature needs, with "prefer not to
       say". **A muscle body map, when it is built, is not that feature:** its figure (a female
       or a male drawing) is a per-athlete display choice on the add and edit athlete form, worded
       as a choice of figure, and it is explicitly not a sex or gender field. A display preference
       is still a new per-athlete value, so its plan owes the privacy lens and a check against
       these six items. The map has no row yet: it needs its own plan, a UX panel, and one shape
       per muscle of `MUSCLES` (`packages/shared/src/catalog/vocabulary.ts`), which is why that
       list is held stable.
       _2026-12-16 (maintainer):_ **only adults hold accounts, and every athlete is 13 or older.**
       Each adult will tick "I'm 18 or older, and everyone I add will be 13 or older", its version
       and time stored (decided, not built). **The tick is a statement an adult makes, not age-based
       permission logic:** nothing is allowed or refused by age, and it adds no age check to any auth path, so
       this item holds. `kind` keeps `kid` and `adult`, now meaning 13–17 and 18 or older, and no
       birthday or age is collected.
    6. **Household roles stay a shared const plus a CHECK** (1b's role list), so adding `guardian`
       later is an additive expansion.

    A plan for AUTH-1 1c, or any later auth chunk, answers these six in its review-response log.

  - **Two rules the maintainer has already set for this row** (2026-11-19, in the orchestrator's
    chat, on FAM-1's export follow-up). Each is a requirement, not a design:
    - **Who may export.** "They can only export their own data, if they are an adult, otherwise
      refuse unless it's the owner". Once a login can be linked to its own athlete, an adult member
      exports their own athlete's data and nothing else, any other login that is not the owner's
      is refused, and the owner exports everything. **Until then only the household's owner
      exports**, and every other login is refused (FAM-1's export follow-up, lane E; built in #670, 2026-11-19).
      ⚠️ "If they are an adult" is a permission that turns on age, which keep-open item 5 keeps
      out of every auth chunk until this row. So the adult half arrives **with** this row's one
      policy, never before it, and this row must say what makes a login an adult's and which
      athlete is its own.
      **This row also owes the words in the app** where a login that is not the owner's has no
      export control: until a member login exists, the privacy notice is the only place that says
      so, as it does since #670 (2026-11-19).
      `SETTINGS_COPY.ownerOnly` is the likely pattern.
    - **Bodyweight, feeds and sharing.** "Shouldn't any member of the household be ok to see it?
      This shouldn't go on a child's feed but and adult could choose to publish." Inside the app,
      any member of the household may see a weigh-in. **Bodyweight never appears on a child's
      feed.** An adult may choose to publish their own. No feed exists and none has a row yet;
      SOCIAL-1, PUB-1 and any row that adds a feed or a way to publish take this rule, and their
      plans say how they keep it.
  - **Owed to the add-athlete form when `kind` gains an effect** (lane B, from FAM-1 15 PR 2,
    2026-11-19). The form asks Child or Adult, says the answer is permanent, and since 15 PR 2
    says nothing about what it changes, because today it changes nothing a person can see. The
    first row that makes `kind` matter (the export rule above, bodyweight on a feed, anything
    for children only) adds one neutral line to that form saying what the answer changes.
  - **Depends on** AUTH-1, and comes **before** COACH-1, SOCIAL-1 and PUB-1, which need the same
    relationship. Birthdate is the most sensitive field this app would start using, so the
    `privacy-reviewer` and `security-reviewer` lenses apply to every PR, plus a legal check before
    launch.

- **TIMER-1 — an interval timer for EMOM and Tabata, readable from across the room.** _(maintainer,
  2026-10-24, not scoped.)_ A phone or tablet propped up on the gym floor runs the workout, so nobody
  has to watch a clock or count rounds. A rough spec, to refine when it is scoped:
  - **The screen:** the current movement, large, with the time left in the interval. The next movement
    sits below it, and the round count (`Round 3 of 8`) is always shown. Work and rest differ by colour
    **and** by a text label, never by colour alone. The layout works at 360px and fills an iPad.
  - **Before each interval:** a short lead-in shows the coming movement and announces it out loud,
    so the athlete is in position when the clock starts.
  - **Sounds:** a cue when a round begins, a cue when it ends, and a 3-2-1 countdown before each
    interval ends, then a buzzer. Plus a mute switch, and vibration where the device supports it.
    Nothing depends on sound alone.
  - **Formats first:**
    - **EMOM:** every minute on the minute, for _n_ minutes. One movement, or a list that rotates by
      minute. The rest of each minute is rest.
    - **Tabata:** 20s work and 10s rest, 8 rounds by default, all editable.

    Both are settings for **one interval engine**, which later covers circuits, timed rounds and the
    rest timer between sets. ⚠️ **So a per-exercise rest timer is THIS row, not a new one**
    _(2026-11-13)_ — it is the same engine with a one-interval setting, and filing it separately
    would buy a second implementation of the thing this row exists to build once.

  - **Shape:** a pure sequence builder (format + settings → an ordered list of intervals: label,
    movement, duration, and kind: prepare, work or rest) with unit tests, and a screen that only plays
    the list. Time comes from elapsed wall-clock time, not from counting ticks, so a slow phone does not
    drift. The screen asks the device to stay awake while it runs. Sounds are generated tones, so there
    are no audio files to ship. Announcements use the device's speech synthesis, and fall back to the
    tone and the screen when no voice is available. Audio starts from the Start tap, because mobile
    browsers allow sound only after a tap. A run needs no server call, so it keeps going offline.
  - **Logging:** finishing a timer may **offer** a pre-filled entry (rounds and duration) that the
    athlete confirms. It never writes on its own, and it carries no load.
  - **Open:** a web page cannot keep sounding once the screen locks, which is a known web limit and a
    reason the native apps matter later; whether a timer can be saved into a program's workout (after
    V1-22 and PROG-1); which voice to use.
  - **Gated on nothing** for a timer with typed-in movement names. Choosing movements from the catalog
    uses PICK-1. **Owes** a plan and a full UX panel (a new screen) when scoped.
  - **To refine next, with BLOCK-1** _(maintainer, 2026-12-01)_: one timer the whole app shares, not
    one per screen. It opens on its own, from a workout's superset group, and between sets as the rest
    timer. Two formats join EMOM and Tabata:
    - **Timed stations:** back-to-back movements of a set length each (six 30s stations, say), with
      the next one's name called out as each starts, then a prescribed rest between rounds.
    - **Timed pairs or combinations:** a fixed work time per movement (60s), a few rounds of each
      combination, and a set rest between combinations.

    Formats chain into one session (a Tabata, rest, then an EMOM). The open question for the
    refine: whether the format lives on a workout's group, so that rotation and blocks are not
    designed around it later.

- **BLOCK-1 — a training block that runs for set weeks, with week-by-week changes.** _(maintainer,
  2026-12-01, not scoped; to refine with TIMER-1 before the G2 spec.)_ A coach runs a programme for a
  fixed number of weeks, not an endless repeating week: a start and an end date, workouts that
  alternate by odd and even week, round or set counts that change week to week, and a deload week.
  - **Today's workaround:** two programs (odd and even weeks), swapped by hand each Monday, and the
    round count edited each week.
  - **Progression is written by a person, week by week.** An algorithm may later suggest a change,
    and a person confirms it; it never authors a load (the inviolable rule).
  - **Touches:** rotation (gate 2, out of scope for gate 1), ASSIGN-1's dated weekdays, TGT-1's
    per-athlete targets, and TIMER-1's formats. Owes a `refine-idea` session, then its place in the
    G2 spec.

- **FUEL-1 — logging what an athlete ate and drank.** _(captured 2026-11-13, not scoped.)_ The
  maintainer wants meal and water logging after the core — streaks and history — is in place. It is
  **Block 2** on [roadmap.md](./roadmap.md)'s long arc.
  - **The easy half:** this is a new `activity_type` over a schema already built for typed
    quantities (ADR 0004). Water is a quantity with a unit; a meal is a label plus optional
    quantities. No new shape is needed, which is why it fits where it does.
  - 🔴 **The hard half, and the reason this row exists rather than a one-line "add food":** food
    data about a minor is a **new category of personal data to hold**, with a different sensitivity
    from a rep count. It pulls in the privacy inventory, a retention answer and a line in the
    published notice — and, near an athlete who cuts weight, it is adjacent to disordered-eating
    territory, which is a product-safety question before it is a schema one. The repo's standing
    rule applies with force: the model may classify or extract, a human decides.
  - **Owes** a privacy-lens review on its plan, an inventory update in the same PR, and a decision
    on whether anything here is ever shown to anyone but the athlete and their guardian.

- **PROGS-1 — the screen that lists an athlete's programs.** _(captured 2026-11-13, not scoped.)_
  `CLONE-1` and `RETIRE-1` both assume a list of programs exists to clone from and to archive
  within; neither row owns **the screen**. It needs one-line summaries, duplicate and archive, and
  it is the natural home for `RETIRE-1`'s archived set. Queries largely exist; the design does not.

- **PROGS-2 — a program's summary line: how long it takes, and what it works.** _(captured
  2026-11-13, not scoped.)_ "How long is this?" is the question a parent actually asks, and
  estimated duration is answerable from the prescriptions. **Muscles worked is not**: it needs the
  equipment and primary/secondary-muscle columns that [`CAT-3`](#cat-3) adds, so this row is gated
  on `CAT-3` and should not be attempted before it.

## DX — agent & developer tooling ([skills index](../.claude/skills/README.md))

Tooling that makes each PR cheaper and safer to produce. It sits outside the product priority order
above; the skills index holds the smaller items.

- **DX-1 — `@claude review`: the `review-pr` skill, on request, in CI.** A writer comments `@claude
review` on a PR and gets one verified P0/P1/P2 review comment. Subscription auth; never automatic;
  advisory, never a required check. [Plan](./plans/dx-1-claude-review.md) (engineering panel rounds
  1–2: 4 + 1 blocking → redesigned as a read-only model job + a model-free post job; PR review on
  #176 resolved). **Implemented in #185. Dormant by choice (2026-09-30):** Ray reviews from
  Claude Code at the desk (the local `review-pr` skill does the same review with no secret), so
  `CLAUDE_CODE_OAUTH_TOKEN` is deliberately unset. To activate: [runbook](./runbooks.md), then the post-merge
  injection smoke (plan, tests 3–5) is the acceptance gate. #179's `.claude/settings.json` would have
  tripped the plan's blanket settings guard, so #185 pins that file by hash instead (plan, D1).
  While dormant, a `gate` job skips the review job and the PR gets a dormant notice
  ([plan](./plans/dx-1-gate-dormant-review.md), 2026-12-11).
- ✅ **DX-2 — changelog fragments: no shared insertion point.** Every PR inserts its changelog entry at
  the top of `docs/status.md` → Changelog, so every merge re-conflicts the other open PRs (all seven
  on 2026-09-30). One file per change in `docs/changelog/`. ✅ **Implemented in #190:** `status:check` requires a
  fragment on product branches once `docs/changelog/README.md` is in the branch (so a legacy branch
  meets the rule when it merges `main`), and fails any branch that adds to the frozen status.md or
  skills-README history. [Plan](./plans/dx-2-changelog-fragments.md) (two engineering panel rounds:
  the guard detects DX-2 from the working tree, so a conflicted keep-mergeable merge can't slip through).
- **DX-3 — `screenshot:ephemeral` silently captures a stale build.** It reuses `apps/web/.next`
  whenever a `BUILD_ID` exists; only `--build` forces a rebuild. On #180 that posted a screenshot of
  copy the PR had already changed, and it was caught only by a reviewer reading the image. **Fix:** record
  the commit (plus a dirty-tree flag) the build came from, and rebuild when it differs from `HEAD`.
  Add a `docs/lessons.md` entry. Small; no plan needed.
- **DX-4 — the main-checkout guard blocks harmless variable-named commands.** #179's `PreToolUse` hook
  denies any command whose name comes from a variable or `$(…)` in the main checkout. That's right for
  git, but it also blocked a read-only `gh pr checks` polling loop and a `for w in …; git worktree remove`
  cleanup loop on 2026-09-30. It fails safe, but each false positive teaches agents the escape hatch.
  **Fix:** resolve the name when the loop's values are literal, or allow variable-named commands when no
  git/gh mutation can result. Self-tests for both loops. The guard is ~1,000 lines, so check the file-size
  rule first.
  ✅ **Done 2026-12-09** ([plan](./plans/td-narrow-main-checkout-guard.md)): the polling loop was an
  assignment after `do` read as the command name; a variable set in the command's opening assignments,
  and mentioned nowhere else, is now expanded where it is used. Self-tests for both loops.
- **DX-5 — nothing enforces the merge gates.** Verified via the API (2026-09-30): classic branch
  protection is **off**, and the only ruleset ("Protect Main") blocks deletion and force-push. So there are
  **no required checks** (a red PR can merge), no "require branches up to date" (a behind PR shows
  `clean`), and a direct push to `main` is possible. Separately, `skills:check`, `guards:test` and
  `status:check` ran only in local `pnpm verify`, never in CI (**fixed by (b), 2026-10-13**). Today the `review-pr` shipit bar is the
  only gate. **Fix:** (a) a repo-admin settings change
  (required checks: `quality`, `gitleaks`, and `e2e` once PR 28's soak ends; require up-to-date; a
  `pull_request` rule on `main`); (b) a CI change to run `skills:check`, `guards:test` and
  `status:check` (DX-2's guard), which needs its own plan and panel — **planned 2026-10-12:
  [dx-5b-local-gates-in-ci](./plans/dx-5b-local-gates-in-ci.md)**, reshaped by a five-lens panel. **The audit third of (b) is
  done** — SEC-5 wired `audit:check` into `quality` and carved its own self-test out of `guards:test`
  as a standalone step; **(b) deletes that step** when it wires `guards:test` properly, and could
  reasonably take `check-action-pins.test.sh` with it (offline, fixture-only, ~1s), which SEC-5
  deliberately left alone to keep to one concern.
  (SEC-2's `check-action-pins.mjs` already runs in `quality`; its self-test, in `guards:test`, does not.)
  Then update AGENTS.md's gate list, which #181 corrected to say "by convention", in the same PR.
  ✅ _(a) done 2026-12-01 (maintainer): the "Protect Main" ruleset requires a pull request (0
  approvals) and the `quality` and `gitleaks` checks. "Require branches up to date" is deliberately
  **off** (the maintainer's call: it would re-run CI on every merge to `main`; `keep-mergeable`
  covers it by convention), and `e2e` stays optional until PR 28's soak ends._
- **DX-11 — model & effort policy per agent, committed in frontmatter** ([plan](./plans/dx-11-agent-model-effort.md),
  panel round 1: 4 lenses, 2 blocking → accepted; round 2 clean). All eight reviewers pin
  `fable`/`high`, `fact-sheet` pins `haiku`/`medium`; the frontmatter is the policy and Claude Code
  reads it on every spawn. **Acceptance:** every `.claude/agents/*.md` declares explicit `model` +
  `effort`; downscales are annotations on `plan-with-panel`'s tables; panel logs record per-lens cost.
- **DX-10 — `AGENTS.md` on a diet: rules stay, stories move** ([plan](./plans/dx-10-agents-md-diet.md),
  panel round 1: 4 lenses, 3 blocking → all accepted). The contract every session and subagent loads
  is 6,565 words, a third of it incident narrative that already lives in lessons, tech-debt, the plans
  and the skills. **Acceptance:** every removed block is a row in the plan's move table with a
  destination a reviewer can open; every phrase another file cites still resolves; the
  unwired-rehearsal warning and the preview-isolation fact each appear once; `wc -w` ≤ 4,000.
- **DX-8 — every root `pnpm` script passes when its filter matches nothing.** 🔴 Found 2026-10-06
  while reviewing DX-7 (#244). `pnpm --filter <name> <script>` prints _"No projects matched the
  filters"_ and exits **0**, so a root script whose package is renamed, moved or mistyped reports
  success without running. Measured on the pinned pnpm (`package.json:5`, 11.13.1):
  `pnpm --filter @mat-plan/nope typecheck` → exit 0.
  **Blast radius is every gate that runs through the root scripts**: `lint` (`package.json:15`),
  `typecheck` (`:16`, now two filters after #244), `test` (`:17`), `db:verify` (`:22`) and `build`
  (`:13`). Four of those are `pnpm verify` steps and `ci.yml`'s `quality` gates, so **`pnpm verify`
  would print a green run for a check that executed against nothing** — exactly
  [tech-debt](./tech-debt.md)'s _"a green check that proves nothing, which is strictly worse than no
  check, because it is trusted."_ Nothing in the repo asserts a filter matched.
  ⚠️ **Not hypothetical for long:** #244 widened `typecheck` to a second `--filter` on
  `@mat-plan/db`, so a rename of that package now silently drops the DB half of the typecheck gate
  while the step stays green.
  **Fix (measured, one line):** `failIfNoMatch: true` in `pnpm-workspace.yaml` — a missing filter
  then exits 1 and a real filter still resolves normally. `--fail-if-no-match` is the per-invocation
  form. Prefer the config key so a new root script inherits it instead of having to remember the flag.
  **Acceptance:** a root script whose `--filter` matches no project exits non-zero, proved by a case
  that exercises a deliberately wrong filter — the gate has to be seen red before it is trusted.

- **DX-7 — `packages/db/scripts/**` is typechecked by nothing.** 🔴 Found 2026-09-30 while writing
  V1-24 PR 1c. `pnpm typecheck` is `pnpm --filter web exec tsc --noEmit`, and `apps/web/tsconfig.json`
  is the **only** tsconfig in the repo — its `include` is relative to `apps/web`, so `verify.ts`
  (3,388 lines), `migrate.ts`, `seed.ts` and `corrections/` are never checked. `tsx` strips types
  without checking them, so a type error there surfaces as a runtime failure against a real database.
  An ad-hoc `tsc` over that directory found **3 pre-existing errors** in `verify.ts`
  (`:1882,:1883,:1947` — `weight` missing from a set literal) plus 1c's own tautological `assert`,
  which is how the gap was noticed. **Fix:** a `packages/db/tsconfig.json` and a root `typecheck` that
  runs both projects, then fix what it finds. Small, but it is a gate that does not exist where the
  DB proofs live. ✅ **Implemented in #244:** `packages/db/tsconfig.json` covers `src/**` and
  `scripts/**`, and the root `typecheck` now chains a `typecheck` script in each project — so the
  `pre-push` hook and CI's one `pnpm typecheck` step both widened with it, no workflow edit needed. The
  gate found **12** errors on its first run, not 3: the 3 missing `weight` keys (drifted to
  `:1908,:1909,:1991`) plus **9** `insertBodyweightEntry(db, …)` calls handing a `PgliteDatabase` to a
  parameter typed `Executor` (a node-postgres handle) — every other call in the file already used the
  `asPg` cast declared at `verify.ts:83` for exactly that. Both fixes are shape-only; `db:verify`
  passes unchanged. ⚠️ **Still open, deliberately out of scope:** `packages/shared` and
  `packages/engine` have no tsconfig (checked only transitively, via the app's imports), and **linting
  still stops at `apps/web`** — the other half of the 2026-09-30 baseline's seed #4.

- **DX-6 — recent changelog fragments in the SessionStart briefing.** Agents used to see recent work by
  reading the top of the status.md changelog, which DX-2 froze. The hook
  (`.claude/hooks/session-context.mjs`) prints the "Where we are" pointer and open PRs, not what just
  merged. **Fix:** add the last ~5 lines of
  `git log origin/main --diff-filter=A --format='%cs %s' -- docs/changelog/`, with a hook self-test.
  Small; no plan needed.

- **DX-14 — ideas adapted from an open-source agent-skills collection.** _(maintainer, 2026-11-14.)_
  We evaluated [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (MIT) skill by
  skill against ours. It is **not installed**: about ten of its skills duplicate stronger, repo-specific
  ones here, and its conventions (`tasks/plan.md`, `SPEC.md`) would fork ours. These are adapted, in our
  own words and format, as small PRs. The first two before FAM-1's code steps:
  1. **Prove-it for fixes.** A `fix` PR includes a test shown failing on the parent commit.
     Nothing asks for this today. It goes in the
     [definition of done](./definition-of-done.md) and in `review-pr`'s tests dimension.
  2. **A clean console in `ui-screenshot`.** A capture fails on any console error or warning, so
     hydration warnings on the phone-first builder can't slip through.
  3. ✅ **`refine-idea`** (skills backlog #5; [skill](../.claude/skills/refine-idea/SKILL.md), 2026-11-14): before a spec, ask one question at a time, each with a
     proposed answer; stop for an explicit yes; end with a "Not doing, and why" list. It is how product
     decisions such as the streak rule were actually settled.
  4. ✅ **`doubt-check`** (skills backlog #4; [skill](../.claude/skills/doubt-check/SKILL.md), 2026-11-14): for a decision made mid-implementation, a fresh reviewer
     gets the artifact and its contract, **never the author's reasoning**; three rounds at most. It
     reuses the existing lens agents. Panels review plans and `review-pr` reviews diffs; nothing
     reviews a call made halfway through a migration.
  5. **A routing guard for skills**, with a self-test: trigger phrases mapped to the skill they
     should start, failing on a miss or a collision. It also trims the descriptions that are step
     lists, and gives each skill an exit checklist.
     - ✅ **5a** ([plan](./plans/dx-14-5-skill-routing-guard.md), 2026-11-14): `skills:check` fails
       when one skill's quoted trigger reaches another's trigger clause, or a description is over 500
       characters or quotes no trigger. Measured then: "shipit" / "ship it" split between
       `keep-mergeable` and `ship-pr` (now `keep-mergeable`'s, by the maintainer's call), and four
       descriptions over 500 characters.
     - ✅ **5b** (2026-11-14): every skill ends with a `## Done when` checklist drawn from its own steps,
       and `skills:check` refuses a skill without one.
  6. ✅ **`write-spec` additions** ([skill](../.claude/skills/write-spec/SKILL.md), 2026-11-14):
     - an "assumptions I'm making" block;
     - a **delta spec** for changing a shipped spec;
     - a **launch and rollback** section for milestone specs, which the club pilot needs.
  7. ✅ **Small folds** (2026-11-14):
     - in `start-task` and `plan-with-panel`: "flag it as unverified when the pinned docs don't
       cover it", which closes skills backlog #3;
     - in `add-server-action`: force an error and find it in Sentry;
     - in `review-pr`: a finding names the fix, the author's evidence gets checked, and an
       unmeasured performance claim reads "not measured";
     - in `ship-pr`: a handoff checklist when a session ends mid-task.

  8. ✅ **`write-spec` learns to split a milestone into lanes.** _(maintainer, 2026-11-14;
     [plan](./plans/dx-14-8-write-spec-lanes.md), shipped 2026-11-14.)_
     - **Chunk 0 is a contract PR:** zod schemas, named fixtures, and the list of tests not yet
       written. It is real code, reviewed by the lenses.
     - **A Lanes section:** per lane, the globs it owns, the contract it reads, its fixtures and its
       exit.
     - **Integration slices:** thin first, then widened, never a sprint at the end.
     - **A guard** with a self-test fails when two lanes' globs overlap
       ([parallel-work.md](./parallel-work.md) gate 1, made mechanical).
       FAM-1 is the first user ([lanes](./milestones/fam-1-family-program.md)).
  9. **Lanes stay parallel once they run.** _(maintainer, 2026-11-14;
     [the five risks](./parallel-work.md#once-lanes-run-what-turns-them-back-into-one-queue).)_
     - ✅ **The guide gate learns that the most specific owner wins** ([plan](./plans/dx-14-9-most-specific-owner.md),
       2026-11-14). **Narrowed by the maintainer, 2026-11-14:** a narrower **directory** entry
       displaces a broader one, and an exact-file entry still adds, so `writers/hide.ts` and
       `writers/strength-session.ts` keep owing `write-path.md`. Before, a broad prefix such as
       `write-path.md`'s `packages/db/src/writers/` claimed every new subdirectory, so a guide per lane
       ([the rule](./features/README.md#guides-for-work-run-in-lanes)) relieved nothing.
     - ✅ **`write-spec`** (2026-11-14) asks for contract tests on both sides of each chunk-0 shape, against the same
       named fixture, and for a pending-column field when a lane needs a column chunk 0 missed.

  **Considered and skipped,** each with its reason, so nobody re-evaluates them:
  - context engineering: AGENTS.md, the feature guides and the SessionStart hook cover it;
  - frontend UI: `DESIGN.md`, the UX lens, `ui-screenshot` and the 360px rule cover it. Only the
    "design contract" line (the screen's job, primary action, required states, patterns to reject)
    goes into FAM-1's d3;
  - CI, git workflow, security, API design, deprecation, ADRs and simplification are all covered by
    stronger repo rules;
  - performance ledgers and constraint ratchets wait until there is a number to protect.

  A table of what was taken and why goes into [working-with-agents](./working-with-agents.md), with
  credit to the source. **Built in a separate thread.** Each item is a small `chore(dx)` PR; none
  needs a plan except 5 (a new guard).

- **DX-15 — the workflow, distilled: a portable skill pack.** _(maintainer, 2026-11-14.)_ The
  skills here encode how this repo plans and ships, but most of them assume its paths and commands.
  Another repo could adopt the method if the generic part were separate from the mat-plan part. Do
  that, **in this repo first**, as two layers:
  1. **A core of repo-agnostic skills**, one per stage of the loop:
     - `plan-release`: plan, prototype, feedback, sign-off, one release at a time;
     - `refine-idea` (DX-14.3);
     - `write-spec` with its contract PR, lanes and integration slices (DX-14.8);
     - `plan-with-panel`;
     - `doubt-check` (DX-14.4);
     - `ship-pr`;
     - `review-pr`, with the lens agents and their reporting contract;
     - `hold-the-bar`.
       Each core skill reads a small per-repo **config**: paths, gate commands, where plans and specs
       live. It must not hard-code them.
  2. **An adapter layer** that stays here: `db-migration`, `add-server-action`, `data-correction`,
     `ui-screenshot` and the config itself.

  **The rules that make it "battle-tested", each one checkable:**
  - ✅ **Every rule cites the incident that earned it,** as the skills already do by PR number. A rule
    with no incident is marked a hypothesis. **Shipped 2026-11-14** for each skill's Red flags, the
    scope the maintainer chose ([plan](./plans/dx-15-rules-cite-incidents.md)): 76 rules, 24 cited,
    52 `(hypothesis)`, and `skills:check` refuses an uncited one.
  - **The routing guard (DX-14.5)** and a **dry run per skill** are its tests.
  - **The method is written once, in [working-with-agents](./working-with-agents.md):**
    - the cheapest place to catch each kind of flaw: shape in a contract PR, behaviour in a
      prototype, mid-build decisions in `doubt-check`, implementation in review;
    - integrate first;
    - lanes split by contract.

  **Order exception** _(maintainer, 2026-11-14)_: the method doc and the incident audit are done now;
  the per-repo config and the core/adapter split still wait for the order below.

  **Order:** after DX-14's items land, and only once FAM-1's slice 1 has exercised the contract PR
  and the lanes. A method is packaged after it has worked once, not before. Packaging it as a Claude
  Code plugin, or in its own repo, is the last step.

- **DX-16 — lanes for a whole release, and a shape freeze before the contract.** _(maintainer,
  2026-11-14.)_ Two additions to the method DX-14 item 8 and item 9 built for one milestone.
  1. **Release-level lanes.** Once every row of a release is planned, one pass over all of them, not
     milestone by milestone: their file globs and guides intersected with `pnpm guides:check`'s lane
     guard, the cross-milestone seams named, and the order written down. Today `seed.ts` is already a
     three-way queue (OPS-2 PR 2, PRIV-3 PR 2, FAM-1 step 1) that no single milestone's lanes show.
  2. **A shape freeze between the approved prototype and the contract PR**, so the contract is
     derived from the prototype rather than redrawn, and changes little once lanes start:
     - **the prototype's data becomes the named fixtures**;
     - **a trace table:** every prototype interaction → action → writer shape → read shape → screen
       state. A row that does not trace is a gap;
     - **the unshown states:** every case the prototype never showed (empty, error, a past day, two
       programs on one day) gets a written decision and a fixture ([parallel-work.md](./parallel-work.md)
       gate 5, made concrete);
     - **a second opinion:** `doubt-check` hands a fresh reviewer only the contract and the prototype
       and asks it to build slice 1 (gate 2's handoff test);
     - **after the freeze,** a shape change goes through integration and is counted.
     - **a prototype-fidelity check** in every review round of the release: plans, specs, ADRs,
       contract PRs and UI PRs, against the release's accepted prototype
       ([prototypes README](./prototypes/README.md#the-accepted-prototype-for-each-release)). A
       fidelity reviewer joins `plan-with-panel` and `review-pr` for UI and schema work.
       Lands in `write-spec` (and `plan-release` under DX-15) with a dry run. **First user:** FAM-1, d3 then
       d2, with Beta 0's release-level pass once every Beta 0 row is planned. **Measured:** shape changes
       after the freeze, and where each flaw was caught. Needs a small plan (a skill change plus a check).

- **DX-17 — a commit or PR that still holds merge-conflict markers fails.** _(board, 2026-11-17.)_
  Twice (#437, #522) a merge committed its markers and every gate stayed green, because Prettier
  reflows a marker in a markdown table into rows and a blockquote, which `prettier --check` accepts.
  ✅ `.github/scripts/check-conflict-markers.mjs` runs on the index in pre-commit (before Prettier
  sees the file) and on every tracked file in `format:check`, so in `verify` and CI's `quality`; its
  self-test is in `guards:test`. Single concern, no plan (a guard script and its wiring).

- **DX-18 — heavy runs move to GitHub CI; the machine keeps one slot.** _(maintainer, 2026-11-17, via
  the FAM-1 board: "move everything heavy off of the local machine unless otherwise stated".)_ Several
  lanes ran `pnpm verify`, `e2e:local`, `db:mutations` and the pre-push hook on one machine. At a
  load average over 200, tests timed out and one lane's `pkill -f` probably killed another lane's run.
  The plan, as four PRs ([plan](./plans/dx-18-heavy-runs-to-ci.md)):
  - **1a:** a pre-push that runs only the tests a change reaches, plus the rule for when to run
    locally;
  - **1b:** a guard that blocks pattern kills, and a one-slot lock for heavy local runs;
  - **2:** `db:mutations` in CI, sharded and scoped, with run-only pillar scopes;
  - **3:** screenshots in CI on request.

  Planned and approved 2026-11-17 (five lenses). ✅ **1a shipped:** a push runs typecheck plus only the
  tests the change reaches (`pnpm test:changed`), and AGENTS.md has one rule for when to run locally. ✅ **1b (the guard) shipped; the slot follows after #554:** a hook denies
  `pkill`, `killall`, `fuser -k` and the broad `kill` forms in every directory
  (`.claude/hooks/guard-process-kill.mjs`). ✅ **2 shipped** (#675, #700, #704): the mutation proof runs in CI as
  four shards plus a total check (eight on `main` until 2026-11-19), every main run runs all of them (a burst of pushes coalesces to
  at most two runs since 2026-11-19), and
  `.github/scripts/changed-scopes.mjs` decides which heavy steps a pull request needs. `pnpm verify`
  becomes optional before a PR.
  **Follow-up, closed 2026-12-08** ([plan](./plans/dx-18-mutation-savings.md)): a catalog batch
  stops running the mutation proof on its PR while nothing in `packages/db` reaches the data (PR 1,
  #738); since #703 a `db:verify` proof does, so it runs. PR 2, a PR whose only trigger is a patch's
  target outside the packages runs just that patch, is not built: re-measured, it narrows no run.
  Skipping main's run after a PR proof is deferred, pending the maintainer.
  **Follow-up, 2026-12-16** ([plan](./plans/dx-18-affected-mutations-on-main.md), the maintainer's
  Ops improvements row 2): a push to `main` runs only the patches it can affect since the last full
  proof, by the pull request's own triggers, and a nightly scheduled run runs every patch.
  **Follow-up, 2026-12-22** ([plan](./plans/dx-18-mutations-on-database-prs.md), the maintainer's): a
  pull request runs the proof only when it touches the database layer or what runs it, on 8 shards;
  `main` proves the rest after the merge, on 4, and a full green proof there closes the red issue.

- **DX-18b — per-pillar test projects.** _(Deferred by DX-18, D9.)_ `pnpm test:pillar <name>`, and CI
  running only the affected pillars' vitest files. **Trigger:** CI's Test step passes 3 minutes (53s
  on 2026-11-17). First, `check-feature-guides.mjs`'s `owns:` parser must become an importable
  module. Projects are many-to-many plus a catch-all, never "exactly one".

- **DX-19 — one session per PR; status in files, not messages.** _(maintainer, 2026-12-03.)_ Two
  weeks of transcripts (2026-11-17 to 12-01) put 61% of model usage in long-lived lane and
  orchestrator sessions at a median 429k tokens of context per request, woken mostly by other
  sessions' messages and background notifications rather than by the maintainer. ✅ The session and
  messaging rules are in [parallel-work](./parallel-work.md) → "Once lanes run: sessions and
  messages", with pointers from AGENTS.md, `start-task` and `ship-pr` (since 2026-12-22 a session may
  ship more than one PR while its context lasts); `review-pr` records the reviewed
  SHA, treats an unfinished lens as incomplete, and re-reviews only the fix commits. Docs-shaped, no
  plan.

- **DX-20 — a PR whose description holds a Mermaid diagram that does not parse gets a red check.**
  _(board, 2026-12-05, after #916's sequence diagram did not render.)_ Every Mermaid block in a pull
  request's description is parsed by the Mermaid version GitHub renders with, on every PR event that
  can change it; a block that does not parse fails a check that names the block and the parser's
  message. ✅ `.github/workflows/pr-mermaid.yml` (advisory, its own workflow so a description edit
  re-runs it) runs `.github/mermaid-check/`, its own package with Mermaid pinned to GitHub's 12.3.0
  and a 7-day minimum release age. [Plan](./plans/dx-20-pr-mermaid-check.md), five lenses.
  Tracked docs are not checked yet ([tech-debt](./tech-debt.md)).

- <a id="dx-21"></a>**DX-21 — every Server Action is proved to refuse a bad body and to answer a
  replay the same way.** _(maintainer, 2026-12-17, Ops improvements row 9; split 2026-12-18.)_
  AGENTS.md makes four boundary tests mandatory for every mutating action; `WP-1`'s matrix ran two
  of them (unauthenticated, wrong owner) over every action, and the other two were written by hand
  for about half. ✅ **PR 1 (test-only):** the bad-body and replay rows over every action, a replay seam
  for setup, and the pinned lists in one file. ✅ **PR 2** ([plan](./plans/dx-21-action-checker.md)):
  `pnpm server-actions:check` in CI's `quality` (and from `main`'s copy in `verifiers`, not yet a required check)
  fails when an action is unlisted, exported in a form the matrix cannot read, or imports something
  nobody pinned; `test/action-wiring.test.ts` proves each module's test really calls the matrix.

- **PERF-1 — measure Web Vitals from real use, and budget the client bundle.** _(maintainer,
  2026-11-13; [principles](./principles.md) → Fast is a feature.)_ The budget (p75 mobile: LCP < 2.5 s ·
  INP < 200 ms · CLS < 0.1) is written in AGENTS.md and ADR 0001 but nothing measures it. **(a)** Land
  ADR 0001's deferred real-user monitoring exactly as its 2026-08-11 amendment requires: production
  only, gated through `lib/env.ts`, CSP updated. **(b)** A client-bundle size budget per route that
  fails CI when exceeded, so a dependency's cost is seen in the PR that adds it. **Before Beta 1.**
  Needs a plan (touches CI). **(b) is built** ([plan](./plans/perf-1-bundle-size.md)): the `quality`
  job's "Bundle size" step, `.github/scripts/check-bundle-size.mjs`; since 2026-12-11 it compares
  each PR with its base's build in the same run, not a committed baseline
  ([plan](./plans/perf-1-bundle-guard-vs-main.md)). A PR whose own code grows a row past the
  budget lands with the `bundle-growth-accepted` label and a line in its body naming that row and
  why ([plan](./plans/perf-1-bundle-growth-label.md)). (a) is still open.

- **PERF-2 — Lighthouse CI on the main app pages.** _(maintainer, 2026-11-13.)_ Lab scores for the
  pages V1-12 already scans with axe (`/`, Today, the routine editor), as a trend and a regression
  signal rather than a hard gate at first. **Before the club pilot.** Needs a plan (touches CI).

- **PERF-3 — a ✓ settles fast.** _(maintainer, 2026-11-25: "the logging pages must be lightning fast
  and reliable"; measured 2026-11-26.)_ A ✓ on a phone sits in its saving state for 0.65–1.4 s. Each
  ✓ re-renders the whole day page inside its response (≈ 17 sequential queries) and its
  `revalidatePath` then makes the router fetch every linked page again (≈ 16 requests). **Beta 0.**
  Three steps ([plan](./plans/perf-3-tick-latency.md)): **(1) built**: the row actions call
  `refresh()`, which ends the prefetch burst (#821); (2) measured 2026-11-29: the dashed look is the
  write, not the page re-render, so the maintainer re-ordered the rest
  ([plan](./plans/perf-3b-page-rerender.md) § Amendment): the set-card's tint and the workout's numbers
  follow the rows at the tap (1a, 1b), the write resolves the household once (2a, 2b), a tap during a
  save is kept (3), then the page's reads run together (4); the row-only design stays deferred to v1.5.

- **PERF-4 — explore where a CDN makes the app faster on a phone.** _(maintainer, 2026-11-26; an
  exploration, not yet a build.)_ Vercel already serves the app through its CDN, so the question is
  what more it could cache at the edge, and what that saves a phone on a gym floor. Start by measuring
  (PERF-1 (a) is the real-use source once it lands): which responses are cached today and which are
  rendered on every request. Candidates to check: the pages that read no household data (the landing
  page, the privacy notice, the sign-in shell); the movement library, which is the same for every
  household; and static assets and images. **The rule that bounds it:** per-household data is never
  cached across users (AGENTS.md → Server conventions, Cache), so anything behind sign-in stays
  dynamic. **Done when** a short write-up names each candidate, its measured cost today and the
  expected saving, and says which, if any, earn a PR. Not to be confused with the third-party CDN
  Clerk loads its sign-in code from, which is a supply-chain question (`docs/tech-debt.md`).

## BETA — share with other families ([milestone](./milestones/beta-1.md))

Rows the beta milestone needs that had no home. Order and exit criteria live in the milestone file.

<a id="beta1-g1"></a>

- **BETA1-G1 — the first invited family.** _(maintainer, 2026-11-30.)_ The engineering spec is
  [docs/specs/beta-1-g1-first-invited-family.md](./specs/beta-1-g1-first-invited-family.md): the
  data contract, acceptance criteria and chunk order for gate 1, split into G1a (the invite) and G1b
  (the weight work, right after). It covers parts of `ASSIGN-1`, `ONB-2`, `OPS-3`, `MOV-1`, `V1-32`
  and `CAT-3` A3, and sets the move reasons `MOT-1` will excuse with. Chunk 0's plan:
  [docs/plans/beta1-g1-chunk-0-contract.md](./plans/beta1-g1-chunk-0-contract.md). Chunk 1's plan (the G1a
  migrations): [docs/plans/beta1-g1-chunk-1-migrations.md](./plans/beta1-g1-chunk-1-migrations.md).
  Chunk 2's plan (the thin slice: a set keeps where its numbers came from):
  [docs/plans/beta1-g1-chunk-2-thin-slice.md](./plans/beta1-g1-chunk-2-thin-slice.md).
  Chunk 5a's plan (lane O):
  [docs/plans/beta1-g1-5a-onboarding-and-ops.md](./plans/beta1-g1-5a-onboarding-and-ops.md). L14's plan (the
  Today control on the day nav): [docs/plans/beta1-g1-l14-today-control.md](./plans/beta1-g1-l14-today-control.md).
  P1's plan (lane P: Put on asks for days):
  [docs/plans/beta1-g1-p1-put-on-days.md](./plans/beta1-g1-p1-put-on-days.md). Chunk 3a's plan
  (lane L, the day page's G1a screens in two seats): [docs/plans/beta1-g1-3a-day-page.md](./plans/beta1-g1-3a-day-page.md).
  P2's first plan (lane P: the Move day sheet):
  [docs/plans/beta1-g1-p2-move-day-sheet.md](./plans/beta1-g1-p2-move-day-sheet.md).
  P2b's plan (lane P: Move back, and the rows' "Moved" lines):
  [docs/plans/beta1-g1-p2b-move-back.md](./plans/beta1-g1-p2b-move-back.md).
  P3's plan (a missed workout moves from today's page):
  [docs/plans/beta1-g1-p3-missed-workout-sheet.md](./plans/beta1-g1-p3-missed-workout-sheet.md).
  Chunk 2w's plan (the contract owner's G1a writers, in thirteen PRs):
  [docs/plans/beta1-g1-chunk-2w-writers.md](./plans/beta1-g1-chunk-2w-writers.md).
  Its follow-up, the limit of 70 extras a day:
  [docs/plans/beta1-g1-2w8-extras-limit.md](./plans/beta1-g1-2w8-extras-limit.md); and a distance's unit:
  [docs/plans/beta1-g1-2w8-distance-unit.md](./plans/beta1-g1-2w8-distance-unit.md).
  Chunk 7's plan (the G1b migrations, in five PRs):
  [docs/plans/beta1-g1b-chunk-7-migrations.md](./plans/beta1-g1b-chunk-7-migrations.md).
  Chunk 8's plan (the movement library's half of the weight work, in six PRs):
  [docs/plans/beta1-g1b-chunk-8-catalog.md](./plans/beta1-g1b-chunk-8-catalog.md).
  Chunk 9's plan (lanes L and P, the G1b weights screens):
  [docs/plans/beta1-g1b-chunk-9-weights-screens.md](./plans/beta1-g1b-chunk-9-weights-screens.md).

<a id="beta1-g2"></a>

- **BETA1-G2 — three to five invited groups.** _(maintainer, 2026-12-23.)_ The engineering spec is
  [docs/specs/beta-1-g2-three-to-five-groups.md](./specs/beta-1-g2-three-to-five-groups.md): streaks,
  history, progress, programs that rotate, and roles, in nine chunks. It covers `MOT-1`, `V1-16`, `CLONE-1`,
  `RETIRE-1`, `TGT-1` and the roles half of `INVITE-1`. Chunk F0's plan (the contract and the prototype):
  [docs/plans/beta1-g2-f0-contract.md](./plans/beta1-g2-f0-contract.md). Chunk S1's plans, twenty pull requests:
  [each day's plan is kept](./plans/beta1-g2-s1a-days-kept.md), then
  [a number on Today](./plans/beta1-g2-s1b-number-on-today.md).
  Chunk S3's plans, twenty-four pull requests:
  [deleting, restoring and erasing](./plans/beta1-g2-s3a-delete-and-restore.md), then
  [History and what was forgotten](./plans/beta1-g2-s3b-history-and-old-days.md).
  [Chunk S4's plan](./plans/beta1-g2-s4-progress.md) (Progress and the export) and
  [S5's](./plans/beta1-g2-s5-last-time.md) (Last time and the note). Before any of its migrations,
  [CI runs the code in production against each one](./plans/beta1-g2-cd5-last-deploy-run.md) (CD5).

<a id="invite-1"></a>

- **INVITE-1 — a way for a stranger to ask in, instead of a door that only refuses.**
  _(Filed by the maintainer 2026-11-05, from the `AUTH-1` 1d PR 0 sign-in review.)_ Today `/sign-in`
  offers one control. A person who is not invited taps it, hands Google their email, name and profile
  picture, and is **then** refused — the disclosure lands after the irreversible step. Replace the
  dead end with an email capture: _ask to join_, held as a waitlist.

  **Start by reading the vendor, because this may be mostly a dashboard setting.** Clerk's access mode
  has three values and the third is **`Waitlist`** (`waitlist`), alongside `Open` (`public`) and
  `Invite-only` (`restricted`) — [runbooks.md](./runbooks.md), the AUTH-1 Clerk console checklist,
  which records the mode is **per-instance**. Clerk ships a `<Waitlist />` component, so the work may
  be a mode change plus a mounted component rather than a form, a table and an email path of our own.
  **Confirm against the installed version before planning anything**, not against its marketing page.

  🔴 **This is a privacy decision before it is a feature.** A waitlist means this app deliberately
  starts holding **strangers' email addresses** — the exact residual
  [runbooks.md](./runbooks.md) names as a `data-inventory.md` §7 re-review trigger when it warns that
  an unrestricted instance "means Clerk holds uninvited people's email addresses". Invite-only avoids
  that by refusing before anything is stored. So INVITE-1 owes, before any UI: what is stored and
  where (Clerk's waitlist vs a table of ours), how long it is kept, how someone withdraws, and what
  the notice says — on an app holding **minors' health data** in a **public repo**. Gets the
  `privacy-reviewer` lens.

  **Depends on** `AUTH-1` 1d (the gate is gone and `/sign-in` is the only door). **Not** a Beta 0
  blocker: the invited family can already get in, and shipping a dead end to strangers is the status
  quo rather than a regression.

  **Owed, with G2's in-app invites** _(maintainer, 2026-12-07,
  [plan](./plans/td-routine-editor-authz.md) § Owed; ⚠️ 2026-12-16: the in-app join moves to just
  after the invite, and joiners are owners, [G1 spec § Delta
  9](./specs/beta-1-g1-first-invited-family.md))_: an invited member gets every member right,
  editing any athlete's routine included. Members are adults today by who is admitted, not by a
  check, so the invite is where that is kept or changed: who an owner may invite, and what the
  invite tells them a member can change.

  **Owns the way forward from "No group for this account"** _(maintainer, 2026-12-22)_. Today a
  signed-in person whose account is in no group gets that screen. It offers Sign out and points to
  the privacy notice's address for help, and nothing on it can add the account (`NO_HOUSEHOLD_COPY`
  in `apps/web/components/onboarding/onboarding-copy.ts`). INVITE-1 replaces the
  dead end with **"join with your invite"** and, only if admission opens beyond invited emails,
  **"create a group"**. Two questions to answer in its plan:
  1. ✅ **Should the screen show which email is signed in?** Yes, shipped ahead of INVITE-1
     (2026-12-22): "Signed in as …" under the heading, read from Clerk's session in the browser
     (`apps/web/components/onboarding/signed-in-as.tsx`).
  2. **Should an invite link say which email it is for?** The link's invite knows the address. A
     forwarded link would show a stranger that address, so it would appear masked (for example
     `j•••@gmail.com`), if at all. Gets the `privacy-reviewer` lens.

<a id="onb-2"></a>

- **ONB-2 — a default program for new households: The Daily Five.** _(Filed by the maintainer
  2026-09-28; doses drafted by a model session, pending confirmation.)_ **Status: model-drafted
  definition, not yet confirmed — the maintainer (or a qualified coach) signs off each dose before
  it is seeded; the seed PR cites the sign-off.** Full definition, movement table, catalog additions
  and how-to copy: [programs/daily-five-default.md](./programs/daily-five-default.md). _(Beta 0.)_
  ⚠️ _Re-stated 2026-11-14 (maintainer): **Beta 1**, with the first invite — see
  [beta-1 → Beta 0](./milestones/beta-1.md#beta-0--the-maintainers-household). Was "(Beta 0.)"._
  ⚠️ _Re-stated 2026-11-30, from the [BETA1-G1 spec](./specs/beta-1-g1-first-invited-family.md)
  (D16, K11, O2, O5): at Beta 1's first gate The Daily Five is **a starter a household copies and
  can edit**, and there is no default program. **Still not confirmed.** The confirmation is the
  maintainer's, and it gates the PR that commits the starter (chunk 2w's `copyStarter`), the
  starter's first-run line and the invite. Where the text below says "seeded" or "written at
  household creation", read it with this._
  ✅ _2026-12-01 (maintainer): **CONFIRMED**, all eight items and the finisher, with the neck
  isometric front and back only (4 × 10 s). The starter PR cites
  [the definition](./programs/daily-five-default.md)'s sign-off._

  ⚠️ _2026-11-28 (maintainer): a candidate **adult** starter_ for the re-scoped ONB-2 (2–3 curated
  starters, tried as an editable copy; [beta-1](./milestones/beta-1.md) item 3). **ROOM-3**, from
  "ROOM Strength v0.1", a bodyweight program under review: three non-consecutive days a week (workouts
  A, B and C, seven slots of two sets each), 30–50 minutes, a floor and a wall, a pull-up bar optional.
  Effort is set by reps in reserve and no weight appears anywhere, so it seeds as prescriptions with no
  targets, as the Daily Five does. Before it can ship:

  - **Sign-off.** The source is marked "proposed, not approved for publication", reviewed only by its
    author, and carries no licence statement. The Daily Five's sign-off rule applies, and the source
    document is not committed.
  - **Adults only**, by its own statement. It sits beside a youth starter, never in place of one.
  - **Catalog.** About 22 of its ~90 named exercises have no movement, several of them in ROOM-3's own
    days (the self-resisted pulldown, row and curl, the manual lateral raise, the elbow-drive row, the
    long-lever bridge). A `CAT-3`-style batch comes first.
  - **What the builder cannot express yet:** rep ranges ([TGT-1](#tgt-1)), its 12-week phases, and "any
    three non-consecutive days, resume in sequence", which a calendar-indexed week does not do. The
    starter's shape is a fixed Monday/Wednesday/Friday week.

  ROOM-6, the same program's six-day track (106 sets a week), is not a starter.

  ONB-0 establishes that a brand-new household's first screen is **the maintainer's family's routine**. That is one
  of two shapes: `routine_config` is an ordered list of activity keys; a **program** is
  `program_blocks → prescriptions → prescription_targets`. A stranger needs a neutral default of
  **both**, or their first screen is still the maintainer's family's day. **ONB-2 is the program half.** It is
  derived from a research pass (youth resistance-training guidance, injury epidemiology,
  distributed-practice literature) rather than from the maintainer's household — that provenance is the point.

  **Why it seeds clean: prescriptions with NO `prescription_targets`.** Per-athlete loads live in
  targets (`prescriptions` has no load column); a neutral default has none to write because it does not
  know the athlete. `BW` comes from the movement and durations ride in `target_reps` with
  `unit_default: sec`. A fresh household renders from prescriptions alone, via `programDayRows`' LEFT
  JOIN (no target → null load). **The default is per household**: blocks are household-scoped, so an
  athlete added to an existing household gets that household's program, not this one.

  **Shape:** "Daily Five" → slug `daily_five`. Eight prescription rows (~8–10 min): 4-way neck
  isometrics, submaximal pull-ups + dead hang, submaximal push-ups (`push-ups` — the existing slug), a
  squat → deep-hold → Cossack flow, hollow-body hold, side plank. Bodyweight only; every item has a
  stated fallback, logged as the movement actually done (`dead_hang`, `inverted_rows`). The finisher
  (15 penetration steps) is the routine's `shot` check-in, not a prescription. Six movements are
  catalog additions, and `hollow-body_hold`'s shared unit default changes to `sec` (a guarded
  correction or migration, since the seed never updates an existing row).

  **Scheduling — decided: the A/B stopgap** _(maintainer, 2026-09-30)_. No `daily` role exists and Today's
  role is global A/B parity, so the same rows are seeded under **both `strength_a` and `strength_b`**.
  No new role, no CHECK migration, **no SCHED-1 dependency** — ONB-2 stays in Beta 0. Accepted
  consequences: CSV `session_type` alternates `strength-a` / `strength-b` by day (no `daily-five`
  value); the program runs every day (under parity there is no program rest day); the real
  per-household daily role is deferred to SCHED-1 (Beta 1), which can migrate these rows later.
  **Constraints:** never add it to `PROGRAM_SEED` under the maintainer's household (it would replace YDP on both
  roles); the A and B copies drift under a one-sided V1-22 edit; a later single-role block alternates
  with it; programs on other roles never reach Today. **The rows are written at household creation**
  (TEN-1/AUTH-1 or ONB-0's first run), not by `seed.ts`.

  **The load-bearing constraint: no set ever goes to failure.** In Beta 0, ONB-2 is **fixed,
  signed-off doses + the write at household creation + first-run copy that says it**; nothing yet
  enforces it. **Deferred with the engine (post-beta):** the per-movement tap (Too easy / Just right /
  Too hard), the ramp and its ceilings — computed deterministically (`packages/engine`, golden
  vectors), never by an LLM. No max testing anywhere.

  **`sprawl-to-stance` is held back** _(maintainer, 2026-09-28)_ — the sixth movement of the full Daily Six
  and the first graduation unlock; the cost (competency coverage 8/8 → 6/8, the only item that raises
  heart rate) is recorded in the program doc.

  **CSV:** strength-log only today, since prescribed push-ups and pull-ups are movement entries; routing
  them to `calisthenics-log` is an open decision (it needs a calisthenics export and a per-program
  rule, because the maintainer's household already writes `pull-up` to strength-log). Contract:
  [csv-export-contract.md](./csv-export-contract.md).

  **Dependencies:** ONB-0 is **done** and shipped the first-run surface — but ⚠️ **it did NOT ship "a
  neutral routine that includes `shot`"**, which this line used to assume. ONB-0's neutral default is
  `['strength']`; `shot` is reachable only as `checkin:brush_teeth:shot` (whose group label is the very
  string ONB-0 existed to get off a stranger's screen), and the `shots` activity sits outside
  `CHECKIN_FIELDS`' render scope on purpose. **So ONB-2 owns both halves:** the render-scope change that
  gives `shot` a neutral home, and the one-line edit to `NEUTRAL_DEFAULT_KEYS` that admits it. ONB-2
  must also decide whether its prescribed push-ups / pull-ups co-exist with the calisthenics check-in
  counters — **CAT-1 says they must not**, which is why ONB-0 left them out of the default; **V1-27** (every row prescribes `sets`, so with V1-27
  open a partial set blocks submit on every movement); the catalog additions and the hollow-body
  change; the dose sign-off; a UX panel before implementation (the first-run copy). No GAP-3 unit work
  is needed: everything is `BW` or seconds.

  **Open questions for the maintainer:** audience — tuned for **youth wrestlers ~8–14** with a parent present; if
  mat-plan will serve high-school and open wrestlers, onboarding needs an age gate. **One rule stays
  hard at every tier:** never substitute a loaded wrestler's bridge for the neck isometrics.
  ⚠️ _Closed 2026-12-16 (maintainer):_ **the age-gate question is closed by the audience direction.**
  Every athlete is 13 or older and only adults hold accounts, so no age gate is built. The Daily Five
  stays the default starter. Its doses were confirmed 2026-12-01 for ages 8–14; a sign-off for teens and adults is owed.
  The finisher is stored as the routine's `shot` check-in but reaches **no CSV** until the
  exporter writes check-in rows (the checkins export is header-only today).

- **OPS-1 — previews hold neither production data nor production credentials.**
  [Plan](./plans/ops-1-preview-isolation.md). Every Vercel preview got the prod `DATABASE_URL`
  ([deploy.md](./deploy.md)) — and in fact every _other_ production credential too, including the
  access-gate code. Previews get a seed-only database (never a branch of prod, which would clone every
  family's data), the Preview scope holds no production secret (separate Clerk dev instance, Upstash,
  Sentry DSN), and Vercel's fork-PR protection is verified on. _(Beta 0.)_

  ✅ **DONE 2026-10-09** (repo half #261; dashboard half executed by the maintainer, closed out in
  this row's closeout PR). The repo refuses to boot or migrate against a database that disagrees
  with its environment (`packages/shared/src/db-environment.ts`), `pnpm preview:check` verifies the
  Vercel scopes, and `migrate-preview.yml` migrates the preview estate and now **fails** if its secret
  is missing. Executed via **[runbooks.md](./runbooks.md) → OPS-1**:
  - a separate seed-only Neon project, `mat-plan-preview`;
  - Vercel's Production, Preview and Development scopes split (12 records, one scope each);
  - two Upstash databases, preview and production. **Production had none until this run**, so the
    gate's limiter had been failing open in production, despite the docs calling it rate limited;
  - fork-PR protection verified, and Vercel Authentication turned on for previews;
  - **440** preview deployments purged (each still held the production credentials) and the
    production gate code rotated;
  - `pnpm preview:check` exit 0.

  The Neon production password rotation was **skipped by decision**: the repo has never had a fork PR,
  and only the maintainer has used the app or held Vercel access. Runbook step 7 now makes rotation
  conditional on a real leak path. The preview database, seeded before the OSS-1 rename merged, was **reset
  2026-10-09** (database recreated, re-seeded by the workflow) and now holds only the role-named
  fixtures.

  ⚠️ **The row's own wording missed the biggest part, found by the PR's security panel.** Vercel
  injects env values at **build time**, so re-scoping the project does nothing for previews that
  already shipped: **100 publicly-listed preview URLs were live, each holding the production database
  string and the production gate code.** Runbook step 7 purges them and rotates both credentials.
  **Rotation is not retroactive** — a credential that was ever in a build stays in that build.

- **OPS-2 — split the seed: reference data for prod, fixtures for dev/CI.** `migrate.yml` seeds prod on
  every push; the seed writes the maintainer's family with public fixed UUIDs and re-creates them if deleted, and
  expands ramp targets over every kid in the database. Split into `seedReference` and `seedFixtures`;
  keep `PROGRAM_SEED` reaching prod until V1-22; scope ramp targets by household. _(Beta 0.)_
  ⚠️ _2026-11-14:_ removing `PROGRAM_SEED` from production (the OPS-2 plan's Q3) is proposed as
  [FAM-1](./milestones/fam-1-family-program.md) step 1, right after this row's split.
  ⚠️ _2026-11-16:_ FAM-1 step 1 (#432) does it **without waiting for this split** (the FAM-1 plan's
  D10): from that PR the production seed no longer writes the program, existing rows stay, and only
  the test and preview seeds write it, behind `SEED_FIXTURES`. \"Keep `PROGRAM_SEED` reaching prod
  until V1-22\" above no longer holds.
  **Planned 2026-11-13, refreshed 2026-11-16 onto #432 and 2026-11-17 onto `CAT-3`** ([plan](./plans/ops-2-split-the-seed.md)),
  approved 2026-11-18. **PR 1 is merged and applied** (#592, 2026-11-18; lane A): `seedReference` / `seedFixtures`, the ramp expansion
  deleted, the `units` lock fixed, and `migrate.yml` reading a renamed secret, `PROD_DATABASE_URL_UNPOOLED`. Two PRs: 1 moves the seed household and its three fixture profiles under #432's
  `fixtures` branch and takes the ramp expansion out of production, so production's `db:seed` writes
  reference data only, and replaces both runbook preconditions that wait on OPS-2 with a check run
  before each deletion; 2 soft-deletes the fixture athlete `PROF-1 b`'s seed put in production. Decided
  2026-11-16: no tombstones; the fixture athlete is soft-deleted; the ramp expansion is deleted.
  2026-11-17: for the seeded household, `CAT-3`'s fresh start (K7) replaces SEC-6's re-key, and PR 2
  is unnecessary once it has run. **PR 2 is retired** _(2026-11-18,
  [`priv-3-guarded-deletion.md`](./plans/priv-3-guarded-deletion.md))_: the fresh start runs before
  anything else could use it, and after it the fixture athlete does not exist.
- **OPS-3 — restore one household from backup, rehearsed.** The runbook's restore section is a TODO.
  Per-household restore (branch → extract → copy) plus a deletion ledger, because a whole-database
  point-in-time restore rolls back other families and un-deletes deleted ones. One drill; delete the
  drill branch. _(Before the first outside invite. Moved off Beta 0's path to the family's trial week
  by the maintainer, 2026-11-18; the precondition below stands for any outside family's data.)_
  **Planned** ([plan](./plans/ops-3-restore-drill.md), 2026-12-08): the plan, then the restore tool,
  then one drill in production on a throwaway household (created, deleted, restored, bound and
  deleted again), then its dated record.

  **The deletion ledger is now defined** — `PRIV-1` was its first writer, so it specified it rather
  than naming an artifact that did not exist:
  [runbooks.md](./runbooks.md) → "The deletion ledger" has the location (**outside git and outside the
  restorable database**), the field list, and its own retention. **Inherit that shape; do not invent a
  second.** The invariant `OPS-3` owes it: **a per-household restore replays the ledger before the
  data is served**, or a restore silently resurrects a household that asked to be deleted.

  ⛔ **`OPS-3` is now a precondition of the first real household deletion**, not just an exit
  criterion. Until a per-household extract exists and has been rehearsed once, a mistaken or
  fraudulent deletion is **not practically recoverable** — the restore branch `PRIV-1`'s procedure
  holds is a whole-database copy, so using it would roll back every other family
  ([priv-1 plan](./plans/priv-1-privacy-review.md) → review log S-N1).

  **Two locations, not one, since OPS-1.** The deletion ledger must walk the production Neon project
  **and** `mat-plan-preview`, which holds the seed's fixture profiles plus whatever any preview wrote
  ([service-setup.md](./service-setup.md) → "Where personal data lives"). The preview copy's deletion
  path is cheap and complete — delete the project; it rebuilds from `db:migrate` + `db:seed` in
  minutes — but it has to be _in_ the ledger, or it is the copy a request misses.

- **TEN-1 — household scoping through one DAL seam, proven.** ✅ **DONE 2026-10-08**, all four chunks
  ([plan](./plans/ten-1-household-scope.md)): 1a (`households.synthetic`, dark), 1b (the seam and the
  gate), 1c (DAL-2's tail), 1d (the guards, the corrections, the catalog verdict, the docs). A
  `cache()`d `getHouseholdScope()` is the one place that derives a household from a request; every DAL
  read and write resolves it there and passes it into `packages/db` through **one** named predicate
  whose `scope` parameter is required and positional, so a missed call site is a compile error. The
  hand-written count is **zero**, and two structural guards keep it there
  (`packages/db/src/scope.test.ts` for the type's containment, `apps/web/lib/dal/scoped.test.ts` for
  the DAL's call sites, two enumerated exceptions and no more). `db:verify` proves in **both**
  directions that a second household cannot read, write, correct or export the first's data, and
  `pnpm db:mutations` runs ten committed patches that must each turn it red — `01`–`06` from TEN-1
  and TEN-2c, `07`–`09` from `AUTH-1` 1b, `10` from 1c-4.
  **[ADR 0006](./decisions/0006-household-addressing.md)** was chunk 0 — ✅ Accepted (option A,
  session-only) _(the maintainer, 2026-10-07; #252)_. **Folds in DAL-2.** AUTH-1 replaces only
  `getHouseholdScope()`'s body. ⚠️ **It buys _consistent scoping_, not authorization** (AUTH-1's), and
  it could not cover `movements` — see TEN-2. _(Beta 0.)_
- **TEN-2 — custom movements per household. 🔴 IN BETA 0, by TEN-1's recorded verdict (2026-10-08).**
  🔴 **STATUS, and this row is one of the two homes for it** (the other is
  [data-inventory.md](./privacy/data-inventory.md) §4; everything else in the tree points here rather
  than restating it): **`movements.household_id` EXISTS (TEN-2a, migration `0015`) and IS LIVE as of
  TEN-2b** (migration `0016`, merged 2026-10-10) — `findOrCreateMovementId` takes a `HouseholdScope`
  and resolves **global-first**, `seedProgram` reads the global namespace only, and the FK is
  `VALIDATE`d. ✅ **Two of the three defects below are CLOSED**: a session write the seam refuses now
  leaves its row in the **caller's own** namespace (garbage, not a cross-tenant write), and the other
  household's Today card can no longer render it — `seedProgram` **refuses** loudly instead.
  ✅ **The DENIAL window is CLOSED as of TEN-2c** (migration `0017`, merged 2026-10-12): the
  non-partial `movements_slug_unique` forbade two households a row for one slug, so the second
  household to type a name was handed the first's row via a `23505` fallback — chosen over failing a
  child's session write. The constraint is gone, each household holds its own row, and the fallback is
  **deleted as of TEN-2d** (migration `0018`, merged 2026-10-13), which also `VALIDATE`d the end-state
  CHECK — the arc's only scan of real production rows.
  🔴 **The READ leak's RESIDUAL is structurally open, but measures EMPTY.** Every `movements` row
  sitting at `household_id IS NULL` that is not a curated catalog row is still resolved by global-first
  for **every** household. Dropping the UNIQUE only _permitted_ two namespaces; **`TEN-2c-1`** (the
  split backfill) is what moves such rows out of the global one, and `0017` only stops the set growing,
  via `movements_global_row_has_pattern` (`NOT VALID` in `0017`, `VALIDATE`d by `TEN-2d`'s `0018`).
  🔴 **The census, run 2026-10-13 against production:** 35 `movements` rows — **35 global, 0
  household-owned**, and all 35 global rows are exact members of `MOVEMENT_SEED_PUBLIC_IDS`, so **0**
  non-curated global rows, **0** `TEN-2c-1` input, **0** `TEN-2b-2` input, **0** pre-flight (d) rows
  (0 `entries`, 0 `prescriptions`), **0** global rows with `pattern IS NULL`. `0 household-owned` means
  **nobody has ever typed a free-text movement name in production** — every log resolved to a curated
  row, so **the hazard was latent for the whole arc**. That is not the same as the work being
  unnecessary: the defect was reachable the moment a second household existed, which is exactly what
  the invite creates. ⚠️ **A dated zero is not an invariant** — `TEN-2c-1` re-measures before the
  invite (see its row).
  ⚠️ **TEN-2b measured a price TEN-2a had asserted away:** that fallback leaves a cross-household
  `entries.movement_id`, which **aborts the household-deletion procedure** (`23503`). `schema.ts` no
  longer claims the reference is _"prevented by construction"_, and `runbooks.md` pre-flight (d) now
  carries a repair step. ⚠️ **TEN-2b deferred two items with new rows: `TEN-2b-1` and `TEN-2b-2`.**
  ✅ **The NAMED INVITE PRECONDITION _"no second household between TEN-2b's deploy and TEN-2c's"_ is
  DISCHARGED.** It was not a leak caveat but a **cross-household denial primitive**: with global-first,
  household A typing a novel name inserted `(household_id = A, slug = 'x')`, and B typing the same name
  then violated the still-live non-partial `movements_slug_unique`, so `23505` propagated out of
  `findOrCreateMovement` and **B's session write failed, permanently, for any name A typed first**. The
  window was **structural** — it could not be resequenced away (dropping the constraint in 2b fails
  every write from code deployed before 2b; moving the writer into 2c just moves the boundary) — so the
  control was the sequencing rule plus 2b's `23505` fallback, which degraded the denial into the
  pre-existing read leak. `0017` removed it structurally, and it was never reachable in production (the
  scope resolver threw on a second live household — removed at 1c-4). ✅ **`TEN-2d`'s `VALIDATE` — the arc's only
  mechanical production-side gate, and the last invite precondition this arc owned — is DISCHARGED**
  (`0018`, 2026-10-13; its blocker count was measured zero first, so it could not wedge). What the
  invite now waits on is **`AUTH-1`** and the self-serve step
  ([beta-1](./milestones/beta-1.md)), plus `TEN-2c-1`'s re-measure.
  TEN-1 chunk 1d **proved**, in both directions against a real database, that one household is handed
  another's row; that whoever types a name **first** pins that slug's `name` / `is_bodyweight` /
  `unit_default` for everyone, including on the other household's own correctly-scoped Today card;
  and that a session write the household seam **refuses** has already committed the caller's text — a
  cross-tenant _write_ primitive surviving its own refusal. **That primitive does not need a second
  household:** _(historical: that DAL is deleted, LEGACY-1 C1)_ `logStrengthSession` ran `findOrCreateMovementId` _before_ `writeStrengthSession`'s
  in-transaction profile resolve (`apps/web/lib/dal/entries.ts`; the order was pinned by
  `entries.test.ts`), so any gate-holder's session write, even one the write core then refuses for
  any reason, commits its catalog text. TEN-2 may move the find-or-create inside the transaction,
  after the profile resolves. Expand (nullable `household_id` + partial unique indexes) → move every
  slug conflict target and lookup onto them → contract (drop the global UNIQUE) → split the residual
  out of the global namespace → `VALIDATE` and delete the fallback. **FIVE rows, settled at TEN-2c**
  (`2a`, `2b`, `2c`, `2c-1`, `2d`); each carries a migration or a correction, so each needs its own
  plan and panel. ✅ **FOUR have landed** — `2a` (`0015`), `2b` (`0016`), `2c` (`0017`), `2d` (`0018`);
  the fifth, **`2c-1`, is a measured no-op on current data and stays open as a conditional**:
  re-measure immediately before the invite, implement only if non-zero. `TEN-2b-1` closed as
  overtaken (LEGACY-1 C1); `TEN-2b-2` is re-scoped and waits for a boundary plan.
  **Its deadline is [beta-1](./milestones/beta-1.md)'s invite, not AUTH-1's merge:** nothing could serve
  two households before AUTH-1 (the resolver threw on a second live household — removed at 1c-4), so
  the window opens the moment household #2 exists. Evidence, the alternative considered and the recommendation:
  [TEN-1's plan](./plans/ten-1-household-scope.md) → "1d as built — the catalog verdict". _(Beta 0.)_
- **TEN-2a — expand: `movements.household_id`, nullable, shipping dark.**
  [Plan](./plans/ten-2a-household-movements.md) _(Beta 0; TEN-2's first of three; seven-lens panel —
  10 blocking + 25 substantive findings reconciled, 7 pushbacks)._ **🔴 The design question is
  SETTLED:** `household_id` is **nullable forever** — `IS NULL` means _reference data owned by no
  household_, so **2c does NOT contract to `NOT NULL`**; it contracts to a `NOT VALID`
  `CHECK (household_id IS NOT NULL OR pattern IS NOT NULL)` plus an exact set-membership proof. A
  household **cannot** shadow a seeded movement because the resolver is **global-first** (the only
  writer cannot author `pattern` / `unit_default`, so a household row would always be strictly
  worse) — ⚠️ which is the **opposite** of what this backlog's TEN-2b row said, and 2a rewrites it.
  **Measured against production:** all 35 `movements` rows are the 35 const seed rows by `public_id`
  identity — **zero app-authored rows exist**, so the whole arc carries no existing-data risk.
  ⚠️ **"Custom" is NOT a `SEED_PUBLIC_ID_PREFIX` prefix test** (that prefix is the _global_ seed
  namespace, shared by every seeded table) — it is exact membership in `MOVEMENT_SEED_ROWS`.
  Two things the row did not predict: this PR's FK would **abort the household-deletion runbook**
  (`23503`, measured), and the **2b→2c window is a cross-household denial primitive** that cannot be
  resequenced away — so "no second household between 2b and 2c" becomes a named invite precondition.
  Add the column plus the two partial unique indexes that will replace the global
  `movements.slug` UNIQUE. No reader, no writer, no behaviour change: the global UNIQUE stays, so
  every deployed `ON CONFLICT (slug)` keeps its arbiter.
  **How the indexes get built — settled as option (b):** plain `CREATE UNIQUE INDEX`, not
  `CONCURRENTLY`. The transaction-stripping runner [AGENTS.md](../AGENTS.md) describes **does not
  exist** (`scripts/migrate.ts` is drizzle's stock migrator), a `CONCURRENTLY` statement inside a
  drizzle migration fails at runtime with `25001`, and **no gate catches it** —
  `require-concurrent-index-creation` is excluded repo-wide and `assume_in_transaction = true` tells
  Squawk the opposite. 35 rows, under a 5 s `lock_timeout`, with the reasoning in the migration header.
  **No inline `-- squawk-ignore`**: `0012` creates an index on the same argument and carries none, the
  rule is off so the gate will not ask, and an inline ignore in a file nobody may edit would
  **pre-exempt** exactly the statements that should be re-reviewed if the rule is ever enabled.
  ⚠️ **The FK ships `NOT VALID`** (Squawk, measured: 0 issues `NOT VALID`, 2 warnings validated) and
  **2b runs the `VALIDATE CONSTRAINT`** — AGENTS.md's split-across-PRs rule, with the validation
  landing in the PR that first writes a non-NULL value. `db:verify` asserts `convalidated = false`,
  which is the **only** thing that catches the hand-edit being lost on a rebase; **2b flips that
  assertion to `true`**, turning a prose reminder into a red build.
  ✅ **2a owned the tripwire it fired.** `db:verify`'s structural assertion
  (`packages/db/scripts/verify.ts` → _"TEN-1 1d: `movements` has NO household_id column"_) and
  `packages/db/scripts/mutations/README.md`'s paragraph naming it are **rewritten, not deleted**: the
  column exists, is nullable, and nothing has written it. 1d's leak assertions and mutation patch
  `04-slug-is-not-the-arbiter` are **untouched and still green/RED respectively** — the verdict does
  not flip here.
  **The backfill's terms are settled in the plan** (open, from #269's review): a row is **app-authored**
  iff its `public_id` is **not in `MOVEMENT_SEED_ROWS`** (exported once as `MOVEMENT_SEED_PUBLIC_IDS`;
  cross-check `pattern IS NULL`); a custom row **nothing references** is **hard-DELETEd** by a 2b
  correction, not tombstoned; and 2c picks a shared row's keeper by **earliest referencing row** across
  `entries` ∪ `prescriptions`, ties broken on the household's **`public_id`**.

- ✅ **TEN-2b — the writer is scoped: find-or-create resolves global-first, per household.**
  [Plan](./plans/ten-2b-scoped-movement-lookup.md) _(Beta 0; TEN-2's second; **merged 2026-10-10**;
  seven-lens panel — 13 blocking + 27 substantive findings reconciled, 6 pushbacks)._
  `findOrCreateMovementId` takes a `HouseholdScope` and resolves **GLOBAL-FIRST**: `slug` against
  `household_id IS NULL` → that row; **only then** `(scope, slug)`; **only then** insert
  `(scope, slug)`. `seedProgram` resolves the **global namespace only** — one line, and the
  slug-keyed map's last-row-wins hazard dies structurally. Migration `0016` runs
  `VALIDATE CONSTRAINT`, flipping `db:verify`'s `convalidated` assertion `false` → `true`, which is
  how TEN-2a turned "do not forget the VALIDATE" into a red build. The `findOrCreateMovementId`
  allowlist entry is **gone** (its dead-entry assertion forced it) and
  `movements-household-is-dark.test.ts` is **deleted**.
  ✅ **Two halves of 1d's verdict closed, and both are asserted rather than claimed:** a refused
  session's committed row lands in the **caller's own** namespace (garbage, not a cross-tenant write),
  and a prescription can no longer resolve another household's movement — `seedProgram` **refuses**
  loudly, so 1d's poisoned-Today-card assertion is **inverted**, not deleted.
  🔴 **The verdict stays `LEAKS`, and patch `04` stays RED — by arithmetic, not preference.** The
  non-partial `movements_slug_unique` means **at most one row per slug exists in the whole table**, so
  two households cannot both hold one: the only reachable outcomes are "B is handed A's row" (the
  leak, via the `23505` fallback) and "B's write fails forever" (the denial). ⚠️ Patch `04` was
  nevertheless **REGENERATED** — same break, same `.expect`, new context — because its hunk used the
  signature this PR rewrote, so `db:mutations` would have failed `patch does not apply` rather than
  reporting RED. Regenerated ≠ rewritten ≠ retired; retiring it is 2c's.
  🔴 **The fallback's PRICE, measured and now a committed assertion:** it leaves a cross-household
  `entries.movement_id`, so `runbooks.md` step 11 aborts `23503`. TEN-2a's _"prevented by
  construction"_ claim in `schema.ts`, `runbooks.md`, `SECURITY.md` and `notice.md` was **false** and
  all four were corrected; pre-flight (d) gained a repair step (repoint to a clone — **never**
  `SET NULL`).
  🔴 **The seed's shadow guard shipped, and the hazard was not what the row predicted.** Postgres
  infers **both** arbiters for `ON CONFLICT (slug) WHERE household_id IS NULL`, so a global-UNIQUE
  collision is **absorbed** and the curated row is _never inserted_ while `db:seed` reports success
  (measured). The symptom is **silence, not a duplicate**, so the guard is the only detector. It is
  **non-wedging** (detect → omit only the shadowed rows → seed everything else → throw last) because
  `migrate.yml` seeds production on every push; recovery is a new `runbooks.md` heading, and the
  refusal names **seed slugs only** (a public const) because that log is world-readable _(since
  `CAT-3` A2-i, 2026-11-19, the report is counts only: a slug a household also holds says what they
  typed)_.
  🔴 **NO BACKFILL — moved to TEN-2c, deliberately.** Six reasons, five measured: it is vacuous in
  production (zero app-authored rows); it **makes the 2b→2c window worse** (assigning a shared row to
  one household forces every other onto the fallback, manufacturing the cross-household references
  that abort deletion); it duplicates 2c, which must compute referencing-households-per-movement
  anyway; `profiles.household_id` is nullable so an orphan-profile reference mis-assigns the row; a
  **soft-deleted** reference strands a row at `household_id IS NULL` forever; and it rewrites
  ownership with no dry run, where AGENTS.md channels such edits into `db:correct`.
  ⚠️ **TEN-2c inherits from this PR:** the verdict flip, patch `04`'s retirement, the backfill (with
  **one** definition of "referenced" shared with `TEN-2b-2`'s hard `DELETE` — live references attribute
  ownership, any reference makes a row non-orphan), _"logs the count"_ rather than per-row, and the
  deletion of the `23505` fallback + `MOVEMENT_SLUG_UNIQUE_CONSTRAINT` + `db:verify`'s fallback test.
  ⚠️ **Two acceptance sentences this row used to carry were rewritten by the plan, not quietly
  dropped:** `programDayRows` gets **no** read-path predicate (2a settled the reference as
  writer-enforced; a predicate would make a card vanish, and in `export-month` would silently drop a
  month of CSV), and the backfill's _"logs each one"_ became a count, for privacy.

- ✅ **TEN-2b-1 — CLOSED as overtaken (LEGACY-1 C1, 2026-11-21).** Its creator, `logStrengthSession`,
  is deleted, and its ordering test was retired deliberately with a record in `entries.test.ts`. The
  live creator, `newItem`, creates in one transaction and refuses before it inserts. The reasoning is
  the [LEGACY-1 plan](./plans/legacy-1-retire-strength-path.md)'s "The rows this settles". The
  original row follows.
  **TEN-2b-1 — move find-or-create inside `writeStrengthSession`'s transaction.** _(Beta 0; deferred
  from TEN-2b, which is where the reasoning lives.)_ Today `logStrengthSession` resolves every
  movement **before** the write core opens its transaction, so a session the household seam refuses
  has already committed its catalog text. **TEN-2b defused the cross-tenant half** — that row now
  lands in the caller's own namespace, where `runbooks.md` step 11 removes it — so this is **garbage
  collection, not an isolation fix**, which is why it is its own row rather than a blocker.
  It needs `writeStrengthSession` to take movement **names** instead of resolved ids (a write-core
  contract change), serializes the current `Promise.all`, widens the session transaction's lock
  footprint, and **flips `apps/web/lib/dal/entries.test.ts`'s pinned ordering assertion** — which is
  the only test in the repo proving the catalog write commits before the transaction opens, so it
  must be changed deliberately, never deleted.
  ⚠️ **And since V1-22 chunk 2 (#367) it must move a SECOND reader with it.**
  `writeStrengthSession` now calls `prescribedSnapshotsFor` **before** its transaction, from
  `args.movements.map((m) => m.movementId)` (`packages/db/src/writers/strength-session.ts:318-327`):
  taking names instead of ids leaves that call nothing to read, so the snapshot read moves inside too,
  and the point-in-time semantics acceptance 9 asked for move with it. `db:verify`'s chunk-2 writer
  block is the gate — probed 2026-11-11 by emptying the id list, which failed at `verify.ts:4830`.
  🔴 **And it is strictly harder than it looks:** inside the transaction the `23505` fallback can no
  longer catch-and-re-query, because a failed statement aborts the transaction (`25P02`) and would
  kill the whole session write. This PR owes a `SAVEPOINT` — the mechanic `verify.ts` already
  documents for `expectRejectedBy`. **Ordered BEFORE `TEN-2b-2`** (TEN-2a's correction rule (d)).
  ⚠️ _2026-11-19 (maintainer):_ **overtaken.** [`LEGACY-1`](#legacy-1) retires this write path after
  FAM-1 and closes this row. FAM-1 12f PR 3 leaves the path with no caller, so this row is not built
  in the meantime.

- **TEN-2b-2 — the orphan-row correction: a custom movement nothing references.** _(Beta 0; deferred
  from TEN-2b.)_ ⚠️ **RE-SCOPED, NOT BUILDABLE AS WRITTEN (LEGACY-1 C1, 2026-11-21; the maintainer
  deferred the boundary to this row's own plan, 2026-11-20).** `TEN-2b-1` closed as overtaken, so the
  ordering this row waited on is gone. Its predicate is wrong now: `newItem` deliberately commits a
  household movement that no workout uses yet. The picker lists it and the item cap counts it, so
  "nothing references it → hard DELETE" would delete items a person made on purpose. Its plan must
  first fix a boundary, for example rows created before the FAM-1 12f PR 3 deploy (the last moment
  the legacy creator could run), or close the row in favour of an in-app item removal. The original
  text follows. 1d's surviving-refusal primitive creates exactly these. The row is **removed, not
  assigned**, and it must be a **HARD `DELETE`**: the registry's only delete precedent is a **soft**
  one, and a tombstoned app-authored row still occupies its slug in a namespace whose resolver has no
  `deleted_at` filter, so it would be handed back forever. Justified by `corrections/README.md` rule 8.
  Four rules it needs that do not exist yet: **(a)** it is a **second** sanctioned deletion — rule 8
  scopes the exception to a PRIV-1 household deletion, so extend it or write a sibling; **(b)** neither
  the dry-run output nor the committed `Applied` table may carry the row's `name` or `slug` —
  uncontrolled household free text, `public_id` plus counts only; **(c)** do **not** rest the
  justification on "unattributable" — with one live household and a `created_at` the owner is
  inferable; it is **no purpose, no scope, nothing references it**; **(d)** the count is **re-measured
  immediately before the invite**, because "zero" is a dated fact, not an invariant.
  ⚠️ **It must share ONE definition of "referenced" with TEN-2c's backfill** — TEN-2b measured the
  trap: if tombstones are ignored, a row referenced only by soft-deleted entries looks unreferenced and
  this hard `DELETE` then hits `23503` on the surviving tombstone's FK. The shape TEN-2b recommends:
  **live** references attribute ownership; **any** reference, tombstoned included, makes a row
  non-orphan. ⚠️ Until it lands, `data-inventory.md` §8 records such rows as kept **indefinitely**,
  owned by this row — not unowned.

- ✅ **TEN-2c — contract: drop the global `movements.slug` UNIQUE. This closes the cross-household
  DENIAL window, NOT the read leak.** _(Beta 0; TEN-2's third of five; **merged 2026-10-12**.)_
  📋 **Plan: [plans/ten-2c-drop-global-slug-unique.md](./plans/ten-2c-drop-global-slug-unique.md)** (2026-10-11) — six-lens panel, 17 blocking findings reconciled, 4 pushbacks, plus a round-3 re-review that caught a half-fix. ⚠️ **This row's ORIGINAL title — _"this is where the leak closes"_ — was the mis-attribution the plan retracts**, and it is retracted here: the drop closes the **denial** primitive; the **read** leak's residual closes at `TEN-2c-1`.
  ✅ **RESULT:** migration `0017` dropped `movements_slug_unique` and added `movements_global_row_has_pattern` `NOT VALID`, so two households each hold their own row for one slug and the `23505` fallback is unreachable (deleted at `TEN-2d`); `db:verify` now proves `runbooks.md` pre-flight (d) reads **ZERO** across `entries` **and** `prescriptions` and that step 11's `DELETE FROM movements` **completes** instead of aborting `23503` — both inverted, not retired, with `db:mutations` 6/6 RED; the seed's shadow guard **inserts and warns** instead of filtering and throwing; and a **report-only** correction (`movements-ownership-2026-10-11`) counts what `TEN-2c-1` / `TEN-2b-2` / `TEN-2d` still owe, aggregate counts only. **The split backfill moved OUT to `TEN-2c-1`** and the `VALIDATE` + fallback deletion to `TEN-2d`, which is why TEN-2 is **five** rows. ⚠️ **[notice.md](./privacy/notice.md) needed no edit** — its _"while the catalogue is still being separated… a name that another household typed first is still shared with yours"_ remains true of the pre-2b rows until `TEN-2c-1`.
  ⚠️ **The row below describes the work AS PLANNED; the split-backfill and `VALIDATE` paragraphs are
  `TEN-2c-1`'s and `TEN-2d`'s, kept here as the reasoning they inherit.**
  🔴 **What TEN-2b handed this row, beyond what was already here.** (i) **The backfill**, moved here
  with its reasoning — and it owes **one** definition of "referenced", shared with `TEN-2b-2`'s hard
  `DELETE`: TEN-2b measured that a row referenced only by a **soft-deleted** entry otherwise strands at
  `household_id IS NULL` forever, and that `profiles.household_id` being nullable lets an
  orphan-profile reference mis-assign a row. (ii) **Deleting the `23505` fallback** in
  `writers/movement-catalog.ts`, the `MOVEMENT_SLUG_UNIQUE_CONSTRAINT` const, and `db:verify`'s
  fallback + price assertions — all three become dead or red the moment the constraint goes, and the
  `expectRejectedBy(MOVEMENT_SLUG_UNIQUE_CONSTRAINT, …)` calls are the **forcing** artifact: they
  redden 2c's own build, which is the feature. (iii) _"Logs the count"_, not per-row (privacy).
  (iv) The last deferred catalog-verdict copy: `docs/decisions/0006-household-addressing.md` —
  `SECURITY.md` and `beta-1.md` were paid off by 2b instead.
  ⚠️ **And the thing 2c must not repeat:** `tech-debt.md` predicted "2b and 2c each edit two files, not
  twelve" and 2b edited about a dozen, because **a pointer that embeds the status clause is not a
  pointer**. Budget for the sweep. With the global UNIQUE gone a second household can hold its own row for
  a slug, so this PR carries the proofs: TEN-1 1d's `db:verify` catalog verdict flips from
  _"LEAKS"_ to _"isolated"_, both directions, and **mutation patch `04-slug-is-not-the-arbiter` is
  rewritten or retired** — its job is to prove the global slug _is_ the arbiter, which stops being
  true here. **Separate PR and separate deploy from 2b**, because code deployed before 2b still says
  `ON CONFLICT (slug)`, and that needs the global UNIQUE as its arbiter: drop it while that code is
  live and every free-text movement write fails. `AGENTS.md`'s deploy order puts a contract after the
  app that stopped depending on it. Dropping a constraint deletes no data, so this is not gated on
  `OPS-3`'s restore drill; cut a Neon **restore branch** before it anyway, per `AGENTS.md`'s
  rollback rule. **The split backfill lives here, after the drop:** for each custom row 2b left at
  `household_id IS NULL` because more than one household references it, the original row is
  **assigned to one** referencing household and a clone is made for **each other** household (legal
  only once the global UNIQUE is gone), with that household's `entries.movement_id` and
  `prescriptions.movement_id` repointed to its clone. Afterwards **no custom row has
  `household_id IS NULL`**, so the global fallback reaches seeded reference rows only; `db:verify`
  asserts that, and it is part of the verdict flip. If 2b logged no shared rows, this step is a no-op.

  🔴 **2c contracts to a `CHECK`, NOT to `NOT NULL`** — settled by
  [TEN-2a's plan](./plans/ten-2a-household-movements.md). `household_id IS NULL` is a **value**:
  reference data owned by no household. `NOT NULL` would assert that some household owns `Box Jump`,
  and a sentinel "global" household to satisfy it would put a fiction in the table that every scoped
  query then has to exclude. The end-state invariant is **`household_id IS NULL` ⟹ the row is a seeded
  catalog row**, and it gets **two layers**: (1) declared in the database as
  `CHECK (household_id IS NOT NULL OR pattern IS NOT NULL)` added **`NOT VALID`**, `VALIDATE`d in the
  PR **after** (`TEN-2d`; settled — TEN-2 is **five** rows) — every seeded movement has a non-NULL `pattern`
  and `findOrCreateMovement` can never write one; and (2) proved in `db:verify` as exact set membership
  in `MOVEMENT_SEED_PUBLIC_IDS`, which is the precise invariant the CHECK only approximates. ⚠️ The
  CHECK **cannot** land before 2c: today's `findOrCreateMovement` writes `household_id NULL` with no
  `pattern`, so it would `23514` on the live write path.
  ⚠️ **2c also owes a dry-run `db:correct` reporter runnable against PRODUCTION**, because the
  invariant is otherwise only ever observed on PGlite fixtures — `db:verify` never runs against prod,
  so it holds against nothing there: not a hand-typed `UPDATE`, not a correction, not the operator.
  **The clone rules, so the split is deterministic.** The original goes to the household with the
  **earliest** referencing row across `entries` ∪ `prescriptions` (`min(created_at)`), ties broken by
  the household's **`public_id`** (lexicographic) — **never** a raw internal `household_id`
  (`corrections/README.md` rule 3; and ties are realistic — `created_at` is identical within a seed
  batch, and a v1.5 sync flush writes many entries under one `now()`). _Earliest_ rather than _most
  references_, because "whoever types a name first pins the slug" is already the de-facto rule. Every
  other referencing household gets a clone with a **fresh `newId()` `public_id`** (copying one would
  duplicate a URL-addressable identifier across tenants and collide the `public_id` UNIQUE), and its
  rows are repointed **through `inHousehold(scope)`** — never a hand-written conjunct; `scoped.test.ts`
  asserts there is no twelfth copy.
  ⚠️ **`profiles.household_id` is nullable**, so "the household with the earliest referencing row" can
  resolve to NULL through `entries → profiles`. 2c owes an answer for that row (treat as unreferenced,
  or refuse and report). **Open.**
  ⚠️ **The clone is a cross-tenant data copy and 2c must not pretend otherwise:** it carries the
  **other** household's free text as `name`, indistinguishable from the recipient's own data and
  surviving the author's household deletion — the residual
  [data-inventory.md](./privacy/data-inventory.md) §3 names as _"the one that leaves the household"_
  and §4 marks TEN-2-closing. So 2c either sets the clone's `name` to the slug's titleized form
  (**derived, not authored**) or records the retained foreign text as a named residual in §5/§9. It may
  not leave §4 reading as closed while the text persists.
  🔴 **Two preconditions on 2c's own acceptance.** (i) `migrate.yml` runs `db:seed` in the **same job**
  immediately after `db:migrate`, so one surviving **non-partial** `ON CONFLICT (slug)` makes the drop
  fail **2c's own migrate run** and wedge prod — a wedge caused by the contract step itself. So
  `git grep -n "movements.slug" -- packages/db apps/web` must show **no** non-partial arbiter anywhere,
  corrections and seeds included, before the drop merges; and 2c's migration may only apply after 2b's
  app deploy is live. (ii) **The seed's shadow guard must exist before 2c**, since 2c's backfill is the
  other thing that creates household-owned rows.
  **Also 2c's:** the deferred catalog-verdict restatements (`.github/SECURITY.md`,
  [beta-1.md](./milestones/beta-1.md), [ADR 0006](./decisions/0006-household-addressing.md)) —
  in each the sentence supports a conclusion that is still true, so 2a left them and the consolidation
  to two homes plus links is this row's. Plus **[notice.md](./privacy/notice.md)**'s _"it can appear to
  another household"_ and "Who can see it" limitation 2.
  ⚠️ **The `ALTER TABLE … DROP CONSTRAINT movements_slug_unique` form is load-bearing:** `DROP INDEX`
  fails `2BP01` because the constraint owns the index (measured).

- **TEN-2c-1 — the split backfill: pre-existing custom rows leave the global namespace.** _(Beta 0;
  TEN-2's fourth of five, moved out of `TEN-2c` by
  [its plan](./plans/ten-2c-drop-global-slug-unique.md).)_ 🔴 **This is where the READ leak actually
  closes** — not `TEN-2c`, which only _permits_ two namespaces. For each custom row left at
  `household_id IS NULL`, assign the original to **one** referencing household and clone it for each
  other, repointing that household's `entries.movement_id` / `prescriptions.movement_id` to its clone.
  Clone rules, settled: original to the household with the **earliest** referencing row across
  `entries` ∪ `prescriptions` (`min(created_at)`), ties by household **`public_id`** — never a raw
  internal id ([corrections/README.md](../packages/db/scripts/corrections/README.md) rule 3) — a fresh
  `newId()` `public_id` per clone, and every repoint through `inHousehold(scope)`. **Input measured
  zero** (`ten-2a` plan: zero `movements` rows outside `MOVEMENT_SEED_ROWS` in production, 2026-10-09),
  which is why it is its own row and not a blocker on `TEN-2c`.
  🔴 **RE-MEASURED 2026-10-13 against production, by `TEN-2c`'s reporter — this row is a NO-OP on
  current data.** 35 `movements` rows: **35 global** (`household_id IS NULL`) and **0 household-owned**;
  of the 35 global, **35 curated** (exact members of `MOVEMENT_SEED_PUBLIC_IDS`) and **0 not curated**.
  So the split backfill has nothing to split — **0** rows to assign (0 referenced by more than one
  household, 0 by exactly one, 0 by none). ⚠️ **It is NOT closed: a dated zero is not an
  invariant**, the discipline `TEN-2a` wrote for its own zero. The row becomes **"re-measure
  immediately before the invite; implement only if non-zero"**; `0017`'s
  `movements_global_row_has_pattern`, `VALIDATE`d by `TEN-2d`, now prevents new ones.
  The clone carries the **other** household's free text as `name`, so it owes
  either a slug-derived name or a named residual in
  [data-inventory.md](./privacy/data-inventory.md) §9.
- ✅ **TEN-2d — `VALIDATE` the end-state CHECK, and delete the `23505` fallback.** _(Beta 0; TEN-2's
  fifth; **merged 2026-10-13**.)_
  ✅ **RESULT:** migration `0018` ran `VALIDATE CONSTRAINT movements_global_row_has_pattern` — the
  arc's **only** scan of real production rows, since `db:verify` runs on PGlite and never against
  prod — and deleted `findOrCreateMovement`'s `23505` `catch`; `db:verify`'s `convalidated` assertion
  flipped `false → true`, and `migrate.yml`'s header no longer claims `db:seed` refuses.
  Two things that cannot ride `TEN-2c`. (1) `ALTER TABLE movements VALIDATE CONSTRAINT
movements_global_row_has_pattern` — **Squawk requires `NOT VALID` and `VALIDATE` be split across
  PRs** (measured: a same-file `VALIDATE` fires `constraint-missing-not-valid`), which is why TEN-2 is
  five rows. This is **the arc's only mechanical production-side gate**: it raises `23514` on any
  residual and reddens `migrate.yml` until fixed, so **it must precede any invite**. (2) Delete
  `findOrCreateMovement`'s `23505` `catch` — it cannot go in `TEN-2c`, because `migrate.yml` and Vercel
  fire on the same push with no gate between them, so a catch-less resolver reaching a schema that
  still has the constraint raises a raw `23505` out of a child's session write (AGENTS.md's deploy
  order: the destructive contract runs _after_ the app that stopped depending on it).
  ✅ **Precondition on acceptance — DISCHARGED.** `TEN-2c`'s reporter ran against production on
  2026-10-13 and returned **zero** global rows with `pattern IS NULL`, measured **before** the
  migration ran, so the `VALIDATE` could not wedge. `TEN-2c-1` did not need to land first.
- **OBS-1 — production must assert the protections that are optional everywhere else.** _(Beta 0;
  found by `PRIV-1`, 2026-10-15, and it is the SECOND instance.)_ `apps/web/lib/env.ts` splits its
  variables the wrong way round for safety: `ACCESS_GATE_PASSWORD` and `DATABASE_URL` are **required**
  and fail the build, while `SENTRY_DSN` and the `UPSTASH_REDIS_REST_*` pair are **`.optional()`** and
  fail **silently** — `Sentry.init` becomes a no-op, the rate limiter returns `null` and the gate fails
  **open**. So the two that would corrupt data are loud, and the two that protect users are quiet.
  🔴 **Both were in fact unset in production and nobody knew:** `OPS-1` found production had no Upstash
  database (`tech-debt.md`), and `PRIV-1` found `SENTRY_DSN` absent from Vercel's Production scope —
  so nothing had ever observed the production app. ⚠️ **Optionality is not the defect.**
  `rate-limit.ts` is right that unconfigured is "a FIRST-CLASS state" for local dev, CI and previews.
  The defect is that **nothing distinguishes "legitimately unconfigured" from "production,
  unconfigured"** — the exact collapse `check-audit.mjs` exists to prevent (_"collapsing them is how a
  gate looks wired and checks nothing"_). Acceptance: a guard that fails when `VERCEL_ENV=production`
  and either is missing, with the three-way verdict (`isolated` / `BROKEN` / `could not check`) the
  other guards use. The precedent to copy is `check-preview-isolation.mjs`, which reads Vercel's env
  API by **key and scope without decrypting anything** — exactly the call this needs, and its docblock
  already explains why that token must not live in CI. _(Beta 0 because the invite is what makes an
  unobserved, unlimited production app a real exposure rather than a latent one.)_
- **DX-9 — `profiles.household_id` is nullable in Drizzle and NOT NULL in the database.** _(Small;
  found by `TEN-2c`'s panel.)_ `packages/db/src/schema.ts` declares the column with no `.notNull()`,
  while migration `0001:158-159` adds `profiles_household_id_not_null` as a `CHECK … NOT VALID` and
  then `VALIDATE`s it — never dropped. So an orphan profile is **unreachable in the database**, but
  TypeScript forces every caller to handle a `number | null` that cannot occur, which is what made
  `TEN-2c`'s "which household owns this row" question look open when it was not. Adding `.notNull()`
  generates `ALTER COLUMN … SET NOT NULL`, i.e. a migration — so this is its own PR, and the validated
  CHECK means Postgres can skip the scan.
- **EVAL-0 — the safety gate ships before the model** ([plan](./plans/eval-0-gate-before-model.md), #220).
  ✅ **Phase EVAL-0 landed 2026-10-15.** `packages/evals` scores two classes separately — accuracy
  against a threshold, and a binary never-emits-a-load invariant at 100% — with different headlines
  and different exit codes, wired into CI as a required check. Both gates were broken on purpose and
  watched fail; both failure modes are asserted permanently in `harness.test.ts`. **EVAL-1** binds the
  fifteen registered natural-language fixtures to the typed measurement columns; **EVAL-2** wires the
  model call. Neither changes the harness or the gates.
  The accuracy + never-emits-a-load gates for AI-1, built and proven BEFORE any extraction runs. ⚠️
  **Row added 2026-10-06:** EVAL-0 had a merged plan and a line in [roadmap.md](./roadmap.md) but **no
  backlog row at all** — the inverse of the AI-1/PRIV-1/DX-1 omission in the same PR, and the reason
  the roadmap's pillar table is now the stated membership test. **AI-1 depends on it**; see
  [ai-1-nl-logging](./plans/ai-1-nl-logging.md) → EVAL-0.

- **PRIV-1 — privacy review, notice, consent, retention, deletion.** ✅ **The documents are written**
  ([plan](./plans/priv-1-privacy-review.md), [docs/privacy/](./privacy/)): a plain-language
  [notice](./privacy/notice.md) listing what is stored and every processor, a retention policy, a
  defined household deletion ([runbooks.md](./runbooks.md)) with the residuals stated, the consent
  requirements `AUTH-1` must wire, and SECURITY.md's threat model rewritten for many households. The
  evidence it is derived from — all 18 tables, the processors, the committed-data inventory — is
  [data-inventory.md](./privacy/data-inventory.md). **Signed off by the accountable role, with a date** — ✅ **signed off 2026-11-26** by the maintainer, after the fresh start ([notice](./privacy/notice.md) → About this notice)
  (amended from "a named reviewer": `AGENTS.md` forbids personal names in docs, so the exit criterion
  was unsatisfiable as written). **Not legal advice.**
  **Two code follow-ons remain — `PRIV-2` is the actual `AUTH-1` gate.** _(Beta 0.)_

  🔴 **PRIV-1's sharpest finding is not in PRIV-1's scope:** committed personal data about minors is
  far broader than `OSS-1`'s audit records — ~50 files, raised to **P0**, and `OSS-1`'s audit
  conclusion is now wrong. See `OSS-1` and [data-inventory.md](./privacy/data-inventory.md) §9.

- **PRIV-2 — serve the notice at `/privacy`, on the app's own domain.**
  ✅ **DONE** (2026-10-15), in the two PRs its plan ordered. PR 1 (`docs(priv-1)`, #289) filled the
  five `⏳` and corrected the three wrong sentences; PR 2 (`feat(priv-2)`) serves the notice at
  `PRIVACY_PATH` from a committed data module generated by `pnpm privacy:generate`, with a
  **byte-exact** drift test, a throw-on-anything-unrecognised walk, an `https://`-only link
  allowlist, and expectations **derived from `notice.md`** (the `##` headings in order, both tables'
  row counts and both header rows) rather than hand-pinned numbers. `PUBLIC_PATHS` is now
  `['/', PRIVACY_PATH]`, with `PUBLIC_PATH_TREES` as the separate opt-in a route with children joins
  — so AUTH-1 1a adds `/sign-in` there and `/privacy/x` stays gated. A global `<footer>` reaches it
  from every screen. ⚠️ **One item from the plan's PR 1 did not land**: `notice.md:21` / `:29`'s two
  bold-only faux headings were not promoted to `###`, and the sign-off is bold prose rather than a
  blockquote — so the `h3` and `quote` branches the model, generator and renderer all carry have no
  instance in the source yet. `notice-content.test.ts` pins that gap rather than hiding it.
  ⏳ **`robots: noindex` comes off at `AUTH-1`.**
  _(Beta 0.)_

  ✅ **Planned** ([plan](./plans/priv-2-serve-the-notice.md), 2026-10-13), and the plan split it into
  **two PRs**. First a docs-only `docs(priv-1)` that fills the blanks — there are **five** `⏳`, not
  four, and one of them is a _paragraph_ to delete rather than a cell to fill — and corrects **three
  factual errors** in the notice: it says _"there are no public pages"_, which this row makes false
  (and the notice's own re-review trigger is "anything is made publicly visible"); its 7-day restore
  promise contradicts both `runbooks.md` and its own next paragraph, in the **only** place the notice
  quantifies retention; and the sign-off is an unfilled blank form. Then `feat(priv-2)`, which opens
  **green**. The six-lens panel killed the first draft's "one PR, with a red merge gate for the PR's
  life": `.husky/pre-push` runs `pnpm test` with no `set -e`, and `verify` is one `&&` chain with
  `test` **fourth of ten**, so **`audit:check` would never run** on the PR whose supply-chain argument
  rests on it. Build-time generation with a byte-exact drift test stands. The real `AUTH-1` gate: the
  Clerk and Google consent screens need a reachable privacy-policy URL. A page, one entry in
  `PUBLIC_PATHS` (`apps/web/lib/access-gate.ts` — the single definition), a footer link, one UX
  reviewer. ⚠️ **Not a one-file PR:** there is **no markdown pipeline in the tree**, so it must
  generate the page from [notice.md](./privacy/notice.md) with a drift test, or hand-transcribe it and
  keep two copies of a privacy notice — the recommendation is the former, and it is the maintainer's
  call ([plan](./plans/priv-1-privacy-review.md) → Alternatives). Static or generated only — never a
  file read keyed on a request param. **Its acceptance also carries PRIV-1's four unfilled blanks:**
  the Neon / Sentry / Vercel retention windows and the contact route — reassigned by the plan to the
  **first** PR, so they are not a gate on the one that ships code. _(Beta 0.)_

- **PRIV-3 — the household deletion as a guarded script, with a `db:verify` proof.** Wraps
  [runbooks.md](./runbooks.md)'s procedure so the dry run, the target-host print and the
  one-transaction wrapper come from a runner rather than an operator's care. The target is read from
  the environment (`ERASE_HOUSEHOLD_PUBLIC_ID`) through a hidden prompt, so the runner is unchanged
  _(maintainer, 2026-11-17, Q1)_, and **no household id may be committed** (that plus the public
  `Applied` table would publish a register of who asked to be erased). The deletion correction inverts corrections rules 2 and 5, declared in
  [that README](../packages/db/scripts/corrections/README.md). **The `db:verify` proof is the point,
  not the polish:** it is the only thing that catches a 19th per-household table escaping the
  runbook's hand-maintained delete order, and the panel found exactly that class of defect by
  reading. _(Beta 0.)_

  📐 **Planned 2026-11-13, refreshed 2026-11-17, PR 2b refreshed 2026-12-03** ([plan](./plans/priv-3-guarded-deletion.md); a
  six-lens panel, then a three-lens one for 2b; plan only): one proved list of per-household tables, a delete core, and dry-run-first
  `erase-household` and `erase-athlete` corrections over it, with the purge window `N` a deferred
  section (`N` = 30 days). **The purge window is after Beta 0** _(maintainer, 2026-11-19: "After
  Beta 0 (Recommended)")_, to be looked at again before any outside family's data is held: its gate,
  `V1-9b` B1-3, was cut on 2026-11-15, so nothing had said which release it belongs to. ✅ **2b-i built `erase-household`** (2026-12-04): the entry, its gate and
  proofs. ✅ **2b-ii rewrote the runbook around it** (2026-12-04): `erasure-account-recheck` decides each sign-in account before step 6, an unknown outcome is reconciled at step 4b, and no step types a `DELETE`. ✅ **3-i gave the core its athlete grain** (2026-12-06): a required `grain`, one row predicate for lock, count and delete, an owner check on every deleted row, and step 5's proof moved onto the core (P6); `erase-athlete` itself is 3-ii. ✅ **3-ii gave it its script** (2026-12-07): `erase-athlete` takes the household's and the athlete's ids, who asked (`owner`, or an `adult` athlete for themself), and on `--apply` the dry run's total, the athlete's id ending and the programs digest; the runbook has no hand SQL left. ✅ **3b-i and 3b-ii scripted removing a program nothing refers to** (#957, 2026-12-09; #968, 2026-12-10): `remove-programs`. 📐 **3c planned 2026-12-10** ([plan](./plans/priv-3-guarded-deletion.md) → "Refresh · PR 3c"): `remove-workout`, `remove-item`, `rename-item` (Q12) and `clear-copy-names`, each removing or rewriting only what no athlete's data refers to, as 3c-i, 3c-ii and 3c-iii.

  📐 **This row also hosts the fresh start's household creation** (the
  [CAT-3 spec](./specs/cat-3-movement-library.md)'s chunk RC, given to `PRIV-3`'s owner): a guarded
  `create-household` correction that takes no household id, binds the household's accounts and
  prints counts only ([plan](./plans/priv-3-rc-create-household.md); a seven-lens panel). 📐 **The fresh start's preparation, CAT-3 R0 and R1: [plan](./plans/priv-3-fresh-start-prep.md)** (2026-11-18). 🔴 **Any removal, in the runbook or later in the app, follows the maintainer's principle of 2026-11-18** ([plan](./plans/priv-3-guarded-deletion.md) → Maintainer decisions, 11): show who is affected, offer archive or rename first, remove only on explicit acceptance, and never delete or orphan another athlete's log rows (a cleared link back is told to the requester, since those logs stop counting toward the program).
  **Merged 2026-11-18 (#546):** `create-household-2026-11-17`, the shared account checks
  (`corrections/accounts.ts`), the redacted catch `PRIV-3` 2b adopts (`corrections/redact.ts`),
  `SEED_PUBLIC_IDS`, and the claim's refusal of a seed household outside a local or preview database.
  Not applied anywhere; production waits for `OPS-2` PR 1 (the plan's D10).

  **Retention: decided in principle** _(maintainer, 2026-10-07)_. **Raw training history is kept for as
  long as the household is active.** There is no rolling window and no summarize-then-discard step:
  - Summaries would break the export's completeness, the v2 engine's per-set history, and
    [CLONE-1](#clone-1)'s "who ran which version" record. _(Re-stated 2026-11-13. It read "the
    byte-faithful CSV export", which [ADR 0009](./decisions/0009-retire-the-byte-faithful-csv-contract.md)
    retired. The conclusion does not change: 0009 decision 3(a) still requires the export to stay
    complete for what the notice says it contains.)_
  - A summary of a child's bodyweight is still a child's health data, so summarizing does not reduce
    the privacy exposure.
  - The volume is trivial (about 51 rows in prod after several weeks).

  The written policy spends its effort on **deletion** instead. Three items:
  1. A **hard delete on request**, per athlete and per household, that includes soft-deleted rows.
     Today nothing is ever hard-deleted, so a "deleted" row is kept forever.
  2. A **purge window `N`** after which soft-deleted rows are hard-deleted. 📐 **Re-scoped by
     [ADR 0008](./decisions/0008-deletion.md)** _(maintainer, 2026-10-18)_: a per-item delete is a **hide
     that ends**, so this item is what makes the published notice's _"per-item deletion is being built"_
     true rather than something to retract. **`N` is bounded below by the restore window** — a purge may
     never surprise someone who could still see a `Restore` control — so this row's plan sets **both,
     together**, and updates `notice.md` in the same PR. Rejecting it outright would leave a child's
     deleted weigh-in with no removal path finer than erasing the athlete.
  3. **What a departed household's data becomes**, including the residual copies in backups and Neon
     branches, which the per-household restore runbook must respect through its deletion ledger.

  Until this ships, `SECURITY.md`'s "defined retention/delete path" is unmet, and this paragraph is the
  record that the gap is known.

<a id="manual-1"></a>

- **MANUAL-1 — decide which by-hand processes become part of the app.** 🔴 **P0, the first item
  after Beta 1's exit** _(maintainer, 2026-12-12)_. Admitting an adult, creating a household,
  adding or removing a second adult, consent and its withdrawal (retired 2026-12-16, below),
  deleting a household or an athlete,
  clearing the waitlist and renaming a household are each carried out today by the maintainer, with
  a guarded correction, a dashboard or an email thread. A handful of invited families can live with
  that; a club of 50–70 athletes cannot. [The inventory](./specs/manual-1-what-is-still-done-by-hand.md)
  lists every such process with where its steps live, its owner if it has one, and a starting
  proposal: part of the app, an automatic job, or kept by hand on purpose.
  - **What the discussion decides:** that choice for each row; an owner for the rows with none
    (in-app invites and member removal, roles, in-app consent, household rename); whether `DEL-1`'s
    plan builds erasing one athlete (its decision 3 already covers the case); and the order against
    the Pilot. ⚠️ _2026-12-16:_ in-app invites, the household rename and erasing one
    athlete are decided (below); member removal and roles are decided only for Beta 1.
  - **Not a build row.** Each decision becomes its own row, or a line in gate 2's spec, or a
    recorded "kept by hand". The rows already owned (`PURGE-1`, `DEL-1`, chunk 2w's setup, gate 2's
    invites) keep their own plans.
  - **Decided for Beta 1** _(maintainer, 2026-12-16;
    [G1 spec § Delta 9](./specs/beta-1-g1-first-invited-family.md))_: after the first invite, Beta 1
    builds an operator Admit screen (3 PRs, [plan](./plans/beta1-admit-screen.md)), deletion asked in the app (`DEL-1`, 7 PRs), the
    household rename with the name shown (2 PRs) and the second adult's in-app join, moved earlier
    from gate 2. Consent is superseded by the 13+ direction
    ([G1 spec § Delta 10](./specs/beta-1-g1-first-invited-family.md)). Each stopgap retires with its replacement (the inventory names the pairs). The other
    rows are still the discussion after Beta 1's exit.
  - **Consent and its withdrawal are retired as a process** _(maintainer, 2026-12-16;
    [G1 spec § Delta 10](./specs/beta-1-g1-first-invited-family.md))_. Every athlete is 13 or older
    and only adults hold accounts, so no signed form exists. Each adult ticks a 13+ statement in
    the app instead, its version and time stored as two columns on the adult's membership (migration
    `0037`, [plan](./plans/beta1-audience-13-plus-statement.md)). Setup writes them (13+ PR 5,
    [plan](./plans/beta1-a13t-setup-tick.md)), on a screen no route mounts yet; the join's tick comes
    with the join screen, and `create-household`'s refusal is 13+ PR 5b. Withdrawing is a deletion request (`DEL-1`).

<a id="group-1"></a>

- **GROUP-1 — the group's name is shown in Group settings, and an admin can change it there.**
  _(maintainer, 2026-12-16: Beta 1, after the first invite,
  [G1 spec § Delta 9](./specs/beta-1-g1-first-invited-family.md) item 3; `MANUAL-1` row E1.)_ No
  screen shows the name typed at setup, and a mistyped one takes an operator correction that is not
  written yet. 2 PRs: the write, then the screen with its notice change:
  [plan](./plans/beta1-group-rename.md).
  - **Acceptance:** everyone in the group sees the name in Group settings; an admin changes it there; a
    request reaches only the caller's own group; a change made from an out-of-date name is refused; the
    notice is true the day the screen ships.
  - **Waits on:** the first invite, and its turn in Settings beside `JOIN-1` and `DEL-1`. **Gates:**
    nothing.

<a id="join-1"></a>

- **JOIN-1 — a second adult joins a group from the app.** _(maintainer, 2026-12-16: Beta 1, in the
  first free slot after the first invite, [G1 spec § Delta 9](./specs/beta-1-g1-first-invited-family.md)
  item 4.)_ Today a co-parent is bound by hand with `household-claim` and ticks no 13+ statement
  (`MANUAL-1` row A3). An admin invites an address from Settings; that adult signs in, sees the group's
  name, ticks the statement and joins as an owner (D17). The plan and 7 PRs, the first being the recent-sign-in check: [plan](./plans/beta1-join.md).
  - **Acceptance:** a second adult joins by invitation; the invite is for one address, works once and
    expires after 7 days; an admin can cancel it; the invited adult sees who invited them; sending
    needs a recent sign-in, a check shared with the Admit screen and `DEL-1`; the group can see that an admin joined, and when; the
    joiner's statement is stored with their membership; erasing the group leaves no invite here or at
    Clerk.
  - **Waits on:** the first invite and the Admit screen's core (the recent-sign-in check, its first PR, waits for neither); turning inviting
    on also waits for `MEMBER-1`.
    **Gates:** "Widen to 3–5".
  - **Not here:** the Member role, removing or leaving in the app and the audit record (gate 2); a
    stranger asking to join (`INVITE-1`); a second group for one adult (`ID-1`).

<a id="member-1"></a>

- **MEMBER-1 — a correction that removes an adult from a group.** _(maintainer, 2026-12-23: its own
  row, built before inviting is turned on.)_ `remove-member` removes one (PR 2); the invites and the
  deletion requests an adult made are PRs 3 and 4 (`MANUAL-1` row A4). Run by hand, dry run first, when an admin asks for another adult to be removed or an adult asks
  to leave. **Plan:** [member-1-remove-an-adult.md](./plans/member-1-remove-an-adult.md), from
  [the join plan](./plans/beta1-join.md) § J9. Its PR 5, erasing the hidden membership when that adult
  asks, has [its own](./plans/member-1-pr5-erase-a-membership.md).
  - **Acceptance:** the adult loses access at once; every invite they sent ends, here and at Clerk; a
    deletion request they made is cancelled; the group's data stays; there is a written rule for two
    admins who each ask to remove the other.
  - **Gates:** `JOIN-1`'s last PR needs this row's PRs 1 to 3; `DEL-1`'s PR 6 needs its PR 4; "Widen to
    3–5" needs the whole row.
  - **Not here:** removing or leaving in the app (gate 2).

<a id="del-1"></a>

- **DEL-1 — the household owner deletes the household from the app, with 7 days to cancel.**
  _(maintainer, 2026-12-10; ⚠️ placed 2026-12-16: Beta 1, after the first invite and before the
  widening, in 7 PRs, [G1 spec § Delta 9](./specs/beta-1-g1-first-invited-family.md).)_
  **Plan:** [del-1-delete-from-the-app.md](./plans/del-1-delete-from-the-app.md). Today a family asks by email:
  the maintainer confirms on the consent-form thread, waits out a 7-day pause, then runs `PRIV-3`'s
  guarded scripts ([runbooks.md](./runbooks.md) → "Delete a household and everyone in it";
  [notice.md](./privacy/notice.md) → "Deleting your data"). ⚠️ _Changed 2026-12-16 (maintainer):_
  no consent-form thread exists. _(maintainer, 2026-12-17)_ Any admin may ask for the household's
  deletion and confirms their own request; an adult's own-profile deletion is confirmed by that
  adult; a restore goes only to the admin who asked, by email to an address kept from the request until the restore point is deleted (the 7-day pause plus 7 days, about 14 days), then deleted ([G1 spec § Delta 10](./specs/beta-1-g1-first-invited-family.md) item 5). Confirming is
  signed in to the app, through this row's in-app request. Until this row ships, it is an email from
  the person's own sign-in address, confirmed by a reply from that same address. This row moves the asking and the pause
  into the app, behind step-up, which is where the [CRUD-1 spec](./specs/crud-1-fix-it-yourself.md)
  already puts household deletion (Out of scope: "beta-1 → Beta 1, behind step-up").
  - **The shape:** the owner confirms in Household settings, and the household is pending for 7 days.
    Nothing is removed during the pause, and signing in offers **Cancel deletion**. When the pause
    ends, the erase runs automatically through the `PRIV-3` core: the same proved table list, never a
    second delete path. ⚠️ _Changed 2026-12-16:_ in Beta 1 the erase is the operator's guarded
    `PRIV-3` run, reading the pending state; the automatic run is the Pilot's (open item 3).
  - **Answered 2026-12-16** _(maintainer)_:
    - **During the pause the household works normally,** with a banner giving the date and Cancel,
      and export keeps working.
    - **Open item 1: only the adult who asked can cancel in the app.** Anyone else writes to the
      operator, who settles it.
    - **Open item 4:** the operator answers the day the request
      arrives, with the date and how to cancel.
    - **The 7 PRs:** the plan; one migration (who asked, and when, on households and profiles); the
      request and cancel writers and actions; the household screen; the athlete screen; the
      correction reads the due list and refuses anything not yet due; the notice, inventory and
      runbooks. Step-up is shared and counted with the second adult's join. The plan checks the
      who-asked column on `profiles` against `ID-1` keep-open item 1.
  - **Mistakes and fraud:** `OPS-3`'s restore tool ([plan](./plans/ops-3-restore-drill.md); built,
    not yet drilled) is the operator's break-glass for a **household** deletion made by mistake or
    obtained by fraud, on the notice's terms: within the 7 days the restore point is held after the
    erase, asked by the household's admin (⚠️ _2026-12-16:_ was "the consent-form signer"; only the
    admin who asked the deletion, as above). It does not put back one athlete, so for decision 3 the
    pause and its confirmation are the whole protection. A restore from a backup holds every family's data, so it is never self-serve.
  - **Decided** _(maintainer, 2026-12-10; this wording approved 2026-12-11)_:
    1. **Only the household owner can delete the household.** Another adult can delete their own data,
       or unlink it from the household, but not the household (CRUD-1's Q6 and its roles table
       already make deleting an athlete or the household an owner act). In the app, the adult's half
       waits for `ID-1`: knowing which profile is a login's own, and that it is an adult's, is that
       row's one policy (keep-open items 1 and 5). Until then it stays the notice's request by email,
       and unlinking must be squared with CRUD-1's "a transfer is an owner act at both ends".
    2. **Before confirming, an adult who deletes is told what happens to the other athletes' data.**
       (⚠️ _2026-12-16:_ was "the children's data"; every athlete is 13 or older.)
    3. **Deleting one athlete gets the same 7-day pause.** This answers CRUD-1's Q11 (the spec's Q11
       cell is updated when this row is planned).
  - **Open, for a refine-idea session with the maintainer** (⚠️ _2026-12-16:_ items 1 and 4 are
    answered above, and item 3 is the Pilot's):
    1. Who may cancel during the pause when the owner is not the consent-form signer. The notice ties
       putting a household back to the signer, so the two rules must agree. ⚠️ _2026-12-16:_ there
       is no signer; the admin who asked takes that place (as above).
    2. The step-up re-confirmation: what the owner proves again before confirming.
    3. The scheduled job that runs the erase. It is the app's first automated write to production, so
       it gets its own plan and the security lens.
    4. Who is told that a deletion is pending, and by what channel, and whether another member or a
       second owner sees it or can cancel it. ⚠️ _2026-12-18:_ by hand today, a household's deletion
       tells every other owner and each adult athlete who is not an owner, by email, and each may
       object (maintainer, 2026-12-17); the in-app version keeps at least that.
  - **Kept as they are:** an adult athlete's own erasure, which each owner is told about and none can
    cancel (the notice's rule); deletion stays web-only for a native client
    ([ADR 0010](./decisions/0010-api-transports.md), household admin); the owner check goes through
    `getHouseholdScope()`, and "unlink from the household" is built so as not to foreclose `ID-1`'s
    athlete who leaves a household with their history (its keep-open items 1, 2, 4 and 5). The
    pending state is keyed on the household or the profile's own id, never on a login or on
    `(household_id, profile)` (items 3 and 4).
  - **Owes when it is planned:** a plan with its panel (a new screen, a pending state in the schema,
    auth, a runner: the plan threshold), the UX panel before any screen, and the notice and the
    [data inventory](./privacy/data-inventory.md) updated in the same PR as the behaviour: the email
    confirmation and the pause change, and the pending state is a new stored fact. The plan says,
    for each step of the runbook outside the database (the ledger, the restore point, the sign-in
    accounts, the signed form, the full copy, the questions asked first, the day-7 re-confirm),
    whether the job does it, an operator still does, or the notice changes. (⚠️ _2026-12-16:_ the
    signed form no longer exists, so that step drops.)

<a id="purge-1"></a>

- **PURGE-1 — a daily check reminds a person about unused invitations.**
  _(maintainer, 2026-12-11; retitled 2026-12-23; ⚠️ changed 2026-12-16: PR 2 dropped, and PR 1 follows the first invite,
  [G1 spec § Delta 9](./specs/beta-1-g1-first-invited-family.md).)_ Two stores of email addresses, from people waiting to be
  invited and from invited adults who never set up, have retention rules that only a person carries
  out. The published notice says so ("a clean-up we run by hand"):
  - **The waitlist at Clerk**, emptied by hand today: an entry is removed when its invitation goes
    out, every remaining entry every 30 days, and any entry at once on request
    ([runbooks.md](./runbooks.md) → "Clear the waitlist"; notice "How long we keep it").
    ⚠️ **The waitlist closed in December 2026** (production's access mode is `Invite-only` again,
    on purpose; issue #1084). No new entries arrive, so once the next 30-day clean-up has run there
    may be nothing left for this half to clear. ⚠️ _Decided 2026-12-16 (maintainer):_ the waitlist
    half is not built. Its PR 2 is dropped, and the entries from before the close are cleared once
    by hand.
  - **Unused admissions** (`admissions`, migration `0034`, the database's first email column). The
    table has no writer yet, so this clean-up is the stated rule from chunk 2w, when the admit
    correction writes the table and its purge. An unused admission is deleted at a weekly clean-up
    once 30 days have passed since it expired ([runbooks.md](./runbooks.md) → "Purge expired
    admissions"; [data inventory](./privacy/data-inventory.md) §8). Before each apply, the same run
    looks up each listed address's signed consent form and emails. If the signer has no household
    and was admitted at no other address (the runbook's check), the form and emails are deleted with
    the address, as the notice says. (⚠️ _2026-12-16:_ no signed form exists, so that step drops.)

  Both are marked ⚠️ "By hand: nothing enforces it" in the inventory, and a missed week would hold an
  address longer than the notice says. This row makes the scheduled parts of the two clean-ups a job.
  - **Decided** _(maintainer, 2026-12-11)_: the scheduled parts of the two clean-ups become a job.
    Nothing else is decided.
  - **Open:**
    1. **Where it runs, and with what.** No scheduled job writes anything today: the two scheduled
       workflows (CodeQL, the sign-in drift check) only read, and `apps/web/vercel.json` sets no cron
       ([ADR 0007](./decisions/0007-scheduling-model.md), context fact 3). The options are a scheduled
       GitHub Actions workflow and a Vercel cron route. Either one holds a production database
       credential and a Clerk secret key, and runs unattended. No workflow holds the production Clerk
       key today, and that key reads every account's email, name and picture. It gets its own plan
       with the security lens. Whichever of this job and `DEL-1`'s erase job ships first is the app's
       first automated write to production. The two, with `PRIV-3` item 2's purge window `N`, should
       share one scheduler rather than build three.
    2. **What it may delete, exactly.** Admissions: exactly the purge's predicate as chunk 2w ships it
       (unused, expired 30 or more days ago). A used admission is never its target. Whether an unused
       join admission falls in that predicate is a question for 2w and `INVITE-1`, not decided here.
       The waitlist: the job replaces the every-30-days step only. Removal when an invitation goes
       out, and removal on request, stay, and the plan says who does each. Removing each entry once
       it is 30 days old, instead of every entry every 30 days, would keep most entries longer. That
       is the maintainer's decision and changes the notice.
    3. **The consent-form step.** The notice's rule is that the form and its emails go when the
       invited address does. An option that separates the two changes the notice and is the
       maintainer's decision. The address is the only link to the form (nothing in the database
       points to it), so the check has to come before the delete, as the runbook orders it today.
       - The option that changes nothing: the job reports how many admissions are due, and the purge
         of those stays operator-run after the form check. Or the job purges only admissions an
         operator has cleared. Nothing changes only while the notice and §8 keep "by hand" for the
         invited address and the form.
       - Deleting first and reminding later, with no address, leaves no way to find the form.
       - Keeping an admission until the operator confirms, with the notice stating an automatic
         schedule, holds the address past its stated date.
         That changes how long the address is kept.
       - Either way, an admission the job has not removed stays removable by "Delete a household"
         step 5b and by "Consent withdrawal", "Before setup".
    4. **Dry run, record and failure.** No address reaches stdout, a workflow log (public on this
       repo), an error body or Sentry, in a dry run or in a failure. The purge's address-listing dry
       run is never run by the job. Also open: what a run records (counts and dates, never an
       address, as the runbook's ops notes do today), where that record lives and for how long,
       whether a first run is dry, and how a failed or skipped run reaches a person. `SEC-5b` has the
       same question open: a scheduled run nobody is told about is not a control.
    5. **Clerk's side.** The job does not revoke or delete a Clerk invitation unless the maintainer
       decides it should; deleting the admission leaves Clerk's copy of the address. The waitlist
       call must remove an entry, not reject it, and read the removal back. The inventory's two ⏳
       items (§8: what Clerk keeps after a waitlist entry is removed; §7: an invitation's retention)
       stay open: automation
       does not answer them.
    6. **The notice and inventory wording** once the clean-ups are automatic: "by hand" and the ⚠️
       go only for the parts the job enforces (the consent form's ⚠️ stays; ⚠️ _2026-12-16:_ no form exists, so none stays), and the notice states the schedule the job actually keeps. Inventory §7 also records what
       the runner (GitHub or Vercel) newly holds and handles.
  - **Depends on** the admit correction's purge (chunk 2w): the job runs that purge on a schedule and
    adds no second delete path for admissions. Clerk's waitlist removal goes through Clerk's Backend
    API, which nothing in the repo calls for the waitlist today. Confirm the call against the
    installed version before planning.
  - **Release: Beta 1, gate 1a, before "Invite family 1"** _(maintainer, 2026-12-11)_. It sits on
    the invite's path next to the `OPS-3` drill ([beta-1.md](./milestones/beta-1.md) → "What gates
    the invite without being on the path"). ⚠️ _Changed 2026-12-16 (maintainer):_ off the invite's
    path. PR 1, the scheduler, is built after the invite. Open item 3 (the plan's Q1) is
    option A: the job reminds and a person deletes.
    Until PR 1 ships, unused admissions are a calendar reminder. **It owes its own plan before it is built:** where the
    job runs, its secrets and its permissions, so the security and privacy lenses apply.
  - **Plan:** [purge-1-scheduled-purge.md](./plans/purge-1-scheduled-purge.md) (2026-12-11, refreshed
    2026-12-23): a Vercel cron job calls a route that counts the admissions due and overdue and tells
    a person through Sentry; it deletes nothing, and its cron monitor reports a failed or missed run.
  - **Owes when it is planned:** a plan with its panel (a runner that writes production: the plan
    threshold, the security and privacy lenses, and a Codex read in round 1). The notice and the
    [data inventory](./privacy/data-inventory.md) are updated in the same PR as the behaviour. The
    runbook's two sections say what the job does and what is still done by hand.

## AUDIT-1 — baseline audit fix queue ([report](./audits/2026-09-30-baseline.md))

`review-pr` in audit mode over the whole repo at `78ec41a` (2026-09-30): **2 P0 · 5 P1 · 7 P2**, plus
verdicts on the 10 doc-vs-code seeds. One concern per PR, in this order. Each row says what it owes.

| #   | Branch                           | What                                                                                                                                                                                                  | Owes                                                      |
| --- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | `fix/v1-30-loggable-units`       | ✅ **V1-30a**: every offered unit saves and exports; boundary tests, `db:verify`, guide invariant 4b                                                                                                  | plan + engineering panel, one UX reviewer                 |
| 2   | `fix/v1-27-partial-sets`         | ✅ **V1-27**: partial sets on a scaffolded movement can be submitted (#207)                                                                                                                           | its existing plan                                         |
| 3   | `fix/sec-1-gate-prefetch-bypass` | ✅ **SEC-1, raised to P0:** a live bypass on Vercel (2026-09-30). Matcher fixed, gate re-checked in every action and page, e2e pins it ([plan](./plans/sec-1-gate-prefetch-bypass.md))                | expedited; security lens post-implementation              |
| 4   | `chore/sec-2-pin-actions`        | ✅ **SEC-2:** every action in all 5 workflows SHA-pinned; `check-action-pins.mjs` guards it in `verify` + `quality`                                                                                   | [plan](./plans/sec-2-pin-actions.md) (CI) + security lens |
| 5   | `chore/sec-5-audit-in-ci`        | ✅ **SEC-5** (this row's `pnpm audit --prod` in the `quality` job; the duplicate **SEC-5** row above is the same work): `audit:check` gates the `--prod` tree ([plan](./plans/sec-5-verify-in-ci.md)) | **not** a one-liner — a 5-lens panel reshaped it          |
| 6   | `docs/status-headline`           | P1: "Where we are" still headlines removed DUALS-1 routes; it's the first line every session sees                                                                                                     | exempt                                                    |
| 7   | `fix/v1-26-bw-live-region`       | P1: the BW warning's live region mounts with its text; tie it to the chip                                                                                                                             | one UX reviewer                                           |
| 8   | `docs/agents-md-truth`           | seeds 1, 2, 7, 8 and doc P2s; seeds 3 and 9 as tech-debt rows                                                                                                                                         | exempt                                                    |
| 9   | `chore/ci-2-typecheck-packages`  | seed 4: typecheck `packages/db` (incl. `verify.ts`)                                                                                                                                                   | short plan (CI config)                                    |
| 10  | `test/v1-26-test-hardening`      | #171's test leftovers                                                                                                                                                                                 | exempt                                                    |

## I18N-1 — externalize strings (post-MVP, near the bottom)

Replace every hardcoded user-facing string with a **key from an i18n library** (e.g. `next-intl`),
**English as the default locale**, so the app can later be translated. Groundwork/refactor phase — no
new user features.

> 📐 **Partly started, and the library decision is DEFERRED with a reason** _(maintainer, 2026-11-12;
> established in `PICK-1` PR 3)_. The question put was "which library pluralizes for us"; the answer
> is that **pluralization needs no library**. `Intl.PluralRules` and `Intl.ListFormat` ship with the
> platform, with full ICU in this runtime — checked: Polish's six forms and Arabic's
> `zero/one/two/few/many` are correct, and `Intl.ListFormat` joins `a وb وc` in Arabic where a
> hand-rolled `.join(', ')` cannot. What a library buys **on top** is message catalogs, ICU
> MessageFormat and locale routing, which is this row's whole scope. Adopting one at a single locale
> would pay that cost for none of the benefit.
>
> **So `apps/web/lib/i18n/plural.ts` exists now** — `plural()`, `formatList()`, `quote()` — beside
> `apps/web/lib/i18n/locale.ts`, which holds `APP_LOCALE` and is **already the only source for
> `<html lang>`**. Every new counted or listed string goes through them. They are what a library
> would call underneath, so this row inherits the call sites rather than rewriting them.
>
> **What this row still owns:** the catalogs and the library choice; `APP_LOCALE` becoming a
> request-scoped read (the one-line change `locale.ts` exists to make possible — `<html lang>` and
> the formatters already agree, so nothing has to be swept); `quote()` taking a locale and the
> locale's own marks (« », „ ", 「 」 — no `Intl` API exists for these, which is why it is a catalog
> concern); and **migrating the four remaining user-facing plural sites**, listed rather than counted
> because a grep over-reports — `lib/constants.ts`'s `${sets} set/sets`,
> `lib/entries/format-value-unit.ts`'s singular-vs-unit-label, `lib/programming/program-day.ts`'s
> `setsLabel`, and `app/p/[profileId]/bodyweight-section.tsx`'s JSX branch. ⚠️ A fifth place changes
> with them: `e2e/scaffold-submit.spec.ts` asserts one of those sentences verbatim. ⚠️ And a naive
> `grep "=== 1 ?"` also returns `set-display.ts` (picking a reason, not a plural), two e2e helpers
> and `publish-screenshots.ts` (tooling output in a PR comment) — none of which is user copy. _(First
> drafted as "6 sites" from a looser grep; corrected on measuring. `movementCount` was the fifth and
> came along in `PICK-1` PR 3 — the PR that adds a helper should not leave the nearest duplicate
> behind.)_
>
> ⚠️ _2026-11-19:_ `lib/programming/program-day.ts` (and its `setsLabel`) and `set-display.ts` were
> deleted by FAM-1 12f PR 1 (#725), and `e2e/scaffold-submit.spec.ts` is gone too. The list of plural
> sites above is out of date: re-list them from the code when this row is planned.
>
> ⚠️ **A rule this row inherits, worth stating once:** a `one` form must carry its count
> (`` `${n} match.` ``, never `'1 match.'`). `one` is a CLDR category, not the number one — Russian,
> Ukrainian and Croatian put 21, 31 and 101 in it. In English the two are indistinguishable, so the
> defect is invisible until the first locale lands.
>
> ⚠️ **The lesson that produced this, worth keeping:** a `n === 1 ? a : b` ternary _looks_ like it
> handles the singular, which is how PR 3's first draft shipped `` `${n} match` + 'es' `` — one
> string for every `n`, announcing _"1 matches some of your words"_. Review read the code and missed
> it; reading the OUTPUT found it. Named categories make a missing form a missing key.
>
> ✅ **First step taken (BETA1-G1 chunk 0 PR 9, 2026-12-04):** `apps/web/test/copy-is-keyed.test.ts`
> fails on a sentence written inline in JSX in every `.tsx` under its `COPY_KEYED_PATHS`, which starts
> as the G1 lanes' screens and widens toward every user-facing path. The ESLint rule this row would
> reach for, `react/jsx-no-literals`, misses a string in a ternary's branch or after `&&`; the rule
> this row adopts must cover both, as the guard does.

- Extract all display copy — page/section text, form labels + placeholders, button text, empty/error
  states, and zod **validation messages** — into typed message catalogs (`en` first).
- Add an **ESLint rule** (e.g. `no-literal-string` / `formatjs`) that fails CI on new raw string
  literals in JSX/user-facing paths, so drift can't creep back in.
- Keep it display-only: domain enum **values/identifiers** (`'bodyweight'`, cookie names, routes)
  stay as-is — this is about what the user _reads_, not what the code keys on.
- Locale-aware formatting for dates/numbers/units (ties into the existing `formatDayLong` helper).

_Exit: zero hardcoded user-facing strings; a second locale could be added by dropping in a catalog._

## RTL-1 — logical properties, while it is still twelve sites

🔴 **The one piece of localisation readiness where WAITING is the expensive choice**, which is why it
is its own row above `I18N-1` rather than part of it. Measured 2026-11-12: the entire app uses
**12** physical spacing utilities (`pl-` / `pr-` / `ml-` / `mr-`) and `app/layout.tsx` hardcodes
`lang="en"` with no `dir`. Converting to Tailwind's logical properties (`ps-` / `pe-` / `ms-` / `me-`,
and `start-` / `end-` for insets) costs an afternoon today and becomes a hundreds-of-sites sweep
across every screen the roadmap still has to build.

- **Sweep the 12 sites**, then add the convention to AGENTS.md → "UI PR rules" beside the existing
  ≥44px and 360px rules: **logical properties, not physical** — `ps-3`, never `pl-3`.
- **`dir` on `<html>`**, from the same source as `lang`, so a later locale sets both at once.
- ⚠️ **It does not need `I18N-1`, and should not wait for it.** RTL is a layout property; the two
  rows share a motivation and nothing else. A `dir="rtl"` smoke on one screen is enough to prove the
  sweep, with no catalog and no second locale.
- **Also check:** any `text-left` / `text-right`, `rounded-l` / `rounded-r`, and the icon-flip cases
  (a back chevron points the other way in RTL; a ✕ does not).

_Exit: no physical spacing utility in `apps/web`, `dir` set from the locale, and a convention line
that keeps the next PR from reintroducing one._

## Backlog / ideas (post-MVP, to brainstorm)

Captured now so they aren't lost — not yet scoped. Revisit after the MVP.

- **PRIV-4 — the pre-invite privacy re-read: one sign-off, not one per PR.** ✅ **Signed off
  2026-11-26** with `PRIV-1`'s, after the fresh start; a later change to what is stored re-opens it
  through the notice's own triggers. _(maintainer,
  2026-11-07, from `PROF-1` a-r.)_ 🔴 **Gate: after CRUD-1's athlete and workout chunks are done,
  BEFORE the first family outside the maintainer's is invited.** The maintainer has not invited
  anyone and will not until a household can CRUD athletes and workouts, so `/privacy` has exactly
  one reader today — which is what makes batching correct rather than lax.

  **Why it is a row and not a per-PR checkbox.** AGENTS.md requires the inventory to move in the
  same PR as the change, and it does; what this row batches is the **human sign-off** on the
  published notice. a-r is the worked example: it changed one count sentence (`"Two text boxes have
no filter"` → three, because a name became typeable), which is a real accuracy fix and shipped
  with the code — but signing a document nobody has read, three or four times over, is ceremony.
  ⚠️ **It is NOT a licence to let the notice go stale.** Each PR still edits `notice.md` and the
  inventory to keep them TRUE; this row is the read-the-whole-thing-aloud pass before a stranger
  relies on it.

  **What will have accumulated by then** (each already owed by its own chunk):
  - `a-r` ✅ — three unfiltered free-text boxes, and a name does not reach the export.
  - `PROF-1 b` — the `archived_at` **writer** goes live. The notice must say what the schema already
    does: an archived athlete is retained in full, still exports, and is still reachable by link.
    It is **not** a deletion, and describing it as one would be the worst available error.
  - `PROF-1 a-1` — the `client_id` **writer** goes live. §2 and the "Technical bits" paragraph
    currently describe a column with no writer; after a-1 the device-generated identifier is real.
  - `V1-9b` — delete and restore. The retention table and the deletion procedure both move.
  - Anything `PROG-1` / workout CRUD adds to what is stored.

  **Done when:** the maintainer has read `notice.md` end to end against
  [data-inventory.md](./privacy/data-inventory.md), `Last updated` is the date of that read,
  `pnpm privacy:generate` has run, and the inventory's banner records the sign-off with its date.
  That date is the sign-off's own. **A later change to the notice still moves `Last updated`, in
  the same commit**, as [priv-2-serve-the-notice.md](./plans/priv-2-serve-the-notice.md) required
  of its own first PR ("the whole document's credibility is that date"), so a date
  after the sign-off's shows that the text has moved since it was read _(the plan owner's reading
  of the two rules together, 2026-11-19, on FAM-1 14b; told to the maintainer)_.
  ⚠️ **Pair it with the other pre-invite conditionals** so one session clears them: `TEN-2c-1`'s
  re-measure (a dated zero is not an invariant) and `PRIV-3`'s deletion rehearsal.

  **What this row does NOT cover, decided 2026-11-07:** a warning that renaming has no undo. Nothing
  requires disclosing what is _not_ retained; a rename is the exercise of the rectification right,
  not an event needing a caveat. The retention answer lives in the inventory's §8.

- **DX-13 — coverage as a post-merge measurement, and a sharper e2e budget.**
  ([plan](./plans/dx-13-coverage-and-e2e-budget.md)) `@vitest/coverage-v8` + a `test:coverage`
  script, published by `.github/workflows/metrics.yml` on `push: main` only — **no `pull_request`
  trigger, so it cannot appear in a PR's checks even as a skipped row**, and **no thresholds**. Five
  independent fail-loud assertions, because a number nobody measured must never render as a pass.
  Rides with it: the Definition of Done's Speed budget gains the test for what **earns** an e2e
  (behaviour unprovable below the browser), and three docs that would otherwise read as false or
  wired are corrected — `SKILL.md`'s "there's no coverage tool", its inverse red flag, and
  `AGENTS.md`'s unenforceable "No coverage drop on changed files".
  **Acceptance:** coverage runs post-merge and gates nothing; an untested file inside `include`
  reads 0%; all six fail-loud conditions probed red independently, condition 1 against a test file
  that PASSES while leaking an unhandled rejection — the case the other five cannot catch.

- **DX-12 — `db:verify` as per-feature suites.** 📐 **PLANNED, PANELLED AND DEFERRED 2026-11-07**
  ([plan](./plans/dx-12-verify-suites.md)). `packages/db/scripts/verify.ts` is 7,213 lines and every
  DB-touching PR appends before its last line — 26 commits in six weeks. `docs/parallel-work.md`
  already names the response to a file that keeps failing gate 6: _"the file is doing two jobs —
  which is a refactor, filed as a row"_. **This is that row.**
  🔴 **Deferred because its premise did not survive the panel**, and the plan's review-response log
  is the artifact: the split does **not** unlock parallel lanes (the CRUD-1 milestone's 2026-10-23
  gate run already found _"gate 1 fails for every pair, on the guide alone"_, so CRUD-1's lanes are
  orders of work, not concurrency), the proposed evidence could not prove no assertion was lost, and
  **three** guards hard-code the path rather than one. **Do not re-plan this from scratch** — the log
  carries five lenses' worth of findings, each verified against the tree.
  **Trigger:** the next PR that would add a large block to `verify.ts`, or the first time two tracks
  genuinely need to append to it. **Shape when it happens:** one PR — a `SUITES` loop at the bottom
  of an otherwise untouched `verify.ts`, the newest self-contained blocks moved, the three guards
  widened and each probed red. Not the three-PR version the plan's body describes.

- **SCHED-1 — scheduling as data: multiple programs per athlete.** _(Ray, 2026-09-18.)_
  📋 **Plan: [plans/sched-1-scheduling-model.md](./plans/sched-1-scheduling-model.md)** (2026-10-11) — five chunks, the first two with no DB; it does **not** close this row.
  ⚠️ _2026-11-14:_ chunks **1a and 1c** move to **Beta 0** in [FAM-1](./milestones/fam-1-family-program.md) (steps 2 and 5); 1b, 1d and 1e stay Beta 1.
  📐 **Model: [ADR 0007](./decisions/0007-scheduling-model.md)** — recurrence is a weekday SET as rows
  (no RRULE) and `daily` is seven rows; rotation becomes an anchor + an ordered list **on the block**
  (not the assignment — one program must not get N phases, or co-training siblings desynchronize) and
  stays calendar-indexed; dueness is derived and the day's verdict is **recorded and snapshots what it
  judged**, at a boundary derived from `WRITABLE_DAY_RADIUS`. It closes both of this row's open
  questions below. ⚠️ **It authorizes only two tables** — the assignment row and the weekday rows — and
  **does not close this row**: requirement 3's third converging problem, `routine_config`'s schedule, is
  deliberately deferred there. Today an athlete
  has exactly one daily routine and one implicit strength split. Ray's model: **an athlete has several
  programs, each with its own schedule** — a "daily" program (the habit routine), an S&C program on
  Mon/Wed/Fri, conditioning on other days — and the coach decides which of them feed the streak (MOT-1.3).

  **The reason this is worth its own row: three unrelated-looking problems are the same missing
  primitive — a schedule that lives in data.**

  1. **The weekday → `day_role` map is a hardcoded app const.** `DAY_ROLE_BY_WEEKDAY` in
     `apps/web/lib/programming/day-role-schedule.ts` — Ray's Mon/Wed/Fri split, in code. Changing a
     training day is **a deploy, not an edit**, and a second household silently inherits Ray's split
     ([tech-debt](./tech-debt.md)).
     ⚠️ _2026-11-19:_ `DAY_ROLE_BY_WEEKDAY` left the code in #151 (2026-09-25), when this file became
     the A/B date-parity `resolveDayRole`. FAM-1 12f PR 1 (#725) deleted the file. A household now
     sets which workouts run on which weekday in its own program's week
     ([program-builder](./features/program-builder.md)).
  2. **`routine_config` has no schedule at all** — it is implicitly every day, so "this kid does mobility
     only on practice days" is unrepresentable.
  3. **MOT-1's streak needs to know what is DUE today**, or it breaks on a correctly-taken rest day.

  Build the primitive once and all three close. That three independent needs converge on it is the best
  evidence the abstraction is real rather than invented.

  **What already exists to build on** — this is less net-new than it sounds:
  - `program_blocks → prescriptions → prescription_targets` (V1-10), with `day_role` already on the
    prescription. A block **is** a weekly plan; it just can't say which weekday it lands on.
  - `profiles.routine_config` (V1-18) + its shipped coach editor at `/p/[profileId]/routine`.
  - `routineItemSchema`'s `conditional` marker, documented as "an OPAQUE cosmetic marker… **scheduling
    flips it functional later**" (`packages/shared/src/routine.ts:43`) — the down-payment, already made.
  - `localDayIso` / the `tz` cookie (V1-6c). **"Due today" must resolve on the athlete's local calendar
    date**, not UTC — the same correctness V1-6c already bought, and a streak that rolls over at the wrong
    hour is exactly the bug that destroys trust in a streak.

  **The design constraint, and the way to get this wrong: unify the SCHEDULING layer, not the CONTENT
  shape.** `routine_config` is an ordered list of activity keys; `prescriptions` are movement + sets +
  reps + load. They are different shapes because they answer different questions. Collapsing them into
  one "program" table would force a one-tap rice-bucket check-in through prescription machinery it does
  not need — and the JSONB routine was a deliberate, documented exception in the first place. A program
  should be **a thing with a schedule**; what is _inside_ one may stay two shapes.

  **A THIRD shape exists — session-indexed rotation (2026-09-23).** Ray's real daily program
  ([samples](./samples/youth-daily-program/README.md)) runs **every day**, alternating `A → B → A`, with
  the letter derived from **completed-session count, never the calendar** — the spec is explicit that
  `date % 2` silently doubles up box jumps after any missed day, and a sample session proves it. This is
  **not** the rejected quota shape: "is it due today?" is always **yes**; the open question is _which
  variant_, which is a function of history. It therefore needs the **recorded daily verdicts** this row
  already requires. The assigned-days decision below stands for weekday blocks; it simply is not the only
  shape.

  **One schedule shape: assigned days.** _(Ray, 2026-09-19.)_ A schedule says **which days** a program is
  due — `daily`, or `Mon/Wed/Fri`. A **quota** shape (`3×/week`, any days) was considered and **explicitly
  rejected**: the coach selects the days. That keeps "is this due today?" a lookup rather than a
  computation, and it is the single decision that keeps MOT-1's streak arithmetic-free. See MOT-1.4 for
  the tradeoff accepted.

  **On multiple streaks — SETTLED (2026-09-19): there is one.** An intermediate draft proposed
  per-program streaks with configurable periods; Ray dropped it in favour of one daily streak with
  inclusion flags (MOT-1.4). My earlier dilution objection and the counter-argument that these are
  genuinely different commitments are both moot — the simpler model covers every case posed.

  **Changes a stated assumption:** tech-debt names **Clerk / multi-household (v1.5)** as the promotion
  trigger for the hardcoded schedule. MOT-1 now pulls it forward **independently of Clerk** — the streak
  needs scheduling for a single household. The trigger is whichever lands first.

  ### SCHED-1 — three requirements from Ray's real case (2026-09-21)

  Ray's actual programming: **calisthenics daily, year-round, in the streak. Off-season, add S&C on
  assigned days.** Checked against the schema, that case needs three things the model does not have.
  Together they **resolve this row's first open question** and add one requirement that is cheap now and
  a data migration later.

  **1. A program is assigned to an ATHLETE, not just a household — and that assignment row is where
  everything lands.** Today `program_blocks.householdId` has **no `profile_id`**
  (`packages/db/src/schema.ts`); the only per-athlete link is `prescription_targets.profile_id`, which
  carries per-kid **loads and reps on a shared block**. So the model currently says _"both kids do this
  program, at different loads"_ — fine for the shared calisthenics case, but it cannot express _"one
  sibling does S&C, the other doesn't,"_ which is exactly what adding a seasonal program to one athlete requires.

  **This answers the open question: the schedule belongs on a block↔athlete assignment row**, not on
  `program_blocks`. And the same row is the natural home for all three of these — one row saying _this
  athlete does this program, on these days, between these dates, and it counts toward the streak._ That
  convergence is the argument for the assignment row, not just a convenience.

  **2. Programs need a date range — nothing models seasonality.** Grepped: no `active_from`,
  `starts_at`, `season` or `effective` column exists anywhere in the schema. A block has `slug`, `name`,
  `notes`, timestamps — it is active forever until soft-deleted. Ray's year-round calisthenics is an
  **open-ended** assignment; the off-season S&C is a **bounded** one. Nullable `active_from` /
  `active_to` on the assignment covers both. Note soft-delete is **not** a substitute: deleting the block
  destroys the record of what was programmed last November, which requirement 3 depends on.

  **3. The streak's daily result must be RECORDED, not recomputed — decide this before building, not
  after.** If "what counted" is derived live from current config, then **editing a program rewrites
  history.** Add S&C to the streak on 1 November and every prior day is re-judged against a bar that did
  not exist then; drop it in-season and the reverse. For an athlete whose programming legitimately
  changes twice a year, **the streak number would move when the coach edits a program**, retroactively,
  for reasons the kid cannot see. That is the single worst thing a streak can do — constraint 2 is about
  not making a break feel like failure, and an unexplained retroactive break is worse than a break.

  **Fix:** when a day closes, persist its verdict as a fact. History becomes immutable and a program
  change affects only the future — so a kid at 200 days keeps 200 when S&C is added, and the harder bar
  applies from that day forward. This also makes the streak a cheap read instead of a recomputation over
  all history.

  **Open, arising from 3:** **when does a day close?** The lazy form — on the next read, evaluate every
  unevaluated day up to _yesterday_ in the athlete's local zone — avoids a scheduled job and is probably
  right, but it is **tz-sensitive** and must use V1-6c's `localDayIso`. · **What happens to a recorded
  verdict when an entry is logged LATE** (a backdated set, once V1-15 day navigation exists)? Either the
  day reopens and re-scores, or it does not — both are defensible, neither is free, and picking one late
  means a backfill.

  **Still open from before:** does a "program" subsume the daily routine or sit beside it? · **needs a UX
  panel** (it reshapes the coach editor) and an engineering panel (migration + a new subsystem).

<a id="clone-1"></a>

> 📐 **Planned and panelled (2026-10-23):** [plan](./plans/clone-1-save-as-copy.md), [PROG-1](./milestones/prog-1-programs-and-scheduling.md) step 7.

- **CLONE-1 — clone a workout, edit the copy, choose which athletes move to it.** _(Maintainer,
  2026-10-07.)_ The need is to **replace** a workout, not to edit the one in use: copy Strength A, change
  its movements, sets and reps, then move an athlete onto the copy. Editing in place (V1-22 chunk 4)
  is a different need.

  **Decided: per athlete, not household-wide** _(maintainer, 2026-10-07)_. Saving the copy asks which
  athletes move to it; the default is none. Moving one closes their current
  [`program_assignments`](./decisions/0007-scheduling-model.md) row (`active_to`) and opens one on the
  copy (`active_from` = today). Nothing is deleted, so the old program, each entry's snapshotted
  prescription ([ADR 0005](./decisions/0005-programming-model.md) decision 5), and the assignment dates
  together say who ran which version, when. That is most of what versioning would buy, without a version
  subsystem.

  - **Rejected: household-wide replacement.** "The newest block per day role wins" (programming guide,
    invariant 3) would make a copy replace Strength A for **every** athlete at once, including the
    maintainer's own training, with no way to keep one athlete on the old version. It needs no new
    table, which is what made it tempting, but `program_assignments` would supersede it.
  - **Grain:** the clone is a **block** (`program_blocks` + its `prescriptions` + `prescription_targets`),
    because an assignment points at a block. Cloning a single day inside a block is the `workouts` arc,
    which [ADR 0007](./decisions/0007-scheduling-model.md) records but does not authorize.

  **Gated on, in order:**
  1. V1-22 chunks 2 and 3 (the log-time snapshot writer and the backfill). Until both land, switching
     an athlete's program rewrites the `prescribed` column of their past exports.
  2. SCHED-1's `program_assignments`, plus Today reading the athlete's **assignment** instead of
     `programDayRows`' newest block. ADR 0007 decision 4 prices that read change as **byte-affecting**
     for the CSV export, so CLONE-1 is the first row that needs it decided.
  3. The V1-22 editor (chunks 4 and 6), which edits the copy rather than the original.

  **Out of scope:** comparing two versions, and a version history screen. ADR 0005 keeps versioning
  additive "whenever it earns a screen"; whether the copy records a `cloned_from` link is a question for
  this row's plan. **Owes** a plan, the engineering panel with the DB-safety lens (block creation and a
  copy across three tables), and a UX panel (the "who moves to this version?" step). Milestone: not yet
  assigned; Beta 1 ("program editing, schedules") is the natural fit.

<a id="retire-1"></a>

> 📐 **Planned and panelled (2026-10-23):** [plan](./plans/retire-1-archive-program.md), [PROG-1](./milestones/prog-1-programs-and-scheduling.md) step 8.

- **RETIRE-1 — archive a program so it stops appearing, without losing its history.** _(Maintainer,
  2026-10-08.)_ [CLONE-1](#clone-1) makes old versions pile up: every replacement leaves the previous
  program behind. Archiving hides a program from the program editor, from the list of programs to clone,
  and from new assignments. It changes nothing about the past: entries, their snapshotted
  prescriptions, and the assignment dates still render and export exactly as before.
  - **Archived is not deleted.** An archived program's history must stay readable, so archiving needs its
    own marker, and the plan decides its shape. 📐 **[ADR 0008](./decisions/0008-deletion.md) confirms the
    separate marker but corrects the reason:** "soft-deleted parents drop their children out of live reads"
    is **false for the two grouping parents** — the day read puts `deleted_at` in the `ON`, so a hidden
    session or superset **degrades its members to flat rows** instead ([`entries.ts:164-175`](../apps/web/lib/dal/entries.ts)).
    The real discriminator: **archive is a lifecycle state a parent can see and restore from, orthogonal to
    existence; a hide is invisible and ends in erasure at `N`.** ⚠️ And [ADR 0007](./decisions/0007-scheduling-model.md)
    already authorizes a **fourth** act on this subtree — closing an assignment (`active_to`) — which is the
    open question below.
  - **Undo is required:** an archived program can be restored.
  - **Open for the plan:** archiving a program that an athlete is still assigned to. Either it is
    refused, or it closes the open assignments; both are defensible, and the UX panel should weigh
    which one surprises a parent less.
  - **Gated on CLONE-1** (which creates the pile) and SCHED-1's assignments. **Owes** a plan, the
    engineering panel with the DB-safety lens, and a UX panel.

<a id="hist-1"></a>

> 📐 **Planned and panelled (2026-10-23):** [plan](./plans/hist-1-program-history.md), [PROG-1](./milestones/prog-1-programs-and-scheduling.md) step 9.

- **HIST-1 — see what program an athlete was running on any past date.** _(Maintainer, 2026-10-08.)_
  "What was this athlete doing in March, and how did it go?" The data will exist once CLONE-1 ships
  (assignment rows with start and end dates, plus each entry's snapshotted prescription), but no screen
  shows it. Two candidate surfaces, for the UX panel to choose between or combine:
  - **a dashboard widget** (with [V1-16](#v1--online-kids-logger-generalized-model-still-no-offline-no-login)
    / DASH-1): a timeline of the athlete's programs; or
  - **a date selector on the program page:** pick a date and see that day's program as it was then.
  - **Gated on CLONE-1** (no assignment history exists before it). Which surface wins decides the
    roadmap pillar: Insight for the widget, Authoring & Scheduling for the program page. It is filed
    under Insight until then. **Owes** a UX panel and a plan.

- **V1-25 — the logging loop, from four sessions of real use.** _(Ray, 2026-09-29.)_ Four requests
  that arrived together and are **one theme**: the form should know what the athlete already told it —
  about the movement, about the day, and about yesterday. Filed as one row because they share a
  surface and two of them share V1-24's reframe; **split at implementation**, not here.

  ### 1. The scaffold's set count is hardcoded, and belongs to the coach

  `DEFAULT_SCAFFOLD_SETS = 3` (`strength-form-scaffold.ts:92`) — an **app constant**, not a coach
  decision. Ray wants **5** for his kids, and wants to set it **in the editor**. Two layers, and they
  are different rows' worth of work:

  - **The value:** the YDP seeds `sets: null` on every rotating and core movement _deliberately_ (the
    paper sheet shows no targets — "the absence of a target reduced the 'I failed today' effect"), so
    `clampSetCount` falls through to the app default. A per-athlete or per-program default is a
    **prescription** concern, not a form one.
  - **The control:** "set it in the editor" is **V1-22's** surface (program authoring), which does not
    exist yet. An interim is an input on the scaffold button itself — _how many sets?_ — which is
    cheap, needs no schema, and is the thing Ray can use this week.

  ⚠️ Do **not** solve this by changing the constant to 5: it is Ray's number for his kids, not a
  default for a stranger's first session (ONB-0/ONB-2 own that).

  ⚠️ _2026-11-19:_ `strength-form-scaffold.ts` was deleted by FAM-1 12f PR 1 (#725), and
  `DEFAULT_SCAFFOLD_SETS` and the scaffold button went with it. A parent now gives each item its
  number of sets in the workout editor ([program-builder](./features/program-builder.md)). Check
  what is left of this ask against that before planning it.

  ### 2. ~~Pre-select BW on bodyweight movements, and clear it when a weight is typed~~ ✅ shipped as V1-26 PR-A, DIFFERENTLY

  **Both halves of this were dropped on review, and the plan says why**
  ([v1-26](./plans/v1-26-form-knows-the-movement.md)). The catalog declaration does now reach the form
  — but on the **Unit select**, not as a pre-tapped chip.

  - **Pre-selection re-opens the V1-19 submit wedge.** `isUntouchedScaffold` requires
    `!s.isBodyweight`, so a scaffolded set seeded `isBodyweight: true` is permanently "touched" and
    blocks submit behind a collapsed card whose `required` reps input is unmounted. Doing 5 of 7
    programmed movements would have been unsubmittable. Found independently by both panels.
  - **Auto-clear makes `BW+8 (vest)` unmaintainable** — backspacing a typo in the weight destroys the
    mode — and it is a control changing state off-screen under the keyboard, announcing nothing (the
    checkbox is `sr-only`). Leaving BW on has no data-loss failure; clearing it silently converts a
    weighted push-up to `8 × 10 lb`, which is the 2026-09-28 incident mirrored.

  What shipped instead: the declared unit seeds the select (visible, overridable), and tapping BW on a
  catalog-declared-loaded movement raises a **non-blocking** note.

- **V1-30 — the log form offers units the server rejects.** ✅ **30a** (every offered unit saves and exports; BW/band refused on a time or distance) · 📋 [**plan**](./plans/v1-30-loggable-units.md). 🔴 **P0, reported 2026-09-30** by the
  `review-pr` run on #171: the strength form offers 9 units and the server's schema rejects 7 of them
  (`sec`, `min`, `in`, `cm`, `ft`, `m`, `yd`), since #141. Picking one fails the whole submit.
  Reproduced by #201's red-first commit; filed from #176's review.

- **V1-30b — the form stops inviting the shapes V1-30a refuses.** 🟡 Filed 2026-10-01 from the V1-30
  UX lens. 📋 [**plan**](./plans/v1-30b-form-stops-inviting.md) — **✅ COMPLETE — 30b-i (#234) + 30b-ii** (the form offers only what the server keeps: chips mass-only, Measuring clears the load modes in one update, per-dimension field word, one precision for every unit); **30b-ii** moved the stored-value ceiling to a PER-UNIT bound in the session refine (a real `3219 m` run and a `2400 sec` hold are accepted; the same number in the wrong unit is not) and spelled the five length codes in history with correct singulars. Per-dimension blank copy was already done by V1-27. Filed from ([plan § V1-30b](./plans/v1-30-loggable-units.md#v1-30b-filed-not-in-this-pr-the-form-stops-inviting-the-bad-shapes)).
  Hide BW / band on a time or distance movement and clear them when Measuring changes; label the field
  `time` / `distance` instead of `weight` (placeholder and aria-label); per-dimension blank copy
  ("Enter the time."); a hint when Measuring differs from the catalog's dimension; `step="0.5"` blocks
  `6.25 ft`; the shared 2000 cap now refuses a real 2-mile run in metres (3219) or a 40-minute hold in
  `sec` as "too high" (per-dimension caps, copy "check the unit"); history shows raw codes (`20 m`)
  where the picker says "Metres". A UI PR: a UX reviewer plus screenshots.

- **V1-33 — time and distance sets can't be edited.** 🟡 Filed 2026-10-01 (V1-30 UX lens). The edit
  guard is mass-only (form and SQL, invariant 3), so a `300 sec` typo needs a hand-written correction.
  Since V1-30 these sets are savable, so the population is real. Sequence after V1-30b.

- **V1-34 — jumps and holds open as Weight / Pounds.** 🟡 Filed 2026-10-01 (V1-30 UX lens). Box Jump,
  Broad Jump and Hollow-Body Hold have `unitDefault: null` (`catalog-movements.ts`), so the scaffold
  seeds `lb`, and the quickest path ("tap BW, type 30") saves a mass. Needs a correction or migration,
  because the seed is `ON CONFLICT DO NOTHING`.

- **V1-37 — a timed card asks for reps it doesn't have.** 🟡 Filed 2026-10-03 (V1-30b UX panel). A time
  card keeps the `reps × time` layout and requires reps ≥ 1, so on a plank a kid's natural move — type
  `30` into the first field — lands in reps and gets "Enter the time.", and a slip saves `30 × 1 sec`,
  which can't be edited (V1-33). Decide the timed-set shape (reps optional, defaulting to 1 on submit, or
  a single duration field); don't prefill a value the athlete didn't confirm. Sequence with V1-33/V1-34.

- **EXP-1 — one unexportable unit 500s the whole export.** 🟡 Filed 2026-10-01 (V1-30 architecture
  lens, pre-existing). `export/route.ts` has no try/catch around the builders, so any tripwire unit
  (none is offered: V1-30 made every strength unit export, and CSV-1 converts a kg bodyweight rather than
  throwing — but a new unit code could still trip one) fails every row. Do NOT fix it by skipping the bad
  row: gaps are normal in these files, so a dropped row reads as a day off — silent loss. Per-row failure or a
  typed error page.

- ✅ **V1-36 — the set-edit guard is looser than the UI says. CLOSED with the path (LEGACY-1 C2b,
  2026-11-26).** Filed 2026-10-02 by the V1-24 3a fact sheet: a crafted POST could edit a set the UI
  showed as locked. The gap was in `updateStrengthSetById`'s guard, which is deleted, and the client
  check it cited (`set-display.ts`) no longer exists.

<a id="legacy-1"></a>

- ✅ **LEGACY-1 — retire the legacy strength write path. CLOSED 2026-11-26.** _(maintainer,
  2026-11-19, on the FAM-1 12f plan's Q4; FAM-1 plan decision D51. Tech debt, after FAM-1.)_
  [Plan](./plans/legacy-1-retire-strength-path.md), approved 2026-11-20 after a three-lens panel.
  FAM-1 12f left the old strength form's write path in place with no caller; this row deleted it in
  five PRs: A (#807, unused shared exports), B (#814, the kept proofs moved onto a legacy-row
  fixture), C1 (#815, the app DAL), C2a (#828, the writer's `db:verify` proofs) and C2b (the writer,
  its movement resolver, `prescribedSnapshotsFor`, `weeklyAdherenceRows` and the legacy schemas).
  Every proof of a property live code or schema still has was kept. It closed `TEN-2b-1` (overtaken)
  and `V1-36`, and re-scoped `TEN-2b-2`. `lib/entries/entry-label.ts` stays (D21). What the schema
  still holds is [tech-debt](./tech-debt.md) → "Columns the legacy strength writer was the last to
  write".

- **E2E-3 — `export-full-day`'s determinism check can race another spec's strength write.** 🟡 Filed
  2026-10-02 (V1-24 3a correctness lens). Its comment says no other spec submits the strength form;
  `scaffold-submit` has since V1-19, on the same profile and month. Compare only the probe's rows.

- **V1-31 — the strength form's dropdowns may snap back after a rejected save.** 🟡 **Suspected, not
  yet reproduced** (found 2026-09-30 while fixing #180). React 19 resets a `<form action>` after the
  action returns, **including on an error**, and its native `form.reset()` puts a controlled `<select>`
  back to its first option: React keeps a controlled input's reset target in step with state but not a
  select's `defaultSelected`. #180 hit exactly this on the bodyweight Unit (kg silently became lb) and
  fixed it with a layout-effect resync (`bodyweight-form.tsx`, see `docs/features/write-path.md`).
  `strength-form.tsx`'s Measuring and Unit selects sit inside a form action the same way. Its saved data
  comes from state, so a submit is probably right, but after a rejected save the VISIBLE select may show
  the wrong unit. **First step: a probe** (reject a strength save with a non-default unit, read the
  select); fix only if it reproduces, with an e2e.
  ⚠️ _2026-11-19:_ `strength-form.tsx` was deleted by FAM-1 12f PR 1 (#725), so the selects this row
  would probe are gone. Before closing it, check whether any select on the day page or in the workout
  editor sits inside a form action the same way ([day-page](./features/day-page.md),
  [program-builder](./features/program-builder.md)).

- **V1-32 — several weigh-ins a day, one per time-of-day slot.** 🟢 **Feature, deferred** (Ray,
  2026-09-30). Weigh on waking and before bed, and see the **overnight change** (bedtime on day D →
  morning on D+1). Each weigh-in carries a **slot** (`context`: `morning · pre-practice ·
post-practice · bedtime · other`), and the natural key is **one per (profile, day, slot)**: a
  double-tap still can't make two `morning` rows, but morning and bedtime coexist. **Slots, not free
  timestamps**, because a bare timestamp brings back the duplicate row V1-24 exists to stop. The saved
  time still shows on the receipt. **All profiles** (Ray's call, B). The legacy CSV already has this
  column (`docs/samples/legacy-csv/bodyweight/README.md`: `morning / pre-practice / post-practice /
random`), so this also ends the export's always-empty `context` (`packages/shared/src/csv/bodyweight.ts`).
  - **Schema prerequisite rides in V1-24 1d, not here** (the
    [1d amendment](./plans/v1-24-form-is-the-day.md#amendment-2026-09-30-the-index-is-slot-ready-v1-32)):
    the `context` column and the `(profile, day, context)` index land there, with every weigh-in
    `morning`, so this row needs **no index swap** later. What remains here is the slot picker,
    a receipt listing several weigh-ins, the overnight delta, and the form accepting slots other than
    `morning`.
  - **Owes:** a plan + **full UX panel** (the weigh-in form changes on a phone, on the gym floor).
  - **For the panel:** the legacy README's youth-safety rule says bodyweight is for _"tracking growth
    and relative strength, NOT weight management… never cut weight"_. Ray chose all profiles knowingly.
    The panel decides how an overnight delta reads on a kid's profile, and `morning` stays the weight
    that relative strength uses.
  - **After** V1-24 1d/1e and the AUDIT-1 P0s.

- **CSV-1 — a `kg` bodyweight exports as a bare number under `weight_lb`.** ✅ **Fixed — kg is CONVERTED (Ray, 2026-10-02).** The export read carries the unit; `buildBodyweight` writes an `lb` weigh-in as logged and a `kg` one as kg × `LB_PER_KG` (exact) rounded half-up to one decimal (the form's `step`), appending `logged <value> kg` to its notes so the number the athlete logged stays in the row. Any other unit still throws (a tripwire). Chosen over refusing — a kg tap is ordinary, unrepairable in the app, and would have 500'd the profile's whole export history — and over widening the contract (the header is legacy bytes). 🔴 **P0, found
  2026-09-30** by V1-24 PR 1b's correctness lens (#187), **outside that diff**. `bodyweight-form.tsx`
  has offered `kg` since V1-3 (#35). But `packages/db/src/queries/export-month.ts` has **never selected
  `unit`**, and `buildBodyweight` writes `formatNumeric(r.weight)` into a column headed `weight_lb`.
  So a kg weigh-in exports as `84.5`, and the Claude workflow reads that as **pounds**: a silent 2.2×
  error in a trend a coach reads. It doesn't throw, which is what makes it bad. `csv/value.ts` refuses
  exactly this for strength loads (_"a converted number is one the athlete never logged"_), and the
  bodyweight path has no equivalent. **Fix:** ~~(1) check prod for existing kg rows~~ — **answered
  2026-09-30 by V1-24 PR 1c's read: there are none.** All 10 live bodyweight rows are `lb`
  (`2026-07-29` → `2026-09-30`), so no correction is owed and this is now a **pure app PR**; (2) select
  `unit` in `bodyweightMonthRows`
  and ~~refuse a non-`lb` weight in `buildBodyweight`, so the export fails loudly~~ (superseded by (3): kg is
  converted; only an unknown unit still throws). ⚠️ **Not**
  `assertExportableUnit`: since V1-30 it RETURNS `'kg'` (strength loads spell it `85kg`), so calling it
  here would write `84.5kg` under a `weight_lb` header. CSV-1 needs its own lb-only guard for that
  column. (3) Convert, or widen the contract — **decided 2026-10-02: convert, keeping the original in
  notes** (above).
- **DAL-1 — `listEntriesForDay` does not exclude a soft-deleted profile.** ✅ **Fixed** (it now scopes by
  `isLiveProfile`, pinned by `lib/dal/entries.test.ts`; review found `weeklyAdherenceRows` had copied
  the same join, so it was fixed too, with a `db:verify` proof). 🔴 **P0, found 2026-09-30**
  alongside CSV-1 (#187). Its WHERE omits `isNull(profiles.deletedAt)`, one of two ownership sites
  that skipped it (the other was `weeklyAdherenceRows`). It's inert today because no profile is soft-deleted, but it breaks the
  ownership invariant the moment one is. **Fix:** add the predicate, plus a DAL test that a
  soft-deleted profile's entries don't come back. `writers/ownership.ts` (V1-24 PR 1b) is the natural
  place to make it unskippable.
- **DAL-2 — the live-profile ownership predicate was hand-written at nine sites.** ✅ **DONE
  2026-10-08, folded into TEN-1** (1b the profile-resolution sites and everything `ownedEntryIds`
  reaches, 1c the tail, 1d the corrections registry). **The hand-written count is zero**, and the
  predicate now also carries the household — a security predicate is the last thing that should drift
  between call sites (DAL-1 is what drift looks like). Held there by
  `packages/db/src/scope.test.ts` (no defaulted `scope` parameter, one reader of
  `scope.householdId`) and `apps/web/lib/dal/scoped.test.ts` (no DAL function builds its own
  predicate). Its exception lists are the source of truth: assertion 1 (scope) allows
  `catalog.ts`'s three entries (two reference reads and one write, `findOrCreateMovementId`);
  assertion 2 (no hand-written predicate) allows only `household.ts#reportScopeMiss`'s
  existence-only probe.
- **SEC-3 — a failed DB call can send a kid's bodyweight to Sentry.** ✅ **Fixed 2026-10-01** (`fix/sec-3-sentry-db-params`):
  the scrubber cuts `params:` off every message and drops `params` keys at any depth. 🔴 Found 2026-09-30 by #192's
  security lens. drizzle-orm's `DrizzleQueryError` message embeds the query's params
  (`Failed query: … params: …`), `withServerActionInstrumentation` captures the thrown error, and
  `scrubSentryEvent` strips cookies, headers and form data but not `exception.values[].value`. So any
  timeout or dropped connection inside a bodyweight write ships the value to a third party
  (SECURITY.md → Logging). **Fix:** cut each exception value at `\nparams:` (and drop `params` keys
  from `extra`/`contexts`) in `scrubSentryEvent`, with a test built on a real `DrizzleQueryError`.
- **SEC-4 — `safeInternalPath` accepts only same-origin paths.** ✅ Found 2026-09-30 by #193's security
  lens. The shared redirect helper (the gate page and the gate Server Action) checked only for a single
  leading slash, but the URL parser rewrites `\` to `/` and drops tab/CR/LF, so some single-slash
  paths resolve to another origin. It now rejects backslashes and control characters (raw or
  percent-encoded) and requires the path to resolve to the same origin. Fixed before AUTH-1 or an
  invite flow reuses the helper.

- **V1-27 — doing SOME of a movement's sets blocks the submit.** ✅ **Fixed (#207)** — trailing empty sets are no longer required or sent, and a line above **Log strength** says what will be logged. 📋 [**plan**](./plans/v1-27-partial-sets.md) (approved by Ray 2026-10-01, trailing-set trade-off accepted). 🔴 **P0, found 2026-09-30** by
  `e2e/scaffold-submit.spec.ts` while building V1-26 PR-A. `DEFAULT_SCAFFOLD_SETS` is 3 and `reps` is
  unconditionally `required`, while `isUntouchedScaffold` drops a whole **movement** and has no
  per-**set** equivalent. So a kid who does **2 of 3 prescribed sets** cannot submit at all — the
  browser refuses with "Please fill out this field" on a row they deliberately left blank — until they
  discover the per-row "Remove" button. That is the most likely way to do a prescribed movement on a
  gym floor, and the failure is the same "form appears dead" shape the guide already documents twice.

  **Why no test caught it:** the unit tests submit through `payload()`, which never runs native
  constraint validation, and no e2e had ever submitted a scaffolded form. The V1-26 spec now does, and
  it fills every row precisely so it does not depend on this bug either way.

  **Planned fix:** untouched sets **after the last touched set** of a movement are not `required` and
  are not submitted, and a line above **Log strength** states what the tap will log. A gap (an untouched
  set before a touched one) still blocks, with a message naming the way out. No server validation or
  wire change: the server already rejects a blank set. Related to V1-25 §1 (the athlete should be able
  to choose the set count up front) but strictly worse, because that one is friction and this one is a
  wall.

- **V1-35 — an error names "Pull-up" when the day has two Pull-ups.** 🟢 Filed 2026-10-01 (V1-27's
  panel). Strength-session errors were numbered by payload index ("Movement 3"), which drifts when an
  untouched card is dropped before the faulty one; #201 replaces the number with the movement's name.
  A name is ambiguous when the same movement appears twice in a day (legitimate — two blocks of
  pull-ups). Fix when it bites: carry the card's on-screen position for the label, bounded so it can
  never reject a valid session, read only on the error path, and never stored.

  ### 3. A logged form should look complete, not empty

  📋 [**plan**](./plans/v1-24-form-is-the-day.md) — planned jointly with **V1-24**, per the note below.

  > _"Once we've clicked Log Strength maybe we should change the treatment to make it appear complete.
  > Same for Log Weight or check-ins — keep the value and just make it appear complete."_

  This is **V1-24's reframe reaching every form**, and the two rows should be planned together: V1-24
  is _the form holds today's values so you can edit them_; this is _and it looks like you're done_.
  Today the three forms disagree — check-ins render **checked + inert**, bodyweight and strength
  render **empty**, and the day's truth is in a read-only list underneath.

  **Ray asked for a design pass on this specifically** ("lets do some UX/design revisions on this to
  get the best UI for it"), so it gets the full UX panel rather than a chosen treatment. The real
  question is not styling: it is **what "complete" means when the value is still editable** — a
  checkmark that implies finality on a field you can still change is a lie, and an inert field you
  cannot correct is V1-24's bug in a nicer costume.

  ### 4. A calendar by the date, with a dot on days that have activity

  Reachable **from the date line** on Today; days with any logged activity carry an indicator, days
  without carry none — so a month tells you the streak story at a glance.

  Mostly **already specified**: this is the brainstorm's **v2 month calendar**
  ([day-navigation](./plans/day-navigation-and-dashboard-brainstorm.md)), whose read is one bounded
  query — `SELECT DISTINCT activity_date … WHERE profile_id = ? AND activity_date >= :monthStart AND
< :nextMonth`, index-covered by `idx_entries_profile_date`, ≤31 rows. It is **V1-15's v2**, and
  V1-15 (prev/next paging + the dated route) is planned but unbuilt — the calendar needs somewhere to
  navigate **to**.

  ⚠️ **Sequenced after V1-15**, and it composes with **MOT-1**: the dots and the streak are the same
  fact rendered two ways, so they should share one read rather than each growing their own.

- **~~V1-28 — paging to another day left the last day's form behind.~~** ✅ **Fixed 2026-09-30**,
  reported from real use. V1-15 made day navigation a client-side RSC transition, and
  `StrengthFormBody` was keyed on `gen` — a SUBMIT counter — so the subtree never remounted on a day
  change and every uncontrolled field kept its first-mount DOM value.

  **The damage was the day-role select.** Paging from a Strength B day back to a Strength A day left
  it reading "Strength B" under a header reading "Strength A". Its own docblock says the stored
  value's whole worth is PROVENANCE — _"a non-null day_role must mean a human asserted it"_ — and it
  is the column V1-13's CSV reads as `session_type`. So the bug did not merely look wrong: it wrote a
  day role the athlete never chose, into the column the export trusts most.

  Fixed by keying on the day as well (`${day}:${gen}`), which also clears typed-but-unsubmitted
  movement cards on a day change — the intended trade, since carrying them silently lets Day B's
  movements be submitted onto Day A. Covered by `e2e/day-nav-form-state.spec.ts`; the check-in form
  was already safe (its checked state is controlled, with a comment saying exactly why).

- **V1-24 — the form IS the day's state: edit what you already logged.**
  **PR 1a ✅** (the receipt, read-only — removes the second-submit path through the UI; concurrent
  mounts can still duplicate until 1d) · **PR 1b ✅** (the amend — a logged weight is correctable, on
  every day including closed ones) · **PR 1c ✅ applied 2026-10-01** (the duplicate-row
  correction: the prod read is committed in the plan — one group, one athlete, 2026-09-30, keeper named by
  Ray) · **PR 1d ✅ #210** (migration 0012, the bodyweight-scoped unique index, slot-ready for V1-32 —
  it keys on `(profile, day, coalesce(context, 'morning'))`; `context` already existed and nothing
  writes it, so NULL and `morning` must be one slot) · **PR 1e #214** (the create path's arbiter is
  target-less `ON CONFLICT DO NOTHING` in `insertBodyweightEntry` — replay → same id, another device →
  typed "already logged"; the `context` stamp and CHECK moved to V1-32). Then **3a** (strength, ahead
  of 2 by Ray's call 2026-10-02; split into **3a-i** ✅ the per-set amend → **3a-ii** ✅ the section
  receipt → **3a-iii** the fill skips logged movements, a dependency of 3a-ii; 📋
  [plan](./plans/v1-24-3a-strength-receipt.md)), 2 (check-ins), 3b (demote the list, plus session-less
  strength entries and the `Strength` heading rename).
  - **Re-scoped 2026-11-15 to the new day page** (the maintainer, against Beta 0's accepted
    prototype). **2 is not built**: 2a is cut (no Check-ins section remains), 2b is FAM-1 13b. 📋
    [PR 3b plan](./plans/v1-24-3b-logs-in-place.md): **3b-0** ✅ #461 one practice per day in the database ·
    **3b-page** ✅ #418 the old Check-ins and Strength forms, the "Logged entries" list and the
    "Calisthenics today" card leave the page; a logged practice shows its minutes · **3b-bw** ✅ #442 bodyweight logs with ✓ under a "Last time" hint, and a blank Save on Change clears it ·
    **3b-life-a** ✅ #479 a logged practice can be changed, and emptying the field clears it · **3b-life-b** ✅ #492 practice is logged by typing the minutes (10–300), and Wake can no longer be logged. Earlier entries
    are not shown until FAM-1 is done, and days before yesterday are read-only.
  - ⚠️ **1d is gated on 1c being `--apply`'d, not merely merged**, and on the duplicate query being
    re-run just before 1d merges. `migrate.yml` runs on every push to main with no gate, so a 1d that
    lands before the data is clean fails the index build and then **re-fails on every later push**,
    taking `db:seed` with it. Procedure in [runbooks.md](./runbooks.md).
  - **Follow-up (from #180's round-2 review, not yet done):** the receipt's three states the e2e
    CANNOT reach today — a **closed day with a weight**, a **closed empty day** (`No weight
logged.`) and **duplicates** — have unit coverage (`bodyweight-section.test.tsx`) and screenshots,
    but **no axe or 360px-overflow e2e**. The e2e seeds its profiles today, so `resolveViewedDay`
    floors every `?d=` into the writable window; covering them needs a backdated-profile fixture (the
    screenshot script's `seedClosedDays` is the precedent). Fold into 1b, which adds a control to
    every one of these states and must audit them anyway.
  - **Follow-up (from V1-27's panel, 2026-10-01): add a set to a logged strength entry.** Once V1-27
    drops trailing blank rows, a set done but not entered (or entered after an early **Log** tap) has
    no in-app recovery: logging it again creates a second entry for the movement on that day, and only
    a `db:correct` correction can merge them. 1b amends values; 3a/3b are a receipt and a list move.
    Belongs with the strength half of the amend.

  📋 [**plan**](./plans/v1-24-form-is-the-day.md) (with V1-25 §3 — the two rows are planned together,
  as this row says they must be). _(Ray, 2026-09-28, from logging a real session.)_ He logged an athlete's KB swings as **`20 × BW`** when it was **10 reps × 20 lb**
  — and then **could not fix it**, for either of two independent reasons. First data-correctness bug
  found by real use, and the data is still wrong on the day it happened.

  ### P0 — a bodyweight set is STRUCTURALLY uneditable

  `isEditableSet` (`apps/web/app/p/[profileId]/set-display.ts`) opens with `!set.isBodyweight`, and
  `updateStrengthSetById`'s WHERE mirrors it. **No path through the UI or the API can correct a BW
  set**, and there is **no delete action anywhere in the app** — so a mis-tapped BW is permanent.

  GAP-3 PR 4a's plan flagged exactly this class — _"a set with reps and no load renders `5 × ?` and
  `isEditableSet` then refuses to fix it — permanently unrecoverable, because there is no delete
  action in this app"_ — and the guard was restated rather than relaxed, on the reasoning that nothing
  could write the shape. **The YDP seed can, and did.**

  ### P0 — the form ignores the movement's own declaration

  `KB Swings` is seeded `isBodyweight: false, unitDefault: 'lb'` — the YDP spec marks bell weight
  **required**, not optional. `strength-form.tsx` reads **neither field** (zero references to either),
  so BW was offered on a movement that cannot be done at bodyweight. The catalog already knew; the form
  never asked.

  ### Ray's shape: keep the values in the form, drop the read-only list

  > _"Why not just keep them in the form if they exist so they can edit? Same thing for rice bucket and
  > bodyweight, keep the values populated there for that day, no need to render the results below."_

  A reframe, not a tweak. Today the form is **write-only** and the log below is **read-only**, so the
  day's state is rendered twice in two vocabularies — and the _editable_ copy is the one that does not
  show what happened. Ray's version has one surface: **the form holds today's values, and correcting
  them is editing in place.**

  It also answers a scrolling problem V1-23 has been chipping at: one logged session renders **29
  read-only lines** (`25 × BW` five times, `5 × BW` five times, …) between the athlete and the rest of
  the page.

  **What it costs, and none of it is optional:**

  1. **"Submit again to correct" fights the idempotency guarantee.** `writeStrengthSession` is per-row
     `ON CONFLICT DO NOTHING` on `client_id` — a replay is deliberately a NO-OP, which is what makes
     v1.5's offline sync safe. The resolution is almost certainly **edit as a distinct intent**, not
     re-submit-as-upsert.
  2. **Deletion becomes reachable, and the app has no delete.** Correcting 5 sets → 3 means removing
     two. Soft-delete exists in the schema; nothing uses it.
  3. **The check-in "inert once logged" rule is deliberate** — `checkin-form.tsx` renders a logged
     habit checked + inert on purpose. Rice bucket becoming re-tickable is a decision about what a
     check-in MEANS, not a rendering change.
  4. **V1-13's CSV export reads the other model.** "The form is the state" makes the DTO the form's
     shape; the exporter reads the logged-entry shape.

  ⚠️ **UI change of this size ⇒ UX panel BEFORE implementation** (AGENTS.md). **Split it**: the two P0
  bugs are fixable independently of the reframe, and there is wrong data on the board now.

- **SCHED-2 — practice + privates as a logged shape, not free text.** _(maintainer, 2026-09-24.)_ An athlete's
  regular week, which nothing in the app currently represents: private lessons on some weekdays, team
  practice, and an occasional early-morning private.

  **The maintainer's call for now: they do not need to be logged — put them in `notes`.** This row is the later
  version: a shape and a slot so mat time is structured data rather than prose.

  Why it matters beyond tidiness: the [YDP spec](./samples/youth-daily-program/README.md) §8 says _"mat
  time is real training load — if practice is logged, the composer should be able to drop the rotating
  movement and keep only the core plus every-day block."_ A structured practice entry is what would let
  the session composer respond to load; a note cannot. `wrestling_practice` already exists as a one-tap
  life activity (V1-7) recording `practice_minutes`, so the real gap is the **private** — a distinct kind,
  with a coach and a time window — and the link from either to the day's programming.

  **Consequence worth recording now, because it affects shipped code:** logging happens in the **evening**,
  with an occasional early-morning window. That is the window V1-6c's local-day boundary has to be right for, and
  it is the constraint any streak cutoff has to respect.

- **IMP-1 — import the paper-era CSVs.** _(Ray, 2026-09-24.)_ Nothing reads the legacy
  `data/<type>/<athlete>/<YYYY-MM>.csv` files into the DB, so the app holds none of that history — which
  is why V1-13's "byte-faithful round-trip against the legacy corpus" **cannot be run at all** and why
  the exported directory does not need to be human-readable.

  **Sequenced AFTER the exporter, deliberately** (Ray): the exporter fixes the format, and the importer
  is then written against it.

  **The concrete job** (Ray, 2026-09-24): take the old **named** directories — one per child, named for them —
  and import their rows against the matching **`public_id`**. That is the one place a human name ever
  meets the data model, and it happens once, under review, rather than on every export. Two things fall out. First, **the old named directories become the
  importer's test fixture** — real authored rows, every shape the census found, already scrubbed and
  committed at [docs/samples/legacy-csv](./samples/legacy-csv/README.md). Second, it is what makes the
  `public_id` export directory legible in hindsight: the importer maps a named directory onto the right profile,
  so a human name is never a path.

  ⚠️ **Four of the twelve `load` shapes are not currently importable** — `BW+8 (vest)` and
  `123 (50ft)` need GAP-3 PR 4b's worn-load slots, and `BW (unassisted)` / `30 (2x 15 DB)` are
  qualitative prose with no destination until V1-9a's notes. An importer that silently drops them would
  be worse than none; it must refuse or park them.

- **IMP-2 — re-export the imported corpus and diff it byte-for-byte.** _(Ray, 2026-09-24 — "the
  exporter, after the importer".)_ This is the proof V1-13 **cannot** give on its own, and the reason is
  worth stating precisely: its plan admits the byte-faithful round-trip _"cannot be run at all"_ today,
  because there is no importer and the app holds none of the legacy data. There is nothing to re-export.

  **IMP-1 changes that.** Once the eight real files are in the database, running the exporter over them
  and diffing against the originals is a true end-to-end check of the format — against rows a human
  authored, not fixtures we wrote from our own reading of the contract. That closes the gap V1-13's own
  risk table names: _"the exporter is provable only against fixtures we wrote… both the fixtures and the
  formatter encode the same understanding, so a misreading passes both."_

  ⚠️ **Since FAM-1 14a (2026-11-17) the export is no longer byte-faithful to the legacy files:** it adds
  a ninth column (`workout_name`) and quotes the RFC 4180 way (inch marks included). The diff therefore
  compares each row's first eight cells, read with a CSV reader, not bytes.

  **The diff will not be clean on the first run, and that is the point.** Known non-matches to expect,
  each already documented: four `load` shapes are not importable yet (`BW+8 (vest)` and `123 (50ft)`
  need GAP-3 PR 4b; `BW (unassisted)` and `30 (2x 15 DB)` need V1-9a notes), `bodyweight.context` can
  never be written by the app, and a typed `92.0` trims to `92`. Each mismatch is either a known gap or
  a real exporter bug — and telling those two apart is the whole exercise.

  Stronger than V1-14b, which round-trips a day the app itself authored: this round-trips **history the
  app did not write**, which is the only way to catch a shared misreading.

<a id="hh-1"></a>

- **HH-1 — the household is a PATH SEGMENT, and it comes before the athletes.** _(Ray, 2026-09-28.)_

  ✅ **Superseded in part by [ADR 0006](./decisions/0006-household-addressing.md)** — **Accepted:
  option A (session-only)** _(the maintainer, 2026-10-07; #252)_. **This row's URL clause is
  superseded and nothing else is:** the club question and the matcher / two-ids-ownership warnings
  below survive and still apply. `/p/<profileId>` stays the address, the household comes from the
  session through TEN-1's single seam, and a wrong household is a 404. **TEN-1 is unblocked and in
  flight.**

  Today every route is `/p/<profileId>` with **no household segment at all**, even though the data
  model has been multi-tenant since V1-1a (`households` + `profiles.household_id`). Ray's shape:

  ```
  mat-plan.dev/                       → sign up / log in          (not a raw picker)
  mat-plan.dev/<household-id>         → who's logging today?
  mat-plan.dev/<household-id>/edit-athletes
  mat-plan.dev/<household-id>/p/<profileId>
  ```

  **Decided: the household id lives in the PATH, not only in the session.** Clerk still authenticates
  and authorizes — but the household is _addressable_, so a URL identifies whose data it is rather than
  depending on who happens to be logged in. That is what makes a link shareable between two parents,
  and what stops "log in as the wrong account, see the wrong kids" from being a silent failure.

  ### ⚠️ "A household may even be a club for all we know"

  Ray's aside, and it is the most consequential thing on this row. If the tenant can be **the
  athletes' club** rather than _the maintainer's family_, then several things already shipped are sized for the
  wrong population:

  - **`households` is misnamed** for that case. Renaming a table is expand→contract, and it gets more
    expensive with every row that references it — cheapest to decide _now_, before an authoring UI
    writes to it.
  - **A club has coaches as well as athletes.** `profiles.kind` is `kid | adult` — a membership _role_
    (coach / parent / athlete) is a different axis, and PROF-1 is about to author into it.
  - **GAP-3 already assumed this.** The typed-measurement design was chosen over cheaper fixed columns
    explicitly because _"the population is a club, not two kids"_. The data model made the club bet;
    the URLs and the vocabulary have not.

  **This row does not have to settle the club question** — it has to avoid foreclosing it.

  ### What it touches, which is the real cost

  Not "add a segment". Every one of these has bitten this repo already:

  1. **Every route, link and `revalidatePath`.** `actions.ts` revalidates `'/p/' + id`; a household
     segment changes every one, and a missed one shows the athlete stale data after a write.
  2. **The gate matcher.** `proxy.ts` matches on path shape, and this repo has had **two** incidents of
     route reachability drifting from the matcher — `/duals` bouncing every visitor to `/gate` (#153),
     and the `/api` exclusion that would have shipped the CSV export completely ungated
     ([tech-debt](./tech-debt.md)). A third path shape is a third chance. **Assert the public/gated set
     directly**, rather than per-route.
  3. **Ownership.** Today `getProfileByPublicId` is the BOLA seam. With a household in the path there
     are **two** ids, and the new hole is a valid profile under the _wrong_ household — which looks
     authorized if only the profile id is checked. Boundary test: wrong-household → 404.
  4. **ONB-0's empty state.** ⚠️ This sub-bullet was stale in two ways and is corrected here: the empty
     state moved to **`/p`** at OSS-2 (`/` is the public landing), and **ADR 0006 was accepted
     session-only** (2026-10-07), so there is no `/<household-id>` segment for first-run to move to.
     What remains true is the agreement: ONB-0 shipped "a brand-new household sees the explained empty
     state, and `routine_config = NULL` means the neutral default" — so TEN-1 must leave a created
     profile's `routine_config` NULL rather than writing a starter routine (see
     [programming](./features/programming.md) invariant 5).
  5. **NOT the CSV export directory.** That is `public_id` on a _data_ path, not a URL, and is
     unaffected — stated because it looks adjacent.

  **Sequencing: HH-1 → PROF-1 → MOT-1's picker badge.** The path shape is the thing everything else
  authors into. HH-1 can land the routing _before_ Clerk — the household id in the path is useful with
  the access gate alone, and it decouples the URL decision from v1.5's auth work.
  ⏳ **This sequencing holds only under the path option.** If
  [ADR 0006](./decisions/0006-household-addressing.md) is signed as session-only there is no new path
  shape to author into, so PROF-1 and MOT-1 are gated by **TEN-1**, not by this row.

- **AUTH-1 — OAuth login (Google / Facebook).** _(Ray, 2026-09-30, P0 — new.)_ **Narrowed the same day for
  [Beta 0](./milestones/beta-1.md): Google only, via Clerk, sign-up invitation-only; Ray's existing
  household is claimed by a guarded correction before the gate goes; a `household_members` table;
  every entry point rejects a caller with no session. Facebook waits for a tester to ask.** Replaces the shared
  access code with per-person identity.

  **PLAN: [auth-1-clerk-google.md](./plans/auth-1-clerk-google.md)** — **six chunks** (Clerk wired dark
  → the enumeration guard → `household_members` + the claim correction dark → the Playwright session
  story → the boundary moves → retire the gate), **hardened by a seven-lens panel**.
  **Chunk `1d` has its own plan: [auth-1d-retire-the-gate.md](./plans/auth-1d-retire-the-gate.md)**
  — twenty-two adversarial lens-runs across four rounds, splitting the chunk into PR 0 (shipped,
  #333), PR A (the one-way door) and PR C (the guard rename). ⚠️ It is **not** the pure delete `1a`
  framed it as: the gate is what several existing proofs are built on, so deleting it removes the
  evidence along with the subject.
  ✅ **Chunk 1a is done (2026-10-16)** — `@clerk/nextjs@7.9.15` pinned, both keys **optional**, no
  instance configured, so the app is unchanged for every caller; `/sign-in` exists and says so. It
  also closed the **`/api` matcher hole** and split `lib/access-gate.ts` into `lib/safe-redirect.ts`
  - `lib/public-paths.ts` so 1d is a pure delete. Three things it found that the plan could not:
    Clerk's provider **throws** on a missing key when its keyless path is live (so `<ClerkProvider>` is
    rendered conditionally, and the keyless switch — which would have provisioned a **live Clerk
    application from a `pnpm dev`** — is pinned off in `next.config.ts` alongside telemetry); the
    `'use server'` grep came back **non-empty** (two benign Clerk actions, now pinned by a test); and
    `style-src` is the one CSP question an instance is needed to answer, so it was recorded as a
    runbook box rather than guessed. **Next: 1b-bis**, the enumeration guard. The gate and the
    session are **both** enforced across the cutover on purpose: AND-composition is what removes the
    window in which neither holds. Three things the plan found that the milestone's prose does not say:
    `beta-1.md` § 3's _"existing export-enumeration test"_ is an export-**shape** guard that would pass a
    brand-new action with no auth check at all (the real coverage is a hand-maintained array nothing
    cross-checks); `TEN-1` 1d's claim that the `cross_household` event _cannot fire_ before AUTH-1 is
    over-stated (a profile pointing at a soft-deleted household reaches it today), so what AUTH-1 owes
    is the row-level `db:verify` proof, not a first firing; and _"a new user gets a new, empty
    household"_ is the clause that opens `TEN-2`'s proven catalog write, so the plan recommends it
    **leave AUTH-1** for the invite row.

  **And what the panel changed, because the plan's decisions survived but several of its mechanisms did
  not.** It overturned no decision and no finding, but it rewrote the resolver's query (it dropped the
  `households.deleted_at` conjunct `TEN-1` extracted it to protect, so a membership on a soft-deleted
  household would have **resurrected** its profiles), the no-household screen's discriminator (which
  would have shown a signed-in parent _"it takes a change to this deployment's seed data"_), the
  enumeration test, the role CHECK's single-sourcing, the claim correction's guard, and the rate
  limiter. It also found that `household_members` would have **aborted the household-deletion
  transaction** — `PRIV-3`'s predicted "19th table" — that the **production seed** can create household
  #2 with no request path at the same moment the plan deletes the ≥2-household throw, that **three
  chunks were red against guards already committed here**, and that the **CSP widening `beta-1.md`
  assigned to this plan by name** was missing entirely. **Open for the maintainer, all unsigned:**
  Clerk Organizations (recommended **against** for Beta 0, reversal re-priced), the household-creation
  move, "household" vs "club", whether the Clerk/Playwright/screenshot chunk needs its own plan, the
  scope-miss `actor`, **whether the mutation limiter stays in AUTH-1**, and **whether `db:correct` gets
  `--household`/`--user` flags** — the last two added because lenses disagreed with the plan.

  **Why it became P0 the day the repo went public:** the access gate is a single shared password, and
  it is now the only thing between the internet and two children's logged health data. The public repo
  does not weaken it — the secret lives in env, not in the code — but a shared credential has **no
  per-person revocation**: one leak means rotating for everyone, and there is no way to give a coach
  access without giving them the family's. That is a security rationale, where before auth was a
  convenience one.

  **Scope:** Google and Facebook providers, a household per account, and the access-gate stopgap
  retired. v1.5 planned **Clerk**, which does both providers out of the box and already has a
  `pin_hash` column reserved — so this is likely "pull Clerk forward", not a new decision.

  ⚠️ **Revisit [HH-1](#hh-1) first — now owned by
  [ADR 0006](./decisions/0006-household-addressing.md)** (proposed 2026-10-07, unsigned). It
  recommends session-only, and it corrects the two costs this row used to assert: a `/p/<profileId>`
  link **is** shareable between two parents of one household once membership authorizes, and a
  wrong-account deep link still 404s. Read the ADR rather than this paragraph; it must be settled
  before either is built or they will disagree about what a URL means.

  ⚠️ **It is one story with PROF-1 and ONB-2, not three rows.** OAuth with no athlete editor means you
  log in and still cannot add yourself; an editor with no auth means anyone can add a child to your
  household. Ship the slice, not the layer.

> 📐 **PROF-1 planned and panelled (2026-10-23):** [plan](./plans/prof-1-athletes.md), [CRUD-1](./milestones/crud-1-fix-it-yourself.md) steps 1–2b.
> ✅ **`a-0` merged 2026-11-06** (migration `0020`, applied in production), **`a-g` merged 2026-11-06**
> (the kid-only program read), **`a-r` merged 2026-11-07** — the first athlete WRITE: rename, at
> `/p/[id]/edit`, reachable from the athlete's own page (criterion 8), with the kind SHOWN and not
> editable (criterion 9) and nothing in the app linking to `/routine` any longer (criterion 11).
> 🔴 **`kind` editing is NOT in `a-r`, by decision** _(maintainer, 2026-11-07)_: it stays on `a-1`'s
> ADD form, and the prerequisite for ever making it editable afterwards is in the plan's
> § Out-of-scope — the export must stop depending on today's `kind`. Remaining: `b-s`, `b`, `a-1`,
> `a-1d`.

- **PROF-1 — profile create / edit.** _(Ray, 2026-09-24 — after the MVP.)_ There is **no
  profile-editing surface at all** today: profiles exist only because the seed writes them, names cannot
  be changed, and a new athlete cannot be added without a deploy. That is the same shape as V1-22's
  finding for programs — config that requires editing TypeScript.

  Scope: create an athlete, rename one, set `kind`. **The first profile-mutating endpoints**, so it
  needs both panels and the full boundary-test set.

  **The affordance — Ray, 2026-09-28, from using it:** an **"Add athlete" tile at the BOTTOM of the
  picker**, styled like the athlete tiles but with a **dashed border and a `+`**. Two things that
  buys, neither of which a header button does:

  - **It is where you are already looking.** The picker is a vertical list and the answer to "how do I
    add myself?" is the next item in it, not a control above the question.
  - **Dashed-vs-solid is the whole affordance.** It reads as _a slot that could hold an athlete_
    rather than a button that does something, which is what makes it self-explanatory to a parent who
    has never seen the app — an ONB-0 concern reaching the picker.

  `kind` is `kid | adult`, so **Ray adding himself is this row**, not a separate one.

  ⚠️ **Sequenced AFTER [HH-1](#hh-1)**, and that is not a preference. The maintainer's framing is
  `mat-plan.dev/<household-id>/edit-athletes` — a path that does not exist yet. Building the editor
  first means building it at `/edit-athletes` and moving every route, link and `revalidatePath` when
  the household segment lands. Decide the URL shape, then author into it.

  ⏳ **That dependency dissolves if [ADR 0006](./decisions/0006-household-addressing.md) is signed as
  session-only** (proposed 2026-10-07): there is no household segment to author into, so PROF-1 is
  gated only by **TEN-1**. Under the path option the warning above stands as written.

  **Pulled forward** from "after the MVP" (2026-09-28): Ray is using the app and cannot add himself,
  which makes this the first real onboarding gap rather than a nicety.

  **The shipped version is full athlete CRUD** _(maintainer, 2026-10-08)_. ONB-0's empty-state link
  to GitHub ("How athletes get added") is interim, and PROF-1 removes it (ONB-0 plan, finding E23). No
  household outside the maintainer's reaches that screen first, because Beta 0 ships PROF-1's create
  alongside ONB-0.
  - **Create, read and edit live on `/p`.** That means the dashed "+ Add athlete" tile above, plus
    rename and `kind`.
  - **Delete does not have to live on `/p`.** The maintainer's first idea: an **Edit** toggle on `/p`
    reveals a delete control on each athlete tile, and the parent **types the athlete's name to
    confirm**. A settings surface (SET-1) may be the more deliberate home. The UX panel
    explores both; neither is decided.
  - **Whatever the surface, delete is PRIV-1's hard delete**, not a new soft-delete button: the
    athlete's rows go, soft-deleted ones included, and the deletion is recorded in the ledger. That
    makes it irreversible, so the confirm step should offer **archive** (Beta 1), the reversible
    alternative, before it offers delete. It sits behind Beta 1's step-up, which this row adds to that
    list.

- **PROF-2 — refuse a BYTE-IDENTICAL duplicate name, add and rename.** _(maintainer, 2026-11-10,
  reviewing `a-1d-ren`'s callout: "can't we just prevent them from saving … until it is unique?")_
  Today both forms **warn and allow** — `a-1d-add` ships "Add another Ada" as a feature and
  `a-1d-ren` offers "Save anyway". This row is the narrower rule the maintainer and I agreed is
  defensible: a **hard refusal** when the typed name is byte-identical to a live athlete's **and**
  the kinds match, because that is the only case where two picker tiles are genuinely
  indistinguishable.

  🔴 **No folding, deliberately.** `foldName` is lossy by design — `José`/`Jose`, voiced kana and
  several Devanagari and Thai vowel forms all fold equal — so a hard block on the FOLD would make it
  impossible to name a child `José` because a `Jose` exists. The existing advisory warning stays for
  the folded, lossy case; only the exact case becomes a refusal.

  **What it costs, and whether waiting makes it worse:** it does **not** get materially more
  expensive. It gates new writes only, so no migration or backfill is owed, and the plumbing already
  exists — the envelope carries `duplicate`, both forms render a callout, and the writers already run
  the lookup. The one thing that does grow is **expectation**: the longer both surfaces allow exact
  duplicates, the more a later refusal is a behaviour regression for households that created one on
  purpose, which is a product call rather than an engineering cost.

  ⚠️ It **contradicts `a-1d-add`'s "Add another {name}"** unless both move together — a rule enforced
  on one surface and not the other is worse than either choice, so this row covers both forms or
  neither. Also: a byte-identical check is still a server round trip (the client does not hold the
  household's names), so "disable the button until unique" is not the shape; the refusal arrives the
  way every other refusal does. Check against [`ID-1`](#id-1) when taken — it owns the identity model
  these names hang off.

  **Acceptance:** an exact same-kind collision is refused on add and on rename with one typed error;
  a folded-only collision still warns and still allows; `db:verify` proves both arms and a mutation
  patch reddens the refusal.

- **YDP — run the youth daily program (the second real program).** _(Ray, 2026-09-23.)_ Everything the
  app needs before [Ray's daily A/B program](./samples/youth-daily-program/README.md) — the one his kids
  actually run, every day, on paper — can be logged in mat-plan. Grouped because they share one goal and
  one piece of evidence, and because a scattered finding gets re-derived rather than built.

  **They must co-exist with the weekday S&C block, not replace it** — Ray runs both at once, adding the
  block on top of the daily program in the off-season. So every item below is **additive**: an existing
  weekday program keeps working byte-identically.

  - **YDP-1 — session-indexed rotation. ⏸️ DEFERRED by Ray (2026-09-24); calendar alternation ships
    first.** _(Also SCHED-1's third schedule shape.)_ The spec is emphatic that the letter must come from
    **completed-session count, never the calendar**, and gives the failure mode: `date % 2` doubles up box
    jumps after a missed day. **Ray has accepted that failure mode deliberately** — _"I don't mind if they
    miss a day and end up doing the same thing twice, that's on them. The way this works is by streak and
    consistency, stacking days. For now we can just align A with a day, B, next day etc."_
    So v1 alternates on the **calendar**, which the existing `DAY_ROLE_BY_WEEKDAY` shape already supports
    and which needs no new schema. Recorded rather than silently inherited, because the consequence is
    invisible when it happens — a doubled-up box-jump day looks like a normal day.
    True session-indexing still needs `schedule_kind` on SCHED-1's assignment row and the **recorded daily
    verdicts** SCHED-1 requires, since "completed sessions" is a question about history. **Blocked on
    SCHED-1** whenever it is picked up.
  - **YDP-2 — multi-slot loads + duration. ✅ RESOLVED into GAP-3 (2026-09-24).** Two reversals worth
    keeping visible. It was first filed as needing new columns; GAP-3 §7.2 then claimed it needed **no
    migration** because the metric model already fit; that claim was **retracted by GAP-3's panel** —
    a metric-modelled Stance in Motion is **unprescribable** (`prescriptions.movementId` is a NOT NULL
    FK → `movements`), yet the YDP seed gives it a progression rule.

    **Decision (Ray): Stance in Motion is a MOVEMENT, and the worn loads get a typed child table**
    `entry_set_loads(entry_set_id, slot, value_num, unit)` — parent is the SET, because a vest comes off
    after set 1. Chosen over a cheaper single `weight_num` + `load_slot` column despite all four sample
    sessions using at most one slot at a time, because: the population is the athletes' **club**, not
    two kids, so a four-session family sample never described it; slots vary within a session; and the
    data-loss window is open only until logging starts. See
    [GAP-3 §7.2a](./plans/gap3-typed-measurements.md). Original framing:

    **YDP-2 (original) — multi-slot loads + duration on one activity.** Stance in Motion carries
    `duration_minutes` with **independent** `vest_lbs` / `ankle_lbs` / `wrist_lbs`, any combination
    including none. Today a set has ONE `weight_num`, and `entry_sets.seconds` has no writer outside the
    strength path. **ADR 0004's mapping table does not anticipate three simultaneous load slots** — it
    handles one weight plus at most one other dimension (`123 (50ft)`). This is the same class of
    surprise the legacy CSVs produced with per-set slash lists, and it is **daily** work, not an edge
    case. **GAP-3 must see this before its columns are fixed.**

  - **YDP-3 — ~~read `movements.is_bodyweight`~~ → FOLDED INTO GAP-3 (2026-09-23).** Investigated before
    implementing; **the row rested on two claims that are false**, so it is corrected here rather than
    built.

    1. **`findOrCreateMovementId`'s `isBodyweight: false` is not a bug.** The insert is
       `ON CONFLICT DO NOTHING` on `slug` (`packages/db/src/writers/movement-catalog.ts` →
       `findOrCreateMovement`), so the 7 seeded
       bodyweight movements keep their correct `true`. The hardcode only applies to a genuinely NEW
       movement typed as free text, where the app has no way to know — `false` is the safe default, not
       an oversight.
    2. **"These movements have no meaningful weight field" is wrong for this very program.** Push-ups,
       pull-ups, leg raises and inverted rows are all
       `"weight": { "applies": true, "required": false, "source": "vest" }` in
       [seed.json](./samples/youth-daily-program/seed.json) — bodyweight movements that **can** be
       weighted. So auto-filling `BW` would **silently mis-log a vest session**, which is the V1-10
       confirm-gate failure in a new costume. Today's design — field required, `BW` one tap via
       `LoadChips` — is correct and should not change.

    **Where the column's value actually lands:** [ADR 0004](./decisions/0004-typed-measurements.md)
    already assigns it a consumer — its mapping table has `BW → movements.is_bodyweight (already)` and
    `BW+8 (vest) → is_bodyweight + weight_num`, the shape it flags as **not representable today** and
    exactly what this program needs. So `is_bodyweight` becomes load-bearing **as part of GAP-3**, not
    before it. Tracked there; no separate row.

  - **YDP-4 — the extras: box height, ladder rounds, fixed-set checkboxes.** Box height is a **length**
    dimension, which `UNIT_CODES` does not have at all (GAP-3/ADR 0004 §6). Ladder rounds fits the
    existing `ladder` metric's `value_num`. **Hip thrusts and leg raises are ordinary REP MOVEMENTS**
    (Ray, 2026-09-24) — the paper sheet's three completion checkboxes are a paper affordance, not a data
    shape. That collapses two of this row's three open questions: both are `movement + entry_sets`, the
    model the app already has, and neither needs a bespoke column or a boolean triple. `per_side` remains
    unmodelled (it lives in prescribed text today).
  - **YDP-5 — youth guardrails as engine limits.** _No forced eccentrics · no max-effort grip work · no
    loaded jumping_, with an anatomical rationale (an unfused apophysis is not a mature tendon
    attachment). The repo's **first domain-specific safety constraints**. They belong to `packages/engine`
    (v2): **AI-1 S1** already permits a load derived by _a readable rule_, and these are what such a rule
    must respect. Recorded now so they are inherited rather than rediscovered — and per the spec they are
    **hard limits, not defaults.**

- **MOT — motivation & retention (the behavior-change layer).** _(Ray, 2026-09-16.)_ The product spec's
  **top risk** is that nobody logs: the premise is behavior change and the app is **entirely schema** —
  today the only motivational surface in the whole product is the calisthenics `<progress>` bar
  (V1-6b-2). These three rows are that risk's answer, grouped because they share machinery (a
  "did this athlete log today" query, a per-profile schedule, a rotation-with-memory) and because
  scattered singles don't get built. See [product-spec.md §12](./product-spec.md).

  - **MOT-1 — streaks.** Consecutive days logged, per athlete, surfaced as a **badge in BOTH places**
    (Ray, 2026-09-28): beside the name on the **picker tile**, and on the athlete's **Today** screen.
    📐 **Draft spec (2026-12-23), not signed off:**
    [Beta 1, gate 2](./specs/beta-1-g2-three-to-five-groups.md) holds the current rules for what counts
    and when a day is final.

    That is two different jobs, not one feature rendered twice. On the picker the streak is a
    **pre-commitment cue** — you see it _before_ choosing, and the kid with 12 days is looking at what
    they stand to keep. On Today it is a **reward**, after the work. The same number, read at opposite
    ends of the decision, which is why "surfaced on their Today screen" (the original wording) was the
    smaller half.

    Picker placement has a cost the Today placement does not: the picker currently runs ONE query
    (`listProfiles`), and a per-athlete streak must not turn that into N. Fold it into the same read —
    the streak is a fold over `entries.activity_date`, which `idx_entries_profile_date` already covers.
    **Two design constraints that are not optional**, both arising from what this app is:
    1. **A streak must not break on a programmed rest day.** The schedule already knows a rest day is a
       rest day (V1-10 `day_role`); a streak that punishes a kid for correctly resting is worse than no
       streak, and directly contradicts the program.
    2. **A broken streak must not read as failure.** The known failure mode for streak mechanics is that
       loss triggers abandonment — the exact outcome this exists to prevent. **Ray's shape (2026-09-16):
       the current counter returns to `0`, with LONGEST STREAK shown beside it** — so the achievement is
       never destroyed, only the run is. That solves it cleanly: a kid who hit 100 still has 100 on
       screen, and the thing they lost is recoverable rather than erased.
    3. **The PROGRAMMER decides what counts toward the streak** — configuration, not a rule the app
       imposes. _(Ray, 2026-09-17, superseding an earlier draft of this row that hard-split "daily habits
       count, S&C doesn't.")_ That split was wrong on its own evidence: the world-champion kid's 90+ day
       run included **stance-in-motion in a weighted vest, several rounds daily** — loaded work, done every
       day. "Daily habits are unloaded, S&C is loaded" does not survive contact with a real athlete, and
       the app should not encode a taxonomy the sport doesn't have. The coach picks the inclusion set; if
       they want the weekly S&C in it, it counts.

       **This extends V1-18 rather than adding a mechanism.** `routineItemSchema` is already
       `{ key, conditional? }`, and `routineConfigSchema` is deliberately an **object rather than a bare
       array** so additions are "additive with no shape bump" (`packages/shared/src/routine.ts:44-54`) —
       exactly what a per-item `streak: true` flag is. The authoring surface exists too: the V1-18 coach
       editor at `/p/[profileId]/routine` is already a per-kid activity checklist, so streak inclusion is
       one more column on a screen that ships today.

    4. **ONE daily streak, and every program has ASSIGNED DAYS.** _(Ray, 2026-09-19 — two decisions that
       together settle a design which had started to sprawl.)_

       **(a) One streak, not many.** An intermediate draft went toward per-program streaks with
       configurable periods — a daily streak, a weekly S&C streak, a weekly sprint streak. **Dropped.**
       There is one streak, its period is **a day**, and a program that is not daily is simply **included
       or not** by the coach (constraint 3). That deletes streak _periods_, the weekly _unit_, and
       _competing counters_ — and still covers every case posed, including "wrap it all into one program,"
       which now falls out for free. One number is also the only shape a kid actually tracks.

       **(b) No `n`-times-per-week programming.** The coach selects **the days** a program is due —
       Monday, Wednesday, Friday — never "three times a week." This is a statement about how programs are
       **authored**, not just about streaks, and it removes a whole shape from the model.

       **Together these make the streak arithmetic-free.** A day counts when everything **due** that day is
       done; "due" is a lookup against assigned days, not a computation. Rest days are handled by
       construction — nothing assigned, nothing due, nothing missed.

       **A field-tested completion rule (2026-09-23).** Ray's paper program already answers what the UX
       panel was left to decide: **core block + every-day block counts as complete; the rotating movement
       is optional**, "so a missing box does not punish a kid who did the work"
       ([samples](./samples/youth-daily-program/README.md)). Adopt as the default rather than re-deriving
       it — it comes from a program two kids have actually run, and it matches the forgiving shape
       constraint 2 already requires.

       Note `conditional` already exists on a
       routine item as "an OPAQUE cosmetic marker… scheduling flips it functional later"
       (`routine.ts:43`), which is exactly this lookup.

       **The tradeoff, considered and accepted.** A quota model (`3×/week`, any days) was worked through
       and rejected. It would have been more forgiving — an athlete who moved Wednesday's session to
       Thursday would keep their streak — but it costs a dueness rule with real arithmetic, a "due because
       you are out of runway" state the UI has to explain, and a partial-first-week question. With assigned
       days, **a session done on the wrong day does not save the streak**: Wednesday breaks it, and
       Thursday's work counts toward nothing. That is the accepted cost, and it is also how a written
       program actually reads — the kid was asked to lift Wednesday.

       **Watch this against constraint 2.** Fixed days make a break easier to hit, so the forgiveness has
       to come from the _response_ rather than the rule: the counter returns to `0`, **longest streak stays
       on screen**. If real use shows breaks landing on kids who did the work on a shifted day, the cheap
       mitigation is a coach-marked **excused day** — not a return to quotas. Flagged for the UX panel to
       watch, not to build.

       Needs a **UX panel**: this is a motivational surface aimed at a child, and getting it wrong costs
       retention rather than correctness.

    5. **What counts, with several programs per athlete. SETTLED (maintainer, 2026-11-14).**
       _"When you make a plan and you count things toward a streak, it is a commitment."_ Once an athlete
       can be on several programs ([FAM-1](./milestones/fam-1-family-program.md) step 15c), "the day's
       routine" becomes several workouts. The rule:
       - **Every counting workout due that day must be done**, or the streak breaks unless the day is
         excused. This keeps constraint 4's "everything due".
       - **Every workout counts by default**, with a per-workout **"Counts toward the streak"** switch
         the programmer can turn off. This replaces constraint 3's opt-in flag with an opt-out.
       - **A day with no counting workout due is neutral.** Doing a non-counting workout, such as a
         stretch, does not change that: intentional days off are neutral.
       - **Done means every prescribed row checked.** Extra sets are allowed, never required, and a
         lighter set counts once checked.
       - **Practice keeps the streak only on a day with nothing counting due.** It never replaces a
         counting workout.
       - **Doing someone else's workout for a day counts, as a swap** for one of the athlete's own.
       - **Excused days:** an adult excuses their own day; a parent excuses a child's; a child cannot.
         **A reason is required. There is no cap.** An excused day is neutral, **shown in the streak
         wherever streaks appear**, and listed with its reason. This is the excused day constraint 4
         flagged as the cheap mitigation, now in scope.
       - **The day's verdict records the rule it judged by** (ADR 0007 decision 5's snapshot), so
         changing a workout's switch never rewrites past days.

       **Settled the same day:**
       - **A swap:** the athlete picks which of their due counting workouts it replaces, when that day
         has one.
       - **The first day on a program:** doing the due workouts starts the streak at 1; not doing them
         leaves no streak started, so there is nothing to break.

       **Open for MOT-1's plan:**
       - the excused-day writer, and its privacy row (a free-text reason about a child is personal
         data, often health data);
       - **who else can see a reason.** Recommendation for COACH-1 (Pilot): a coach with permission
         sees that a day was excused, **never why**, unless the parent shares that one reason.

  > **Product reframe this surfaced (Ray, 2026-09-16) — worth more than the feature.** The roadmap has
  > treated **strength programming** as the core and habits as the supporting cast. Ray's actual primary
  > use is the inverse: **daily-habit consistency is the product**, and S&C is programmed on top of it on
  > certain days depending on practice load. The evidence he cites is a world-champion kid at his club
  > running 90+ day streaks — on daily basics **plus weighted-vest stance work**, so the loop is "something
  > every day," not "unloaded work only." If that is the core loop, then the **daily routine + streak** is
  > the retention engine and the strength form is the _secondary_ surface — which reorders a good deal of
  > the backlog, and partly answers the premise-drift finding in
  > [product-spec.md §9](./product-spec.md).
  >
  > **Weaker than it first looked, deliberately noted.** Once the coach can fold S&C into the streak
  > (MOT-1.3), "habits are the core, S&C is the overlay" stops being a clean architectural split and
  > becomes one configuration among several. The reframe may be about **emphasis and sequencing** rather
  > than a change of product. **Not acted on; flagged for Ray to confirm before it moves anything.**
  - **MOT-2 — reminders / notifications.** Push reminders to log entries and finish blocks (e.g. "log
    your weigh-in", "conditioning is due today"). Primary surface is **iPad / iPhone / tablet**
    (installed-PWA **web push** works on iOS 16.4+; a thin native shell only if web push proves too
    limited), occasionally Mac. Per-profile schedules + quiet hours; **opt-in per kid**. Builds on the
    v1.5 PWA + auth foundation. Note the ordering trap: a reminder to log is only useful once logging is
    fast — shipping it ahead of the strength-entry fix (V1-19/V1-21) nags a kid toward a slow form.
  - **MOT-3 — daily motivational quote.** A rotating quote for the day, surfaced for the `brain_rep`
    activity and/or on Today. **Source (Ray): wrestling Hall of Famers, NCAA champions** — real,
    attributed quotes from the sport, not generic gym-poster filler; the attribution is most of the
    value for a wrestler. Needs: a seeded quote list (a catalog table, consistent with the
    reference-table pattern — **not** LLM-generated, same authorship principle as loads), a rotation
    that doesn't repeat until exhausted, and per-profile "already seen" tracking. Verify quotes are
    genuinely attributable before seeding — a misattributed quote to a HOFer is embarrassing in exactly
    the community this targets.

- **ONB-0 — first run was broken. ✅ DONE 2026-10-07** ([plan](./plans/onb-0-first-run.md) ·
  [UX panel](./plans/onb-0-first-run-ux-panel.md)). Pulled forward out of Beta 0 step 4 on 2026-10-07:
  it had been bundled behind `AUTH-1`, which bought no safety — first run was **broken today**, a P0,
  blocking nothing. Work that is already broken and blocks nothing is pure throughput
  ([milestone](./milestones/beta-1.md), [parallel-work](./parallel-work.md)).

  **What was wrong.** A new profile has `routine_config = null`, which `resolveRoutine` mapped to
  `buildDefaultRoutine` over the **whole** seeded catalog — so a stranger's first screen was **the
  maintainer's household's routine**, in its shorthand: Rice bucket · Brain rep · Splits · **Brush
  teeth** (a wrestling drill block with stance/ladder/bridge sub-metrics, which a new coach reads as
  dental hygiene). The UX panel counted the real burden: **~17 controls, none explained.** And before
  that, the picker said, to a human: **"No profiles found. Seed the database to get started."**
  ⚠️ That string was cited here for months as `apps/web/app/page.tsx:25`; **OSS-2 moved the app behind
  the public landing**, so it was `apps/web/app/p/page.tsx:37`. Citation corrected in the same PR.

  **What shipped**, to [ONB-1's R2](./plans/onb-1-self-serve-onboarding-prd.md) (an explained empty
  state + a control + a neutral default; **not** a questionnaire):
  - The picker's empty state explains what the app is, what happens next, and that adding an athlete
    isn't in the app yet — and the page **subhead branches** too, because "Pick a profile to start
    logging." is an imperative with no object when the list is empty.
  - The neutral default is **`['strength']`** — with the pinned weigh-in, exactly the UX panel's own A2
    candidate ("weigh-in + strength only, everything else opt-in via the editor"). Membership stays the
    full catalog, so an existing household's authored items still render; only the fallback narrowed.
  - `routine_config = NULL` **is** the neutral default and is never written. Seeded profile 1 was NULL,
    so it got an explicit full-catalog config, and a guarded correction
    (`null-routine-to-full-2026-10-07`, scoped to the seeded household) did the same for the live row.

  **What it deliberately left, and to whom:**
  - **PROF-1** removes the "isn't in the app yet" line, the GitHub link and the README's
    `## Adding an athlete` section when its dashed `+` tile lands. R2's "route to the editor" half is
    unsatisfiable until then: at zero profiles there is no `profileId`.
  - **ONB-2** owns `shot`. It is reachable today only as `checkin:brush_teeth:shot` — whose group label
    is the offending string — and the `shots` activity is outside `CHECKIN_FIELDS`' render scope, so
    giving it a neutral home is a render-scope change, plus the matching one-line edit to
    `NEUTRAL_DEFAULT_KEYS`.
  - **CAT-1** — the calisthenics counters are out of the default, consistent with its trap (2) ("the
    default needs the criterion too"); its named exclusion const beside `CALISTHENICS_METRIC_KEYS` is
    still CAT-1's to write.
  - **OPS-2** — `migrate.yml` seeds prod on every push and the seed inserts two named fixture profiles,
    so a stranger who forks and deploys by the documented route still lands on a picker holding _the
    maintainer's_ two kids, not this empty state. OPS-2 is what makes the empty state the normal first
    screen.
  - **`life:wrestling_practice`** rejoins the default once its one tap states what it writes
    (`DEFAULT_PRACTICE_MINUTES = 90`, the maintainer's club's number) or takes a duration.

- **UNIT-1 — ABSORBED into GAP-3 (2026-08-26).** The finding stands and is unchanged: verified against the tree,
  `entry_sets.weight_num` is `numeric` with **no unit column** (`packages/db/src/schema.ts:191`),
  `prescription_targets.load` is verbatim text with no unit (`:544`), and `movements.unit_default` exists and FKs to
  `units.code` (`:255`) but **nothing in the app reads it**. Only weigh-ins carry `lb | kg`, so **a kg household is
  unrepresentable across the whole strength path today**. It is no longer its own row because units and typed
  measurements are the same migration — see **GAP-3** and [ADR 0004 §6](./decisions/0004-typed-measurements.md).
- **ONB-1 — self-serve onboarding: bring-your-own-program** — **scope clarified 2026-09-18:** "import"
  here means a **program** (prescriptions, targets, the plan going forward). **Importing a family's
  historical logged data is NOT a goal** — a new household enters their program and starts logging;
  they already know the loads their child uses. Consequence: the legacy CSVs' N-sets-in-one-cell shapes
  (`65/65/65`, `4/3/4/2`) never need a split-on-import path. See
  [samples/legacy-csv/README.md](./samples/legacy-csv/README.md).
  ([PRD](./plans/onb-1-self-serve-onboarding-prd.md)) — _(Ray, 2026-08-11; UX panel 2026-08-12; Ray's
  decisions 2026-08-20)_ **PRD ONLY — not a plan, not scoped.** Onboarding a new family today costs a code
  change + a deploy: `seed.ts` is the only writer of profiles, and the strength program is a TypeScript
  const with no authoring UI. The data model is already multi-tenant (`households` +
  `profiles.household_id`), so the gap is **authoring surfaces + auth**, not the schema.
  **Shape, after Ray's 2026-08-20 answers closed the decision-shaping questions:** **no questionnaire** —
  first run is an explained empty state plus V1-18's **already-shipped** routine editor (→ ONB-0). Import
  serves only the **structured** plan shape; parent-written daily goals ("100 push-ups a day") are
  **`ramp_targets` on the shipped calisthenics metrics — typed, no AI, no new tables** (and must never
  render as `1 × 100`, which would break the accumulation model). The two shapes **arrive layered in one
  document**, so the extractor **splits** rather than classifies, and **refuses free-form prose** outright
  (`"a couple sets"` has no ground truth to proofread — that was the one real break in the
  "transcription, not authorship" claim). Loads are **never model-written**: the extracted text shows as
  static source beside an empty field and the coach **taps to fill it**, one load at a time, **at the
  moment of use** on the existing V1-10 card — **no bulk confirm screen** (theatre at 20+ rows on a
  phone) and **no "fill all", ever**. Provenance is marked for the **first workout after import** only,
  then clears. Verification is **loads-only**. Equipment is **cut permanently** (the app will never
  suggest movements, so nothing would ever read it; ⚠️ 2026-11-19: [`SWAP-1`](#swap-1) would reopen
  that, and the maintainer has not confirmed it). **Suggested loads are an explicit goal** — from past
  logged performance via a published progressive-overload scheme, in **`packages/engine`**
  (deterministic, golden-vector tested, auditable), **never an LLM**. **Two blocking prerequisites:**
  `movements` must be **household-scoped** before any multi-tenant writing — `slug` is globally `UNIQUE`,
  so the second household to type "RDL" gets a **hard write failure** — and **UNIT-1**. **v2+ territory.**
- **Brain-reps content — FOLDED INTO MOT-3** (2026-09-16). The daily-quote idea now lives in the **MOT**
  group above, with a source named (wrestling HOF / NCAA champions) and the rotation + "already seen"
  requirements written down. Kept as a pointer so the original idea's thread isn't lost.

## Verification (per phase)

- **v0:** `pnpm test` + `playwright test` green in GH Actions; manually log a bodyweight + a squat
  set on the Vercel URL, confirm rows in Neon.
- **v1:** Playwright drives a full day online; `GET /api/export/csv` diffs clean vs a committed
  expected CSV in the live legacy schema. Hand the URL to the kids; observe a real day logged.
- **AI-1:** NL-parser eval ≥ target accuracy on the 15-case golden set; confirm-chip never
  auto-writes a load (assert via schema/tool constraints).
- **v1.5:** log a full day fully offline, background-sync, assert server state + no dupes across two devices.
- **v2:** engine golden-vector suite green; in-UI suggestion matches the deterministic decision.
- **v3:** MCP/REST exercised by a Claude skill that reproduces a `/retro` matching the CSV-era
  output; LLM adapter never emits a load.

## Resolved decisions (for provenance)

- DB-in-CI → Docker Postgres (CI tests) + Neon branch-per-PR (previews). ⚠️ **The previews half was
  SUPERSEDED by [OPS-1](./plans/ops-1-preview-isolation.md) (2026-10-07) and was never built.** A
  branch of production is a copy-on-write clone, so it would put every family's data in every preview;
  previews use a separate, seed-only Neon project. Kept here as provenance, annotated rather than
  rewritten.
- PIN → deferred; `pin_hash` column only.
- Habits CSV → app-only until the v3 API.
- Auth provider → Clerk (COPPA stays deferred; kids have no accounts). ⚠️ _2026-12-16:_ accounts are adults' only and every athlete is 13+; see `SECURITY.md` → minors.
