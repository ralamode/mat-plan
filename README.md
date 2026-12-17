# mat-plan

A strength-and-conditioning logger for **athletes 13 and up, and the adults who coach them.** Only
adults hold accounts; an adult adds the athletes they train. It began by replacing the trainer I was
paying to write my kids' programming — logging weigh-ins, lifts, calisthenics, habits and practice
on a phone, with an export people can take with them.

It is also the project I use to work in the open. Real users (my family), real constraints, and a
design rule that makes the engineering interesting: **in this system a bad number doesn't degrade a
metric, it tells a teenager to lift something.**

🔗 **[mat-plan.dev](https://mat-plan.dev)** — a public landing page; the logger itself sits behind Google sign-in.

## How a write travels

The shortest way into the code is to follow one tap — an athlete ticking a row on their day page — from
the button to the database, and then to the test that proves it can't reach another household.

1. **The Server Action** — [`app/p/[profileId]/row-actions.ts`](./apps/web/app/p/%5BprofileId%5D/row-actions.ts).
   Wrapped for Sentry, zod-validates the body, then `enterMutation` checks the session and the
   rate limit. Every action is treated as a public endpoint.
2. **The household** — [`lib/dal/household.ts`](./apps/web/lib/dal/household.ts) → `getHouseholdScope()`.
   The signed-in user's household comes from their membership row, never from the request, and no
   membership means no data. Sign-in itself is [`lib/dal/session.ts`](./apps/web/lib/dal/session.ts),
   which fails closed.
3. **The data access layer** — [`lib/dal/day/`](./apps/web/lib/dal/day/), `server-only`. The app's only
   route to the database.
4. **The writer** — [`packages/db/src/writers/day/log-row.ts`](./packages/db/src/writers/day/log-row.ts).
   One transaction: find an earlier write with the same client id (so a retried tap stores once),
   check the athlete is in the household and the day is still open, then insert.
5. **The proof** — [`packages/db/scripts/verify/`](./packages/db/scripts/verify/) runs the real write
   paths against in-process Postgres (PGlite), and each of the 573 patches in
   [`packages/db/scripts/mutations/`](./packages/db/scripts/mutations/) breaks one guard on purpose
   (the first deletes the household check) and must turn that proof red. A check that can't fail
   doesn't count.

The feature-level version of this, with the invariants that live between files, is in
[docs/features/write-path.md](./docs/features/write-path.md).

Accessibility is checked, not aspired to: a Playwright spec runs axe (WCAG 2.1 AA) plus a 44px
tap-target measurement on every PR that touches code, unless the `ci-skip-e2e` label is set. Tests are
Playwright E2E + Vitest, and CodeQL scans every pull request into `main`
(advisory), every push to `main`, and runs weekly. Two CI checks are
required to merge, `quality` and `gitleaks`; the rest, the Playwright smoke included, are not yet
([AGENTS.md](./AGENTS.md) → "Local hooks vs CI merge-gates").

## Status

**The app is in daily use by the household it was written for, signed in with Google since
2026-11-01.** It has per-athlete day pages, a family program builder with a weekly schedule, a
587-movement library, timezone-correct day boundaries, edit and undo on what was logged, and a zip
export of each athlete's data. The first beta (one family) is finishing its exit steps; the second,
which lets other invited households sign up, is being built.

Deliberately not in it yet: offline sync, the progression engine (`packages/engine` is an empty
placeholder until then), and natural-language logging (designed, parked). Each has a reviewed plan
before it has code.

**The roadmap moves; this file tries not to.** [docs/status.md](./docs/status.md) is the living
progress record, [docs/plan.md](./docs/plan.md) the per-PR backlog, and
[docs/decisions/](./docs/decisions/) the decisions that outlive both.

## Local development

| Command               | What it does                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`            | **Safe default.** Boots a **persistent local embedded Postgres** + `next dev` against it — prod Neon is never touched.     |
| `pnpm dev:prod`       | **Opt-in.** The old behavior — `next dev` against `.env.local`'s **live Neon** DB. Prints a warning; writes hit real data. |
| `pnpm db:local:reset` | Wipes the local sandbox DB so the next `pnpm dev` starts fresh + re-seeded.                                                |

`pnpm dev` is a **local sandbox**: it starts a real (Dockerless) Postgres on port `54329` with a
fixed, gitignored data dir at `apps/web/.local-db/`, runs `db:migrate` + `db:seed` (both idempotent),
then launches `next dev` with `DATABASE_URL` pointed at that local DB. Play with the product freely —
**your data survives restarts** and never reaches prod. Reach for `pnpm dev:prod` only when you deliberately
want to hit live data (prefer a Neon **branch**, not production). This mirrors the screenshot flow
(`screenshot:ephemeral`): local isolation is the default, prod is the deliberate exception. First run
downloads the Postgres binary; create `apps/web/.env.local` from `apps/web/.env.example` first (see
[docs/deploy.md](./docs/deploy.md) §5).

## Docs

| File                                                         | What                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| [AGENTS.md](./AGENTS.md)                                     | Rules for AI coding agents: stack, conventions, file hierarchy, PR/CI gates, git/branch workflow |
| [docs/working-with-agents.md](./docs/working-with-agents.md) | How the agent workflow is governed: who decides what, and five cases from the record             |
| [docs/product-spec.md](./docs/product-spec.md)               | **The product** — who it's for, why it exists, what it simplifies, target market, what's shipped |
| [docs/spec.md](./docs/spec.md)                               | Architecture, entity/data model, coexistence, offline, server & DB standards                     |
| [docs/architecture.md](./docs/architecture.md)               | System diagrams (containers, write path, offline sync, ERD, CI, roadmap)                         |
| [docs/design.md](./docs/design.md)                           | Design language + tokens (shadcn/ui + Tailwind, adult-first)                                     |
| [docs/deploy.md](./docs/deploy.md)                           | Deployment + one-time setup (Neon, Vercel env, GitHub secret, first migration, local dev)        |
| [docs/roadmap.md](./docs/roadmap.md)                         | What is in flight and what is next, by area                                                      |
| [docs/plan.md](./docs/plan.md)                               | The backlog: every item's scope and acceptance                                                   |
| [docs/status.md](./docs/status.md)                           | Where things stand, looking back                                                                 |
| [docs/features/](./docs/features/)                           | One guide per large feature: its files, the rules between them, the traps                        |
| [docs/changelog/](./docs/changelog/README.md)                | One file per merged change (since DX-2)                                                          |
| [docs/definition-of-done.md](./docs/definition-of-done.md)   | Per-PR Definition of Done                                                                        |
| [docs/decisions/](./docs/decisions/)                         | Architecture Decision Records (ADRs)                                                             |
| [.github/SECURITY.md](./.github/SECURITY.md)                 | Security baseline + threat model                                                                 |

**Repo layout:** root holds only `README.md`, `AGENTS.md`, `.gitignore`; project docs live in
`docs/`; GitHub meta (security policy, PR template, workflows) in `.github/`; app code in `apps/web`
and `packages/*`. See the file-organization rules in [AGENTS.md](./AGENTS.md).

## Stack

Next.js (App Router / RSC) · TypeScript · Tailwind + shadcn/ui · Drizzle ORM · Postgres (Neon) ·
Vercel · GitHub Actions · Playwright · Clerk (Google sign-in) · Sentry.
