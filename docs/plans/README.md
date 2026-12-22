# Implementation plans

One file-by-file plan per **significant** PR, written and reviewed **before** any implementation code
is committed. The plan is the reviewable contract for the change; the PR then executes it.

- **When a plan is required, and which lenses review it:** AGENTS.md → "Review by risk" is the source
  (in short: a migration, auth, CI or hooks, a new subsystem, runner or package, a new screen or flow,
  a contract or writer change across files, or more than about 200 changed lines across files; docs,
  copy, config one-liners and single-file mechanical changes are exempt).
- **Naming:** `<id>-<slug>.md`, matching the backlog id — e.g. `v0-11-ci-postgres-playwright.md`.
- **Lifecycle:** drafted (usually by the Plan agent) → **adversarial review** (below) → reviewed by a
  human → committed on the feature branch in the **same PR** as the code it plans. The row in
  [../plan.md](../plan.md) links here once a plan exists. Plans are kept as-merged (a historical record
  of intent), not retro-edited to match drift.

**When a merged decision falsifies an unimplemented plan, amend it one way** _(ruled 2026-11-11, after
three plans drifted off V1-22 chunk 2's D1 in three different idioms)_:

- A **dated `## Amendment` block** above the sections it supersedes, with a table **naming** each
  superseded passage by section and quoted phrase — never by line, which the block itself moves. Leave
  the old passage in place and **signpost it** with a one-line `⚠️ Superseded <date> — see § Amendment`
  pointing at the block, because a deep link or a citation from another plan lands past any header
  warning. Worked examples: [`v1-22-2-renderer-and-writer.md`](./v1-22-2-renderer-and-writer.md)
  § Decisions and [`pick-1-movement-picker.md`](./pick-1-movement-picker.md) § Amendment.
- A **dated in-place re-statement** for a plain statement of fact about the code — a line citation, a
  module path, a "what the code does today" bullet. Quote what it replaced, so the record survives.
  Reasoning and decisions take the first form; facts take this one. ⚠️ **Which one a passage is can
  be a judgement call**, and the PR that wrote this rule used both forms on one decision
  (`mov-1-rename-movement.md`'s discharged chunk-2 note, `assign-1-assignments.md`'s struck
  justification). Pick the form that leaves the next reader able to find what changed, and say which
  you picked; do not treat the boundary as self-evident.

🔴 **Re-read every line citation you touch.** A stale `file:line` re-asserted inside a new line is
worse than the stale line it replaced: it now carries today's date.

## Adversarial plan review (before implementation)

A significant plan is authored at **Staff-SWE level** and then **hardened by an adversarial review
panel** before any code is written. The loop:

1. **Author (Staff SWE).** The Plan agent drafts the file-by-file plan with a senior engineer's rigor:
   explicit risks, edge cases, alternatives considered (and rejected, with why), rollback, and how it
   sets up the _next_ PRs — not just a happy path.
2. **Adversarial panel — the lenses AGENTS.md → "Review by risk" names for the change (at most
   three, or one for a low-risk change), each a distinct skeptical lens, prompted to find flaws (not to praise).** Each returns
   concrete, **severity-ranked** critiques with a suggested fix. The lenses:
   - **Correctness & data integrity** — edge cases, races, migration/backfill hazards, boundary &
     security gaps, "what breaks in prod".
   - **Simplicity & scope** — over-engineering, YAGNI, a smaller/faster path; does it fit the ~4h/wk
     constraint and the one-concern/<400-line target?
   - **Architecture & consistency** — does it fight AGENTS.md / spec.md, paint us into a corner, or
     set up later PRs poorly? Naming/DRY/seams.
   - **Code reuse / DRY** — what does this duplicate (a constant, type, helper, query, validation)
     that already exists and should be imported or extracted? Checked against the constants
     single-source rule and existing `packages/shared` + `lib/` helpers.
     (Scope and reuse are not standing lenses: the table names when they run. The others — DB
     safety, security, privacy — are in the table's rows.)
   - **UI work additionally gets a UX / interaction-design panel, and it is REQUIRED, not optional** —
     see [AGENTS.md](../../AGENTS.md) → "UI PR rules" for the lenses and the reconcile loop. It runs
     alongside the engineering panel and answers a different question: not "is this correct?" but "is
     this the right thing to put in front of a person, and can they use it on a phone, on a gym floor?"
     Both panels' review-response logs live in the same plan.
3. **Reconcile (author responds).** The author agent reviews each critique and either **incorporates**
   it (revises the plan) or **pushes back with justification**. It records a short **review-response
   log** in the plan doc: each material critique → accepted (what changed) or rejected (why).
4. **Re-review, only of a BLOCKING or SHOULD fix.** The lens that raised it reads only the revised
   passages and its open findings; iterate if its blocking concern survives. A NIT is the author's
   own check.
   Then implementation proceeds.

The **review-response log stays in the committed plan** so the reasoning (and the pushbacks) survive.
A decision made **during** implementation that the panel never saw gets a
[`doubt-check`](../../.claude/skills/doubt-check/SKILL.md), recorded in the same log under
**Mid-build checks**.
The table in AGENTS.md is the whole scaling rule: the kind of change picks the lenses, and nothing
adds a lens because the change feels important, except at the maintainer's ask.

## Template

Copy this shape for a new plan:

```markdown
# <ID> — <title>

> Backlog: [plan.md](../plan.md) row <ID>. Branch: `<type>/<id>-<slug>`.

## Goal

One paragraph: what this PR makes true, and why now.

## Acceptance

- Copy the plan.md acceptance criterion verbatim.
- Concrete "done when" bullets (observable outcomes).

## File-by-file changes

| Path           | Change     | What & why                           |
| -------------- | ---------- | ------------------------------------ |
| `path/to/file` | NEW / EDIT | Exactly what changes and the reason. |

(Expand below the table with the key contents/shape of each new file — config objects,
fixtures, CI job YAML — specific enough that implementation is mechanical.)

## Test plan

What the tests assert, how they're seeded/isolated, the local run command, and the CI run.

## Risks / rollback

Each real risk → its mitigation. Rollback approach.

## Out-of-scope / deferred

What this PR deliberately does NOT do.

## Open questions

Anything to decide before implementation (empty once resolved).

## Review-response log (adversarial panel)

> Panel cost: <lens>: <tokens> · <duration>, … (from the task notifications; records cost only —
> it can never show what a cheaper lens missed)
> Models: high-stakes <area | no> · <lens>: <model>, … ([the policy](../../.claude/skills/README.md#when-a-lens-runs-on-fable))

Per critique: reviewer/lens → **accepted** (what changed in the plan) or **rejected** (why). Blocking
concerns must be resolved before implementation.
```
