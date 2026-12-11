<!-- PR title must be a Conventional Commit, e.g. feat(logger): add bodyweight entry -->
<!-- Tag the PR when you open it (AGENTS.md → Git & branch workflow): the release as the milestone
     (Beta 0 or Beta 1); the feature's label (FAM-1, CAT-3, PRIV-3, ...) or `tech-debt`; and
     `bug-fix` as well if it fixes a defect.
     gh pr create --milestone "Beta 0" --label FAM-1 -->

## Summary

<!-- Two to four sentences for a reader who doesn't know the project: what changes for a person using the app or working on the code, and why. No ids, file names or coined terms; the detail goes below. -->

## Description

<!-- What and why. Reference the backlog id (e.g. V0-1). -->

## Where this sits (milestone or multi-PR work)

<!-- DELETE THIS WHOLE SECTION for a standalone PR — a dependency bump, a one-off bug, a typo, a
     config one-liner (the GitHub milestone is still set; see the comment above). "Milestone: none" is noise, and a field that is empty half the time trains
     reviewers to skip it. Keep it when you can name the milestone, spec or multi-PR track this
     advances — a plan or spec PR counts, even though it is `docs`. -->

- **Pillar:** <!-- docs/roadmap.md → The pillars -->
- **Milestone doc:** <!-- e.g. beta-1 §3b Authoring — link the milestone doc or its spec -->
- **This PR:** <!-- e.g. chunk 1 of 6, the snapshot column -->
- **Next:** <!-- what this unblocks, and what that is gated on -->

<!-- 🔴 AND THE MILESTONE'S PROGRESS CHART, if you kept this section. Copy the canonical Mermaid step
     chart from the milestone doc (docs/milestones/<id>.md), mark done steps ✅ and give THIS PR's
     step a `style` line (`style <id> fill:#fde68a,stroke:#b45309,color:#111827`), so a reviewer
     sees what is still between here and the finish without opening the milestone. A Gantt chart
     (Beta 1's) has no `style` line: mark THIS PR's bar `active` and append `(this PR #NNN)` to its
     label, in this copy only. The milestone doc
     owns the chart — copy it, do not reword it; if the ordering has changed, fix the milestone in
     this PR too.

     This is a SEPARATE obligation from the Diagram section below, which is about a pivotal flow or
     model. Keeping the chart only in AGENTS.md prose is why four consecutive milestone PRs shipped
     without one. Delete this block along with the section for a standalone PR. -->

## Type of Change

<!-- bug fix | new feature | breaking change | perf | refactor | docs -->

## How Has This Been Tested?

<!-- unit / integration / E2E. For endpoints, include the boundary cases: unauth, wrong-owner, invalid input.
     A bug fix: paste the new test FAILING on the parent commit (command + assertion message) —
     docs/definition-of-done.md, "A bug fix proves it". -->

## Review

<!-- The lenses AGENTS.md → "Review by risk" names for this change, the `Models:` line, and each
     finding's verdict (fixed / rejected, why). A PR with a plan points to its review-response log.
     Docs, copy and single-file mechanical changes that match no other row: "none (author re-read)". -->

## Test Configuration

<!-- Node version, DB (embedded Postgres via `e2e:local` / the seed-only preview project), relevant env. -->

## Screenshots (optional)

<!-- REQUIRED for any UI change: before / after. -->

## Diagram (flow / model / schema changes)

<!-- Embed a Mermaid diagram for any pivotal flow, data-model, or schema change — it renders on GitHub
     and shows the reviewer the shape of the change. Reuse/update docs/architecture.md. Skip for trivial
     changes. A `style` or `classDef` that sets `fill` also sets `color` (at least 4.5:1), or dark mode
     shows light text on a light box; the pr-mermaid check does not catch this. e.g.:
```mermaid
erDiagram
  parent ||--o{ child : has
```
-->

---

<!-- Fill only the section(s) that apply. -->

### Backend / API (if touched)

- Endpoints / actions touched:
- Request / response example:
- Breaking change? (y/n):
- Security notes (authz / ownership / validation):

### Database (if a migration)

- What changed & why:
- Lock / rewrite risk (paste Squawk / eugene output):
- Backfill plan (batch size, est. duration on prod row counts):
- Rollback plan:
- PII columns touched:
- New indexes for new query patterns:
