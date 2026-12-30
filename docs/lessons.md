# Lessons log — recurring gotchas & their fixes

A terse, **scannable** record of failures that cost more than one attempt to diagnose, so the next
person (or agent) fixes them in one. Read this **before** debugging a CI / test / build failure —
grep for the symptom. Keep entries to 1–3 lines: **Symptom → Cause → Fix**. Newest on top within a
section. This is a debugging index, not prose — link out to a plan/ADR for depth.

## Database / migrations

- **On `db:verify`'s PGlite, every transaction used to start at the last migration's `lock_timeout`
  and `statement_timeout` (5s and 60s), so a proof that a writer SETS a timeout passed with the writer's call
  deleted.** → Each migration ends with a session-level `SET lock_timeout`/`statement_timeout`,
  `migrate()` commits them all in one transaction, and PGlite has one session, so the values stay for
  the rest of the run. Found by a review lens before mutations 447 and 448 could report it as
  "STAYED GREEN". → A proof that reads a timeout clears it first, transaction-locally, and asserts
  the clear held (`lockTimeoutSetBy` in `scripts/verify/harness.ts`). Since 2026-12-10 `migratePglite` also
  resets both timeouts right after `migrate()`: mutation 335 had passed an erasure proof on the last
  migration's leftover `5s`/`60s`, and a migration that set `2s` (`0033`) moved its first failure.
- **A migration that merged after another one, but was generated before it, never runs on prod, and
  nothing says so.** → drizzle's migrator applies a migration only when its journal `when` is later
  than the newest one applied (`created_at < folderMillis`, drizzle-orm `pg-core/dialect.js`), and a
  fresh database (`db:verify`, the e2e smoke) applies everything, so only prod skips it. CI's
  forward-only guard now fails a journal out of time order (#428). → **Regenerate on top of main**
  with the db-migration skill's recipe. ⚠️ It took four attempts to get that recipe right (#428,
  #429, #431, each found by running it on a simulated race): a plain `git checkout` of `meta/` keeps
  a renumbered snapshot of yours, `--no-overlay` still keeps an untracked one, and a refused merge
  or a schema resolved "ours" regenerates against an old main. Each time the new `.sql` carried, or
  dropped, main's DDL. → Run a recovery recipe end to end in a scratch clone before trusting it.

- **A microsecond-precision proof cannot fail on PGlite, because its `now()` is milliseconds.**
  → `V1-9b` B1-1b's whole point is that a hide token must stay TEXT: Postgres stores `timestamptz` to
  microseconds, a JS `Date` holds milliseconds, so a token round-tripped through `new Date(...)` no
  longer matches its own row. The proof took the token from `now()` and restored by it — and the
  mutation that maps it through a `Date` stayed **GREEN**, because PGlite's clock had produced
  `.123000` in the first place and there was nothing to truncate. `db:verify` runs on PGlite, so the
  trap is unreproducible from the clock. → **Write the fixture's `deleted_at` by hand**
  (`timestamptz '2026-08-05 12:00:00.123456+00'`) and assert the read emits all six digits before
  restoring by it. ⚠️ Generalises past timestamps: any proof about precision, locale or a server
  default needs the value PINNED in the fixture, not sampled from the environment the proof runs in —
  otherwise the environment decides whether the assertion has teeth.

- **A column "shipped dark" fails `42703` on a deploy that races the migration, though no code reads
  it yet.** → Drizzle's `insert()` lists **every** column the schema declares (unset ones as
  `default`), and a bare `select()`, a `db.query.*` read or a column-less `.returning()` names them
  all too. So any code path that inserts into, or select-alls from, the table is not dark. → Keep such
  paths out until the migration is applied, and pin it: `apps/web/test/program-tables-stay-dark.test.ts`
  (FAM-1 4a-i, after V1-22 A4-1's plan).

- **A regenerated migration contains a `DROP INDEX` (or another statement) you never asked for.** →
  `drizzle-kit generate` diffs against the newest `meta/NNNN_snapshot.json`, and an **untracked**
  snapshot from your own earlier `generate` survives `git checkout --no-overlay origin/main --
packages/db/migrations/meta`: that only rewrites TRACKED paths. → Delete your untracked
  `NNNN_*.sql` and `meta/NNNN_snapshot.json` first (`git status --short packages/db/migrations`
  must show nothing), then restore `meta/` and regenerate. (FAM-1 4a-i, the first run of #429's recipe)

- **A migration adding a table with a COMPOSITE foreign key aborts with `there is no unique constraint
matching given keys for referenced table "<parent>"`, even though the parent obviously has one.** →
  `drizzle-kit generate` emits statements in a fixed order — `CREATE TABLE` → `ADD CONSTRAINT … FOREIGN
KEY` → `CREATE INDEX` — so a parent whose composite key is declared as `uniqueIndex()` gets that index
  created **after** the child FK that references it, and the whole file is one transaction. →
  **Declare the parent's composite key as a `primaryKey()` (or `unique()`) constraint, not a
  `uniqueIndex()`** — drizzle inlines a constraint into `CREATE TABLE`, so the target exists before any
  FK. Reordering the SQL by hand also works but re-breaks on the next `generate`. (migration 0011)

- **`ON CONFLICT (a, b) DO UPDATE` fails with `there is no unique or exclusion constraint matching the
ON CONFLICT specification`, against an index that plainly exists.** → The index is **partial**
  (`WHERE deleted_at IS NULL`, this repo's soft-delete idiom). A partial index only arbitrates when the
  statement repeats its predicate. → Add the predicate: `ON CONFLICT (a, b) WHERE deleted_at IS NULL`,
  or drizzle's `onConflictDoUpdate({ target: [...], targetWhere: isNull(t.deletedAt) })`.
  ⚠️ **`onConflictDoNothing` reads `where`, NOT `targetWhere`** — the other half of the same lesson,
  and the form above is the one that does **not** work there. Verified in `drizzle-orm@0.45.3`'s
  source: `onConflictDoNothing` builds its clause from `config.where` and **silently drops**
  `targetWhere`, so the predicate vanishes, the partial index cannot be inferred, and you get the same
  `42P10` message with no sign of why. → `onConflictDoNothing({ target: [...], where: isNull(t.deletedAt) })`.
  The predicate must also render as a **literal**, never a bound `$1`. (found TEN-2a, 2026-10-09;
  TEN-2b is the first consumer)

- **`ON CONFLICT (slug) WHERE household_id IS NULL DO NOTHING` reports success while inserting
  NOTHING, and no error is raised anywhere.** → Postgres infers **every** arbiter the clause could
  match, not just the partial one you named: a **non-partial** `UNIQUE (slug)` has an _empty_
  predicate, which is trivially implied by `WHERE household_id IS NULL`, so a collision with the
  non-partial constraint is absorbed by the same `DO NOTHING`. The row you meant to add is simply
  absent — `db:seed` is green, seed-twice idempotency is green, and nothing reports it. → While a
  broad constraint and a narrow partial index coexist on one column (an expand→contract window),
  **detect the shadowing case explicitly and refuse**; do not rely on the arbiter to tell you. The
  one place this can be observed is a committed assertion that the row IS there.
  (found TEN-2b, 2026-10-10; `packages/db/src/seed.ts` → the shadow guard, and `db:verify` →
  _"TEN-2b SHADOW GUARD"_ which asserts the silent baseline, not just the refusal)

- **A `db:verify` assertion about resolution ORDER can be un-failable, and the mutation that proves
  it passes.** → TEN-2b's resolver is global-first; the state that distinguishes global-first from
  household-first is _a global row and a household row sharing a slug_, which is exactly what the
  still-live non-partial `UNIQUE (slug)` forbids. Measured: both orders returned the same id by the
  same path and burned the same identity-sequence values, so an assertion outside a transaction that
  drops the constraint would have passed **under the very mutation it named**. → Assert such an order
  inside a rolled-back `ALTER TABLE … DROP CONSTRAINT` transaction and label it for what it is ("the
  resolver under the next PR's schema"). Related: **"no insert was attempted" cannot be asserted on a
  row count** — an absorbed `ON CONFLICT` leaves the count unchanged too; assert on
  `<table>_id_seq.last_value`, because an absorbed insert **burns** an identity value and a `SELECT`
  does not. (found TEN-2b's panel, 2026-10-10)

- ⚠️ **Correction to [TEN-2a's plan](./plans/ten-2a-household-movements.md), kept here because plans
  are immutable once merged.** Its §"The index behaviour, measured" lists
  `on conflict (slug) do nothing => OK (infers the non-partial)` **underneath the
  `after ALTER TABLE … DROP CONSTRAINT` heading**. Post-drop it is **`42P10`** (re-measured at
  TEN-2b): with the non-partial constraint gone, a bare target cannot infer a partial index. Harmless
  to 2a's conclusion — it _strengthens_ the refusal to drop the constraint early — but a future author
  citing 2a as the spec could read it as "the drop is safe for already-deployed code", which is the
  one mistake that breaks every free-text movement write in production.

- **`drizzle-kit generate` hangs or dies with `Interactive prompts require a TTY terminal` when a
  migration both ADDS and DROPS columns on one table.** → Drizzle asks whether the drop+add is a
  _rename_, and the prompt needs a TTY an agent/CI shell doesn't have. → **Generate in two passes** —
  first the additive schema (no prompt), then the removals (no prompt) — then concatenate the two `.sql`
  files into one, delete the second file + its snapshot, drop its `_journal.json` entry, and promote the
  SECOND snapshot to the first's filename (it is the true final state). ⚠️ **Then FIX ITS `prevId`** —
  promoting the snapshot keeps the second's `prevId`, and overwriting its `id` with the first's makes
  `prevId === id`, a self-referential link. `generate` reports `No schema changes` even so, because it
  only walks the chain when appending, so the break stays latent until the NEXT migration fails with
  `are pointing to a parent snapshot … which is a collision`. Set `prevId` to the id of the snapshot
  BEFORE it. (migration 0011 shipped this bug in #139; found while generating 0012, repaired in #147.)
  → **Now CI-enforced**: `pnpm snapshots:check` checks the whole chain (where it runs: AGENTS.md →
  "Local hooks vs CI merge-gates"), so this cannot recur. Its output names the file and the
  expected id.

- **`pnpm typecheck` is green while `packages/**` is broken.** → It was `pnpm --filter web exec tsc
--noEmit`, and `apps/web/tsconfig.json` was the repo's ONLY tsconfig, with an `include` relative to
  `apps/web`. `packages/db/scripts/` — `verify.ts`, `migrate.ts`, `seed.ts`, `corrections/` — is
  reachable from no app import, so it was typechecked by **nothing**, and `tsx` strips types without
  checking them: a stale column reference surfaced only as a runtime crash in `db:verify`. →
  **Fixed in DX-7**: `packages/db/tsconfig.json` exists and `pnpm typecheck` runs both projects
  (`pnpm --filter web typecheck && pnpm --filter @mat-plan/db typecheck`), so this is a compile error
  now. It found 12 real ones on the first run. ⚠️ **Still true for `packages/engine`**:
  it has no tsconfig and is checked only _transitively_ through the app's imports, so a file nothing
  imports is checked by nothing. `packages/shared` got its own project on 2026-11-16, after a
  type-level proof in a shared test was shown to be inert (nothing imports a test file). Linting still stops at `apps/web`
  entirely. Keep running `pnpm verify` before believing a package-level refactor is done.

- **A `-- squawk-ignore <rule>` comment has NO effect and Squawk still fails the build.** → The ignore
  must be the line **immediately above** the statement. Any other comment between them silently voids it
  — there is no warning, the rule just still fires, and the natural instinct (write the justification
  first, then the ignore) is exactly the broken order. Verified: ignore + one comment + statement = rule
  fires; comment + ignore + statement = suppressed. → **Put the reasoning above, the `squawk-ignore`
  last, touching the statement.** (migration 0010)
  → **The subtle way to trip it: `--> statement-breakpoint` is itself a `--` comment.** On its own line
  between the ignore and the statement it voids the ignore and the rule fires again. Keep it a TRAILING
  token on the preceding statement's line (the `0009`/`0012` style). Found by _running_
  `squawk-cli@2.66.0` against a candidate file — the only way to tell a suppressed rule from a rule
  that never fired. (V1-22 chunk 1 panel)

- **`drizzle-kit generate` emits `ADD COLUMN … NOT NULL` with no default, which FAILS on a populated
  table.** → Drizzle writes the column as the schema declares it and does not know the table has rows.
  Postgres rejects it: an existing row would have no value. → This repo **hand-edits generated SQL**
  (all 10 prior migrations do), so split it: `ADD COLUMN` nullable → `UPDATE` backfill → `SET NOT NULL`.
  Check every generated migration for this before committing — the generator is a starting point, not an
  artifact. (migration 0010)

- **`cannot insert multiple commands into a prepared statement` when a migration runs.** → Two
  statements share one chunk because only the last carries `--> statement-breakpoint`. Easy to hit with
  the `SET lock_timeout` / `SET statement_timeout` pair. → **Every** statement needs its own
  `--> statement-breakpoint`, including each `SET`. (migration 0010)

## GitHub / PRs

- **A push to a PR started no `ci.yml` run, so `quality` never reported and the PR read `BLOCKED`.**
  → On #943 (2026-12-07), the merge-of-`main` push (`95cc10d4`) and an empty commit after it
  (`e691c8a2`) each started the Vercel and PR Mermaid checks but no `ci.yml` run (`gh run list
--workflow ci.yml` listed nothing for either head SHA). Cause not found: the
  workflow file and its bare `pull_request:` trigger were unchanged. → **Close and reopen the PR** (`gh pr close <n> && gh pr
reopen <n>`): the `reopened` event started CI at once. A second push is not enough. Check
  `gh run list --workflow ci.yml --commit <sha>` before waiting on a missing required check.

- **Merge-conflict markers shipped in a markdown table, and every gate stayed green.** → A merge of
  `main` conflicted in several files; only the last lines of `git merge`'s output were read (one
  `CONFLICT`), and `git add -A` committed the rest with their markers. Prettier then reflowed
  the three seven-character conflict markers inside a table into table rows and a blockquote of
  seven spaced `>`s, so `format:check`, `guides:check` and CI all passed; a reviewer found it (FAM-1 4a-i,
  #437). → After any merge, read the WHOLE output and run `git diff --name-only --diff-filter=U`
  before committing; `git grep -nE '^(<{7}|={7}|>{7})( |$)|(> ){6}>'` must print nothing.
  **Guarded since DX-17:** it happened again on #522, so the grep is now
  `.github/scripts/check-conflict-markers.mjs`, in pre-commit and `format:check`.

- **A skip label was added, the job was re-run, and the label was ignored.** → A re-run **replays the
  original event payload**, so `github.event.pull_request.labels` is frozen at the moment the run was
  triggered. PR #67: `ci-skip-e2e` added at 08:16:17Z, re-run attempt 3 at 08:16:41Z still ran the
  smoke; the next push skipped it. Every label check in `ci.yml` reads the payload. → **After adding a
  label, push** (an empty commit is fine). Found by DX-5(b)'s panel before its own label shipped
  ([plan](./plans/dx-5b-local-gates-in-ci.md)).
  ⚠️ **Labelling at creation is the same trap.** `gh pr create --label` applies the label AFTER the
  `opened` event, so the first run never sees it (#747 and #750, 2026-11-20, both red on the
  feature-guide guard while carrying `docs-skip-feature-map`). Push once more after creating, or
  prefer a one-line guide touch over the skip.

- **A stacked PR reports `MERGED` and its code is nowhere on `main`.** → GitHub merges a PR into
  whatever its **base** is, and a stacked PR's base is the parent's branch. Merge the parent first and
  the child's merge lands on a branch nothing will ever ship — `gh pr view <n> --json baseRefName` says
  `db/<parent>`, not `main`, while the UI says merged either way. GitHub retargets an open PR only when
  its base branch is **deleted**, so delete-on-merge is a race, not a guarantee (TEN-2a #273 squashed at
  `14:21:03`; TEN-2b #274 merged into #273's branch at `14:21:09`, six seconds later). → **Retarget the
  child before merging the parent** (`gh pr edit <n> --base main`), and after merging any stack verify
  the **content** on `main` — `git ls-tree origin/main <path>` or a `git grep origin/main` for a symbol
  the child added — never the `MERGED` label. ⚠️ **Recovery is a cherry-pick, not a merge:** `main`'s
  copy of the parent is a **squash**, a different commit than the branch's, so merging `main` into the
  orphaned branch re-applies the parent's change and conflicts on every file it touched (nine, here).
  `git checkout -b <new> origin/main && git cherry-pick <child-squash>` carries the child's diff alone —
  zero conflicts, here. (TEN-2b, relanded as #275, 2026-10-11)

- **A Mermaid diagram in a PR description fails with `Lexical error on line 2. Unrecognized text`,
  pointing at the first node label.** → **Backticks inside a node label.** Mermaid reads `` ` `` as its
  markdown-string delimiter, so the natural instinct of code-formatting a column or file name —
  ``L["`load` — ONE text column"]`` — breaks the lexer before the diagram parses. The error names the
  line but not the character, so it reads like a syntax problem with the arrow or the quotes. → **Never
  put backticks in a Mermaid label**; write the identifier bare (`L["load — ONE text column"]`). Note
  GitHub renders the failure as a pink "Unable to render rich display" box with the raw source below it,
  which is easy to miss if you post a PR and don't look at it. `<br/>`, `·`, `+`, `/`, `→` and
  parentheses inside a quoted label are all fine — backticks are the trap. (docs/gap3-csv-samples,
  PR #121)
  - 🔴 **The second way to break a label, found the same way (by the maintainer, on a posted PR):**
    an **escaped double quote inside a quoted label** — `T["'Add \"x\" as a new movement'"]`.
    Mermaid has no `\"` escape, so the lexer ends the string at the backslash and the rest of the
    label becomes garbage. → **Use single quotes inside a double-quoted label** (`'Add x as a new
movement'`), which `architecture.md:99` already does and which renders. ⚠️ **The cheap check,
    since there is no local renderer:** grep the diagrams that are known to render for the construct
    you are about to use. `\"` appears **zero** times in `architecture.md`; quoted edge labels,
    `{"…"}` rhombuses, apostrophes and `→` all appear there repeatedly. If a construct is in no
    rendering diagram in the repo, that is the warning. (PICK-1 PR 3, #374)
  - 🔴 **Two more, both found on GitHub's render rather than locally:**
    - **A `;` inside a sequence-diagram message** ends the statement there, so
      `W->>DB: profile in scope (x); archived?` leaves `archived?` as a new statement and the block
      fails at the next line (`Parse error on line 12 … Note over W`). GitHub reports only the first
      failure in a block, so a second `;` in the same block hides behind it. → **No `;` in sequence
      messages**; use a comma or `·`. Inside a quoted flowchart or ER label, `;` is fine.
      (`docs/architecture.md`, two diagrams broken on `main` until 2026-12-01.)
    - **A Mermaid keyword inside a Gantt task name** (`Gantt (this) and the ledger : …`) is read as
      the keyword: `Parse error … got 'gantt'`. → **Keep `gantt`, `section`, `title` and the like
      out of task names.** (#863, 2026-12-01)
    - The check that caught both: open the file on GitHub after pushing and look for the pink
      "Unable to render rich display" box.
  - **A highlighted node is unreadable in GitHub's dark theme: light text on a light fill.** →
    A `style` or `classDef` that sets `fill` and no `color` keeps the theme's text colour, which is
    near-white in dark mode. **Every `fill` comes with a `color`**, at least 4.5:1 against it (the
    progress chart's highlight: AGENTS.md → "Milestone PRs also embed a progress chart"). It parses
    either way, so the `pr-mermaid` check below reads the style statements too, and fails on a
    `fill` with no `color` or a hex pair under 4.5:1 (since 2026-12-18).
    (2026-12-08: three `style` lines in `architecture.md` and one in `roadmap.md`.)
  - **Since DX-20 the `pr-mermaid` check parses every block in a PR description** with the Mermaid
    version GitHub renders with (12.3.0 on 2026-12-05), on open, push and every description edit.
    Comments and tracked docs are not checked by CI. For a description or comment,
    `.github/scripts/gh-post.mjs` runs the same checker before it posts. For a tracked doc, run
    `pnpm --dir <main checkout>/.github/mermaid-check install --frozen-lockfile` once, then
    `pnpm --dir <main checkout>/.github/mermaid-check check --file <file>`.
    - **When GitHub moves Mermaid (the re-probe):** fetch GitHub's viewer with `curl -sL`,
      `https://viewscreen.githubusercontent.com/markdown/mermaid`. It names one
      `/static/assets/mermaidMarkdown-<hash>.js`; `curl` that from the same host and
      `grep -o 'draw(e,t,"[0-9.]*"'` prints GitHub's version. If it differs from
      `.github/mermaid-check/package.json`, bump the pin in a PR (Dependabot ignores Mermaid there on
      purpose), run `pnpm --dir .github/mermaid-check audit` and the self-test, and check that
      the traps above still fail. (DX-20, 2026-12-05)

- **A red "Build Failed" on Vercel for a branch that contains no app — `The specified Root Directory
"apps/web" does not exist`.** → Vercel builds **every pushed branch** by default, and the
  `screenshots` branch is a true orphan holding only `README.md` + `pr-<n>/*.png`. So every screenshot
  upload and every prune posted a failed preview deployment that means nothing — and looks, at a
  glance, exactly like a real build break on your PR. **Check the deployment's Source branch/commit
  before debugging: if it says `screenshots`, it is not your PR.** → The first fix (#100) appended
  `[skip ci]` to every commit on that branch, on the belief that Vercel honours it. **It does not** —
  Vercel skips only via `git.deploymentEnabled` or the Ignored Build Step, and the failures and
  emails continued for two months behind a lessons entry saying they were fixed. The real fix
  (fix/dx-skip-vercel-screenshots-branch): `apps/web/vercel.json` with
  `{"git":{"deploymentEnabled":false}}` **on the `screenshots` branch itself** —
  `VERCEL_OPT_OUT` in `apps/web/scripts/publish-screenshots.ts`, which seeds it on a new branch and
  heals a branch missing it before every upload. Vercel reads config from the Root Directory of the
  _pushed commit_, so an opt-out on `main` never sees these pushes, and the Ignored Build Step can't
  help either — it runs inside the Root Directory, after the check that fails. `[skip ci]` stays, but
  only because it keeps GitHub Actions off the branch. **General rule: a "fixed" CI/deploy lesson
  needs evidence from the NEXT real event (the next push's deployment status), not the fix's own
  PR.**

- **Writing the skip-CI marker literally in a COMMIT MESSAGE skips that commit's own CI.** → GitHub
  substring-matches the **head commit message**, anywhere in it — body included, backticks and
  all. So a commit message that merely _describes_ adding the marker can suppress its own checks, and a
  **squash-merge** carries that body onto `main`, where it can skip `migrate.yml` — a schema change
  deploying without its migration. → **Spell it out in prose** ("the standard skip-CI marker") in any
  commit message that talks _about_ it; keep the literal form in code/config only. **Not** a diagnosed
  incident here — this is a documented mechanism and a cheap precaution. Note the tell is a PR with
  **zero** Actions runs (checks never appear) rather than a failing one, which is easy to confuse with
  a transient Actions queue delay; distinguish them with
  `gh api "repos/<o>/<r>/actions/runs?head_sha=<sha>" --jq .total_count` on the OLD sha — a delay
  eventually produces a run for that sha, a skip never does.
  (chore/skip-vercel-on-screenshots-branch)

- **Screenshots never actually reached any PR for months — `gh` has no image-upload path, and the
  obvious workarounds all fail on a PRIVATE repo.** → Verified in a real logged-in browser by reading
  `img.naturalWidth` (the only proof that pixels loaded, rather than that markdown looked right):
  `github.com/<o>/<r>/raw/<branch>/<path>` **renders**; `raw.githubusercontent.com/...` is **broken**
  (needs an `Authorization` header a browser never sends); base64 `data:` URIs are **stripped**
  server-side, leaving an `<img>` with an empty `src` — and a comment caps at 65,536 chars, so one
  176KB screenshot (~235KB base64) is 3.6x over regardless. GitHub does **not** camo-proxy these, so
  the rendered HTML keeps the original `src` and everything _looks_ correct until you view it.
  **On a PUBLIC repo all forms work**, which is exactly why the trap is invisible. There is also no
  official upload API (`repos/:o/:r/assets` → 404; the web UI's endpoint needs a session cookie + CSRF,
  422 for a PAT). → Use `pnpm --filter web screenshots:publish`. (chore/screenshot-publishing)

- **`GH_TOKEN` in the local env shadows the keyring credential and silently loses scopes.** → `gh run
view`, `gh pr checks` and the Actions API all returned `403 Resource not accessible by personal
access token`, which reads like a permissions problem with the repo. The cause was a fine-grained PAT
  in `GH_TOKEN` taking precedence over a keyring token that HAS `repo`+`workflow`. → `env -u GH_TOKEN
-u GITHUB_TOKEN gh ...` restores the good credential; check `gh auth status` for BOTH entries when a
  403 appears. (V1-14a)

## E2E / Playwright

- **On Playwright WebKit, every navigation failed with "A TLS error caused the secure connection to
  fail" and the pages rendered unstyled (L14's WebKit check, td day-nav fixes).** → The app's
  `Strict-Transport-Security` header and its CSP's `upgrade-insecure-requests` (`proxy.ts`) make
  WebKit fetch every subresource over https from the plain-http test server. Chromium exempts
  localhost; WebKit does not. Two partial fixes failed on their own: `bypassCSP: true` (WebKit still
  upgraded) and a `127.0.0.1` `baseURL` (HSTS skips an IP, the CSP still applied). → Strip both
  headers from DOCUMENT responses in a WebKit-only `page.route` (`route.fetch()`, delete
  `content-security-policy` and `strict-transport-security`, `route.fulfill({ response, headers })`),
  and keep it out of the committed specs. A `requestfailed` listener that logs each URL is what showed
  the `https://` scheme. Only Chromium is installed in CI, so this is a local, one-off concern.
- **`log-bodyweight.spec.ts:46` failed at `steps.ts:206`: `getByText('90 min')` resolved to 0, with
  the snapshot showing the empty practice field focused and "cleared. It was 300 min." (#711,
  #830).** → No log was ever sent. A row's island announces and hands focus from the action's
  RESULT, which arrives before the revalidated tree (`single-value-live.tsx`), and the open
  editor's field has the same accessible name as the create form's field. So `clearPractice` saw
  "field focused, status cleared" while the editor was still on screen, and `logPractice`'s
  `count()` checks found neither the ✓ nor a Change and skipped the log. → Settle on a control only
  the new tree has (the form's ✓) before relying on focus. Before branching on `count()`, wait for
  one of the expected states (`button.or(change)`). Reproduce it on demand by throttling the
  download through CDP before the clear (`Network.emulateNetworkConditions`, 8000 B/s): it fails
  3 in 3, and passes 3 in 3 with the fix. The retry's `document-title` failure was a second
  window: a Server Action's tree drops the streamed `<title>` from `<head>` for a few hundred ms.
  That spec's 360px scan waits for a title first (`tech-debt.md` has the entry). (LEGACY-1 C2,
  #828)
- **A redirect chain read from the browser was wrong on two CI runs (td-signed-out-e2e, #791).**
  (1) Concatenating `response.request().redirectedFrom()` hops with `framenavigated` URLs counted each
  hop twice. (2) Reading either one alone still failed: a late navigation from the previous page
  landed in the next page's chain (`[/sign-in, /p, /sign-in]`), and a 307's history was lost
  (`[/sign-in]`). → Follow a redirect chain over HTTP with `request.get(url, { maxRedirects: 0 })`:
  a 3xx `Location`, or, for a redirect thrown under a `loading.tsx`, the streamed
  `<meta id="__next-page-redirect" … content="1;url=…">`. That meta is what the browser follows, so
  the chain is the visitor's, and it is deterministic. Diagnose from the "Received" array: a repeated
  or leading `/sign-in` means the events crossed pages.
- **A page that gets a title makes `page.getByText(<that text>)` match twice (#798).** Next's route
  announcer says the new title in a `#__next-route-announcer__` node, in an OPEN shadow root, and
  Playwright's text and CSS locators read through open shadow roots. So once the day page was
  titled "Today · Fri, Nov 20", every `getByText(/^Today ·/)` hit a strict-mode violation (2
  elements). → Scope the locator to where the text is drawn (`dayLineText(page, re)`, inside the
  day nav), never widen it with `.first()`. ⚠️ **Don't assert that node's text** to prove what a
  navigation announced: Next reads `document.title` when the tree commits, and a streamed title
  that is still late leaves the node holding the page's `<h1>` instead. #798 asserted it, passed
  its own CI and main's, then failed another PR's attempt and retry (run 44908009063).
- **A journey that builds its own athlete and program failed twice before it reached what it tested
  (FAM-1 12c-iii, #761).** (1) Put on timed out finding the new athlete's checkbox: `addAthlete` had
  not landed when the spec read `page.url()` and moved on. (2) Then "no rows to tick": `locator.count()`
  read zero because the day page was still behind its loading skeleton. → `count()` (and `all()`)
  never wait; assert something visible first (`await expect(region).toBeVisible()`, then
  `await expect(rows.first()).toBeVisible()`) before counting. After `addAthlete`, wait for the new
  athlete's `<h1>` before reading the URL, as the Program order journey does. Diagnose from the
  failure screenshot (`test-results/…/test-failed-1.png`): a skeleton there means "too early", not
  "wrong selector".
- **A Server Action form submitted before hydration answered `Invalid Server Actions request.` and
  nothing showed: the cause was our own `Referrer-Policy: no-referrer`.** → Under it every browser
  (Fetch, "append a request `Origin` header") sends a native form POST with `Origin: null`, even
  same-origin, and Next's CSRF check (origin host must equal host) aborts. The server log says so:
  ``… does not match `origin` header with value `null` … Aborting the action.``. A hydrated
  `fetch` is CORS-mode and carries a real Origin, so only early taps fail. → `Referrer-Policy:
same-origin` (`REFERRER_POLICY`); never `serverActions.allowedOrigins: ['null']`. To reproduce,
  abort `**/_next/static/chunks/**` in Playwright: the page stays unhydrated and the harness still
  works, where `javaScriptEnabled: false` blinds Playwright too. ⚠️ Only a form whose `action` IS a
  server reference posts natively; a client closure gets a `javascript:` action and waits for
  hydration. Before hydration, clerk-js is not refreshing the session token, so an expired one
  refuses the POST and lands on sign-in.
- **`toMatchSnapshot` is the wrong tool for a layout baseline, and it fails twice before it tells
  you so.** → UI-5 pinned the pre-shell phone geometry as six JSON snapshots. (1) `pnpm format`
  formats `**/*.json` — Prettier collapsed each baseline's arrays onto one line, and since
  `toMatchSnapshot` compares **bytes**, all six went red with **identical values**, showing a diff
  that reads like real movement until you parse both sides. (2) The deeper one: Playwright suffixes
  a snapshot with the **platform** (`…-chromium-darwin.json`), so the Linux runner saw no baseline
  at all and failed — and the baseline it wanted **could not be produced**, because recording it
  would mean running the pre-shell commit on Linux. → **Write the expected geometry as literal
  values in the spec.** It runs on every platform, no formatter owns it, and the numbers sit in the
  diff where a reviewer reads them. ⚠️ **Never reach for `--update-snapshots` here**: on a guard
  whose premise is "recorded BEFORE the change", that silently re-records the thing it exists to
  catch. (A screenshot comparison is different — there the platform suffix is correct, because the
  pixels really do differ.)

- **The browser cache was there, and the step it protected still reached the network on every
  run.** → `Install Chromium` ran `playwright install --with-deps chromium`. The `--with-deps` half
  shells out to `apt-get`, which is **not** what `~/.cache/ms-playwright` caches — so a cache hit
  saved the CDN download and left the Ubuntu-mirror call in place, on every job. It failed four runs
  in a row on `Temporary failure resolving 'archive.ubuntu.com'` — a class of runner flakiness
  refiled across years (actions/runner-images #675, #7048 and #10785 each closed once the mirror
  recovered; #14823, open, is the slow-mirror variant of the same host), and the fifth failure was
  the post-merge run that left `main` red. → **Drop `--with-deps`:** all 21 of Chromium's shared
  libraries are already present because the image preinstalls Chrome, whose `Depends` covers them;
  `xvfb` and the emoji font are in the image's own package list. What apt adds is CJK, Thai and
  Cyrillic fonts this app never renders, plus two pan-Unicode fallbacks. ⚠️ **Read the WHOLE apt block before claiming a no-op:** a first pass through this
  log was truncated at 25 lines and concluded "installs nothing", which the `9 newly installed`
  line four rows further down contradicts. The general rule: **a cache in front of a step proves nothing about
  the step — read what the cached path actually contains**, and if a step has two halves with
  different failure modes, the uncacheable half is the one that decides your reliability.

- **A strict-mode violation inside a `try { … } catch {}` cleanup is invisible, and `count()` is the
  thing that lures you into one.** → `athletes.spec.ts`'s `afterEach` archived fixtures with
  `if (await control.count()) await control.click()`. Correct until `PROF-1 a-1d` made **two athletes
  under one name** a real fixture: `count()` is then `2` and truthy, `click()` throws Playwright's
  strict-mode violation, and the `catch` swallows it — so the cleanup archived **neither**, on every
  run and every retry, while reporting nothing. **Symptom:** fixtures accumulating in a seeded
  database with a green suite. **Fix:** a cleanup that cannot report its own failure must be correct
  by construction — loop over `.first()`, never assume one match.
- **Re-querying a locator straight after a Server Action click gives you a DETACHING element, and
  `click()` then retries it for the whole action timeout.** → the first fix for the above looped and
  waited on the Undo button, which is _already_ visible from the previous archive, so the wait was
  satisfied instantly and the next pass clicked a row mid-removal. Three passes × a 30s action
  timeout exhausted the hook. **Fix:** wait on the thing that actually changes —
  `await expect(locator).toHaveCount(remaining - 1, { timeout: … })` is both the "the action landed"
  signal and the loop's termination condition. ⚠️ And a hook doing real work needs its own budget:
  `test.setTimeout()` **inside** the hook, or cleanup fails a test that passed.
- **To test an UNHYDRATED page, block the chunks — never `javaScriptEnabled: false`.** → A
  JS-disabled context cannot be driven at all, and it fails by **lying rather than erroring**:
  `page.url()` answered `/p/new` while `locator.count()` returned `0` and `innerText()` a
  32-character body, because both go through Playwright's injected script, which such a context
  cannot execute either. You cannot tell "the page rendered nothing" from "the harness cannot see the
  page", and an assertion written against it reads as a product bug. **Instead:**
  `await page.route('**/_next/static/chunks/**', (r) => r.abort())` — the harness keeps working, the
  page stays SSR-only, and the submit is a native POST. That swap turned a dead end into a
  measurement in one run. ⚠️ **And the measurement was worth having:** `/p/new`'s unhydrated POST
  was refused by Next (`Invalid Server Actions request`), which at the time withdrew the
  justification for a fix that had already shipped in that PR. ✅ **The refusal's cause was ours and
  is fixed** (2026-11-19, `Referrer-Policy`; the entry below), so that render CAN happen now, and the
  narrowed [tech-debt.md](./tech-debt.md) entry owes the fix back. **The general shape: a cheap probe that could falsify your
  own fix is worth running BEFORE you defend the fix in a docblock, not after.**
- **"Playwright hangs on `/p/new` after an archive" was not a property of the app, and the test it
  blocked for ten days passed on its first instrumented run.** → Filed 2026-11-10 (`PROF-1 a-1d`):
  after `archiveAthleteNamed`, `/p/new`'s radios resolved but every call that evaluated page JS hung
  until timeout, so the archived-match → Restore e2e was not shipped. **How it was settled
  (2026-11-20):** the same flow written as a probe, with `pageerror`, `console`, `requestfailed`,
  POST-`response` and `framenavigated` listeners attached before the first `goto` and `--trace on`,
  run as `pnpm --filter web e2e:local e2e/athletes.spec.ts -g "<title>" --project=chromium`. On
  `main` it passed in 5.3s: archive POST 200 at +0.8s, `/p/new` loaded at +1.8s, the radio checked
  50ms later, the duplicate POST and the Restore POST both 200, and the client landed on the athlete
  at +2.1s; no `pageerror`, and the only console line was Chromium's `Permissions-Policy`
  `browsing-topics` warning. **Then at the commit that filed the row** (`c65b9535`, a detached
  throwaway worktree, the run wrapped in `heavy-slot.mjs` because that commit's `e2e:local`
  predates the slot): it passed there too. So nothing between then and now fixed it (not AUTH-1, not
  the `Referrer-Policy` fix, not a Next upgrade), and the cause is **not recoverable**: the attempt
  that hung was never committed. `#361`'s branch history holds the docblock about it but not the
  test. **The rules it leaves:** (1) before writing "X hangs" as a finding, keep the failing attempt
  somewhere a later session can run it again (a commit on the branch, or the test text in the
  tech-debt row), because a symptom without its reproducer cannot be checked by anyone else; (2) a
  "cannot be tested" claim gets re-run at the commit that made it before anyone looks for a fix.
  Running it there is one `git worktree add --detach <sha>` and one `e2e:local` run, and it turns
  "what fixed it?" into "it was never the app" in about two minutes. ⚠️ `next build` at an old
  commit can stop once with `SecurityFatalError` (its Next version has a published advisory); the
  same command run again builds. That is the historical version, not the branch under test.
- **`screenshot:ephemeral` REUSES `.next`, so a capture taken after a UI edit can silently show the
  OLD screen.** → `apps/web/scripts/screenshot-ephemeral.ts:942` only runs `next build` when
  `.next/BUILD_ID` is **absent**; `--build` forces it. The symptom is the worst kind: the script
  succeeds, writes three PNGs, and they are **byte-identical to the previous run** — so the edit looks
  like it did nothing, and the obvious next move is to go and "fix" code that was already correct.
  Deleting `.screenshots/` does not help; it is `.next` that is stale. **Fix:** pass `--build` on any
  capture taken after the first one in a session (`pnpm --filter web screenshot:ephemeral <route>
--build`). Found on a UI change that was later parked (#303): the first capture showed the new
  control, the second — taken after restyling it — showed the UNSTYLED version, which read as "my
  change did not apply" and sent me to re-edit code that was already correct. _(2026-10-22.)_

- **A Playwright `addInitScript` silently does nothing from one line onward, and the symptom is a
  later assertion reading `null` ("the theme never applied at all").** → The script runs at
  **document-start**, where `document.documentElement` can still be null, so
  `new MutationObserver(...).observe(document.documentElement, …)` **throws** — and everything after
  it in the same init script never runs, with no error surfaced to the test. Anything registered
  _before_ the throw (a `document.addEventListener`) keeps working, which makes it look like the
  script ran fine. → **Observe `document` with `{ subtree: true }` and filter on
  `r.target === document.documentElement`**, or wrap each step in its own try/catch. (UI-4)

- **`locator.check()` times out on a radio/checkbox that is plainly on screen.** → The input is
  `sr-only`, so Playwright's actionability check hit-tests its 1px centre point, finds the label text
  over it, and waits forever for the "element intercepts pointer events" condition to clear. → **Click
  the `<label>`** (`page.locator('label').filter({ has: radio }).click()`) — which is what a thumb
  does and what the browser treats as activating the control. Same trap `e2e/a11y.spec.ts` already
  records for the BW/band chips. (UI-4)

- **An "assert zero `securitypolicyviolation` events" test fails on a page with no inline-script
  problem at all: `script-src eval` from `_next/static/chunks/*`.** → **zod v4 probes for JIT support
  with `try { Function(""); return true } catch { return false }`.** Under this app's production CSP
  (no `unsafe-eval`) that raises a violation _report_ on every page load; zod catches the exception
  and falls back to its non-JIT parsers, so nothing is broken. → Assert on the violations that mean
  something — a missing nonce reports **`blockedURI: 'inline'`** — and print the full list in the
  failure message. `zod.config({ jitless: true })` would silence the report, if the noise ever
  matters. (UI-4)

- **`screenshot:ephemeral` reuses `.next`, so you can screenshot your UI change and get a picture of
  `main`.** → The script only builds when `.next/BUILD_ID` is absent (or `--build` is passed), so with a
  warm build the capture silently shows the PREVIOUS UI. Nothing errors — the shot just looks subtly
  wrong, and the failure mode is attaching it to a PR as evidence for a change it does not contain. The
  tell: the new control you added isn't in the image. → **Always pass `--build` when capturing a change
  you just made**; the reuse is only safe for re-shooting an unchanged screen. (GAP-1 P1-1c)

- **`getByLabel('Movement')` is a strict-mode violation waiting to happen — it is substring +
  case-insensitive.** → A bare `'Movement'` also matched `aria-label="Select movement 1 for a superset"`
  and `"Movement 1 set 1 reps"`. Same root cause as the `getByLabel`/`getByText` entry under Vitest/RTL
  below, but it bites in Playwright too, including in **screenshot interaction hooks**, where the failure
  surfaces as a capture that never happens rather than a red test. → `{ exact: true }`, or scope to the
  region. (GAP-1 P1-1c)

- **An assertion on a form's own label is a FALSE POSITIVE — it goes green while nothing was
  written.** → `getByText('Rice bucket', { exact: true })` matched the check-in `<label>` inside the
  form, not only the logged-entry list. The write assertion "passed", the run then failed one line
  later on a different string, and the diagnosis went to the wrong place entirely. → **Scope
  post-write assertions to the entries region** (`getByRole('region', { name: 'Logged entries' })`),
  never the whole page, whenever the form and the list share vocabulary. (V1-5)
- **A post-submit `toBeVisible()` raced an in-flight Server Action** — the failure snapshot showed
  `button "Logging…" [disabled]` with the entries list not yet revalidated. → **Synchronize on the
  submit button returning from its pending label** (`await expect(submit).toBeEnabled({ timeout:
15_000 })`) before asserting on the list. Note this is a real **sync point**, not padding a timeout
  to hide a race — the V0-11 lesson below still stands. The cold path is already warmed in
  `global.setup`; this action is genuinely heavier (several catalog reads + a multi-row insert + a
  full RSC revalidation) than the single-row bodyweight write the default 5s was tuned for. (V1-5)
- **Read `error-context.md` in the Playwright artifact FIRST** (`gh run download <run-id>`) — the
  page snapshot names the true state in one look (a disabled "Logging…" button, which element was
  `readonly`), instead of inferring it from the assertion text. (V1-5)
- **A layout proof on a page that lists shared rows goes red when OTHER specs add rows, on both
  attempts, then passes on the next run.** → `ui5-geometry.spec.ts` "household settings fills the
  viewport" (#652, run 44502104829: footer bottom 2568 against a 2400px viewport). The settings page
  lists every athlete in the household the whole suite shares; that run it held 4 live and 10
  archived, added by other specs before this one ran (`fullyParallel`, so the count depends on
  order). Its precondition compared `<main>`'s first child with the viewport, leaving out the header,
  `<main>`'s padding and the footer, so it passed while the page overflowed, and the footer assertion
  blamed `flex-1`. → Size the fixture-independent part from the page: measure what you need first
  (here the footer's position with `<main>`'s growth switched off) and set the viewport from it. A
  precondition, when you keep one, measures the same box the assertion does.
- **A "this did not move" check fails by a round number on both attempts, on a PR that changed
  nothing near it** (`prev's y, today against yesterday`, expected ≤ 1, received 104; #900, run
  47264470167). → It compared viewport positions across two page loads, below `lg`, where the
  athlete switcher sits above the day nav and lists the household every spec shares. Another worker
  archived an athlete between the two loads; at 320px and 200% text one link fewer is one row fewer,
  and everything under it moved. The retry's trace showed it: five athletes on the first load, four
  on the second. → Measure a "never moves" promise inside the box that makes it (the arrows from the
  nav's own top, `fromNavTop` in `e2e/day-navigation.spec.ts`), never from the viewport, unless
  nothing above it reads shared rows. To spot it: count the switcher's links in each load's
  snapshot. (#906's spec, fixed in #907)
- **A Playwright RETRY reuses the same ephemeral DB, so "already logged" UI breaks the rerun.** →
  Attempt 1 logged the row; the retry found the control `readonly`/`aria-disabled` **by design** and
  timed out in `fill()`, looking like a fresh bug rather than leftover state. → Make writing steps
  **retry-safe**: check `isEditable()` and, when the state is already there, skip the write and
  assert the end state. (V1-5)
- **Today's render is now WEEKDAY-DEPENDENT, so CI sees a different page on a Monday than on a
  Thursday.** → V1-10 slice 2 renders the "Today's program" card only when the local weekday maps to a
  `day_role` (Mon/Wed/Fri). Nothing in the current suite collides with it — every step locates by
  ROLE + ACCESSIBLE NAME (`getByRole('region', { name: 'Check-ins' })`), which is immune to a new
  sibling section appearing above the strength form. → Keep it that way: **never locate an e2e element
  by position, nth-match, or section ORDER on Today**, or the suite will pass Tue/Thu and fail Mon/Wed/Fri
  — a failure that reproduces only two days in three and looks like flake. If a test ever needs the card
  present or absent deterministically, pin the browser zone (`timezoneId`) so the local weekday is
  chosen, the same lever `screenshot --tz` uses. (V1-10)

- **A role locator anchored on `"<name>,"` finds nothing: Chrome spaces out a row's stacked parts.**
  → The picker row's accessible name joins its spans with an `sr-only` `", "`
  (`movement-picker.tsx`), so jsdom and a read of the markup both give `"Box Jump, Reps"`. Chrome
  builds the name with a space between flex children: `"Box Jump , Reps"`. `name: /^Box Jump,/`
  passed review and timed out in CI (#652). → Anchor with `\s*` (`/^Box Jump\s*,/`), or locate by a
  name that ends at a word boundary. Never trust a name derived from the markup for punctuation that
  sits between block or flex children; check it in a browser. (FAM-1 7b-ii)

- **`notFound()` route returns HTTP 200, not 404, so `expect(res.status()).toBe(404)` fails.** → The
  app is `force-dynamic` (nonce CSP), so Next **streams the 200 header before the RSC throws
  `notFound()`** — the not-found UI renders but the status is already 200. → Assert the rendered
  not-found **content** (`getByText(/this page could not be found/i)`), not the HTTP status. (V1-3)

- **UNRESOLVED: a form submit is silently lost (the "check-ins flake").** Full dossier —
  timeline, evidence, killed hypotheses, and the next experiment — in
  **[docs/bugs/e2e-lost-form-submit.md](./bugs/e2e-lost-form-submit.md)**. Short version: the click
  produces **no server request, no row, no error**; server timings are 1–26ms, so it is NOT a
  performance problem. Killed: the Sentry wrapper, per-action cold start, worker contention, the setup
  timeout, and click-before-hydration. **Do not pad timeouts or add warm-ups** — both were tried and one
  made it worse. First seen 2026-07-24; 12+ CI occurrences. (V1-14a → ongoing)

- **Playwright's default TEST timeout (30s) applies to `global.setup` too — and a warm-up step can blow
  it.** → `global.setup` did gate login + a cold bodyweight write with a 30s _assertion_ timeout inside
  a 30s _test_ timeout. Zero headroom: on a slow runner the setup itself times out, the warming silently
  never happens, and the cold cost lands in the coverage test — the exact thing the setup exists to
  prevent. Adding a second warm-up made it fail outright. → **`setup.setTimeout()` explicitly whenever
  the setup does real work**, well above the sum of its own assertion timeouts. (V1-14a)

- **Attribute a flake before "fixing" it — stash your branch and re-run without your changes.** → This
  surfaced during V1-14a (which wraps every action in Sentry), so the wrapper was the obvious suspect.
  Running the same spec with and without the branch's changes, 3 runs each, gave identical results and
  killed that theory in minutes. Also: read the numbers carefully — "1 failed, 4 passed" is one TEST of
  five, not one RUN in five. Misreading that turned into an overstated claim in a PR description. (V1-14a)

- **Test "flaky" (fails attempt 1, passes on retry) after a form submit.** → The _first_ Server Action
  after a cold `next start` pays JIT + first-DB-connection cost, exceeding the assertion timeout; the
  warm retry passes, masking the race. → **Warm the cold path once in `global.setup`** (submit one
  throwaway record) so the coverage test runs warm under the **default** timeout. Do NOT pad the
  timeout or lean on `retries` to hide it — a `flaky` annotation is a bug. (V0-11)
- **`strict mode violation: getByLabel(...) resolved to N elements`.** → `getByLabel`/`getByText` are
  **substring + case-insensitive** by default; "Weight" also matches "Log bodyweight" and "Set 1
  weight". → Add `{ exact: true }`, or scope by section: `getByRole('region', { name }).getBy…`. (V0-11)
- **`webServer` never starts: "Invalid project directory … /apps/web/-p".** → `pnpm --filter web start
-- -p 3100` forwards `-- -p 3100` literally to `next start`, which reads `-p` as a directory. → Use
  `pnpm --filter web exec next start -p <port>` (or the `PORT` env). (V0-11)
- **Can't run the e2e locally at all.** → No Docker on the dev machine; the app needs a **TCP**
  Postgres (PGlite is in-process only, used just for `db:verify`). → CI is the first real e2e run;
  front-load robustness. **Fix realized for the screenshot flow (`chore/screenshot-ephemeral-db`):**
  `pnpm --filter web screenshot:ephemeral` boots a throwaway **`embedded-postgres`** (real Postgres
  binary on an ephemeral TCP port, no Docker/creds), migrates+seeds it via the `packages/db` scripts,
  and runs `next start` against it — so a data-dependent capture never touches live Neon. The same
  approach is the future path for local e2e. See [docs/plans/v0-11-ci-postgres-playwright.md] and the
  `no-docker-local-e2e` memory. **RESOLVED — `pnpm e2e:local`** (`apps/web/scripts/e2e-local.ts`)
  applies exactly that approach to the smoke: ephemeral `embedded-postgres` → migrate + seed via the
  `packages/db` scripts → `playwright test` with `DATABASE_URL`/`ACCESS_GATE_PASSWORD`/`E2E_PORT`
  injected → cluster deleted on exit. ~35s cold on this machine. Plain `pnpm --filter web e2e`
  provisions no DB and still inherits `.env.local`, so it is the CI-only form.
- **Screenshot capture wrote real rows into the live kids' log.** → The old `screenshot` script boots
  a prod server that reads `apps/web/.env.local` → live Neon, so capturing an "already-logged"
  check-in **mutated prod**. → Default the flow to a throwaway embedded Postgres
  (`screenshot:ephemeral`); targeting a non-local DB now requires an explicit `--use-live-db` /
  `SCREENSHOT_ALLOW_LIVE_DB=1` opt-in, so "point at prod" is a deliberate exception, not the default.
  (chore/screenshot-ephemeral-db)
- **Next 16 env precedence — does `.env.local` override an injected `process.env`?** → NO. `@next/env`
  `processEnv` only applies a parsed `.env*` key when it is **undefined in the initial `process.env`
  snapshot** (`typeof l[t]==="undefined"`), so a value **already in `process.env` WINS**. → To point a
  `next start` at a different DB, inject `DATABASE_URL` into the server's environment — no
  `.env.screenshot`/temp-cwd trick needed. (chore/screenshot-ephemeral-db)

## embedded-postgres

- **A PERSISTENT `embedded-postgres` re-run fails if you re-`initialise()` / re-`createDatabase()`.**
  → For a throwaway DB the dir is always empty so both calls are fine; for a persistent dir (the
  `pnpm dev` local sandbox) the cluster already exists — `initialise()` repopulates and
  `createDatabase()` errors "already exists". → Detect a live cluster by the **`PG_VERSION` marker** in
  the data dir and, when present, skip both — just `start()`. Also: the superuser **password is baked
  into the cluster at initdb time**, so it MUST stay constant across runs (a changed password can't
  reconnect to an existing `.local-db` — `pnpm db:local:reset` to start over). Shared
  `startEmbeddedPostgres` helper (`apps/web/scripts/embedded-pg.ts`) does the detection for both the
  screenshot and dev flows. (chore/local-dev-db)
- **The Next env-precedence trick works for `next dev`, not just `next start`.** → Same `@next/env`
  `processEnv` path (a value already in `process.env` WINS over `.env.local`), so injecting
  `DATABASE_URL` into the `next dev` child env overrides `.env.local` — the basis for `pnpm dev`
  pointing the dev server at the local embedded DB while leaving `.env.local` (and its
  `ACCESS_GATE_PASSWORD`) otherwise intact. (chore/local-dev-db)

## React / forms

- **A controlled radio is still wiped by React 19's form reset, and "make it controlled" is the
  WRONG fix — `defaultChecked` is the right one.** → `PROF-1 a-1u`'s add form has a `kind` radio group
  and a name field. A name-only refusal cleared the radio, so a parent who chose "Adult" and left the
  name blank lost the choice they had just made — then earned a second refusal about the kind if they
  did not notice. The repo already knew the family (`write-path.md` → Traps records that controlling a
  `<select>` is not enough), but the obvious generalisation is wrong in a specific way: React keeps a
  controlled **text** input's `value` attribute in sync, so a text field survives, and it freezes a
  controlled **radio**'s `defaultChecked` at mount, so `form.reset()` returns it to unchecked whatever
  `checked` renders. → **Hold the value in state and render it as `defaultChecked`, keeping
  `onChange`.** Probed three ways: `checked` → wiped; `defaultChecked` → survives; `checked` plus a
  `useEffect` re-assert → survives but pokes the DOM after commit and paints a frame of unchecked
  radios. ⚠️ **The first fix shipped was the effect, and the e2e test stayed red through the
  intermediate `checked`-only attempt** — which is what found the bug at all; a unit test asserting
  `toHaveProperty('onchange')` had passed, because that property exists on every DOM input. If a test
  for "this field survives a refusal" cannot be made to fail by deleting the fix, it is not testing
  the fix. (`PROF-1 a-1u`)

- **`aria-disabled` and `readOnly` do NOT stop a control from being submitted** — only real
  `disabled` (or omitting the `name`) does. A V1-5 check-in field rendered "already logged" as a
  still-`checked` checkbox with `aria-disabled` (chosen for keyboard/SR reachability); it kept
  submitting `"1"` on every later form submit, inserting a **duplicate row each time** (surfaced once
  V1-6a's accumulate flow made repeated submits normal). → For a display-only "already done" field,
  **drop its `name`** (`name={isLogged ? undefined : …}`) so it renders but doesn't submit — keeps it
  focusable + announced, unlike real `disabled`. A one-submit e2e won't catch this; test a **re-submit**. (V1-6a)

- **A rotated idempotency key on a form that stays on screen makes a second submit a second ROW.**
  The bodyweight form rotated its `clientId` after every ok result (the `add-server-action` skill said
  to), and `logBodyweight` dedupes only on `client_id` — so "did I already weigh in?" → tap again →
  a duplicate. → Keep the key stable for as long as the form can resubmit the same record (a resubmit is
  then an `ON CONFLICT DO NOTHING` no-op), and stop rendering a create form over an existing record.
  Rotate only on append-style forms that genuinely create a new row each time (`checkin-form.tsx`).
  (V1-24 PR 1a)

- **A value→value change in server props is not evidence that THIS user saved.** The bodyweight
  announcer fired on any change of the saved value, so a refused amend that revalidated in another
  device's value was announced as "saved" and pulled focus out of the still-open editor. → Announce
  and move focus from the action's own `ok` result (`useOnActionSuccess`), not from a diff of props.
  (V1-24 PR 1b)

- **An unkeyed client island survives a `?d=` day change.** Same-route searchParam navigation keeps
  client state, so the amend editor kept day A's typed value while its hidden `entryId`/`seenValue`
  re-rendered to day B's row, and Save amended B. → Key every stateful island on what it edits
  (`key={`amend-${entryId}`}`), as the create form is keyed on the day. (V1-24 PR 1b)

- **Focusing in `requestAnimationFrame` after an `await` can run before React renders the element.**
  The setup screen called `setFailed(true)` then `requestAnimationFrame(() => ref.current?.focus())`.
  An update after an `await` is not a discrete event, so React commits it on its own schedule, and
  under CI load the frame came first: the ref was `null`, focus went nowhere, and the retry test
  failed in CI three times while passing locally. Waiting longer in the test cannot help. → Focus a node
  that the same update mounts **from an effect** keyed on that update (a counter if it can repeat),
  and prove it with a test that stubs `requestAnimationFrame` to call back at once, which fails on the
  frame version. A target that is already on screen is not at risk. (#989)

## Vitest / RTL (component tests)

- **A source-scan test near 5 s under coverage while the tests beside it, reading the same files,
  take milliseconds.** → `stripComments` memoizes by file name and text. One guard in
  `packages/db/src/scope.test.ts` passed the repo-relative name and the rest the absolute one, so
  it parsed every swept file outside `lib/dal` a second time, 544 of them (2.6 s under coverage,
  run alone). Its neighbours only looked fast because a `describe` body had already parsed every
  file while the file was collected, which no test's time includes. → Strip under the name `code()` uses. **Spot it:** count the
  stripper's parses per test (a temporary counter read in `afterEach`); per-test times hide
  collection-time work.
- **A `fetch` stub installed after importing Clerk's backend SDK is never called, and the request
  goes out.** → The A3 probe for `BETA1-G1` chunk 5a (2026-12-01) stubbed `globalThis.fetch` and
  then called `createClerkClient(...).users.getUser(...)`. The import had run first, so the call
  reached `api.clerk.com` with a made-up key and came back 401. No real key or user data was sent.
  `@clerk/backend` (3.31.1, under `@clerk/nextjs` 7.10.4) captures `fetch` when its module is
  evaluated, not when it is called. → **Install the stub before the SDK is imported** (a dynamic
  `import()` after the stub, or the stub inside `vi.hoisted`), or mock the SDK module itself with
  `vi.mock`, so no `fetch` is involved at all. **Make the stub
  throw on any host it does not expect**, so a stub that is bypassed fails loudly instead of quietly
  calling a real service.

- **One file times out at 5s under load, a different test each run, and passes alone.** →
  `item-picker.test.tsx` (2026-12-01, load 60–112) blocked three pushes. Its cost was per test:
  every test rendered the preview's whole option list, opened the folded browse groups one click
  (one re-render) at a time, and found rows with `getByRole('checkbox', { name })`, which makes
  jsdom compute the accessible name of EVERY checkbox before filtering; the cap tests drew 500
  rows. Run alone at a load of 23–53: 11–26s for 61 tests, the worst test 1–3s. → Give a test only
  the rows its subject needs (a short list of real rows, under the open-by-default thresholds, so
  no group needs a click), keep the whole list for tests about the list itself, open no group a
  test does not use, and narrow a by-name role query to the candidates whose text holds the name
  before naming them. Never pad the timeout. **Spot it:** time the file alone with
  `vitest run <file> --reporter=json --outputFile=<out>.json` and sort `assertionResults` by
  `duration`; tests at 1–2s alone are the ones load pushes past 5s.

- **A sheet test that waits for the re-read, then asserts what `onReturned` does, fails under
  load.** → `extras.test.tsx`'s "Undo lasts…" (2026-12-12, red on a PR's `quality`) waited for an
  Add's new extra to be listed, then expected Undo gone. The write re-reads in its own answer, so
  the list changes at once. Undo is withdrawn from the sheet's `onReturned`, and Radix's focus scope
  runs that in a `setTimeout(0)` after the close (`@radix-ui/react-focus-scope` 1.3.4,
  `dist/index.mjs:135`), so a loaded runner can poll between the two. → **Wait for something set
  in the same callback as the assertion's subject** (focus on the new card, the announcement), never
  for the read. **Reproduce it:** in the one test, `vi.spyOn(globalThis, 'setTimeout')` and pass a
  0 ms timer on to the real one as 120 ms only when `new Error().stack` names `react-focus-scope`.
  The racy version then fails every time. Delaying every 0 ms timer hides the race, because
  Testing Library's `act` flush waits on one too.

- **Load timeouts that look like failures.** → Several lanes ran `pnpm verify`, `pnpm e2e:local`,
  `db:mutations` and the pre-push suite on one machine at once (2026-11-17, a load average around
  200). Tests failed at vitest's 5s default and Playwright waits expired, across unrelated files,
  and read as defects in whichever PR was being checked. → **Re-run the one test alone**
  (`pnpm --filter web exec vitest run <path> -t "<name>"`, or `pnpm e2e:local e2e/<spec>.ts -g
"<name>"`). If it passes alone, it was load; say so, and never pad its timeout. **Attribute it
  before calling it a defect**: a real bug fails alone too. The prevention is to stop running heavy
  gates locally at all ([AGENTS.md](../AGENTS.md) → "Local hooks vs CI merge-gates"; DX-18).

- **vitest's `--changed <ref>` also tests the working tree.** → A db-and-docs push ran the editor
  and sheet suites for about 22 minutes (2026-11-17), though no file in the push reached them.
  `vitest --changed` adds staged, unstaged and untracked files to the `ref...HEAD` diff, so a mutation
  patch left applied, or any local edit, widened what the hook ran. → The pre-push
  (`test-changed.mjs`) now traces the **committed** diff only, with `vitest related` on absolute
  paths, and reports local changes as untested. A push sends commits, so the hook tests commits. Outside CI a due full run
  (a trigger file changed) is left to CI: "full suite due: CI runs it".

- **A test that taps twice "straight after" in real time fails on a busy machine.** → A double-tap
  guard compares the taps' `event.timeStamp`s, so "within 500ms" in a test depends on how loaded the
  machine is: with three suites at once, two consecutive `fireEvent.click`s were more than 500ms apart.
  → Tap at stated times (`components/program-builder/test-taps.ts`, `tapAt` / `tapClock`), never sleep
  to get past a window. Diagnosis: run two or three full `vitest run`s at once; a contention failure
  shows across many files at once (tests at 5–8s), a timing bug in one test fails fast.
  ⚠️ Plain contention (a render chain slower than `waitFor`'s 1s) is not fixed per test by padding a
  timeout; take it to the suite's configuration.

- **A whole feature shipped INERT with every gate green — an action parsed a field and then forgot to
  forward it.** → GAP-1 P0-1 validated `dayRole` and omitted it from the `logStrengthSession({…})`
  call, so `sessions.day_role` was never written from the app. Three gates missed it independently:
  the DAL arg is **optional** (`dayRole?: string`) so `tsc` was clean; `db:verify` drives the WRITER
  directly, bypassing the action; and the happy-path assertion used **`expect.objectContaining`,
  which is blind to a key that is simply ABSENT** (it only checks the keys you list). → For any
  field threaded action → DAL, assert the **value** — `expect(vi.mocked(dep).mock.calls[0][0])
.toMatchObject({ field: 'x' })` — and prove the test fails with the line removed. **An optional
  parameter is a silent-drop hazard**: prefer asserting each threaded field explicitly over trusting
  a spread. (GAP-1 P0-1 → fix/gap1-p01-forward-day-role)

- **Test "passes" but the run exits non-zero: `ReferenceError: window is not defined` (unhandled,
  after the tests).** → An RTL component test didn't **unmount** — clearing `document.body.innerHTML`
  isn't enough; React/`next/link` scheduler work stays pending and flushes _after_ jsdom is torn down.
  → `import { cleanup } from '@testing-library/react'; afterEach(cleanup)`. RTL's auto-cleanup only
  registers when vitest `globals` is on (ours is off — we import test APIs), so wire it explicitly.
  Also declare the DOM per-file: `// @vitest-environment jsdom` (the suite default is `node`). (V1-3)

## CI / secrets

- **A workflow on `pull_request_target` never runs, and nothing on the PR says so: its run ends in
  `startup_failure` with no jobs, so `gh pr checks` does not list it.** → GitHub blocks
  that event on public repositories by default since 2026-12-02; an Actions policy (Settings →
  Actions → Policies) must allow it. `verifiers.yml` merged with a full self-test and failed all 34 of
  its runs: the self-test ran the scripts and linted the YAML, and neither asks GitHub. → **Probe a new
  event trigger on GitHub before its PR merges**: a do-nothing workflow on that event, in a throwaway
  public repository when it only runs from the default branch. After the merge, read
  `gh run list --workflow <file>`, not the PR's checks. (#1119; 2026-12-18.)

- **`quality` turns red on its next run, on `main` and on any open PR, on a change that touched no
  dependency, with `check-audit: 1 high/critical production advisory(ies): <package> (GHSA-…)`.**
  → An advisory was newly published against a package already in the production tree. `audit:check`
  reads the live advisory database when it runs, so a tree that passed yesterday fails today with
  no diff. Re-running does not help. → **Fix it first, in its own `fix(deps)` PR**: a patched
  version, or a pnpm override as #898 did for `ws`. Then merge `main` into the open PRs. The
  expiring exception is only for a `high` with no published fix; a `critical`, like cross-spawn's,
  never qualifies ([SECURITY.md](../.github/SECURITY.md) → Supply chain). ⚠️ The fix commit's own
  CI on `main` often shows `cancelled`, because a newer push superseded it, so read the next
  completed run, not that one. (cross-spawn: #868 and #862 red, #871 fixed; ws: #885 and #879 red,
  #898 fixed; 2026-12-01 and 2026-12-03.)

- **`pnpm verify` is green, `guides:check` is green, and CI's `quality` still fails — because
  `status:check` is NOT in `verify`.** → `package.json:27` lists eleven commands and `status:check`
  is not one of them (`:30` defines it separately). It runs **locally only if you type it** and on
  every PR. So the first time a branch exercises it can be in CI. **And its rule is not the obvious
  one:** the changelog fragment's FILENAME must match the **branch slug**, not the change. On
  `feat/auth-logout-button` a fragment named `2026-10-22-feat-picker-lock-this-device.md` fails with
  _"Found, but not a valid entry for this branch"_ — a fragment existed, it was just named after what
  shipped instead of after the branch. Easy to hit when a panel changes the design mid-branch and the
  commit stops matching the branch name. **Fix:** run `pnpm status:check "$(git merge-base origin/main
HEAD)"` before opening a PR — the bare form takes a different path and may pass where CI will not,
  because CI passes an explicit base (since 2026-11-14, the merge ref's first parent; entry below).
  _(2026-10-22.)_

- **A docs PR fails the status guard as "a feat branch", and the feat commit isn't on the branch.**
  → CI checks out the merge ref (`refs/pull/<n>/merge`), built from `main` as it is now, but the
  event's `pull_request.base.sha` is `main` when the event was created. A `feat` that merged in
  between sat inside `base.sha..HEAD`, so its subject was read as the branch's (#388 on #387, run
  43662580861). Every PR guard with a base read the same stale value. **Diagnose:** the run's
  checkout log prints `Merge <head> into <base>`; if that `<base>` differs from the step's
  `BASE_SHA`, this is it. **Fixed:** `ci.yml`'s "Resolve PR base" step hands every guard the merge
  ref's first parent ([plan](./plans/ci-pr-base-merge-ref.md)); a push to the branch was the old
  workaround. _(2026-11-14.)_

- **A control the code wires can still be OFF in production, and the docs will not notice.** →
  `lib/rate-limit.ts` fails **open** when `UPSTASH_REDIS_REST_URL`/`_TOKEN` are unset (correct for
  local dev and CI). Production had **no Upstash database at all** until OPS-1's runbook (2026-10-09),
  while `service-setup.md` called Upstash optional and `tech-debt.md` said "the gate IS now rate
  limited". The same no-op that keeps CI green hid it. → For any fail-open control, check the
  **deployed scope**, not the code: Vercel → Environment Variables, filtered by Production.
  `service-setup.md` now marks Upstash required in every deployed scope.

- **Deleting Vercel deployments in bulk: there is no bulk delete in the dashboard, and the API
  rate-limits deletes** (about 200, then `429 rate_limited "now-rm" … try again in 10 m`). → Use
  `pnpm preview:purge`, which waits out the 429 and resumes. **Prove a purge by URL, not by count:**
  GitHub keeps its own deployment records, so `deployments?environment=Preview` never drops. A
  recorded `environment_url` must answer **404**; behind Vercel Authentication a live deployment
  answers **302**, which looks like "protected" and is not "deleted". (OPS-1, 2026-10-09)

- **A runbook block pasted into zsh fails in two silent-looking ways.** → `read -s VAR` pasted together
  with the lines after it reads **nothing**, so `VAR` is empty and a later script fails with "Set
  DATABASE_URL_UNPOOLED". And without `setopt interactive_comments`, zsh passes a trailing
  `# comment` to the command as **arguments** (`sed: #: No such file or directory`, `tsx script.ts '#'
'→'`). → Runbook blocks carry no trailing comments and say "one line at a time". (OPS-1, 2026-10-09)

- **Before closing OR fixing a red dependency major, check the ecosystem's peer ranges — it takes one
  command and it settles the question.** → `npm view eslint-plugin-react peerDependencies` showed
  `eslint: "... || ^9.7"` on its LATEST version, proving ESLint 10 was unfixable on our side rather than
  a config problem worth debugging. The same check on `eslint-config-next` showed the plugin arrives
  transitively, so it couldn't be swapped independently either. Two commands turned "this CI failure
  needs investigation" into "no version combination passes today; close it." (V1-14a follow-up)

- **A Dependabot MAJOR can be an ecosystem-readiness problem, not a code problem — pin the toolchain,
  don't chase npm.** → Dependabot proposed `typescript` 5.9 → **7.0** (the Go rewrite) two days after
  publication. `@typescript-eslint/typescript-estree@8` cannot parse it —
  `TypeError: Cannot read properties of undefined (reading 'Cjs')` — so `quality`, `e2e` **and** the
  Vercel build all failed with nothing fixable on our side, and Dependabot would have re-proposed it
  weekly, burning a full CI run each time for a guaranteed red. → **`ignore` semver-major for
  compiler/parser-coupled deps** (`typescript`) until the tooling that parses them catches up, with a
  comment naming the condition to remove it. Conversely, **GitHub Action majors are safe to group** —
  they're almost always runner-image/Node bumps, not semantics. (V1-14a follow-up)

- **A known-flaky e2e makes routine dependency bumps look broken.** → Three green Dependabot PRs
  (`checkout`, `cache`, `commitlint`) showed red purely from the check-ins flake. That is the failure
  mode that trains a reviewer to ignore red checks — the cost of an unfixed flake is not the flake, it
  is the signal it destroys elsewhere. → When triaging a red bump, check WHICH job failed before
  assuming the bump caused it. (V1-14a follow-up)

- **gitleaks red on a CI placeholder** (e.g. `ci-e2e-placeholder-1234`). → A high-entropy dummy value
  trips the generic-api-key rule. → Allowlist the **specific** string in `.gitleaks.toml` (tight regex,
  not a path exclusion, so real secrets in those files are still caught). Low-entropy placeholders
  (`ci-build-placeholder`) slip through by luck — don't rely on that. (V0-11)

- **gitleaks red on `approved.json`, rule `sumologic-access-token`.** → The default rule's keyword is
  `sumo`, so a catalog slug containing it (`sumo_deadlift`) followed by its 64-hex `entryHash` reads
  as a token. → `.gitleaks.toml` extends THAT rule with `[[rules.allowlists]]`, `condition = "AND"`,
  the file's path plus a tight line regex: never a bare path exclusion and never the global
  allowlist, which would hide the line from every rule. Another rule keyword in a future slug fails
  the same way: read the job log's `RuleID` and copy that block. ⚠️ CI runs gitleaks **8.24.3** (the
  action's default) while a local install is newer, so a local green does not prove a config feature
  exists in CI; the push's gitleaks job does. (CAT-3 batch 7)

- **`heavy-slot.test.sh` fails `quality` with "trial N: 2 holders" on "three takers racing", and
  passes on a rerun.** → Most likely not a double hold. The test's winner held the lock for a fixed
  1 s and then exited, so a taker whose `node` boot ran more than about 1.3 s late on a loaded runner
  found the winner gone, took the lock it left (correctly: its holder was dead) and was counted as a
  second holder. A 1.4 s delay on one taker reproduces it every time on the old test. In run
  47174866919 the first eight trials averaged about 2.2 s against 1.36 s for the rest, so the runner
  was slow at the time. The log cannot show whether the two holds overlapped. What clears
  `pid-lock.mjs` is reading it: with every taker alive, only the steal guard's holder removes a lock,
  after re-reading it as dead under the guard. **Fixed:** the winner holds until every taker has
  answered, and each must answer exactly `HELD` or `BUSY`, so two `HELD` lines can only mean two
  holds at once (#910). **Generally:** a test that asserts "only one at a time" must hold the one
  until the others have tried. A fixed hold time turns load into a false failure. ⚠️ The case is a
  probabilistic detector: with the steal guard removed it failed 4 of 10 stale-lock trials in one
  run and 1 of 50 across five others, four of them green, so one green run proves little. **Before calling it a lock bug,**
  check that the race case is the step that failed: the first count, "8 failures", included seven
  runs that had failed on other steps, the audit in four of them. _(2026-12-04.)_

- **A job re-run reads an artifact an EARLIER attempt uploaded, so a report a failed step never wrote
  can still read as passed.** → Artifacts belong to the run, not the attempt: on "Re-run failed
  jobs", an upload with no files creates nothing and the previous attempt's artifact of the same
  name survives, and `download-artifact` (by name or by pattern) hands it to the downstream job.
  `overwrite: true` does not help, since nothing is uploaded to overwrite with. And
  `download-artifact` with an EMPTY `name` downloads every artifact of the run. → **Fix:** name the
  artifact for the attempt (`…-attempt-${{ github.run_attempt }}`), publish that name as a job-level
  output of the producing job (`needs.<job>.outputs` is always its latest attempt, even when it was
  not re-run), fail when the output is empty, and download by that exact name, so a missing report
  fails the download. Keep it outside any `pattern:` the other reports use. (The e2e job's race
  mutations, `ci.yml`; 2w1, 2026-12-16.)

## Next.js 16

- **A server component that imports a non-component value from a `'use client'` module gets a
  client reference, not the value, and nothing complains.** `day-nav.tsx` (server) spread
  `{ [DAY_ARROW_ATTR]: direction }` with `DAY_ARROW_ATTR` imported from the `'use client'`
  `day-nav-live.tsx`. The arrows rendered with no `data-day-arrow` at all, so the bound-focus fix
  found nothing and focus stayed on `<body>`. Typecheck, lint and 28 jsdom tests were green, because
  jsdom renders both modules as plain client code and never crosses the RSC boundary; only
  `e2e:local` caught it (2026-11-30, the route-announcer fix). **Fix:** a constant or type that a
  server component and a client island share lives in a plain module beside them
  (`app/p/[profileId]/day-arrow.ts`), never in the island. **Diagnose:** in the real build, read the
  rendered attribute (`document.querySelector(...).getAttribute(...)`) rather than trusting a jsdom
  render of the same tree.

- **React's `cache()` does not share inside a Server Action, though four DAL docblocks (`session.ts`,
  `household.ts`, `profiles.ts`, `catalog.ts`) and a comment in `profile-actions.ts` said it did.** → `cache()` keeps its entries on the render that is running. Outside one, React calls the
  function straight through: `getCacheForType` finds no request and returns a new `Map` each call
  (next@16.4.6, `compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.production.js:727`,
  `resolveRequest()`). An action's body runs before any render, so every `cache()`d DAL read it
  makes is a fresh query: a ✓ that called `getProfileByPublicId` and then a DAL write paid for
  Clerk's `auth()` three times and the membership lookup twice (PERF-3 2a,
  `row-actions.statements.test.ts`). The same holds in a Route Handler. Found 2026-11-29 by the
  PERF-3 panel. **Fix:** resolve the scope once per action, in the one DAL call it makes (the row
  writes' `lib/dal/day/row-scope.ts`); the actions that still resolve twice are a `tech-debt.md`
  row. **Diagnose:** count the calls, not the docblock: run the action over
  `lib/dal/recording-db.ts` with `auth` from `@clerk/nextjs/server` mocked as a counter. Vitest's
  `cache()` is the client build's pass-through, which behaves as an action does.

- **One Back press does nothing after a sheet closes, but only when a Server Action ran while it was
  open.** → Next's router rewrites the current history entry after the action's revalidation with
  `preserveCustomHistoryState: false` (next@16.4.5 `app-router-state.js:438`, `app-router.js:96`), so
  any custom `history.state` key (the Sheet's `sheet`/`doc`) is dropped at the same URL. Code that
  pops "its" entry by key then skips the pop. Found 2026-11-19 (the item picker's "+ New item", then
  Close); Put on was not observed failing. **Fix:** remember the URL the
  entry was pushed at and pop when the entry is ours by key OR still at that URL
  (`components/ui/sheet.tsx`). **Diagnose:** log `history.state` before and after the action in a
  browser; jsdom has no router, so only an e2e step shows it.

- **A CSP "Applying inline style violates … style-src" on a page that looks fine, intermittent, and
  matching nothing in our bundle, is Next's built-in 404 fallback.** → Its `HTTPAccessErrorFallback`
  styles itself with an un-nonced `<style>` (hash **`sha256-Z5XTK23DFuEMs0PwnyZDO9SWxemQ5HxcpVaBNuUJyWY=`**)
  and inline `style` attributes, which `style-src 'self' 'nonce-…'` refuses. It can surface on a
  page that never 404s, by way of a client-side fetch of a route that does. Found 2026-11-14/15 after
  38 instrumented captures turned up nothing; the hash matched on the first e2e of a real 404.
  **Fix:** `app/not-found.tsx` (UI-6), Tailwind classes only. **Diagnose:** grep the console for
  that hash first. A capture probe that wraps DOM methods (`appendChild`) can manufacture CSP errors
  of its own: re-run without it before believing what it found.

- **The access gate was bypassable by any request that carried a prefetch header.** → The proxy
  matcher's `missing: [prefetch headers]` decides whether the proxy RUNS AT ALL, and the header is
  client-controlled. A local probe saw a 400 from Next and called it safe; a Vercel preview served the
  full page. → No `missing:`/`has:` condition on a matcher that guards access, and re-check the gate in
  every action and page (`lib/dal/gate.ts`). Probe the deployed edge, not just `next start`. (SEC-1)

- **`middleware.ts` silently ignored.** → Next 16 renamed it to **`proxy.ts`** (function `proxy`,
  `export const config = { matcher }`). → Read `node_modules/next/dist/docs/` before writing
  version-sensitive code (per `apps/web/AGENTS.md`). (V0-4)

## Screenshots / visual verification

- **A screenshot showed the OLD UI and I believed it.** → `screenshot:ephemeral` **reuses `.next`
  when present** (its own docblock says so); without `--build` it serves a stale production build, so
  a capture taken right after an edit can show the code from two edits ago. It cost two wrong
  conclusions in one session: first that a fix had worked, then that a later one had broken it. →
  **Pass `--build` whenever the capture is evidence for a change you just made.** Reuse is for
  iterating on a state's fixtures, not for verifying code.
- **A prop reached the component and rendered nothing, with typecheck and 1385 tests green.** → A
  batched edit added `programNote` to `StrengthSection`'s signature AND its type but the third
  replacement — the render line — silently did not match, and nothing asserted it had. **An unused
  destructured prop is legal TypeScript**, so `tsc` was clean; no test covered the new line; and the
  stale build above hid it. Same family as the GAP-1 P0-1 inert field below. → **Assert each edit
  landed, individually**, and for a new rendered element grep the file afterwards for the render
  itself, not just the prop name — `grep -c programNote` returning 3 (signature, type, render) is the
  check that would have caught it at 2.

- **Three screenshots reported `✓` and all three showed a 404.** → `screenshot:ephemeral` takes
  `--state`, and the route as a POSITIONAL. An unrecognised flag was not rejected: the parser treats
  anything it does not know as positional, so `--only sheet-open` became the route `sheet-open`,
  which 404s — and the capture of Next's not-found page was reported as a success for mobile, tablet
  and desktop. A published 404 is a false claim in a PR, so this is an accuracy problem, not a
  convenience one. → **The script now rejects an unknown flag** (`KNOWN_FLAGS`, and a bare `--` is
  pnpm's separator, not a flag). The general rule it belongs to: _a capture harness must fail, not
  capture, when it cannot tell what it was asked for_ — and **look at the image** before publishing
  one, which is what actually caught this.

- **A mutation probe reported GREEN because the mutant did not COMPILE.** → Probing `??` by
  replacing it with `||` produced `a || b ?? c`, which is a **SyntaxError** in JS — mixing the two
  needs parentheses. The module never parsed, vitest printed no `Tests N failed` line, and the probe
  script's `grep` for that line concluded "nothing caught it". The assertion was fine; the probe was
  broken, and it was the second false GREEN from a probe script in one session (the first: a
  `git checkout` that reverted to a commit predating the fix being mutated). → **A probe script must
  distinguish three outcomes, not two:** red (caught), green (gap), and _did not run_ — assert the
  mutation produced a diff AND that the suite actually executed. A probe that cannot fail is the same
  defect as a test that cannot fail, one level up.

  🔴 **AND THEN IT HAPPENED THREE MORE TIMES, WHICH IS WHY THIS IS NOW A COMMAND.** The rule above
  was written down and then violated three times in one session (`PICK-1` PR 2 and PR 3), in the same
  shape every time: an ad-hoc `git checkout -- <file>` reverted work that had never been committed,
  and twice the probes that followed in the batch reported RED against a tree with nothing left in it
  to test. One of them wiped ~180 lines of a primitive mid-batch; the loss was found only by
  re-checking the baseline. → **Use `pnpm probe`** (`.github/scripts/probe.mjs`). It snapshots the
  whole tree with `git stash create` — a commit object, with the stash **stack** untouched, because
  worktrees share it — restores the file from **that snapshot rather than from `HEAD`**, and then
  verifies the restore byte for byte. It also refuses a dirty file by default, reports GREEN as a
  defect, treats a gate that cannot spawn as DID-NOT-RUN, and takes `--expect` so "red for the right
  reason" is checkable. **Since 2026-11-16 it also runs the gate once BEFORE mutating**: a gate
  already red can print the `--expect` text on its own (a failing test's name), so the probe read
  "RED for the named reason" on a test that failed with or without the mutation. A red baseline is
  now DID-NOT-PROVE, and so is a green one whose output already contains `--expect`. ⚠️ **The lesson here is not about probing.** A rule that has to be remembered
  at the moment of risk is not a control; this one was re-derived correctly three times and applied
  wrongly anyway. When a convention keeps failing, the next version of it is a script with a
  self-test, not a better-worded paragraph.

  ⚠️ **`pnpm probe` cannot restore an UNTRACKED file** (FAM-1 15c follow-up, 2026-11-20). Its
  snapshot, `git stash create`, holds tracked paths only, so a probe aimed at a new file never
  `git add`ed mutates it and has nothing to read it back from: five mutations stayed in a new
  component, and the probes after them reported red baselines and missing literals. → **Commit a new
  file (or at least `git add` it) before probing it**, and after a probe batch check `git status`
  for the probed file before trusting the next result.

## Guards that pass while guarding nothing

- **A CSP assertion filtered on `'script-src inline'` never matched: Chromium reports a blocked
  inline script under `script-src-elem`.** Two `theme.spec.ts` checks had stayed green on every run.
  A probe that stripped one script's nonce printed `script-src-elem inline` (2026-11-20). Filter
  through `blockedInlineScripts` in `e2e/csp.ts`, and keep its proof (a stripped nonce must be
  caught). **The general rule: an assertion that a list is empty needs a sibling that makes the list
  non-empty**, or a wrong filter reads as a pass.
- 🔴 **An import guard written as a regex meets a new spelling with each fix.** The program-tables
  pins (#552) matched specifier text, and each hardening met another form that reached the same
  module: a comment inside the braces, a backtick, `require (`, a `../node_modules` path, an `@/`
  walking out of `apps/web`, a dot segment (`@mat-plan/./db`) that also gets past `exports`. The
  cause: the guard matched TEXT, while the bundler follows the module GRAPH.
  → Resolve every specifier the way the compiler does (`ts.resolveModuleName` with the project's
  tsconfig, from an explicit directory, never `process.cwd()`), compare the **resolved file**, and
  fail closed on a first-party specifier that does not resolve. Pin the premises the resolver rests
  on (the alias, `exports`, the bundler config) as assertions. `importsOf` in
  `apps/web/test/import-graph.ts`; the guard is `apps/web/test/program-imports.test.ts`.

- 🔴 **Another lane's `db:verify` proof fails "at random" on your branch, and passes on `main`: a
  mutation patch is still applied in your worktree.** `pnpm verify` runs `db:mutations`, which
  applies each patch in `packages/db/scripts/mutations/`, runs the proofs and reverts it. Run a
  second `db:verify`, a probe or another `pnpm verify` in the **same worktree** at the same time, and
  one run's revert or `git checkout` can leave another run's patch in place. Seen in FAM-1 6a-ii
  (#491): lane S's patch `150` stayed applied to `writers/single-value.ts`; lane E's and lane S's
  proofs then failed on different runs, and a WIP commit swept the patched file up, so CI's guide
  check named a file the PR never meant to touch.
  → **One gate run per worktree at a time.** To check: `for p in packages/db/scripts/mutations/*.patch;
do git apply -R --check "$p" 2>/dev/null && echo "still applied: $p"; done` prints any patch
  that is live. Before calling another lane's proof flaky, run it on a clean checkout of `main`. **Stopping a run midway leaves its current patch applied too**
  (FAM-1 6b, #522: stopping a background `pnpm verify` left `261` in `erasure/graph.ts`, and its
  `sh -c` chain kept running). After stopping one, end the chain's processes, then run the check
  above and `git apply -R` what it prints.
  → **Fixed in the runner (2026-11-17):** a patch was left applied because the runner had no signal
  handling and ran `db:verify` with `spawnSync`, which blocks the event loop, so even a handler could
  not have run while the gate did (where every kill lands). It now restores on SIGINT/SIGTERM/SIGHUP,
  ends the gate's process group, recovers a `kill -9`'d run from a journal, and refuses a second run
  in one worktree (`packages/db/scripts/mutations/README.md` → "Stopping a run"). Seen first when a
  `pkill -f mutations.mjs` stopped every worktree's run at once. **Never stop a gate by pattern
  (`pkill -f`):** it reaches other sessions' runs; stop your own by its pid.

- 🔴 **A merge commit carried conflict markers, and Prettier hid them.** FAM-1 6b (#522): a merge's
  output was cut short (`| tail -3`), only one of two conflicts was read, and `git add -A` committed
  `data-inventory.md` with `<<<<<<<` in it. Prettier then rewrote the `>>>>>>>` lines as blockquotes
  (`> > > > > > >`), so `format:check` stayed green, and the second-pass review found it.
  → After a merge, list the conflicts with `git diff --name-only --diff-filter=U`, never from the
  merge's own output, and before committing run
  `git grep -nE '^(<<<<<<<|=======$|>>>>>>>)|^> > > > >' -- . ':!*.patch'`.

- 🔴 **THE RECURRING ONE, named because it keeps coming back in different clothes: a proof whose
  EXPECTATION is derived from the thing it is proving.** Seven instances across `#364`–`PICK-1` PR 3,
  and the code was sound in every one — what was wrong was the proof. Two shapes:

  **(a) The expectation is computed from the subject.** `expect(actual).toBe(helper(input))` where
  `helper` is the code under test: mutate it and both sides move together, so the assertion is
  `f(x) === f(x)`. Seen as a `sheetStatusId` contract test (the helper on both sides of its own
  suffix); as a "these two agree" drift test between a schema and the function that **defines** it;
  and as a `db:verify` byte-identity check comparing a refusal message against the constant it is
  made of, past a cast that is what let it typecheck. ⚠️ AGENTS.md's constants rule already carves
  out the fix — a contract test puts the **literal** on the assertion side, exactly once — and the
  carve-out exists precisely because the tautology is otherwise invisible.

  **(b) The name claims more than the assertion checks.** A test called _"names itself from the
  title, which is also the initial focus target"_ that asserted only `aria-labelledby`, beside a
  component that never wired `onOpenAutoFocus` — so the second half of the name was a claim no test
  made and no code kept, and it shipped. Also: an export determinism test cited as proof of
  byte-identity across branches, which it cannot witness; a "dedicated fixture" that was not
  dedicated; and a "no new rows" claim that held only for the one case that threw before reaching the
  writer.

  → **Two habits, and the second is the one that actually works.** Write the expectation as a
  **literal** wherever the subject could compute it. And **probe every new assertion** by reverting
  the behaviour it protects (`pnpm probe`): shape (a) reports GREEN, shape (b) usually reddens on a
  different assertion than the one you named, which `--expect` catches. Six of the seven were found
  by a reviewer reading carefully; the seventh was found in one second by a machine, which is the
  argument for probing by default rather than when something feels risky.

- **A focus assertion passes when focus was ALREADY there — so a "we move focus on failure" test must
  move it away first.** → `PROF-1 a-1d` added a focus return for a failed Restore and a test asserting
  the callout ends up focused. It passed with the fix **deleted**: the earlier add-submit had already
  focused the callout, and jsdom does not move focus on a click, so the test re-asserted a state the
  previous effect set. **Fix:** focus something else (the name field) immediately before the action,
  assert that it took, and only then assert focus came back. **The general shape:** any assertion
  about a state transition has to establish the _starting_ state, or it measures the end state twice.
- **Reversing a sort proves the assertion READS the sort; it never proves the sort is needed.** →
  `PROF-1 a-1d` added `orderBy(asc(id))` to a duplicate-name lookup so that, among two live cousins
  both called Ada, a third is always warned about the same one. The assertion was "probed" by flipping
  the clause to `desc` and watching it go red — which only shows the test is sensitive to the ORDER
  it is given. A reviewer asked the right question: what happens if the clause is **deleted**? It
  stays green, because a seq scan over rows inserted back to back returns them in insertion order
  anyway. ⚠️ **An UPDATE between them does not reliably rescue it either** — MVCC moves the tuple in
  a toy two-row table (probed: `SET name = name` flips `1,2` to `2,1`), but did not flip the real
  fixture, whose table carries several indexes. → **The discriminating mutation for a sort is
  DELETION, not reversal.** If deleting it leaves the suite green, the clause may still be worth
  keeping — determinism as a contract rather than as a property of today's heap — but say that, and
  do not claim a test pins it. ⚠️ This was the **third** proof-that-cannot-fail in one chunk, after
  a `toHaveProperty('onchange')` assertion true of every DOM input and a jsdom "no submit fired"
  assertion that jsdom can never falsify. The shared shape: the mutation chosen was the one the test
  was already looking at. (`PROF-1 a-1d`)

- **`db:mutations` MUTATES the shared working tree, so running it concurrently with anything else in
  the same worktree produces a screenful of failures that mean nothing.** → The runner `git apply`s
  each patch, runs `db:verify`, and reverts in a `finally`. Two things ran it at once in one worktree —
  `pnpm verify` in the session and a review subagent that had been _told_ to run it — and the gate
  reported **16 of 25 patches "does not apply"**, pointing at `export-month.ts`, a file neither had
  edited. `git status` was clean and `git diff` against `HEAD` was empty, because by then both had
  finished reverting. A re-run on a quiet tree: **25/25 RED**. The same race hits `vitest`, which sees
  a half-patched source and fails on a tautological predicate. → **Never ask a review subagent to run
  `db:mutations`** (a review is read-only; the runner is not), and do not start `pnpm verify` while one
  might be. ⚠️ **The failure mode is believable**, which is the danger: "patch does not apply" is
  exactly what a real context shift looks like, so the instinct is to regenerate 16 patches. Check for
  a concurrent runner BEFORE regenerating anything. (`PROF-1 a-1w`)

- **One lane's `pkill -f` stops every lane's run of the same script.** → Several sessions run the
  same gates on one machine, so a pattern matches their processes too (2026-11-17: a `pkill -f`
  probably killed another lane's `db:mutations` run). → Stop only a process you started, by the pid
  you captured (`$!`), or let it finish. → **Now denied by `.claude/hooks/guard-process-kill.mjs`**
  (`pkill`, `killall`, `fuser -k`, `kill $(…)`, `kill 0`/`-1`/negative pids). (`DX-18` 1b)

- **A mutation patch's `.expect` silently stops describing its patch when an assertion is inserted
  ABOVE the one it names — and the gate says so rather than passing.** → `PROF-1 a-1w`'s patch `22`
  (the athlete cap never binds) pinned _"the 26th athlete is refused as FULL, not as refused"_. A
  later review added an archived-slot assertion **earlier in the same block**, so with the patch
  applied that one failed first and the runner reported `RED, but on the WRONG assertion` — naming
  both the expected and the actual message. ⚠️ **The tempting fix is the wrong one:** truncating the
  `.expect` to a prefix that matches whatever fails first makes the pin meaningless, which is the
  vacuity `scripts/mutations/` exists to catch, pointed at itself. → Re-pin to the assertion that
  **now** fails first, and only after reading whether it still proves what the patch is for (here it
  proves more: the cap exists AND archived rows hold their slot). And **re-run `pnpm db:mutations`
  after every edit to `verify.ts`**, not only after editing a patch — the gate's inputs are both
  files, and `pnpm verify` runs it, so an unrelated-looking assertion insert is enough to redirect a
  pin. (`PROF-1 a-1w`)

- **🔴 Drizzle STRIPS the table qualifier from a `Column` interpolated into a `sql` chunk in a
  single-table SELECT list — so a correlated subquery silently stops correlating.** → `PROF-1 b`
  needed "does this profile have any live entries?" and wrote it inline:
  `` sql`EXISTS (SELECT 1 FROM ${entries} WHERE ${entries.profileId} = ${profiles.id} AND …)` ``.
  `.toSQL()` renders that as `EXISTS (SELECT 1 FROM "entries" WHERE "profile_id" = "id" AND
"deleted_at" IS NULL)` — **unqualified**, so `"id"` binds to `entries.id`. The predicate became
  _"does any live entry have `profile_id` equal to its own id"_, which in production (entry ids in
  the thousands, profile ids single-digit) is almost always FALSE, and on a small fixture can be
  TRUE for everyone. The feature it gated — an export control that states a reason when there is
  nothing to export — would have been wrong for every athlete, and the published privacy notice had
  already been written to promise it.
  ⚠️ **Nothing available caught it.** The column's TYPE is right (it really is a boolean), so
  typecheck is clean; `db:verify` had no assertion on the VALUE; and the inline form had already been
  hand-copied to a second call site, which is how a subtle defect doubles before anyone looks.
  → **Use `exists()` with a nested `select`**, which keeps qualifiers
  (`"entries"."profile_id" = "profiles"."id"`), define it **once** in `packages/db`, and assert the
  **value** with two rows in different states — here one profile with a live entry and one whose only
  entry is soft-deleted, plus a mutation patch that breaks the correlation. **Generally: when a `sql`
  template references a column from a table other than the query's FROM, dump `.toSQL()` before
  believing it.** (`feat/prof-1b-archive-athlete`)

- **A timestamp assertion that compares two `now()` calls passes by luck.** → The same chunk proved
  `COALESCE(archived_at, now())` keeps the FIRST archive date by archiving, immediately re-archiving,
  and comparing the two `Date`s. Run with the `COALESCE` removed it was **green in 2 of 3 runs**: the
  replay lands ~0.3ms later and JS `Date` carries milliseconds, so two distinct `now()` values inside
  one millisecond compare equal. Only a run that happened to cross a millisecond boundary went red —
  and a mutation patch written against it would have been flaky, which is worse than absent.
  → **Pin the stored value to a fixed, impossible-to-reproduce one first** (`UPDATE … SET archived_at
= '2026-01-01T00:00:00Z'`), then replay and assert it is unchanged. A `now()` can never equal a date
  in the past, so the assertion is sensitive on every run. (`feat/prof-1b-archive-athlete`)

- **`CREATE EXTENSION` in a migration turns `db:verify` red on every PR afterwards.** → Every
  migration is replayed on **PGlite**, which ships no contrib extensions: `CREATE EXTENSION IF NOT
EXISTS pg_stat_statements` raises _"extension … is not available"_ and `pg_available_extensions`
  has no row for it (probed on `@electric-sql/pglite@0.5.13`). The `IF NOT EXISTS` does **not** help —
  it guards against already-installed, not against unavailable. → A Postgres extension the app does
  not read is an **operator action against prod**, not schema: there is nothing for a migration to
  keep in sync, and the runbook is the right artifact
  ([runbooks.md](./runbooks.md) → "Enable `pg_stat_statements` on prod"). ⚠️ **And do not rescue a red
  `db:verify` by wrapping the statement in a conditional** — that makes the extension silently absent
  in production too, turning a loud failure into a quiet one. (`docs/obs-cookie-and-pg-stat-statements`)

- **`guides:check` reported OK while enforcing 3 of `write-path.md`'s 13 `owns:` entries.** → The
  frontmatter parser ended the `owns:` list at the first line that was not a `- item`, and a `#`
  comment is such a line (`check-feature-guides.mjs`, the `else if (line.trim() !== '')` branch).
  `write-path.md` carries four explanatory comments inside `owns:`, so **ten paths — including
  `mutation-entry.ts`, `mutating-actions.ts`, `packages/db/src/writers/`, `scope.ts` and `seed.ts` —
  were covered by neither rot check**, and the guard printed "OK" on every PR that touched them.
  The two other guides have no in-block comments and parsed fully, which is why nothing ever looked
  wrong. ⚠️ **The documented syntax was broken too:** `docs/features/README.md`'s Format section shows
  `- packages/db/src/writers/ # a trailing slash owns everything beneath`, and the parser took the
  comment as part of the path, so rot check #1 would have failed on the comment text had anyone
  written it that way.
  → **Two lessons, and the second is the general one.** Specifically: skip whole-line comments inside
  a list block rather than treating them as its end, and strip a trailing ` # …` from each item.
  Generally: **this guard was the only one of ten with no self-test**, which is exactly why the bug
  survived — the fix ships `check-feature-guides.test.sh`, whose comment cases were probed RED against
  the old parser (case 3 exited **0**, silently owning nothing). A guard without a self-test is a
  claim, not a check. (`fix/dx-guides-owns-parser`)

- **A negative fixture covered by TWO conjuncts proves neither.** → `db:verify`'s soft-deleted-owner
  block (`PROF-1 b-s`) built the state it names — one account holding a dead `owner` row in household
  X beside a live `member` row in Y — by putting the dead row in a household that was **itself**
  soft-deleted. `membershipHousehold` carries `household_members.deleted_at IS NULL` **and**
  `households.deleted_at IS NULL`, so each conjunct excluded the row on its own: mutation patches
  `07` and `09` both left the block **green**, and the assertion the PR headlined as _"the case the
  whole design rests on"_ could not fail for a conjunct regression. → When writing a fixture whose
  point is that **one** predicate excludes a row, make every **other** predicate's answer _include_
  it, then prove that by applying each neighbouring mutation patch and watching where it reddens.
  ⚠️ **Fail-fast hides this**: patch `07` reddens at an earlier assertion, so the later block is
  never reached and "14/14 RED" says nothing about it — a block that no patch can reach needs its own
  patch (here `15`, which attacks the role's source). (`feat/prof-1b-s-owner-scope`)

- **A guard regex that fires on sixteen wrong files and zero right ones.** → `scope.test.ts`'s
  "no defaulted `scope` parameter" guard uses `/\bscope\s*[?=][^=]/`. Copied to `role`, that pattern
  matched JSX `role="status"` across sixteen `apps/web` files and matched the actual target,
  `role: HouseholdRole = HOUSEHOLD_ROLE.owner`, in **none** of them — the `:` after `role` never
  satisfies `[?=]`. A guard noisy everywhere except on its target is how a guard gets relaxed into
  uselessness. → Copying a guard to a new field means **re-deriving the pattern for that field's
  syntax**, not reusing the sibling's, and then **probing it red** against the exact line it exists
  to catch. The fixed form keys on the parameter shape: `/\brole\s*(?:\?\s*:|:[^,;)=]*=[^=])/`.
  (`feat/prof-1b-s-owner-scope`)

- **A SQL fragment that compares two bind parameters is not a database check.** →
  `isOwnerOf(scope)` was documented in five places as _"the database-side half"_ /
  _"`household_members.role = 'owner'`, as SQL"_ / _"the half that survives a forgery"_. Its body is
  `` sql`${scope.role} = ${HOUSEHOLD_ROLE.owner}` ``, which emits `$1 = $2` with params
  `['member', 'owner']` — **no table and no column**; the database never re-checks membership, and a
  forgery that _writes_ `role: 'owner'` passes it. Four independent review lenses flagged it; one
  probe settled it: `new PgDialect().sqlToQuery(frag)`. → **Before describing a `sql` fragment by
  what it checks, dump what it emits.** The property that survived is real but narrower — a lost
  narrowing fails closed as a row count — and the prose now says that instead.
  (`feat/prof-1b-s-owner-scope`)

## Docs / claims that go stale

- **A committed comment or doc says "until `<chunk>`" and that chunk has now shipped, so the file
  states the opposite of the truth.** Fourth occurrence: 1c-3a → #320, 1c-3b → #323 and #324, 1c-4 →
  #330. Each time it was found by review, not by the author. → `git grep -l '<chunk>'` finds only the
  claims that NAME the chunk. The expensive ones **describe the behaviour** instead: `SECURITY.md`
  called a removed throw an "enforced control", `schema.ts` said a second household "takes the app
  down", `plan.md` told a future chunk the same thing, and a Mermaid **node** and **edge** carried the
  old outcomes where no prose did. → Sweep in two passes, and record both in the PR: (1) `git grep -l`
  on the chunk id; (2) grep the **behaviour** — the removed error message, the old predicate, the
  phrase the old mechanism was described by (`grep -rn "throws on a second"`) — because a claim that
  never names the chunk is invisible to pass 1. Then **state the list, never a count**: a list can be
  checked against the tree, a count can only be re-derived. Dated history (`docs/changelog/*`, merged
  `docs/plans/*`) is NOT rewritten.

## Git / commits

- 🔴 **The docs-only overlap rule skips WAITING for another CI run, never the hooks.** → Several lanes
  passed `--no-verify` (one on eight PRs) to get past a slow or failing hook, reading the maintainer's
  docs-only rule (2026-11-20) as permission. One probe commit pushed that way then failed CI's format
  check before reaching the step it existed to test: a wasted run, and nothing proved. The hooks are
  the local half of the gate. Since 2026-11-21 `.claude/hooks/guard-hook-skip.mjs` refuses
  `--no-verify`, `git commit -n`, `HUSKY=0` and any `core.hooksPath` change for Claude sessions. If a
  hook is slow, retry it or tell the board; a probe that needs a committed tree gets a real
  Conventional Commit.
- 🔴 **A test that ran `git init` in a temp directory re-initialised THIS repository and
  committed to the real branch, because it ran inside the pre-push hook.** → Git exports `GIT_DIR`
  (and its kin) to a hook, and a child `git` obeys those over the directory it is started in. The
  pre-push hook runs the test suite, so a scratch repository's `git init`, `git add -A` and
  `git commit` all acted on the real one: `init` wrote `core.bare = true` into the shared
  `.git/config`, which made the main checkout refuse every work-tree command for every lane that
  uses it ("this operation must be run in a work tree"), and the commit put a tree holding only the
  scratch files on top of the branch. The push was refused by the same failing test, so nothing left
  the machine (CAT-3 C0a, #531, 2026-11-17). The same test passed when run by hand, where no
  `GIT_*` is set, which is why it was pushed.
  - **The rule:** a test or script that starts `git` gives the child an environment with every
    `GIT_*` variable removed. One that writes (`init`, `add`, `commit`) also sets `GIT_DIR` and
    `GIT_WORK_TREE` to its own scratch paths, an empty `GIT_CONFIG_GLOBAL` and
    `GIT_CONFIG_NOSYSTEM=1`, and asserts afterwards that this repository's `core.bare`, `HEAD` and
    index are unchanged (`packages/shared/src/catalog/approvals.test.ts` is the pattern). A shell
    self-test meets it by sourcing `.github/scripts/scratch-git.sh` before its first `git` and calling
    `scratch_git_unchanged` after its last; `scratch-git.test.sh` fails a `guards:test` entry whose
    own text runs a bare `git` without both (a git started by a script the test runs is not seen) ([plan](./plans/td-selftest-git-env.md)).
  - **Check before pushing:** run the test once with `GIT_DIR` set to a throwaway repository's
    **linked-worktree** git directory (`.git/worktrees/<name>`), never this repository's. `git init`
    there writes `core.bare = true` into the shared config, as #531 did; a `GIT_DIR` ending in
    `/.git` does not, so it cannot reproduce the incident.
  - **The repair, if it happens:** `git config --file <main checkout>/.git/config core.bare false`,
    then in the affected worktree `git reflog` to find the last real commit and `git reset <it>`
    (mixed: the working files were never touched; anything you had staged is unstaged, not lost,
    and is staged again by hand).

- **Squashing a branch with `git reset --soft origin/main` reverts whatever landed on `main` since
  the branch was cut.** → `--soft` moves HEAD and keeps the tree, so the tree still holds the
  branch's OLD base. If `origin/main` has moved, the next commit undoes those newer changes, and the
  diff looks like your own work plus "unrelated deletions". Caught on 2026-11-14 only because the
  commit hook rejected the subject. #403 would otherwise have been reverted inside an unrelated PR.
  **Fix:** squash onto the branch's own base, `git reset --soft $(git merge-base HEAD origin/main)`,
  then merge the new `main` in. **Check:** before committing, `git diff --cached --stat
$(git merge-base HEAD origin/main)` should list only your files.

- 🔴 **A commit made while `pnpm db:mutations` was running committed a MUTATION PATCH into the
  branch, and every gate stayed green.** → The mutation runner applies a patch to the working tree,
  runs `db:verify`, asserts RED, then reverts. A `git commit` during that window runs lint-staged,
  which **stashes unstaged changes** — pulling the applied patch out from under the runner. Two
  things then went wrong at once: the runner's revert no longer matched, so it left the patch applied
  (`db:mutations` exited 1, which read as a real failure); and lint-staged restored the patch into
  the **staged** set, so `37-typed-before-ids` — which swaps the two phases of
  `resolveSessionMovements`, deliberately breaking the PICK-1 ordering guarantee — landed in a commit
  whose message was about documentation.
  - **How it was caught:** the `verify` exit code was 1 with no assertion to explain it, and
    `git status` showed a modified file the branch had no business touching. ⚠️ **`git restore` is
    the wrong fix** — it restores _from HEAD_, which is where the corruption already was, and it
    overwrote the one correct copy. `git checkout origin/main -- <path>` is the fix.
  - **The rule:** **never commit, stage, or stash while `db:mutations` (or `pnpm verify`) is
    running.** They are not read-only — the mutation gate writes to the tree by design. If a long
    verify is in flight, wait for it; `probe.mjs` is safe to interleave only because it snapshots
    first and restores from the snapshot rather than from HEAD, which is the same lesson one level
    up.
  - **It recurred on 2026-11-16 (V1-24 3b-life-a), through `git commit --amend` with only `apps`
    and `docs` named on the `git add`.** The amend still took the INDEX, and the runner had staged
    `63-superset-label-check-drifts`'s edit to lane A's applied `0025` there. Restricting the paths
    you stage does not protect you; only not committing does. Caught by `git status` listing an
    applied migration, and repaired before the first push by folding the commit with the next one
    and checking `git diff --quiet origin/main <each commit> -- <the migration>`.
  - **What nearly hid it:** the branch diff had 3,500 insertions (a drizzle snapshot), so one
    20-line file in `--stat` is easy to skim past. `git diff origin/main...HEAD --name-only` and
    asking "does this branch have any business touching that file?" is the check.

- **A commit message described a correction the file did not carry — because the edit asserted, failed,
  and the commit ran anyway.** → A scripted edit anchored on an exact string; `prettier` had since
  padded that string (a markdown table cell) so the anchor missed and the script raised. The commit
  command was on the **next line**, not chained with `&&`, so the shell ran it regardless: the message
  claimed a zod default message had been corrected while the document still carried the wrong claim.
  This is the same shape as `PROF-1 b-s`'s review log recording two fixes that lived only inside a
  mutation patch — **the record and the tree disagreeing, with every gate green**, since nothing
  checks prose against prose. → **Verify the edit landed, then commit** — `grep` for the new text AND
  for the absence of the old, as two separate assertions, before `git commit`. An `assert` inside a
  script only protects the script; it does not protect the commit that follows it on the next line.
  ⚠️ Chaining with `&&` is not sufficient either when a formatter runs between the edit and the check:
  re-read the file, do not trust the exit code. (`docs/prof-1a-1-plan-refresh`)
  ⚠️ **And the inverse costs a full cycle:** a scripted edit runs _no_ formatter, while
  `pnpm verify` opens with `prettier --check .` over the whole tree — so a python- or `sed`-written
  file fails the very first gate, after which nothing else runs. The pre-commit hook would have
  formatted it, but `verify` comes first in the order of work. → End every scripted edit with
  `npx prettier --write <the files it touched>`; it is cheaper than discovering it at the top of a
  40-second gate twice. (`PROF-1 a-1w`)

- **Generating a mutation patch swallowed the real source fix and then reverted it.** → The recipe
  for a new `scripts/mutations/*.patch` is: edit the source, `git diff > the.patch`, then
  `git checkout -- <file>` to put the source back. If that file **also holds uncommitted real edits**,
  `git diff` captures BOTH — so the patch silently bundles the fix — and `git checkout --` then throws
  the fix away. Observed on `PROF-1 b-s`: a corrected docblock and a `HouseholdRow['id']` type landed
  **only inside patch `15`**, the review-response log recorded both as shipped, every gate stayed green
  (the patch applies; `db:verify` still reddens), and `main` kept the false claim in the one module the
  corrected documents all call _"the ONLY authority"_. A second-pass reviewer found it by diffing the
  commits against the log, not by running anything. → **Commit the real edits BEFORE generating a
  patch**, so `git diff` has nothing else to pick up and `git checkout --` restores from an index that
  already holds them. Then check the patch contains only its one intended hunk: `grep '^+'` it.
  (`fix/prof-1b-s-source-edits`)

- **`Unknown skill: <name>` for a skill that is on `main`.** → Project skills load from the
  `.claude/` of the directory the session was **launched** in. A session started inside a linked
  worktree loads that worktree's skills; one launched in the **main checkout** loads whatever branch
  the main checkout has checked out. Another session had switched the main checkout to a feature branch
  cut before the skill merged, so for sessions launched there it did not exist. → Keep the main
  checkout on `main` (guarded, best-effort, by `.claude/hooks/guard-main-checkout.mjs`; the
  `SessionStart` briefing warns when it isn't). To use a skill meanwhile, read its `SKILL.md` from your
  up-to-date worktree and follow it. (chore/dx-guards)
- **Squash merge landed an _intermediate_ commit — the last pushes are missing from `main`.** → A PR
  merged while newer commits were still landing (or merged at the SHA the page was showing) squashes a
  stale head, silently dropping later commits. → After any squash merge, `git pull --ff-only origin
main` in the main checkout (it stays on `main`; see `ship-pr` step 8), then spot-check `main` has
  your final work (`git show HEAD:<file> | grep <distinctive line>`). If missing, cherry-pick the dropped commits forward on a follow-up branch. (V0-11 → #24)
- **Commit rejected: "subject must not be sentence-case / start-case".** → commitlint wants a
  **lowercase** subject start. → `feat(x): add …`, not `feat(x): Add …` / `feat(x): CI …`.
- **Commit rejected: `type must be one of [build, chore, ci, docs, feat, fix, perf, refactor, revert,
style, test]` — on a `db/…` branch.** → ⚠️ **`db` is a valid BRANCH type and NOT a valid commit
  type.** AGENTS.md → "Git & branch workflow" lists `type ∈ feat|fix|chore|docs|refactor|perf|test|db`
  for **branch names**; commitlint's `type-enum` is the Conventional Commits set, which has no `db`.
  So every migration PR starts on a branch whose name invites a commit subject the hook then refuses.
  → A dark migration is **`feat(<chunk>)`** — the precedent is `feat(auth-1b): household_members,
migration 0019, and the claim correction — all dark` (#308). Keep the `db/` branch name; it is only
  the commit type that differs. (PROF-1 a-0)

## tsx / scripts

- **`tsx` script fails: "Top-level await is currently not supported with the cjs output format".** →
  The package has no `"type": "module"` (e.g. `apps/web`), so tsx transforms `.ts` to CJS. → Wrap the
  body in an `async function main() { … }` + `main().catch(…)`, or make the package/file ESM
  (`.mts` / `"type": "module"` — `packages/db` does the latter). (V0-11 screenshot script)
- **A plain `tsx` script doesn't see `.env.local`.** → Only Next auto-loads `.env.local`; a standalone
  tsx run doesn't. → Pass env explicitly (`ACCESS_GATE_PASSWORD=$(…) pnpm --filter web screenshot`).

## pnpm / build

- **`node_modules` appears in a CI step that never ran `pnpm install`.** → pnpm 11 defaults
  `verify-deps-before-run` to `install`: the first `pnpm run <script>` in a fresh checkout silently
  installs (no `--frozen-lockfile`, lifecycle scripts) before running the script. A plan claimed the
  guard scripts "run with no `node_modules`" because its probe checked for `node_modules` **before**
  the script, not after. → Set `pnpm_config_verify_deps_before_run: 'false'` (the env var outranks
  `pnpm-workspace.yaml`) on any job that runs `pnpm` before its explicit install; `quality` does, and
  asserts nothing was installed ([DX-5(b)](./plans/dx-5b-local-gates-in-ci.md)). Probe both ways: look
  for the side effect **after**.

- **A dependency bump makes `next build` fail type-check in files it never touched, with**
  `Type 'drizzle-orm/sql/sql'.SQL<unknown> is not assignable to type 'drizzle-orm/sql/sql'.SQL<unknown>`
  **/ `Types have separate declarations of a private property 'shouldInlineParams'`.** → **Two copies of
  the SAME `drizzle-orm` version**, differing only in the `pg` peer they resolved against. Dependabot
  bumped `pg` in `packages/db` but left `apps/web`'s **optional `pg` peer** pinned to the old version —
  `apps/web` declares `drizzle-orm` but not `pg`, so its peer was resolved incidentally. TS treats the two
  as nominally distinct because of the private field. Read the **full `.pnpm/` paths** in the error: they
  differ only in `_pg@8.22.0` vs `_pg@8.23.0`. That is the whole diagnosis. → **`pnpm update pg --recursive`**,
  then commit the lockfile (−38/+3 lines; repoints the peer and prunes the orphaned entries).
  ✅ **Since 2026-11-18 `apps/web` declares `pg`, `@types/pg` and `@electric-sql/pglite` itself**, with
  `packages/db`'s ranges, so Dependabot bumps both workspaces together. Since 2026-11-19 both name `catalog:`, so the ranges live once, in `pnpm-workspace.yaml`'s `catalog`, as long as both manifests keep saying `catalog:` (pnpm's default `catalogMode` is manual, so a `pnpm add pg@x --filter <workspace>` can write a literal range back).
  **What does NOT work:** `pnpm dedupe` (won't re-resolve an already-pinned peer, zero churn);
  `pnpm.overrides` (same, zero churn); hand-editing the peer refs (leaves duplicate snapshot keys and
  fails `--frozen-lockfile`); `@dependabot recreate` (its lockfile updater is minimal by design, so it
  reproduces the identical commit). **What DOES also work — and is the cheaper path when a dep PR
  conflicts:** resolve the `package.json` conflicts, then take main's lockfile and **regenerate** it
  with `pnpm install`. That re-resolves the whole peer key at once, so no segment can stay stale
  (#112 bumped two peer-key packages and never split, purely because the conflict forced this). Deleting the lockfile _does_ fix it but silently widens the PR to
  dozens of unreviewed packages — never do that on a dependency PR. Also note `pnpm install
--frozen-lockfile` is a **no-op against stale `node_modules`**: verify with `rm -rf node_modules
*/node_modules */*/node_modules` first, or you will 'confirm' a fix that isn't there. (PR #111)

- **Native/esbuild build script blocked on install.** → pnpm 11 blocks unlisted build scripts. → Add
  the package to `allowBuilds` in `pnpm-workspace.yaml` as `true`, after checking the locked version
  would build: a preinstall, install or postinstall script, a root `binding.gyp` or a file under
  `.hooks/` (read the tarball with `npm pack <pkg>@<version> --dry-run`; the registry's `scripts` can
  differ). Once its package ships none, turn the entry to `false` (sharp and
  unrs-resolver, 2026-12-11), so a later release's new script never runs.
- **`ERR_PNPM_IGNORED_BUILDS` names a package with no install script, and `pnpm-workspace.yaml` gains
  `<pkg>: set this to true or false`.** → An `allowBuilds` entry that was `true` was deleted.
  `node_modules/.modules.yaml` remembers the package as allowed, so the next install over that tree
  fails, on Vercel's cached install and in every existing checkout, while a fresh install passes. A
  fresh-install check alone does not catch it. → Never delete a `true` entry; set it to `false`. To
  test such a change, install with `main`'s config first, then switch and install again. (#1020)

---

**Appending:** when a failure takes more than one attempt to diagnose, add an entry here in the same PR
as the fix (see AGENTS.md → "Start here"). Keep it terse; the value is fast recall.
