# Definition of Done (per PR)

Every PR must satisfy:

- [ ] Significant PR (above the plan threshold in [AGENTS.md → Review by risk](../AGENTS.md#review-by-risk)): file-by-file plan at `docs/plans/<id>-<slug>.md` exists, was reviewed before coding, and was followed
- [ ] Typecheck (`tsc --noEmit`) + lint (ESLint) + `prettier --check` pass
- [ ] Unit / integration test for new logic (see test pyramid below)
- [ ] **A bug fix proves it.** A `fix` PR adds a test (or `db:verify` proof) that **fails on the parent
      commit** and passes on the branch, and the description shows the failing run: the command and
      the assertion's message. A test written after the fix and only ever seen green may not test the
      bug at all. How to run it: [review-pr](../.claude/skills/review-pr/SKILL.md) → Tests. A fix with
      nothing a test can reach (copy, a config value, a workflow) says so in one line instead
- [ ] **UI change: a UX / interaction-design panel ran BEFORE implementation**, and its review-response
      log is in the plan (or the PR description when plan-exempt) — see AGENTS.md → "UI PR rules".
      Depth scales with the change; a small visual tweak still gets one reviewer
- [ ] Loading / empty / error states present for any new UI
- [ ] Playwright screenshot(s) of any changed screen/state attached to the PR (via the `ui-screenshot` skill; saved to `.screenshots/`, not committed)
- [ ] Semantic HTML: correct native elements (button/a/nav/main/ul-li/label), proper heading order — no div-soup
- [ ] A11y basics: keyboard-usable, focus-visible, labels, ≥44px tap targets, numeric `inputmode` on number fields
- [ ] Migration + idempotent seed updated if the schema changed (see DB rules in AGENTS.md)
- [ ] `client_id` stamped on writes
- [ ] Playwright updated if a critical flow changed
- [ ] A **new** e2e spec _file_ has a reason in the PR description (see the Speed budget below)
- [ ] Preview deploy manually verified. ⚠️ **Previews are behind Vercel Authentication** (turned on
      2026-10-08 during OPS-1): only members of the Vercel team can open one. Today that is only the
      maintainer, so this box is theirs to tick. **Before an outside contributor or reviewer is relied on
      for it, they need a seat on the Vercel team** (which may cost a paid seat), or the preview has to
      be verified by someone who has one. A preview that answers with a Vercel login page is protected,
      not broken.
- [ ] Changelog fragment added in `docs/changelog/` (product branches must; docs/chore usually do) — [format](./changelog/README.md); status.md's "Where we are" pointer and backlog row moved if this change moves them
- [ ] Conventional Commit PR title; PR template filled
- [ ] All required CI checks green

## Backend / API additions

- [ ] Auth **and** ownership re-checked inside the action/handler
- [ ] Input zod-validated; DTO-only returns (never a raw row)
- [ ] DAL boundary respected (no `db` / `process.env` outside `lib/dal`)
- [ ] Boundary tests: unauth → reject, wrong-owner → forbid, bad body → zod-reject
- [ ] Idempotency handled for mutations; typed errors + structured logging + Sentry
- [ ] zod schema / types updated; breaking changes flagged + versioned

## Database additions

- [ ] Generated SQL committed and reviewed (never `drizzle-kit push` to prod)
- [ ] Forward-only (no edits to applied migrations); one migration per PR
- [ ] Squawk lint passes; migration applies on an empty Postgres in CI (the prod-shaped Neon-branch
      rehearsal is **not** wired — [tech-debt.md](./tech-debt.md)); drift check clean
- [ ] Expand → contract for breaking changes; `lock_timeout` set; each index on an
      existing table carries its `squawk-ignore` and reason
- [ ] Backfill plan + rollback plan documented in the PR

## Test pyramid

Runner: **Vitest** (`pnpm test`) for unit / integration / component; **Playwright** for E2E
(added V0-11). Tests colocate as `*.test.ts(x)` next to the code they cover. Two CI jobs run them:
the **`quality`** job runs the full **Vitest** suite (no database — the DAL is mocked, and `db:verify`
checks the schema against in-memory **PGlite**), and the **`e2e`** job runs the **Playwright** smoke
against a real **CI Postgres service** (migrated + seeded). Branch protection **requires only
`quality` and `gitleaks`** (DX-5(a)); `e2e` and every other check can still be red at merge, so green
CI is the bar ([AGENTS.md](../AGENTS.md) → "Local hooks vs CI merge-gates"). `pre-push` runs only the tests the change reaches
(`pnpm test:changed`); CI runs them all.

**Speed budget (enforced by review).** Unit / integration / component tests are **fast — sub-second,
usually milliseconds**. **E2E is the _only_ tier allowed to take multiple seconds**, so keep it
**minimal and very selective — a handful of critical wiring smokes, nothing more.** 🔴 **The test for
whether one is earned: can the behaviour be proven below the browser?** If it can, it belongs lower —
push correctness (idempotency, zod, ownership, edge cases) down to the fast tiers and let E2E prove
only that the pieces are wired together. Only these cannot be proven lower: real navigation and
redirects; **native or implicit form submission** (jsdom implements none, which is why `PROF-1
a-1d`'s hidden submit sentinel could only be proven end to end); actual overflow or tap-target
geometry at a width; focus moving across a real document; a Server Action round trip. Everything else
goes in a colocated `*.test.tsx`, the action's own boundary tests, or `db:verify`, where it runs in
milliseconds and fails more precisely. **Prefer extending an existing spec's flow to adding a
`test()`.** A test that _needs_ seconds outside E2E is a design smell — rewrite the coverage, don't
accept the slowness. _(The earned-ness test is DX-13, 2026-11-10; baseline then: `playwright test
--list` → 87 tests in 13 files.)_

- **Unit:** zod schemas, CSV re-aggregation, progression engine, pure utils. Live: `lib/date.test.ts`
  and `lib/access-gate.test.ts` (token derivation + the `safeInternalPath` open-redirect guard).
- **Integration:** Server Actions / Route Handlers — call as plain async fns, mock the DAL + cache so
  no live Postgres is needed (runs in the fast `quality` job). Covers the mandatory boundary cases
  (bad body → zod-reject, no-profile → fail) plus the happy path + ownership. Live:
  `app/actions.test.ts` (the V0-8 bodyweight + V0-9 strength actions). The real end-to-end DB write
  path is proven once — by the Playwright smoke in the `e2e` job — not re-tested here.
- **Component:** React Testing Library (jsdom) for the log forms
- **E2E:** only what the Speed budget above earns. Authoring rules (learned the hard way in V0-11):
  - **Locate by role/label with `exact: true`.** `getByLabel`/`getByText` are substring +
    case-insensitive by default — "Weight" also matches "Log bodyweight" and "Set 1 weight". Scope by
    section (`getByRole('region', { name }).getBy…`) when a page repeats a label.
  - **Fix cold-start races at the source, not with big timeouts.** A first Server Action after a cold
    server boot is slow (JIT + first DB connection) and can flake. **Warm that path once in the setup
    project** so the coverage test runs warm under the **default** timeout. Never pad a timeout or rely
    on `retries` to hide a race — a `flaky` annotation is a bug to fix.
  - **Robust `webServer` command.** Prefer `pnpm --filter web exec next start -p <port>` or the `PORT`
    env over `pnpm run … -- -p` (the `--` gets forwarded literally and mis-parsed).
  - **Run it locally before pushing.** The e2e needs a real Postgres; when Docker/DB isn't available
    locally, every bug otherwise surfaces one-CI-round-at-a-time. See the local-run recipe in
    `docs/plans/v0-11-ci-postgres-playwright.md`.
