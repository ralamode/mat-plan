# Security

## Threat model

**Rewritten for many households (PRIV-1, 2026-10-07).** It previously described a single adult
operator and one family, which stopped being what is being built the moment Beta 0 meant "invite
other people's children".

**Actors.** Several **adult operators**, each owning a household (Clerk, after AUTH-1). **Only adults
(18 or older) hold accounts, and every athlete is 13 or older** _(maintainer, 2026-12-16)_ — but
**athletes aged 13–17 use an adult's session on a shared phone**, so a 13–17 tapping a tile is a
minor using this system, and the in-app profile tiles are a **UX switch, never a security boundary**.
A **coach** is a future cross-household grant (`COACH-1`, captured, not scoped). Two actors this file
previously left unstated and should not: the **operator/maintainer**, who has direct database access,
runs SQL by hand and leaves no audit trail — the most privileged actor here, and not a hypothetical
one; and the **unauthenticated internet caller**, which is why every page, action and handler
re-checks for itself and the proxy is never the boundary. ✅ **The `/api` matcher hole this paragraph
used to point at is closed** (`AUTH-1` 1a): `apps/web/proxy.ts`'s matcher no longer excludes `api`, and
`app/pages-need-a-session.test.ts`'s handler suite gained the non-vacuity floor that makes its per-handler
proof the other half — which is what `docs/tech-debt.md` always prescribed ("do both"). ⚠️ Read it as
"no gap at any entry point that reads household data", **not** "no matcher-shaped gap":
`_next/static/`, `_next/image` and `favicon.ico` are still excluded, and `/_next/image` is a live
request-handling surface.

**BOLA/IDOR is still the #1 risk**, and it is now **between families**, not only between profiles
inside one household. **Kid bodyweight is still the one privileged field.** The future MCP/REST API is
consumed by an LLM (a Claude skill) via a **scoped machine token** — that clause is load-bearing for
"Tokens / secrets" and for the 403 carve-out under "API shape", so it stays.

> ⛔ **The scoping control is now code; the remaining controls are still operational.** `TEN-1` has
> landed, so every read and write that touches household data carries a household scope and the
> isolation is proved against a real database in both directions. Two things that does **not** mean:
> it was not **authorization** — ✅ `AUTH-1` 1c-4 made it so, at the household boundary, by deriving
> the scope from the principal's membership; see the Scoping bullet below for what that does and does
> not cover — and — until `TEN-2b` (2026-10-10) — it did not cover **`movements`**. It does now: that write is
> household-scoped and global-first. ✅ **`TEN-2c` (2026-10-12) dropped the non-partial
> `movements_slug_unique`, closing the cross-household DENIAL window**, and ✅ **`TEN-2d` (2026-10-13)
> `VALIDATE`d the end-state CHECK and deleted the `23505` fallback.** ⚠️ One residual survives
> structurally: the pre-`TEN-2b` rows still at `household_id IS NULL`, which global-first serves to
> every household — closing at `TEN-2c-1`, which **measures zero** on current data (production census,
> 2026-10-13). 1d's verdict names both halves — proved, not assumed. See "Authorization".
>
> So the sequencing constraint stands and gains a third row: **no second household may exist in
> production before `TEN-1`, `AUTH-1` and `TEN-2` have all landed.** ✅ **What `TEN-2c` (2026-10-12)
> closed is the `TEN-2b`→`TEN-2c` denial window** — the sharpest form of this, where with
> global-first live and the non-partial `movements_slug_unique` still in place, one household typing a
> name first made every other household's write of that name fail `23505`. Migration `0017` removed it
> structurally, and it was never reachable in production. ⚠️ **The three-row rule itself still
> stands, because `AUTH-1` has not landed.** ✅ **`TEN-2`, though, is four of five rows landed:**
> `TEN-2d` (2026-10-13) `VALIDATE`d the end-state CHECK and deleted the `23505` fallback, so the arc's
> only mechanical production-side gate — the one that had to precede any invite — is **discharged**.
> The fifth row, `TEN-2c-1` (the read leak's residual), is a **measured no-op** on current data: the
> production census of 2026-10-13 found 35 `movements` rows, **all global, all curated, zero
> household-owned**, so the split backfill has nothing to split. It stays open as a pre-invite
> re-measure, because a dated zero is not an invariant. **None of that discharges the rule** —
> `AUTH-1` is the row still outstanding
> ([beta-1.md](../docs/milestones/beta-1.md): _"Accepted with one family; a breach with two"_, and
> [ADR 0006](../docs/decisions/0006-household-addressing.md) makes it a constraint rather than a
> hope). ⚠️ **It WAS enforced in code by the scope resolver throwing on a second live household;
> `AUTH-1` 1c-4 removed that.** The resolver now counts a principal's memberships, and two live
> households is the intended end state once a family is invited — so the throw had nothing left to
> be loud about. What replaced it is narrower and earlier: `seed.ts` refuses to create a household
> when a live one exists, closing the one automated creator (`migrate.yml` seeds production on every
> merge). The resolver still throws on a principal holding **two memberships**, which is a different
> invariant. What is and is not enforced is recorded once, in
> [docs/privacy/data-inventory.md](../docs/privacy/data-inventory.md) §4 — so this file does not carry
> a status that goes false on the next merge.

## Authorization (the top priority)

**These rules are MANDATORY for all new code.** They are not aspirations, and a new query that skips
them is a defect today, not a thing `TEN-1` will tidy up.

✅ **`TEN-1` has landed, and both call sites this paragraph used to name are scoped** —
`listProfiles()` through the single-sourced picker query and the export route through its three month
reads, each proved in **both** directions against a real database. Separately the seeded public ids
are fixed and zero-entropy, which `SEC-6` owns — so no code may ever treat a seed id as proof of
anything. **The violation list lives in exactly one place**,
[data-inventory.md](../docs/privacy/data-inventory.md) §4, so this file does not carry a status that
goes false the day a scope lands. Do not read the named exceptions below as permission to add another.

- All data access goes through the **server-only DAL** with ownership checks; every query that
  touches household data is scoped by `household_id`, through the **one named predicate**
  (`packages/db/src/writers/ownership.ts` → `isLiveProfile` / `inHousehold`) — never a copy. Never
  trust a `householdId` / `profileId` from the request body/params.
  - ✅ **`movements` WAS the one named exception, and `TEN-2b` removed it.** The claim that it _"has no
    `household_id` column at all, so find-or-create cannot be scoped — there is nothing to scope by"_
    is **false in both halves** as of `TEN-2b` (2026-10-10): the column exists (`TEN-2a`) and
    `findOrCreateMovementId` takes a `HouseholdScope`, resolving **global-first** — the curated
    namespace, then this household's own, then an insert into this household's own. ⚠️ **Do not read
    this bullet as licence for an unscoped write to this table**; there is no such exception any more,
    and `apps/web/lib/dal/scoped.test.ts`'s dead-entry assertion forced its allowlist entry out.
  - 🔴 **One leak survives to `TEN-2c`, and it is a SCHEMA window, not a scoping gap.** The
    **non-partial** `movements_slug_unique` still forbids two households a row for one slug, so the
    second household to type a name is handed the first's row — `TEN-2a` chose that over failing a
    child's session write forever with `23505` (availability over confidentiality, bounded by the
    sequencing rule above). TEN-1 1d's verdict is therefore still **`LEAKS`**, and `db:verify` proves
    it. ⚠️ **Its price:** the resulting cross-household `entries.movement_id` **aborts the
    household-deletion procedure** (`23503`, measured), so `docs/runbooks.md` pre-flight (d) carries a
    repair step. **Two of 1d's three defects ARE closed by `TEN-2b`:** a session write the seam
    refuses now leaves its row in the **caller's own** namespace (garbage, not a cross-tenant write),
    and the other household's Today card can no longer render it — `seedProgram` resolves the global
    namespace only and **refuses** loudly instead. ✅ **The surviving-row primitive is gone (LEGACY-1, 2026-11-21):**
    it was `logStrengthSession` running find-or-create _before_ the write core's in-transaction
    profile resolve; that DAL function is deleted, and the write core with it (LEGACY-1 C2b). The live creator, `newItem`, creates in one
    transaction and refuses before it inserts. `TEN-2b-1` closed as overtaken. ⚠️ **This said "the rate limiter is wired to the gate login only, so a gate-code
    holder can still mint unbounded `movements` rows of chosen text" — that is false as of AUTH-1 1d,
    in the SAFE direction, and leaving it would tell a reader a live minting primitive exists.** The
    gate and its limiter are deleted; every mutation now goes through `enterMutation`, which checks a
    household-scoped session and then a per-principal limiter. So minting requires an invited account
    with a membership, and is rate-limited per person. After `TEN-2b` such rows land in that
    account's own household rather than the shared catalog. Verdict and evidence:
    [the plan](../docs/plans/ten-1-household-scope.md) → _"1d as built — the catalog verdict"_;
    `TEN-2b`: [its plan](../docs/plans/ten-2b-scoped-movement-lookup.md).
  - The one other deliberately unscoped read is `reportScopeMiss`'s **existence-only** probe (ADR
    0006 obligation 3): it returns `void` and is how the miss path tells `cross_household` from
    `unknown_resource`. Both exceptions are enforced as an allowlist with a reason per entry, not as
    prose — `apps/web/lib/dal/scoped.test.ts`.
  - ✅ **Scoping IS authorization at the household boundary, since `AUTH-1` 1c-4 (2026-11-03).**
    ⚠️ This block said the opposite — _"before `AUTH-1` the principal is a shared access code … it
    does not prove the requester is who they claim"_ — and that was true until the resolver became
    membership-derived. `getHouseholdScope()` reads the Clerk principal's `household_members` row
    now, so one household's data is unreachable from a request by anyone who is not a member of it,
    and TEN-1's _consistent scoping_ became authorization without a call site changing.
    ⚠️ **At the household boundary only.** Inside one household there is still no per-profile
    authorization and there is not meant to be: profile tiles are a UX switch, not a security
    boundary (AGENTS.md). The shared access code is also still shared and still unrevocable; `1d`
    deletes it.
- **Accepted residual: a write's day window takes "today" from the client's `tz` cookie** _(the
  maintainer, 2026-11-19; found by `V1-9b` B2's security lens)_. Every write bounded by the writable
  window (today and yesterday; today only for Clear this day) reads today through
  `getActiveLocalDay()`, and the zone is whatever valid IANA name the request's cookie names. So a
  crafted POST widens its window by one date (briefly two): three consecutive dates (briefly four)
  instead of two for a today-and-yesterday write, and two (briefly three) instead of one for Clear
  this day. Always only inside the caller's **own** household: the household boundary above is unaffected. It has held since V1-6c
  (#50). Accepted, not mitigated: the window is a product rule about which days are editable, not an
  authorization boundary.
- Public/URL/API IDs are **UUIDv7** (non-enumerable → anti-IDOR).
- **Middleware is NOT the auth boundary** (CVE-2025-29927) — the real checks live in the DAL, on
  every read and write. Keep Next.js patched.
- **A recent sign-in is one check, `hasRecentSignIn()`** (`apps/web/lib/dal/session.ts`), for acts an
  old session should not be enough for: inviting an adult, admitting a family, asking for a deletion.
  No page uses it yet (`JOIN-1`, [plan](../docs/plans/beta1-join.md) J5). It asks Clerk whether a
  sign-in finished in the last 10 minutes; a caller may ask for less, never more.
  - **What it proves:** someone completed a sign-in in this browser that recently or, once the session
    records a second factor, passed that factor, however old the sign-in. It stops an old or stolen
    session only while that session cannot add a sign-in method or a second factor of its own.
  - 🔴 **What it does not prove: who is holding the phone.** Google may sign back in with one tap, so
    an athlete with an adult's unlocked phone can pass it. It is not an authorization either: the
    caller still checks the session, the role and the household.
  - **It fails closed.** No session, no keys, a throw, and a missing or malformed age are all "not
    recent", and so is a session opened by impersonation or by a Clerk Agent Task. Clerk calls this
    option a public beta, "not recommended for production use"; it is used because a change in how the
    SDK reads the claim refuses people instead of letting them through. The tests run Clerk's own code
    on token claims, so an update that changes that fails them.
  - ⚠️ **Clerk's server writes the age, and no test sees a change there.** Only the runbook's 11-minute
    check does.
  - **It rests on Google being the only sign-in method, with no second factor offered.** Checking the
    claim, and what to do before adding either: [runbooks](../docs/runbooks.md) → "Check the recent
    sign-in claim".
- **An off-site `redirect_url` on `/sign-in` is refused by Clerk's script, not by our code.** Anyone can
  type one. Checked on development, 2026-12-29: `https://example.org/`, opened while already signed in,
  and `//example.org`, opened signed out and then signed in. Clerk's script refused both, and both ended
  on `/p`. Clerk's script floats, so no test here sees a change. The one address the app writes itself comes
  from a fixed list (`apps/web/lib/sign-in-return.ts`).
- **The test session bypass is an authentication bypass in production code, contained three ways.**
  `E2E_SESSION_BYPASS_USER_ID` makes `getCurrentUser()` (`apps/web/lib/dal/session.ts`) return a
  synthetic principal before Clerk is asked, so the Playwright smoke and `screenshot:ephemeral` can
  reach session-gated pages with no Clerk keys. It must never arm anywhere real:
  1. **Two refusals at boot, not per request** (`apps/web/lib/env.ts`, `BYPASS_PRINCIPAL`). The
     module throws on import, so a mis-wired deployment fails its build instead of promoting with
     the bypass armed:
     - the value must **equal** the committed fixture `E2E_SESSION_BYPASS_USER`
       (`packages/shared/src/seed-ids.ts`), never a real Clerk id and never an unbounded string;
     - the process must be a **local throwaway harness**: no `VERCEL` / `VERCEL_ENV`, and a
       `DATABASE_URL` whose host is local (`isLocalDbHost`, `packages/shared/src/db-environment.ts`).
       The database check is the primary one, because Vercel's system variables can be switched off
       per project, and would then pass silently.

     Neither refusal sits behind `SKIP_ENV_VALIDATION`, so that one variable cannot switch both off.

  2. **One decision, frozen at module scope**, so the boot check and every later answer are the
     same evaluation.
  3. **Containment, pinned by a test** (`apps/web/test/bypass-is-contained.test.ts`):
     - in `apps/web` the raw variable is named only in `lib/env.ts` and the two harness injectors
       (`scripts/e2e-local.ts`, `scripts/screenshot-ephemeral.ts`), and only `lib/dal/session.ts`
       calls `sessionBypassUserId()`;
     - it is **disarmed** in one place only: `playwright.config.ts`'s signed-out `webServer` sets it
       to `''`, which counts as unset (the `DISARMS` category: one mention, empty-valued, and the
       entry's parsed `env` is exactly that one key, with `reuseExistingServer: false`);
     - across `.github/workflows/`, only `ci.yml` names it, exactly once, as a step-scoped
       `key: value` entry whose value equals the committed constant.

  ⚠️ **What the pin does not see:** what the Playwright step around that one line does. A workflow
  change to that step is reviewed as a security change.

  4. **It also makes every sign-in count as recent** (`hasRecentSignIn()`, above), since a test login
     has no Clerk session to age. The same test pins that `lib/dal/session.ts` reads the bypass
     exactly three times.
  5. **Its last effect: the household athlete cap.** While armed, `householdAthleteCap()`
     (`lib/dal/session.ts`) raises the cap `createAthlete` passes to the writer from
     `MAX_HOUSEHOLD_ATHLETES` (25) to `E2E_HOUSEHOLD_ATHLETES` (100), so the e2e household has room
     for retries (`docs/plans/td-e2e-athlete-slots.md`). It rides the containment above, adding no
     switch of its own. The same test pins that the cap is chosen only there, passed only by
     `createAthlete`, never as a literal, and that the e2e value is named in three files. The writer
     refuses a cap that is not a whole number of at least 1, so `NaN`, `0` or `Infinity` cannot remove
     the quota. ⚠️ It does not bound a LARGE whole number: the cap's one source is the session
     module's choice, pinned above, which is where a too-large value would be caught.

## Sensitive data

- **Bodyweight** is privileged, for every profile: never returned to anyone outside the household,
  never logged, and never included in the LLM/MCP payload unless a scoped, explicit purpose requires
  it. No **access** rule here branches on age (`ID-1` keep-open item 5). _(Reworded with the
  maintainer, 2026-11-19.)_
  - **In the app**, anyone signed in to the household may see it.
  - **The export** goes to the household's owner logins only. The authority is the membership row's
    role, read once by `getHouseholdScope()` and narrowed by `ownerScope()` in `buildExportEntries`;
    `isOwnerOf` on `loggedMonths` makes a scope cast past that narrowing read zero months (`db:verify`
    plus mutation 610). It reads no column, so it is not a database-side check. "Owner" is every login
    a correction bound as owner, not necessarily one person. An adult athlete's access to their own is
    `ID-1`'s question.
  - **A future product rule, recorded for `ID-1`:** any feed or sharing feature never shows a child's
    bodyweight; an adult may choose to publish their own.

## Input

- zod at every trust boundary; whitelist mutable fields (`zod .pick` — no mass assignment).
- Drizzle parameterized queries only (no `sql.raw` / string interpolation). No `dangerouslySetInnerHTML`.

## Injection (XSS) and CSRF

**The sinks, and what makes each safe — weakening any of these is a review finding.** The rule is
not "don't use `dangerouslySetInnerHTML`": there is one legitimate use (`theme-provider.tsx`'s inline
no-flash script, React's only supported way to emit inline script text), so the question is always
what _reaches_ a sink, never whether the string appears.

- **The one `dangerouslySetInnerHTML` is a build-time constant.** No interpolation, no prop, no DB
  value, no translated string may reach it.
- **The CSP is nonce-based and per request** (`buildCsp()` in `proxy.ts`):
  `script-src 'self' 'nonce-X' 'strict-dynamic'` (plus `'unsafe-eval'` **dev-only**, for React's
  stack traces), and `style-src 'self'` with `'unsafe-inline'` **dev-only** and the nonce in prod.
  **`'unsafe-inline'` never appears in `script-src` at all.** Two traps worth knowing before reading
  a header dump: under CSP3 a nonce makes a sibling `'unsafe-inline'` **inert**, and
  `'strict-dynamic'` makes **host allowlists in `script-src` inert** — so a host added there is
  ignored rather than trusted, and _removing_ `'strict-dynamic'` silently activates every host
  beside it.
- **No URL is user- or DB-controlled.** The first one that is needs a scheme allowlist
  (`javascript:`, `data:`, `vbscript:`).
- **Generated source guards its own interpolation**: `scripts/generate-privacy-notice.ts` emits TSX
  from Markdown and rejects backticks and `${`.
- **Absent by design, each a finding the first time it appears:** Markdown→HTML rendering, rich text,
  SVG or any file upload, a templating engine, `eval` / `new Function`.

**CSRF — no tokens, deliberately. Three layers cover the current surface:**

| Shape                                     | Protected by                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Server Actions** (every mutation today) | Next's built-in **Origin-vs-Host** check. `experimental.serverActions.allowedOrigins` is **unset**; adding an origin is a finding.                                                                                                                                                                                                                                                   |
| **Route Handlers**                        | 🔴 **Nothing** — Next's check does not extend to them. Three today, all `GET`: the export (`app/p/[profileId]/export/route.ts`), which moves a rate-limit counter, safely because the count comes after its profile check, a how-to (`app/programs/how-to/[optionId]/route.ts`), and the items a day's extra is picked from (`app/programs/items/route.ts`). The last two only read. |
| **Cookies**                               | 🔴 **Two layers and a vendor default, not three — see below.** This app sets exactly one cookie now (`tz`), and it is Clerk's cookies that carry the session.                                                                                                                                                                                                                        |

🔴 **The cookie row, honestly, after AUTH-1 1d.** The row used to read
`SameSite=Lax + httpOnly + secure in prod (app/gate/actions.ts)` and claim three layers. All of that
described the gate's cookie, which is deleted. What is true now:

- **This app sets exactly one cookie: `tz`** (`components/layout/tz-sync.tsx`), as
  `path=/; max-age=…; SameSite=Lax` — deliberately **neither `httpOnly` nor `secure`**, because a
  CLIENT writes it. It carries a timezone string and no credential.
- **The session cookies are Clerk's**, and `SameSite` is what the row's own argument rests on —
  "Lax is what stops a cross-site POST carrying the session". ⚠️ **We do not set it and cannot
  read it from any code pinned from the lockfile.** The installed `@clerk/shared`'s `createCookieHandler`
  (`dist/cookie.mjs`, re-read at 4.50.0) is a pure pass-through —
  `set(newValue, options = {}) { Cookies.set(cookieName, newValue, options) }` — so it does not
  choose the attribute and **cannot answer the question either way**. The caller does,
  and the caller is **clerk-js, fetched from a CDN at a floating major and absent from the lockfile**.
  🔴 **An earlier version of this bullet said the handler "sets no `sameSite`, so the cookie takes the
  browser default".** That conflated "this wrapper sets none" with "nobody sets one", and it is wrong:
  clerk-js's published source sets `sameSite` explicitly — `Lax`, except when partitioned, in a
  cross-origin iframe (which this app's `frame-ancestors 'none'` prevents) or on a listed third-party
  host. ⚠️ That reading is from clerk-js's own repository, **not from anything installed here**, so it
  is reasoning about a dependency this repo cannot pin — which is why the production observation below
  is what settles it.
- ⚠️ **Do not write "`httpOnly` does not apply".** That is true on the custom domain, where clerk-js
  reads the cookies from JavaScript. Clerk's auto-proxy, where armed, forwards the Frontend API's own
  `Set-Cookie` verbatim, with whatever attributes Clerk chooses, which can include `HttpOnly`. ✅
  **It is disarmed on every host** (`proxy.ts` passes `frontendApiProxy: { enabled: false }`, AUTH-1
  1d; `proxy.test.ts` pins the option), so no deployment relays Clerk's cookies through this origin.
  This bullet read as if the `*.vercel.app` alias still did; corrected 2026-11-19.

**So the post-`1d` CSRF story is Next's Origin-vs-Host check PLUS a vendor default — two layers and a
dependency, not the three the row claimed.**

⏳ **OWED, and not yet done: a dated production `Set-Cookie` dump**, capturing **`SameSite`**
specifically (an earlier instruction said to capture `httpOnly`, which would have measured the wrong
attribute and left this claim unsupported). Until that exists, the vendor-default sentence above is
reasoning from source, not observation, and is labelled as such. **Re-verify on any
`@clerk/nextjs` bump, and on any change of custom domain or alias.**

🔴 **`/api/sync` is planned as a `POST` Route Handler and will land outside all of this.** It needs
its own origin or token check. ⚠️ **Corrected 2026-11-01:** this line read _"and `/api/*` is outside
the gate matcher too"_, contradicting the statement at the top of this file. `api` was dropped from
the matcher exclusion at **`AUTH-1` 1a**, so the gate bounce and the security headers DO reach
`/api/*`; what a handler there still owes is its own in-process gate + session check and an
origin/token check, because the matcher is not the boundary. A state-changing Route Handler with no
explicit check is a **P0**. The same applies to any mutation moved to `GET`, which `SameSite=Lax` does not protect.

## Tokens / secrets

- The MCP/REST token is a **separate, org-scoped, least-privilege (reads + one narrow write),
  revocable Clerk API key — NEVER the human session.** Rotation = revoke + reissue. Idempotency is the
  body's `clientId` + a DB `UNIQUE`, not an `Idempotency-Key` header ([ADR 0010](../docs/decisions/0010-api-transports.md) §6).
- **A native app is not that token's consumer.** It acts for a signed-in person, so it calls `/api/v1`
  with that person's Clerk **session** token as a bearer, through the same `getCurrentUser()`; MCP
  resolves its own principal and never widens that function ([ADR 0010](../docs/decisions/0010-api-transports.md) §3).
- Secrets live in Vercel env; only the DAL reads `process.env`; no secret gets a `NEXT_PUBLIC_` prefix.
- **The admit correction holds the Clerk secret key on the operator's machine only**
  (`packages/db/scripts/corrections/admit.ts`, chunk 2w 2w2; its decision and its Clerk port live in
  `packages/db/src/admit/` since the operator Admit screen's PR 1, which no app file imports yet). It is read from the environment for one
  run, never typed on a command line, never stored in CI or the repo, and never printed: a Clerk
  failure reaches the output as its HTTP status and Clerk's error code only. It is **paired to its
  target** before any call, and the target is `DATABASE_URL_UNPOOLED` alone (no fallback to the pooled
  string): production's `sk_live_` key runs only against production's exact pinned direct host, through
  the erasure pin's checks (no `host` override in the URL or `pg`'s environment, TLS). An `sk_test_`
  key refuses every spelling of production (its pooled `-pooler` host, a trailing dot) and runs only
  against a local database or a remote one that passes the same checks, the rehearsal host included.
  A dry run builds no Clerk client at all, and the client runs with Clerk's telemetry off. What it sends Clerk is the invited address and nothing else. Procedure: [runbooks](../docs/runbooks.md)
  → "Admit a family".

## CI / Actions secrets

- **`CLAUDE_CODE_OAUTH_TOKEN`** (a Claude subscription token from `claude setup-token`) is held only by
  `.github/workflows/claude-review.yml`, which runs **only when a writer comments `@claude review`**
  on a PR. Its `review` job starts only when a `gate` job (no checkout, no action) sees the secret
  set; while it is unset (dormant) a comment gets a notice: no PR checkout, no model, no
  installer. Rotation:
  [runbooks.md](../docs/runbooks.md) → "Rotate a secret".
- The job that holds it runs the model with a **read-only** GitHub token (the action writes that
  token where the model can read it). The model can read the workspace and edit one file: no shell,
  no network. Reads outside the working directory are refused by `blockReadsOutsideWorkingDirectories`
  (probed on the pinned CLI), which closes `/proc/*/environ`, where the OAuth token lives. Posting happens in a separate job with no model and no PR code.
- The PR head is **data**: SHA-pinned, symlinks off, PR-authored agent config renamed `*.pr-data`,
  never installed or run (`.github/scripts/review-prefetch.sh`). The prefetch **fails closed** if the
  base branch carries `.claude/settings.local.json`, `.mcp.json`, or a `.claude/settings.json` with
  anything but the **hash-pinned** copy whose hooks no-op under CI, because the model job would load
  them. The action re-fetches that config from `main` mid-run, so the job also withholds the review if
  what the CLI loaded differs from what was guarded, including a config file that is new on `main`.
- **The pinned hooks** (`PINNED_HOOKS`): `guard-main-checkout.mjs`, `guard-process-kill.mjs` (DX-18 1b),
  `guard-hook-skip.mjs` (2026-11-21), `guard-verifiers.mjs` (2026-12-18) and `session-context.mjs`. Each must exit under
  `CI`/`GITHUB_ACTIONS` before doing anything; the kill and hook-skip guards load the lexer (from
  `guard-main-checkout.mjs`) and the shared wrapper walk (`shell-commands.mjs`) only after that exit,
  by a dynamic `import()`, so no imported code runs in the job. The guards are `PreToolUse` **Bash** hooks, and the
  model job has no shell, so they would not fire there even without the exit. The worst a broken
  kill guard could do outside CI is deny or allow a local `kill`; it reads stdin and writes one JSON
  decision, with no network, file write or subprocess. `guard-verifiers.mjs` is the exception on
  both counts: it is also registered for the edit tools, so the model job could start it: its
  registration's shell test skips it under CI, and it also exits on its first statement, before any
  import. Outside CI it starts `gh`, `git` and
  `python3` (the board's `board.py`), each with an argument array and no shell.
- **Accepted residual:** the pinned action installs the Claude CLI with `curl … | bash` inside the
  step that holds the token, verified only against a checksum from the same host. The action SHA does
  not pin that download. It is the vendor that issued the token, so it is accepted, not mitigated.
  The mitigation, if ever needed, is a secret-free prior step that fetches the binary against a
  committed sha256 and passes `path_to_claude_code_executable`; that closes it only if the CLI also
  does not update itself at run time (unverified at the pinned SHA: check at activation, runbook step
  6). The installer runs only while the workflow is active (the `gate` job skips it while dormant). It
  cannot write to the pnpm cache `migrate.yml` restores (the chain the `signin-drift.yml` residual below
  spells out): the workflow runs only on `issue_comment`, and GitHub
  [gives that event read-only access](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)
  to `main`'s Actions cache unless the workflow or a job sets a writing `cache-mode`. A `claude-code-action` bump is its own PR and
  is re-verified by hand ([runbooks.md](../docs/runbooks.md) → `CLAUDE_CODE_OAUTH_TOKEN`, step 6):
  before merge while the workflow is active; while it is dormant (no secret set), at activation,
  across every pin since the last one read (the runbook's carve-out).
- **Accepted residual: `signin-drift.yml` runs live, unpinned third-party JavaScript on `main`**
  _(the maintainer approved the check, 2026-11-20)_. Its weekly run loads production `/sign-in`, so
  Clerk's CDN script executes in Chromium on a runner whose Actions cache scope is `main`'s, and
  `migrate.yml` restores its pnpm cache from that scope in the job that holds
  `PROD_DATABASE_URL_UNPOOLED`. The chain is hostile Clerk JS → renderer RCE → sandbox escape →
  the runner's cache token → a poisoned entry `migrate.yml` restores. **The boundary is Chromium's
  sandbox** (`chromiumSandbox: true` in `playwright.drift.config.ts`, plus the workflow's sysctl
  step); the production CSP's `connect-src` confines where page script can connect, and the drift
  job itself saves no cache. It reopens if that sandbox can no longer be enabled on the runner. The
  narrower close, if ever wanted, is dropping `cache: pnpm` from `migrate.yml`.
- **Accepted residual: a forged full-proof marker narrows one main run's mutation proof**
  _(DX-18, [plan](../docs/plans/dx-18-affected-mutations-on-main.md) D3)_. CI's `mutations-marker`
  job restores a commit id from `main`'s Actions cache scope, which any writer named above can also
  write, and a push to `main` runs only the mutation patches changed since that commit. The job holds
  no permission, checks nothing out and has no secret, so a forged entry that takes it over gains
  only the string it passes on; the job that consumes it re-checks the shape, that the commit is an
  ancestor of `HEAD` and no more than 36 hours older, or every patch runs. A forger can name the tip
  itself, which also stops the nightly from running every patch (it skips when the tip has already
  passed). So the bound is the triggers, not the nightly: a push whose changes since the marker touch
  `packages/db`, `packages/shared`, the dependencies or `.github` runs every patch (catalog data and
  inert `.github` files aside). A pull request that touches the database layer also runs the proof
  before its merge (not a required check, so the shipit is what holds it); one that changes only the rest of
  `packages/shared`, another package's manifest or tsconfig, or a `.github` file the proof does not
  run does not ([plan](../docs/plans/dx-18-mutations-on-database-prs.md) D2), so `main`'s run is its
  only proof, and the migration and the deploy do not wait for it. The worst case: a burst of merges
  coalesces, the dropped run was that change's, and a forged marker names its commit, so only the
  nightly proves it; a second forged marker naming the tip stops that too, until the next change that
  runs every patch.
  `db:verify` itself still ran on the pull request.
- Threat model and both panel rounds: [DX-1 plan](../docs/plans/dx-1-claude-review.md).

## API shape

- `/v1` prefix; RFC 9457 Problem Details error shape; cursor pagination with a max limit. How the
  typed results map onto statuses and Problem Details: [ADR 0010](../docs/decisions/0010-api-transports.md) §6.
- **Wrong household is a 404, not a 403 — and that is a rule about the id, not about the surface.**
  **403 only for an id inside the caller's own household that its scope does not permit; 404 for
  everything else**, on every surface. A least-privilege household-scoped token knows nothing about
  ids outside its household, so a 403 there is the same existence oracle as on a page — on the one
  surface whose output reaches an LLM. RFC 9457 wants a precise status, and that is the only case
  where precision leaks nothing. Human-facing surfaces (page, Route Handler, Server Action) must make
  "wrong household" and "no such id" the same answer, because an id an attacker holds came from a
  leak and 403 confirms the leak is live. Reasoning:
  [ADR 0006](../docs/decisions/0006-household-addressing.md) → "What a wrong-household request
  returns" — **Accepted: option A (session-only)** _(the maintainer, 2026-10-07; #252)_, and
  TEN-1's `db:verify` matrix is what proves the answer is the same for a wrong household as for an
  unknown id.
- **The 404 rule carries ONE explicit exception, and it is a different rule rather than a hole in
  this one** (ADR 0006 → "Forward compatibility", requirement 3). **An explicitly PUBLISHED resource
  answers `200` to a caller with no session.** Everything else 404s. Written here now, while nothing
  is published, because amending a security rule later — under pressure from the feature that needs
  it — is how the rule quietly becomes "whatever the feature does":
  - "Published" means a **deliberate projection a household chose to publish**, in its own
    unauthenticated namespace, with its own DTO. It is never a household-scoped resource reached
    without a scope, and never an existing route answering 200 because a scope failed to resolve.
  - The isolation rule is therefore **"no cross-household access except through an explicitly
    published projection"**, with the unpublished case proved exactly as strictly as before — which
    is the phrasing TEN-1's proofs already use, so a future `PUB-1` / `SHARE-1` / `SOCIAL-1` /
    `COACH-1` extends them instead of rewriting them.
  - **Nothing is published today.** No row above is in Beta 0, and this clause authorizes none of
    them.

## Transport / headers

- HSTS, nonce-based CSP (middleware), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: same-origin` (`REFERRER_POLICY`), `Permissions-Policy` (camera, microphone,
  geolocation off; no `browsing-topics`, because Chrome removed the Topics API, a current Chromium
  flags the name as unrecognised, and no other engine shipped it). **`same-origin`, not
  `no-referrer`, because** under `no-referrer` every browser (Fetch, "append a request `Origin`
  header") sends a native form POST with `Origin: null`, even to this site, and Next's Server Action
  check refuses it, so a server-action form tapped before hydration did nothing (four routes; the day page's closure-wrapped forms always waited for hydration). `same-origin` still sends no
  referrer to any other site. That holds only while **no same-origin path relays to a third party**:
  Clerk's frontend-API relay stays disarmed (pinned in `proxy.test.ts`), there is no Sentry
  `tunnelRoute` and no external `rewrites()`. Adding any of them would forward a `Referer` naming an
  athlete page. Sentry also drops `referer` (`lib/sentry-scrub.ts`). `strict-origin` was rejected:
  it fixes the bug but sends our origin to every cross-origin request. ⚠️ **No credential cookie is set by this app** — the
  only one it writes is `tz`, deliberately neither `Secure` nor `HttpOnly` because a client writes it;
  the session cookies are Clerk's (see Injection / CSRF).
- **CORS closed** — the LLM calls server-to-server, so no browser origin needs opening.

## Privacy (minors)

**The review this section used to defer has been done: [docs/privacy/](../docs/privacy/) (PRIV-1,
2026-10-07).** This section states the rule; it does not restate the findings.

- **The deferral's own trigger fired.** This section previously read "**No child accounts, no
  third-party sharing** — this is what keeps COPPA deferred; changing either triggers a privacy
  review." Child accounts are still out. **"No third-party sharing" was never true of the running
  system** — Neon, Vercel, GitHub Actions, Sentry and Upstash each receive a slice today, and Clerk
  and Google join at AUTH-1. So the trigger had fired, and the review is what discharges it rather
  than the sentence. (2025 FTC COPPA amendments: compliance by 2026-04-22.) COPPA governs children
  under 13. The rule since 2026-12-16 is that only adults hold accounts and every athlete is 13 or
  older. Whether that rule is enough is for a legal read, which is pending; this file does not
  claim compliance.
- **The 13+ statement: decided 2026-12-16; setup writes it since 2026-12-23 (13+ PR 5), but no route
  mounts setup yet** (Beta 1 gate 1;
  the spec's D18 and Delta 10, which replaced the signed consent form). An adult who sets up a
  household ticks "I'm 18 or older, and everyone I add will be 13 or older"; without the tick nothing
  is made. The version ticked and the time are stored on the adult's membership
  (`household_members.audience_statement_version` and `audience_statement_at`, migration `0037`), and
  nothing in the app reads them. Joining a household is not built; it will ask for the same tick. **The
  gap:** households created before the tick ships
  get none, so their adults have no 13+ statement on record (today only the maintainer's own
  household); the `create-household` correction still binds an adult without one, until 13+ PR 5b
  makes it refuse. Nor does an adult attached by the `household-claim` correction before the in-app
  join ships; that gap closes with the join screen for every by-hand bind but a restore's: a
  restored household's owner is bound back by hand and has none on record, for good.
  No signed form exists, and no birthday or age
  is asked: an athlete is only "13–17" or "18 or older". An under-13 athlete the operator learns of
  is erased through the existing erasure path, and the household's admin is told. These are the
  facts of the process. **Nothing here says it is legally sufficient**; that is `notice.md` → About
  this notice's one copy.
- **Data minimisation and a defined retention/delete path remain the rule.** The path now exists:
  [runbooks.md](../docs/runbooks.md) → "Delete a household and everyone in it".
- **Pointers, not copies** — one owner each, because this list had already drifted:
  - what is stored, every processor, retention, residuals →
    [data-inventory.md](../docs/privacy/data-inventory.md)
  - what we tell people → [notice.md](../docs/privacy/notice.md)
  - **"not legal advice"** → `notice.md` → About this notice. **One copy, there.** Bodily
    measurements of minors may be treated as health data under some laws; that question needs a
    lawyer and is not settled anywhere in this repository.
- **Re-review when** a new processor appears, a retention window changes, a new kind of personal data
  is stored, sign-in goes live, or anything becomes publicly visible. The standing engineering trigger
  is `AGENTS.md`'s privacy lens + `review-pr` rubric dimension 10; the deltas specific to this app are
  in `data-inventory.md`'s header.
- 🔴 **Personal data is committed to this public repository** — two minors' given names across ~50
  files, and log-row identifiers with weigh-in timestamps. Inventoried in `data-inventory.md` §9;
  the fix is `OSS-1`, a **Beta 0 blocker**. A rename is not a removal: `git log -S` still finds it.

## Logging

- Never log tokens, secrets, PII, or bodyweight. Audit sensitive/mutating actions (actor, action,
  resource, timestamp), kept separate from the data.

## Rate limiting

- `@upstash/ratelimit` (sliding window), keyed on the Clerk principal, never an IP or a caller-supplied id
  (`apps/web/lib/rate-limit.ts` has the numbers):
  - **every mutation**, through `enterMutation`;
  - **the zip export**, through `checkExportLimit`, checked after the route's session and profile
    checks, so only an export of the caller's own household's profile is counted;
  - planned for `/api/sync` and the LLM-facing API.
    In-memory counters don't work on serverless. This section is the one statement of what is limited;
    other docs point here.
- ⚠️ **"auth" was the first item on this list and is deliberately gone (AUTH-1 1d).** It meant the
  gate login — an unauthenticated password oracle, the one surface where a limiter was the primary
  control. `1d` deletes it. Sign-in is now Clerk's, so the brute-force surface and its limiting are
  the vendor's, not ours: **this repo rate-limits nothing on the authentication path.** State that
  rather than implying coverage we do not have.

## Supply chain

- Commit the lockfile; CI uses `--frozen-lockfile`; Dependabot with a cooldown / min-age
  (post-Shai-Hulud); minimize dependencies.
- **A `high` or `critical` advisory in the PRODUCTION dependency tree fails the build** (SEC-5,
  [plan](../docs/plans/sec-5-verify-in-ci.md)); this is the one statement of the rule. **Scope** is
  the `--prod` tree only, the **threshold** is `high`, and the **trigger** is every pull request and
  every CI run on `main` (a burst of pushes coalesces to at most two, each auditing the whole tree) — `pnpm audit:check` in `ci.yml`'s `quality` job, the same command local
  `pnpm verify` runs, so there is one definition and not two. The dev tree is deliberately **not**
  gated: it holds a `high` whose patched version was never published, so gating it would wedge `main`
  with no edit that unwedges it ([tech-debt](../docs/tech-debt.md)).
  - **Enforced** by `check-audit.mjs`, which also fails when it **could not check** — an unparseable
    or incoherent report, or a committed setting that disarmed the audit. The only lenient case is an
    unreachable registry on a PR that changes no dependency input, which warns: a registry outage must
    not be a merge outage. It is never lenient on `main`. The guard's header has the mechanics.
  - **The one escape that keeps the gate green is a reasoned, expiring exception** (SEC-5c,
    [plan](../docs/plans/sec-5c-advisory-exceptions.md)), only when **no fix is published**: an entry
    in `.github/audit-exceptions.json` naming the advisory, its module, `high` (a `critical` is never
    exceptable), every reported path, the exposure reasoning, and dates no more than 30 days apart,
    `added` never in the future. It fails when it expires, when it excepts nothing, or when a listed
    path is no longer reported, and every run that uses one prints a warning naming it. Renewing is a
    reviewed PR that re-checks that no fix exists, and **any diff to that file is itself a review flag**
    (CI runs the PR's own copy of the guard). Otherwise the escape is to fix it, re-classify the
    dependency as dev if that is honest, or merge red. An advisory's `patched_versions` is never
    evidence that a fix exists — pnpm infers that field, and this repo's own `braces` high names a
    version that was never released.
- **Every GitHub Action is pinned to a full commit SHA with a bare `# vX.Y.Z` comment** (SEC-2,
  [plan](../docs/plans/sec-2-pin-actions.md)); this is the one statement of the rule. A tag can be
  moved by whoever controls it, and `migrate.yml` holds the prod DB credential. Nothing may follow the
  version, because Dependabot rewrites the comment only when it ends with it.
  - **Enforced** by `check-action-pins.mjs`: offline in `pnpm verify` (`actions:check`) and on every CI
    run, plus `--resolve` in CI's `quality` job when a workflow changes (the step says exactly when).
    `--resolve` requires each SHA to **equal** its version tag's commit in the canonical repo. A fork's
    commit is reachable through the parent's path, so a SHA that merely exists proves nothing.
  - **Residual risks:** a remote composite action can still pull its own actions by tag; pinning only
    freezes them at that commit. CI runs the PR's own copy of the guard, so it catches mistakes, not a
    hostile author (deliberately crafted YAML can also get past its line scanner): **a diff touching
    the guard, its step, or a workflow's YAML in an unusual shape is itself a review flag**.
- **The bundle-size guard is PR-controlled too** (PERF-1 (b), [plan](../docs/plans/perf-1-bundle-size.md)):
  `check-bundle-size.mjs` and its two `ci.yml` steps (the base's build, then the check) all run as
  the PR wrote them, the same residual the pin checker accepts, so **a diff to any of them is a review
  flag**. The base's build runs the base's code (`main`, or a stacked PR's parent branch), which CI already
  runs on its own pushes, with no new
  permission or secret. Whether the build runs is not the PR's to decide: `run_build` comes from the
  base's copy of `changed-scopes.mjs`.
- **The Server Action check** (`check-server-actions.mjs`,
  [plan](../docs/plans/dx-21-action-checker.md)) is the fifth checker `verifiers.yml` runs, and the only
  one that reads the whole tree rather than the diff. It fails when an action could exist where the
  boundary tests do not look. It reads the **PR's** list (`apps/web/test/server-actions.json`) as data,
  since `main`'s would be red on every PR that adds a module, so the list and the tests it feeds are
  verifier paths; the configs they load under are not _(maintainer, 2026-12-22)_. It stops an omission or a shortcut, not a deliberate disguise
  (a module name assembled at run time), and it says nothing about actions inside a dependency. A
  Babel config is red wherever it sits: `next build` would apply it and the tests would not.
  ⚠️ `verifiers` has been enabled since 2026-12-18 and is **not yet a required check**: a change to one of
  these paths is held by its waiting run, the `verifier-change` label and the maintainer's own merge,
  and GitHub itself would let it merge.
- **Enabled under an Actions policy since 2026-12-18; not yet a required check.** GitHub blocks
  `pull_request_target` on public repositories by default since 2026-12-02, so every `verifiers` run
  from its merge until then failed before its first job. The maintainer's Actions policy now allows the
  trigger for exactly `verifiers.yml` and `verifier-label.yml`, and `verifiers` runs; on a verifier change it
  waits on the `verifier-change` environment. It joins "Protect Main" only after its five probes have run; until
  then the only required diff gate is `quality`, which runs the PR's own copy of each checker. The
  next two bullets say what each does.
- **The PR diff checkers also run from `main`'s copy** (`verifiers.yml`,
  [plan](../docs/plans/dx-verifier-integrity.md)). The feature-guide, catalog, status and
  hold-the-bar checks in `quality` run as the PR wrote them; `verifiers.yml` runs `main`'s copy of
  each against the PR's tree, read as data, so a PR that edits a checker no longer grades itself. A PR
  that touches a path in `.github/verifier-paths` (every workflow, guard and hook; not the package
  manifests, whose commands are pinned: the "commands" bullet below), or carries a skip label, waits on the `verifier-change` environment for the
  maintainer's approval; the run re-reads the head and labels after it, and fails on a moved head.
  - **Why its `pull_request_target` is safe, and what it must never gain:** it runs no file from the
    PR (no checkout of the PR, no install, no `pnpm`/`npx`, no setup-node), holds no secret and only
    read permissions, writes no cache or artifact, puts no `${{ }}` in a `run:` line, and prints
    every line from the PR (git's own messages about its paths included) inside a random
    stop-commands window. Git reads the PR's tree with no system or user config, symlinks checked
    out as text, and attributes from the base, set before the checkout (`verifier-lib.sh`).
    `run-base-verifiers.test.sh` holds the workflow to an allowlist of keys and expression lines,
    checks that main's five checkers (and what they import) start only `git` and load only Node
    built-ins and their own files, and that the scripts run only main's copy. The workflow, the
    scripts and the checkers are all verifier paths.
  - **Accepted residuals.** It is an integrity check for an agent acting in good faith, not a
    boundary against the account it acts as: every agent acts through the maintainer's GitHub
    account, which can approve `verifier-change` and holds "Protect Main"'s admin bypass
    (`bypass_mode: always`), kept until the agents move to their own GitHub identity
    _(maintainer, 2026-12-17)_. Unverified until the probes in the plan run: whether a
    same-named `verifiers` job from a PR's own new workflow satisfies the required check, and that a
    cancelled run leaves `verifiers` waiting rather than skipped. `pull_request_target` can restore from
    `main`'s Actions cache but not save to it, unless the workflow sets a writing `cache-mode`, so it
    does not feed the `migrate.yml` cache chain above; this workflow saves and restores no cache, and
    the lint refuses both a cache step and `cache-mode`. Also unverified: whether a
    `verifiers` check run or commit status a PR's own workflow creates through the API
    (`checks: write`, `statuses: write`) satisfies the required check. Concurrency group names
    cannot be reserved, so any workflow can join `verifiers-<n>` and cancel its run: a denial of
    service, never a pass, if probe 3 holds.
- **A verifier change is labelled by CI, and a local hook keeps agents from merging or
  approving it** ([plan](../docs/plans/dx-verifier-label-and-hook.md)). The hook does not need either
  workflow: it reads the PR's changed files itself, so an unlabelled verifier PR is still refused.
  - `verifier-label.yml` is the second `pull_request_target` workflow, and the one with a **write
    token** (`pull-requests: write`): it adds `verifier-change` to a PR whose changed files match
    `main`'s path list. It checks out only `main`, reads the PR only through the API (file names, as
    data, matched by `main`'s `verifier-paths.mjs`), and runs one fixed POST whose inputs are a
    digit-checked number and a literal; no secret, cache, artifact, install or setup step.
    `verifier-label.test.sh` lints it as an allowlist, and both files are verifier paths. A pull request
    whose file list reaches the API's maximum of 3000 is labelled whatever it lists; the hook
    applies the same rule.
  - Every job in the two workflows stops after 10 minutes (`timeout-minutes`, held by both lints), and a
    job cut off is never a pass ([plan](../docs/plans/dx-verifier-policy-followups.md)).
    `run-base-verifiers.test.sh` also fails when any other workflow mentions `pull_request_target`. That
    catches an omission, not a hostile change: it runs in `quality` as the PR wrote it.
  - `.claude/hooks/guard-verifiers.mjs` denies an agent session's merge of a verifier PR without the
    maintainer's recorded approval (and unless it is pinned to the head the hook reads), its review approval, the `verifier-change`
    environment's approval, and the spellings its self-test lists of the calls that would undo the gate (the ruleset, branch
    protection, environments, the two workflows and their runs, the label, writes that move `main`).
  - **Accepted residuals.** The hook is best-effort, not a boundary: a script run by name, `curl`
    with `gh auth token`, `node -e`, an existing `gh` alias or a session started outside this project
    gets past it, as do calls it does not read: a default-branch change, label or environment changes
    through calls not on its list, a command its parser cannot follow (diff review DS4–DS6, C5, C6, C8;
    tech-debt rows). Its integrity check against `origin/main` catches a stale copy, not tampering: an
    agent can edit the main checkout's hook or move its local `origin/main` (plan review R1). A branch's own
    `.claude/settings.json`, or a local or user settings file, can drop the hook (plan review R2, S6; a tech-debt
    row). The one allow path is the board's approval record (`board.py pr <n> approved`), which any
    agent can write (plan review S1) and which names no head, so an approval outlives a later push. The
    boundary for all of them is the agents' own GitHub identity _(the maintainer's call, not built)_.
- **The commands CI runs from the package manifests are pinned** (`check-gate-commands.mjs`,
  [plan](../docs/plans/dx-narrow-verifier-list.md)). The manifests are not verifier paths, so a dependency
  update waits for nobody _(maintainer, 2026-12-22)_. The guard compares their scripts, workspace names,
  pnpm version and install-script list with `gate-commands.json`, which is a verifier path, and refuses
  any manifest key or workspace-file line it does not know, the config files pnpm and npm obey, and a
  committed `node_modules`. `quality` runs it directly after the checkout.
  - **Accepted residuals.** A swapped dependency (an alias, an override, a lockfile edit) can replace the
    program a pinned command starts _(maintainer, 2026-12-22)_. `dependabot.yml`, the diagram check's
    lockfile and the test, TypeScript, Next and Vercel configs are held by review alone; a changed
    `vitest.config.*` can pass the whole suite. `quality` runs
    the PR's own copy, so a diff to the guard, its pin or its step waits as a verifier change. The two migration workflows, and the CI jobs other than `quality`, do not run it.
- **Committed Claude Code settings** (`.claude/settings.json`): stricter than "only hooks that no-op
  under CI". The file is **hash-pinned**, so ANY change, even a CI-no-op hook, fails the review
  workflow until the pin is re-read and updated. See "CI / Actions secrets" above; it is the one
  statement of the rule.
- **Mermaid's ~150 packages run in two places**: CI's `pr-mermaid` job, which holds no secret, and,
  through `.github/scripts/gh-post.mjs` ([plan](../docs/plans/dx-outbound-text-check.md)), a person's
  own machine, beside `gh`'s token, env files and the private-term list. There the checker is started
  under `node --permission`, able to read its own folder only, with `PATH` as its whole environment, a
  30-second limit and the text on stdin; writing, child processes and workers are denied, and
  `check-mermaid.test.sh` proves it on CI's Node. Nothing installs these packages but that job and one
  command in the main checkout, from their own lockfile, with no install scripts. That folder's scripts and
  workspace file are pinned (`gate-commands.json`); its lockfile is not a verifier path. Run by hand instead
  (`pnpm … check`, for a tracked diagram: `docs/lessons.md`), the checker is **not** confined.
  - **Accepted residual:** Node's documentation offers its permission model as a limit on trusted code,
    not as protection from malicious code, so this narrows what a bad package can reach and is not a
    sandbox. A package there can still read the account name, the hostname and the network interfaces,
    and signal the same user's other processes; a Node process that gets `SIGUSR1` opens its debugger
    on a local port. Node 26 denies the network, so it stops there. Node 22 to 24 do not: on those a
    package could send out that and the text it was given (which has passed the term scan and is about
    to be public), reach local services, and through that debugger run code outside the limits. Post
    from Node 26.
