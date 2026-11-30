# ADR 0010 — The API: one server, several transports

**Status:** Accepted _(the maintainer, 2026-11-30)_ · **Date:** 2026-11-30 · **Scope:** later.
**Nothing is built by this ADR**; it fixes the rules now so the contracts written before then do not
foreclose them. Build-time numbers (batch caps, clock bounds, the probe's script) belong to the build
plan. **Backlog id:** `API-1`. **Relates:** [ADR 0006](./0006-household-addressing.md) (404, never
403), [plan.md → SCALE-1](../plan.md#scale-1), [plan.md → v1.5](../plan.md) (the sync route),
[SECURITY.md](../../.github/SECURITY.md) → "API shape" and "Tokens / secrets" (amended with this ADR).

## Context

A native client (iOS / Android) cannot call a Server Action and carries no cookie. The goal is that it
is **a second transport over the same server code**: the same DAL functions, the same writers, the
same zod contracts in `packages/shared`, the same household scope.

Much of that already holds (read 2026-11-30): writes follow `SCALE-1` (a shared zod input, a typed
`{ ok: true, … } | { ok: false, reason }` result, refusals never thrown); the DAL and writers take the
day and zone as arguments, and only `getActiveTimeZone()` reads the `tz` cookie; the principal is one
fail-closed function, `getCurrentUser()` (`apps/web/lib/dal/session.ts`), and the proxy matcher
includes `/api`; the day read is a shared schema (`dayPlanSchema`).

Three things do not, and each gets dearer as more code is written against today's shape:

- **Every logging writer stamps `updated_at` with the server's `now()`.** An outbox delivers edits out
  of order, so server time lets a stale edit win (`docs/tech-debt.md`: set-edit LWW; C6).
- **Only a ✓ carries a `clientId`.** Un-tick, re-tick and change-a-value do not, re-tick needs a
  `hiddenAt` the server issues, and a revive forgets the `clientId` it replaced
  (`day-shapes.ts`, plan D35: _"a transport that can replay old attempts must first keep the replaced
  ids"_).
- **No answer says "your credential is missing or expired".** `TRANSPORT_REFUSALS` answers
  `not_found` for no session. Right for the web, which redirects; a native client must know when to
  refresh its token.

## Decision

### 1. Which transport carries which call

| Kind of call                                                                                            | Web app                                                                  | Native client                                                                                                                    |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| **Reads** (day plan, athletes, programs, catalog, history)                                              | RSC → DAL                                                                | `GET /api/v1/…` → the same DAL                                                                                                   |
| **Logging writes** (✓, change a value, un-tick, re-tick, clear and restore a day, bodyweight, practice) | Server Action → DAL → writer; `POST /api/sync` once v1.5 adds the outbox | `POST /api/sync` only (a tap is a batch of one)                                                                                  |
| **Planning writes** (programs, workouts, weeks, assign, take off, profiles, new item)                   | Server Action → DAL                                                      | `POST` / `PATCH /api/v1/…` → the same DAL. **Online only**                                                                       |
| **Household admin** (invites, roles, deletion) and the **zip export**                                   | Web only                                                                 | Not in v1; the app links to the web                                                                                              |
| **MCP**                                                                                                 | —                                                                        | `MCP-1`'s own household token, resolved by **its own** principal function, never by widening `getCurrentUser()`'s `acceptsToken` |

- **The web app never calls `/api/v1`.** The one exception is the v1.5 outbox calling `/api/sync`.
  **`/api/sync` keeps its name and is part of v1**; a breaking change to it is `/api/v2/sync`.
- **Planning writes are online-only** _(the maintainer, 2026-11-30: "for now")_: they need their refusal
  at the tap. If a client must edit a program offline, §5 has to cover programs.
- **A handler is transport only:** principal → rate limit → zod parse → **the DAL function the Server
  Action calls** → the result mapped to HTTP (§6), through one helper, `apiEntry()` in
  `apps/web/lib/api/`, the twin of `enterMutation` (`apps/web/app/p/mutation-entry.ts`). The
  import-pins guard (`apps/web/test/program-imports.test.ts`) extends: a file under `app/api/` takes
  its **first-party** imports only from `lib/dal`, `lib/api` and `@mat-plan/shared`.
- **Day and zone are explicit:** the day in the path or body, the zone in an `X-Time-Zone` header (an
  IANA name, validated as the cookie is). A missing zone is the schema's refusal (`invalid` or
  `bad_value`), never a silent UTC. A stored zone is `ID-1` keep-open item 4's.
- **No CORS.** Lists that can grow are cursor-paginated with a maximum page size (SECURITY.md).

### 2. Versioning and deprecation

- The major version is in the path. **Inside v1, additive only:** new endpoints, optional inputs, new
  output fields. Clients ignore unknown fields and **treat an unknown `reason` as a generic failure**,
  so the refusal words milestones add stay additive.
- **Breaking** (a field removed, renamed, retyped or made required; a meaning changed) means `/api/v2`
  beside v1 over the same DAL, with `Deprecation` (RFC 9745), `Sunset` (RFC 8594) and
  `Link: rel="deprecation"` on v1, kept long enough for store apps to update (the window is the build
  plan's).
- **A minimum-client-version switch** (426, `upgrade_required`) exists from the first release, so a
  client that writes bad data can be stopped.
- **The contract document is generated** from the zod schemas and snapshot-tested; a non-additive change
  fails outside a v2 PR.

### 3. Native authentication

- **Clerk session tokens as `Authorization: Bearer <jwt>`**, through the existing `getCurrentUser()`.
  Clerk's backend verifies a header token as a session token and `auth()` accepts session tokens by
  default, so no second auth path is expected. **Unverified at the pinned version: a probe is the first
  step of building `API-1`.** If it fails, the fix goes inside `getCurrentUser()`, never in a handler.
- **The probe** runs on a preview from a signed-in browser (`fetch` with the header set from
  `Clerk.session.getToken()`), so no deployment-protection bypass secret is created. It checks the valid,
  missing, expired, tampered, other-instance and cookie-only cases, and what `azp` a native token
  carries. Previews use Clerk's development instance, so **production is re-checked** before a client
  ships, and again on a Clerk major bump.
- **`authorizedParties` stays unset unless the probe shows how native tokens fill `azp`**; setting it
  as routine hardening could lock native clients out.
- **Verify tokens locally** (`CLERK_JWT_KEY`) before `/api/v1` ships, and put a firewall rule on
  `/api/v1`. Without the local key, a token with an unknown key id makes Clerk fetch its key set on
  every request, and the rate limits (keyed on the principal) never see an unauthenticated request.
  That is already true of every route the proxy matches; the API makes it scriptable.
- **`/api/v1` is bearer-only:** `apiEntry()` refuses a request without an `Authorization` header before
  resolving a principal, even with a session cookie. **`/api/sync`** also takes the cookie for the
  v1.5 web outbox, only when no `Authorization` header is sent, with an `Origin` that is present and an
  exact match (missing or `null` refused) and a JSON body.
- **A valid token whose user is in no household** gets 404 on every resource (they hold none), and
  `GET /api/v1/me` reports the membership state, so a client of an erased household clears its copy
  rather than refreshing a token in a loop.

### 4. Read DTOs are shared zod schemas

- Every read an `/api/v1` endpoint returns has its schema in `packages/shared`; the DAL returns the
  `z.infer` type, and the handler returns it through `schema.parse()`, which strips unnamed fields: "a
  minimal DTO, never a raw row" becomes code.
- **A component never assembles a DTO** from rows or other DTOs; it formats one.
- Retrofit only what an endpoint serves, when it is built. **The general rule waits for `API-1`'s first
  build PR** (a second consumer): _a DTO that leaves the server, as an `/api` response or as props to a
  client component, is a zod schema in `packages/shared`._ Until then it is preferred, not a gate.

### 5. Edit conflicts and replays on the sync route

**Last-writer-wins on the client's timestamp, for every row a client can write from an outbox** (the
logging writes in §1). Planning writes are online and arrive in order, so server order is edit order;
the stale-tab clobber (C6) is an optimistic-concurrency item of its own.

- **Why the client's clock:** arrival order is not edit order; the tap's time on the device is.
- **Shape:** a client-timestamp column on each such row, written from the request; `updated_at` stays
  the server's audit clock. A write applies when `incoming >= stored`. A timestamp too far in the
  future is clamped to the server's now, so a wrong clock cannot win every later conflict; one too old
  is refused (the bounds are the build plan's).
- **Soft deletes and un-ticks are writes too,** timestamped, and lose to a newer edit. A correction that
  hard-deletes a row a client may still hold leaves a tombstone, or an outbox replay recreates it.
- **A losing write is not a refusal:** `{ ok: true, applied: false, current }`, so the client converges.
- **Every row write on the sync route carries its own `clientId`**, un-tick, re-tick and change-a-value
  included; the server **keeps the ids it has processed or replaced**; and re-tick is reshaped so an
  offline client can send it without the server-issued `hiddenAt`. That is D35's precondition.
- **Replays and `current` are scoped to the caller's household.** `clientId` is globally unique, so a
  lookup by it alone would answer with another household's row to anyone holding a leaked id. Every
  replay lookup filters by the scoped profile, as `writers/bodyweight.ts`'s does today, with a
  `db:verify` proof.
- **Not chosen:** a version counter with `expected_version` (needs a conflict screen); hybrid logical
  clocks or CRDTs (nothing needs causal merge); server time (the defect above).

### 6. Rate limits, idempotency and the error shape

- **One budget per person, whatever the transport:** API writes spend the existing per-user windows
  (`MUTATION_RATE_LIMIT`, `ROW_WRITE_RATE_LIMIT`, `apps/web/lib/rate-limit.ts`); sync spends one row
  write per item and is checked for the whole batch before parsing; API reads get a sibling limiter.
  A batch has an item cap and a byte cap counted as the body is read, not from `Content-Length`.
- **Idempotency:** a UUIDv7 `clientId` per item in the body, a DB `UNIQUE`, `ON CONFLICT`, per-item
  results; a replay returns the identical result. Not an `Idempotency-Key` header (SECURITY.md amended).
- **Errors are RFC 9457 Problem Details** (`application/problem+json`: `type`, `title`, `status`) that
  **also carry `ok: false` and `reason` as extension members**, so the body still parses as the typed
  result. Success bodies are the typed result.

| Outcome                                                                          | HTTP                                    | `reason`                                  |
| -------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------- |
| success                                                                          | 200 (201 on a create)                   | —                                         |
| input refused by the schema                                                      | 422                                     | `invalid` (program) or `bad_value` (row)  |
| no such id, or another household's                                               | 404                                     | `not_found` (ADR 0006: indistinguishable) |
| an id in the caller's own household that its role or token scope does not permit | 403                                     | `forbidden`                               |
| any other domain refusal, present or future                                      | 409                                     | its word                                  |
| missing, expired or invalid credential                                           | **401**                                 | `unauthenticated`                         |
| client below the minimum version                                                 | 426                                     | `upgrade_required`                        |
| batch or body too large                                                          | 413                                     | `too_large`                               |
| over the rate limit                                                              | 429 + `Retry-After`                     | `retry`                                   |
| unexpected throw                                                                 | 500                                     | `error`; Sentry-captured, no internals    |
| a sync batch                                                                     | 200 unless the whole request is refused | per-item results, in input order          |

- **401 for a credential** _(the maintainer, 2026-11-30)_, decided **from the `Authorization` header
  alone, before any id is read**, so it says nothing about any resource; ADR 0006's rule is untouched.
- **403 is SECURITY.md's one exception** (an id inside the caller's household its scope does not
  permit: an owner-only action, a read-only token). Everything else that cannot be seen is 404.
- **`unauthenticated`, `forbidden`, `upgrade_required`, `too_large` and `error` are transport
  envelopes**, not members of `PROGRAM_REFUSALS` or `ROW_REFUSALS`; the shared unions are unchanged,
  and the web keeps answering `not_found` for no session. `TRANSPORT_REFUSALS`' docblock is amended,
  to point here, in the PR that builds `apiEntry()`.

## Keeping this current

This ADR is amended in docs while nothing is built, so it never drifts far from the contracts it will
be built against. The trigger is **a contract being finalized**, not a date:

- **A spec or plan that finalizes a contract** (a milestone's chunk 0, a new action, a new read DTO, a
  refusal word, a table a client writes) checks it against §1–§6. Where they conflict, **one of the two
  changes in the same PR**: the contract, or this ADR by a dated `## Delta <date>` block at the top.
  AGENTS.md (Server conventions → API), [write-spec](../../.claude/skills/write-spec/SKILL.md) and
  [add-server-action](../../.claude/skills/add-server-action/SKILL.md) carry the step.
- **A new domain refusal word needs no amendment** (§6's 409 row covers it). One about the caller
  rather than the resource does.
- **A new table a client writes** names, in its plan, whether §5 applies.
- **Each release's planning** (Beta 1, then the pilot) re-reads this ADR once, when its contracts are
  frozen.

## Consequences

- No code changes now; nothing here is wired, and nothing here may be cited as a gate.
- Building `API-1`, in order: the probe; `apiEntry()` with one read, local token verification, the
  import-pins extension and the snapshot guard; §5's columns, ids and writers (several PRs, by the
  migration queue rule); `/api/sync` (v1.5's row, built once for both clients); then endpoints
  screen by screen. Most of the cost is §5, which offline pays anyway.
- No new processor (Clerk's native SDKs are the same Clerk). The data inventory changes when a native
  client ships (device copies of minors' data), not with this ADR. Tokens and request bodies are never
  logged or sent to Sentry.
