# mat-plan — Architecture Diagrams

Visual overview of the system — **v0 is built and live on Vercel + Neon; v1 (the generalized activity
model) is in progress** (V1-1). Detail in [spec.md](./spec.md); roadmap in [plan.md](./plan.md); the
v1 schema plan is [plans/v1-1-generalize-schema.md](./plans/v1-1-generalize-schema.md). Diagrams
render on GitHub (Mermaid).

## 1. System architecture (containers)

```mermaid
flowchart TB
  subgraph Client["Client — installable PWA (phone / iPad)"]
    UI["React UI<br/>RSC + client components + shadcn/ui"]
    OUTBOX[("IndexedDB outbox (Dexie)<br/>append-only, per-event UUIDv7")]
    UI <--> OUTBOX
  end

  subgraph Vercel["Vercel — Next.js App Router (Node runtime, Fluid)"]
    RSC["Server Components<br/>(reads)"]
    ACT["Server Actions<br/>(mutations)"]
    RH["Route Handlers<br/>/api/* · /api/sync"]
    DAL["DAL — server-only<br/>auth → household authz → DTO"]
    RSC --> DAL
    ACT --> DAL
    RH --> DAL
  end

  DRIZZLE["Drizzle ORM<br/>pg via PgBouncer pooler"]
  NEON[("Neon Postgres<br/>pooled = runtime · direct = migrations")]
  CLERK["Clerk<br/>household auth"]
  CLAUDE["Claude skills<br/>/retro · /daily-plan"]
  SENTRY["Sentry<br/>server + edge errors only"]
  UPSTASH["Upstash Redis<br/>mutation + export rate limits"]
  GHA["GitHub Actions<br/>migrate.yml"]

  UI -->|"Server Action"| ACT
  UI -->|"RSC render"| RSC
  OUTBOX -->|"background sync"| RH
  DAL --> DRIZZLE --> NEON
  ACT -.->|"auth()"| CLERK
  RH -.->|"auth()"| CLERK
  PROXY["proxy.ts<br/>nonce CSP · clerkMiddleware()<br/>enforces nothing (1d)"]
  UI --> PROXY
  PROXY -.->|"authenticateRequest()"| CLERK
  UI ==>|"AUTH-1 1a: BROWSER egress — clerk-js + sign-in<br/>exact Frontend API origin in connect-src"| CLERK
  RH -->|"CSV export v1 · MCP+REST v3"| CLAUDE
  ACT -.->|"scrubbed errors"| SENTRY
  RSC -.->|"scrubbed errors"| SENTRY
  ACT -.->|"Clerk user id, mutations"| UPSTASH
  RH -.->|"Clerk user id, the zip export"| UPSTASH
  GHA ==>|"prod DDL + seed on every merge<br/>holds PROD_DATABASE_URL_UNPOOLED;<br/>the seed writes reference data only"| NEON
```

⚠️ **This is the containers view, not the egress list.** Sentry, Upstash and GitHub Actions are drawn
now because each receives something, and **GitHub Actions holding the production database credential**
is the edge people miss. But **Vercel is where every value entered actually passes through**, and its
platform logs hold IP + path. The complete, cited list of who receives what is
[privacy/data-inventory.md](./privacy/data-inventory.md) §7, which owns it.

🔴 **`AUTH-1` 1a added the thick `UI ==> CLERK` edge, and it is the only BROWSER→third-party edge in
this diagram.** Clerk was previously drawn as a dashed server-side `auth()` dependency only, which was
the whole picture while `@clerk/nextjs` was not installed. It is now: the sign-in screen is a
browser-side SDK, so once an instance is configured the browser fetches `clerk-js` from the instance's
Frontend API host and talks to it for the sign-in exchange. **Today that edge is dormant** — both keys
are optional and unset, `lib/clerk.ts` renders no provider without them, and the CSP is not widened at
all; `e2e/theme.spec.ts` asserts zero requests to any Clerk host. The dashed `proxy.ts ⇢ Clerk` edge
is the other half 1a wired: `clerkMiddleware()` is composed **inside** `proxy.ts` so `auth()` can
answer at all, and 1a removed the `api` exclusion from its matcher for that reason.
✅ **Since 2026-11-18 the `UI ==> CLERK` edge starts only on non-public pages**: the provider renders
from each non-public segment's layout (`components/layout/clerk-root.tsx`), so `/` and `/privacy`,
opened directly, fetch no Clerk code ([plan](./plans/td-clerk-off-public-pages.md)).

## 2. Write path — logging one entry

```mermaid
sequenceDiagram
  actor Kid as Kid (phone)
  participant UI
  participant Act as Server Action
  participant Zod
  participant DAL as DAL (server-only)
  participant DB as Neon (Drizzle)
  Kid->>UI: enter a set / bodyweight
  UI->>Act: submit + client_id (UUIDv7)
  Act->>Zod: parse & validate input
  Zod-->>Act: typed value (or field errors)
  Act->>DAL: logEntry(dto)
  DAL->>DAL: getCurrentUser() + verify household ownership
  DAL->>DB: tx: session → entry → entry_set<br/>ON CONFLICT(client_id) DO NOTHING + re-select live
  DB-->>DAL: rows
  DAL-->>Act: minimal DTO
  Act-->>UI: {ok:true} + revalidate
  UI-->>Kid: updated Today view
```

## 2c. Batch write path — logging a day's check-ins (V1-5; historical since FAM-1 12f)

The first **batch multi-row** write and the first writer to insert `kind = NULL` (unblocked by
V1-1c). Differs from §2 in three ways worth seeing at a glance: the action derives its fields from a
**server-side registry** rather than the request body, results are **per-item**, and the conflict
policy is `DO NOTHING` (not §2's LWW `DO UPDATE` — editing a check-in is V1-9).

```mermaid
sequenceDiagram
  actor Kid as Kid (phone)
  participant UI as CheckinForm
  participant Act as Server Action
  participant Reg as Field registry (seeded catalogs)
  participant DAL as DAL (server-only)
  participant DB as Neon (Drizzle)
  Kid->>UI: tick habits / rate drills
  UI->>Act: submit v: and c: field names (UUIDv7 each) plus profileId and day
  Act->>Reg: walk CHECKIN_FIELDS (never enumerate the body)
  Reg-->>Act: expected field names plus value_type
  Act->>Act: per-field zod, accumulate ALL field errors, bound day to +/-1
  Act->>DAL: logCheckinEntries(profile, day, items)
  DAL->>DB: resolve activity_type plus metric_definition (cached)
  DB-->>DAL: catalog rows (unit comes from HERE, never the body)
  DAL->>DB: one multi-row INSERT, kind NULL, value_num always set, ON CONFLICT DO NOTHING
  DB-->>DAL: inserted rows
  DAL-->>Act: per-item clientId, id, created
  Act-->>UI: ok plus revalidate (or already-logged if none created)
  UI-->>Kid: check-ins rendered in Today
```

> ⚠️ **Historical.** The Check-ins form left the day page at V1-24 3b-page (2026-11-15, #418), and
> FAM-1 12f PR 3 removed `logCheckinsAction`: the form, its field registry walk and its batch answer
> above are gone. What stays is the writer (`logCheckinEntries` → `writers/checkin.ts`), which the
> day page's practice (`logLifeActivitiesAction`) calls with one item, answering
> `created`/`replay`/`day_taken`/`own_hidden`/`conflict`.

## 2b. Profile routing — landing → picker → scoped Today (V1-3, OSS-2, PRIV-2)

`/` is the **public landing** (OSS-2): no cookie read, no DB query — and since `AUTH-1` 1c-3b
**every caller sees it**, signed in or not.

🔴 **Every non-public surface requires a Clerk session whose principal holds a `household_members`
row, re-checked in-process — and as of `1d` that is the ONLY requirement.**
`app/pages-need-a-session.test.ts` reports the offender by name, asking the question differently per kind:
a **page** or **Route Handler** names the check itself, while an **action** must call `enterMutation`
and **return its refusal** — the session check, the limiter and their order are asserted once inside
that helper. **At runtime**, a second, un-bypassed e2e server (`SIGNED_OUT_ORIGIN`) shows a stranger
sent to sign-in from every protected page, refused by a real Server Action, and refused the export,
through the no-Clerk branch only ([plan](plans/td-signed-out-e2e.md); the configured branch is a
`tech-debt.md` row).

**Why in-process, and why it matters MORE now.** `1c-3b` required the access code AND a session
because `getHouseholdScope()` did not consult the principal until `1c-4`, so a session alone meant
_"anyone this Clerk instance admits"_ — deleting the gate first would have **widened** access.
`1c-4` discharged that and `1d` deleted the gate. ⚠️ **What `1d` also removed is the backup**: the
proxy's bounce used to stand between a stranger and a page, so these per-surface checks are now the
only thing there. SEC-1's scar was a prefetch header missing the matcher, CVE-2025-29927 is the
general case, and [SECURITY.md](../.github/SECURITY.md) refuses to call middleware a boundary.
[beta-1](./milestones/beta-1.md) records the ordering as a security obligation rather than a
preference.
🔴 **The proxy now enforces nothing, literally.** The gate bounce was the one thing it enforced
itself; its matcher stays wide for a different reason — `auth()` must be able to answer and the
security headers must land.

⚠️ **Two routing arms were deleted, one per chunk, and neither was authorization.** `1c-3b` removed
the forward that sent a cookie-holder from `/` or `/gate` to `/p`: it **looped** once the pages also
required a session, and meant such a visitor could never reach the landing at all. `1d` removed the
bounce itself, with the gate:

```text
1c-3b deleted:  /sign-in → footer "mat-plan" → /     → (forward) → /p → requireSession() → /sign-in
1d    deleted:  any un-gated request         → /gate?from=…  (the bounce, and /gate with it)
```

Nothing security-relevant went with either: an unauthenticated caller never reached the forward, and
the bounce was never the boundary.

**`PUBLIC_PATHS` holds TWO routes since PRIV-2**: `/` and `/privacy`. The notice at `/privacy` is a
compiled copy of [`docs/privacy/notice.md`](./privacy/notice.md) — rendered from a committed data
module, so it reads **no cookie, no database and no request input** (no `params`, no `searchParams`,
no `fs`), and a byte-exact drift test fails when the page and the reviewed source disagree. It
exists because the Clerk and Google consent screens need a privacy-policy **URL**.

⚠️ **Both public routes now render in place for every caller** — the asymmetry that once sent `/`
to the picker went with the forward above. Keep its reasoning in mind before re-adding any bounce: a
public path that jumped into the app would be unreadable to the person who most needs it, and the
notice is the URL the Clerk and Google consent screens point at. ✅ **From `1d` the notice is also
`index`able** — the reason it was not (publishing a description of a lock whose limiter could fail
open) is dissolved rather than satisfied, because the lock is deleted. `/privacy` owns **no
subtree**: `/privacy/x` is NOT public (`PUBLIC_PATH_TREES` is the separate opt-in a route with
children joins) and now simply 404s, and `/privacy/` 308s to `/privacy` before the proxy runs.

The picker at `/p` lists profiles; a tile routes to `/p/[profileId]` (the profile's UUIDv7 `public_id`). The
selection lives entirely in the URL — no client state. The `profileId` rides the log forms as a hidden
field, and every Server Action **re-validates it server-side**: via `getProfileByPublicId`, or, for
the day page's four row writes since PERF-3 2a, inside the one DAL call's own scope resolve
(`lib/dal/day/row-scope.ts`, the same `isLiveProfile`; §2i). Profile tiles are a **UX switch, not a
security boundary**; an unknown/malformed id resolves to `notFound()` (404), never a 500.

**The household scope is where that re-validation now happens, and it is ONE point (TEN-1).**
[ADR 0006](./decisions/0006-household-addressing.md) decided the address stays `/p/<profileId>` with
**no household segment**, so `/p` is byte-identical for every household and the picker query is the
whole front-door isolation boundary. `lib/dal/household.ts` → `getHouseholdScope()` is the **one**
function that decides whose request this is; every DAL read and write resolves it there and passes it
into `packages/db`, so no page, action or Route Handler signature carries a scope.
`isLiveProfile(publicId, scope)` is the single predicate they all share, its `scope` parameter
**required and positional** so an unconverted call site is a compile error.

- **A wrong-household id is a 404, byte-identical to an unknown id** — the same `notFound()` /
  `NO_PROFILE_LOG` path, no new error shape and no new copy. The signal the scoped predicate destroys
  is recovered on the miss path only, as a structured `cross_household` / `unknown_resource` event
  (ADR 0006 obligation 3), never in the response.
- 🔴 **FIVE outcomes since `AUTH-1` 1c-4**, not the two this said. The resolver reads the principal,
  then the membership — never a household count:

  | #   | condition                      | answer                                               |
  | --- | ------------------------------ | ---------------------------------------------------- |
  | A   | one live membership            | that household's scope                               |
  | B   | no principal                   | `null`, silently — 1c-3b refused the caller upstream |
  | B′  | `household_members` missing    | `null` + `scope_outcome: schema_missing`             |
  | C   | principal, no membership       | `null` + `scope_outcome: no_membership`              |
  | D   | principal, **two** memberships | **THROW** — "pick one" is a silent cross-wire        |

  `null` and the throw must stay different paths: `null` for both would tell a parent their data does
  not exist and suggest a production write. ⚠️ **`no_household` is retired** — nothing counts
  households now, so an event carrying it is pre-1c-4.

- ✅ **`1c-4` replaced only `getHouseholdScope()`'s body** (session → `household_members` →
  household). Nothing else moved, which is the whole reason the seam landed before its consumers —
  no page, action or Route Handler signature carries a scope.
- ✅ **Scoping IS authorization now, and that is what unblocked `1d` — which has landed.** Until 1c-4
  the scope came from the single live household, so a session proved only that the caller was someone
  this Clerk instance admits, and deleting the access gate then would have **widened** access. A
  session now decides _whose_ data you get, and `1d` deleted the gate. ⚠️ **At the household boundary
  only** — inside one household there is still no per-profile authorization, and there is not meant to
  be: profile tiles are a UX switch, not a security boundary (AGENTS.md). ⚠️ **The consequence of the
  gate going:** a request that bypasses the proxy now meets only the in-process check, so that check
  is the whole boundary (SEC-1's scar; CVE-2025-29927).
- ⚠️ **The ≥2-live-households throw is gone with the old body**, and was not ported to an alert: two
  live households is the intended end state once a family is invited, so it would fire on every
  request forever. The creator is closed instead — the fixture seed (`seedFixtures`) refuses to insert
  when a live household exists. Since `OPS-2` PR 1 production's seed writes no household at all.
- ✅ **`movements` came inside the seam at `TEN-2b`.** Movement resolution takes a
  `HouseholdScope` (`findOrCreateTypedMovement` and its `findOrCreateMovement` wrapper; `PICK-1`
  PR 2's `resolveMovementByPublicId` and the DAL's `findOrCreateMovementId` are both deleted) and resolves
  **global-first** — the curated namespace (`household_id IS NULL`),
  then this household's own, then an insert into this household's own — so a name a household types
  belongs to it and is deleted with it. ✅ **`TEN-2c` (migration `0017`) dropped the non-partial
  `movements_slug_unique`, so two households each hold their OWN row for one slug and the denial
  window is closed** — and with it the cross-household `entries.movement_id` that blocked household
  deletion, which was the fallback's measured price. ⚠️ **One residual survives, and it is not the
  constraint:** the **pre-`TEN-2b`** rows still at `household_id IS NULL`, which global-first serves
  to every household — closing at **`TEN-2c-1`** (the split backfill). `0017` only stops it growing,
  via `movements_global_row_has_pattern`. Status:
  [data-inventory.md](./privacy/data-inventory.md) §4; the resolver's shape is in §4 below. TEN-1
  chunk 1d **proved** the original defect rather than assuming it, and its verdict now names both
  halves rather than reading `LEAKS`.

```mermaid
flowchart LR
  LANDING["/ — public landing<br/>(no cookie, no DB)"]
  PRIVACY["/privacy — the notice<br/>compiled from docs/privacy/notice.md<br/>(no cookie, no DB, no request input)"]
  SIGNIN["/sign-in — Clerk<br/>(invite-only) — THE ONLY DOOR (1d)"]
  PICKER["/p — profile picker<br/>householdProfileRows(scope) → tiles<br/>+ Sign out (session only)"]
  TODAY["/p/[profileId] — scoped Today<br/>getProfileByPublicId(id) → notFound() if null"]
  RENAME["/p/[profileId]/edit — rename<br/>static title, never a name (PROF-1 a-r)"]
  ACT["Server Action · app/p/[profileId]/actions.ts<br/>log bodyweight / strength / routine"]
  ATHACT["Server Action · app/p/profile-actions.ts<br/>rename (add / archive / restore follow)"]
  SCOPE["getHouseholdScope()<br/>THE scope point, once per request<br/>principal → membership<br/>no membership → null · ≥2 memberships → throw"]
  DAL["DAL (server-only)<br/>isLiveProfile(publicId, scope)"]

  LANDING -->|"Household sign-in"| SIGNIN
  LANDING -->|"site footer"| PRIVACY
  PICKER -->|"site footer"| PRIVACY
  PRIVACY -->|"footer: mat-plan"| LANDING
  SIGNIN -->|"its own privacy link<br/>(SiteFooter hidden here, 1d)"| PRIVACY
  SIGNIN -->|"its own mark links home"| LANDING
  SIGNIN -->|"session OK"| PICKER
  PICKER -.->|"no session → redirect (1c-3b)"| SIGNIN
  TODAY -.->|"no session → redirect (1c-3b)"| SIGNIN
  PICKER -.->|"Sign out: clears the Clerk session —<br/>the whole story since 1d"| SIGNIN
  SCOPE -->|"the session's household<br/>(membership-derived, 1c-4)"| PICKER
  PICKER -->|"tap tile → next/link"| TODAY
  TODAY -->|"back-link"| PICKER
  TODAY -->|"hidden field profileId"| ACT
  TODAY -->|"→ Rename {name} ?from=/p/[id]"| RENAME
  RENAME -->|"back-link, and router.back() after a save"| TODAY
  RENAME -->|"hidden field profileId"| ATHACT
  ACT -->|"re-validate id (never trust the form)"| DAL
  ATHACT -->|"re-validate id, then renameProfile(scope)"| DAL
  SCOPE -->|"required + positional:<br/>a missed site is a compile error"| DAL
  DAL -->|"wrong household → the SAME 404 as unknown"| TODAY
  DAL -->|"revalidatePath('/p/'+id)"| TODAY
```

## 2e. The app shell — one frame, two layouts, one `<main>` (UI-5)

Every authenticated **app screen** renders inside `components/layout/app-shell.tsx`. Below `lg` the
shell is the single centred column the app has always had; at `lg` and up it adds a nav rail — **the
athlete switcher**, so a laptop changes kid without a round trip through `/p`.

⚠️ **Two authenticated routes are deliberately outside it**, both named in `OWN_MAIN` or its sibling
list in `app/pages-need-a-session.test.ts`: `/design/tokens` (a full-width token gallery, not an app
screen) and the root error boundary (`app/error.tsx`, which replaces the page rather than filling
it). Both declare their own `<main>`, and the error boundary renders `SiteFooter` itself — ⚠️ this
PR's footer move is what made that necessary, and it **supersedes `PRIV-2`'s "one `<footer>` in the
root layout, not three use sites"**: a layout cannot know the pathname, so the choice was three use
sites or two `contentinfo` landmarks on `/sign-in`.

**The shell is a seam, which is why it is here.** `<main>`, the `<footer>` and the skip link are
declared in exactly one file instead of nine, and two things depend on that: `sheet.tsx` patches
`tabIndex` onto `document.querySelector('main')` for its focus fallback, and `privacy.spec.ts`
clicks `getByRole('contentinfo')` — a `<footer>` nested inside `<main>` is not exposed as
`contentinfo` at all. ⚠️ **No automated check would catch a second `<main>`:** axe's
`landmark-no-duplicate-main` is tagged `best-practice` and the scan runs `wcag2a`/`wcag2aa`, so the
guard is a source scan in `app/pages-need-a-session.test.ts`.

```mermaid
flowchart TD
  PAGE["app/**/page.tsx<br/>(RSC — writes content only)"]
  SHELL["AppShell<br/>(server component; two client leaves:<br/>the footer and the rail's memory)"]
  RAIL["NavRail — hidden lg:flex<br/>athletes + Settings"]
  MAIN["main#main tabIndex=-1<br/>content capped at max-w-2xl"]
  FOOT["SiteFooter — sibling of main<br/>('use client', aria-current)"]
  SKIP["skip link → #main"]
  PR4["PICK-1 PR 4<br/>context rail (third track)"]
  MEM["nav-rail-memory ('use client')<br/>tab memory: id, name, kind"]
  BUSY["app/**/loading.tsx<br/>(AppShell busy)"]

  PAGE -->|"children"| SHELL
  PAGE -->|"athletes, current — the page knows what it is,<br/>so no usePathname"| SHELL
  SHELL --> SKIP
  SHELL -->|"only when athletes exist AND nav !== false"| RAIL
  SHELL --> MAIN
  SHELL --> FOOT
  SHELL -.->|"not yet — a page-level prop cannot host<br/>a picker that lives in a client form"| PR4
  RAIL -->|"aria-current='page' on the open athlete"| MAIN
  SHELL -->|"RememberRail: writes the list in an effect<br/>(nav and athletes given, [] included)"| MEM
  BUSY -->|"busy, current?"| SHELL
  MEM -->|"RememberedRail: the busy column draws NavRail<br/>from memory, marked by current or useParams"| RAIL
```

> _Amended (maintainer, 2026-11-30):_ the shell has two client leaves and no other client boundary:
> the footer (`AUTH-1` 1d) and the rail's memory (`nav-rail-memory.tsx`), so the rail keeps its
> athletes through a switch between athletes.
> [td-nav-rail-memory](./plans/td-nav-rail-memory.md). _Also (2026-11-30):_ the same memory
> has a second reader outside the shell, the day page's loading state, which draws the athlete
> switcher from it (`RememberedSwitcher` in `nav-rail-memory.tsx`); no new client boundary in the shell. The memory is written only in an effect,
> holds a rail row's three values, is never persisted or sent, and is forgotten at sign-out and on
> the sign-in page; the picker (`/p`, no rail) writes it too.

⚠️ **`/p` passes `nav={false}`** in all three of its states: it _is_ the athlete switcher, so a rail
there would render a second link to every athlete beside the tile it duplicates. The no-household
branch was already excluded for the adjacent reason — a rail pointing at the page you are on.

## 2h. Hide and restore — what "delete" does to a row (V1-9b B1-1)

`deleted_at` is a tombstone, not a deletion: the row keeps its values, its `public_id`, its
`created_at` and its `client_id`. It can be put back for 30 days (delete-and-restore.md invariant 8), and
nothing erases it until the purge ships. The invariants and the full reader audit are in [delete-and-restore.md](./features/delete-and-restore.md); this is the shape.

🔴 **Two things decide everything else here.** A hide event is `(profile, day, deleted_at)` carried
as **fixed-format UTC text** — one transaction shares one clock, read after its first hide's lock,
so a folded row is one event, and the token never passes through a JS `Date` (Postgres keeps
microseconds, a `Date` keeps milliseconds). And `ON DELETE CASCADE` is **hard-delete only**, so a
hidden entry keeps **live children**: every reader must reach ownership through the parent, or it
returns the sets of a row the person deleted.

**The app's first caller (V1-24 3b-bw).** A blank Save on a weigh-in reaches `writers/hide.ts`
through `writers/single-value.ts`'s `clearBodyweight`: it opens the transaction, locks the one row
`FOR UPDATE OF entries`, compares unit and seen-value after the lock (a concurrent amend answers
`stale`), and calls `hideEntries` for that row on its own day. The diagram below is the general shape;
the clear is one item, with no restore offered for it.

**Clear this day (V1-9b B2-0).** `clearDay` hides every live entry of the day as one event and
stamps each `hide_reason = 'clear_day'`; `restoreClear` brings back exactly that event's rows. Both
work out the rows on the server (no id list, no cap). Every un-hide sets `UNHIDE`, so the reason
leaves with the tombstone, and a CHECK refuses a live row that kept one. **B1-2:** one predicate
(`clearEventOn`, `queries/clear-events.ts`) serves `clearDay`'s replay, `restoreClear` and the
banner's read `clearEventsForDay` (every clear of a day, newest first, as a token and a count), so the
banner offers exactly what Restore all restores. Restore all's action answers counts, counted in the
DAL so no `heldBy.value` leaves it; 0 and 0 means nothing left to restore. **B2:** `clearDayAction`
takes the athlete, the day and a typed confirm word, on today only (maintainer, 2026-11-19), and
answers the day's newest clear's count: a call that finds nothing live replays that clear, however
old, and answers 0 only when the day holds none. The diagram's last two blocks are the clear and
Restore all; the day page's dialog and banner call them (B2-ii).

```mermaid
sequenceDiagram
  participant P as Person
  participant W as writers/hide.ts
  participant DB as entries
  participant R as every other reader

  P->>W: hide [ids] on (profile, day)
  W->>DB: one tx — every id owned, that day? else notFound
  DB-->>W: deleted_at = HIDE_CLOCK (one per tx, after the lock) · ONE token
  W-->>P: hiddenAt (six-digit UTC text)
  Note over DB,R: children keep deleted_at IS NULL —<br/>readers reach ownership through the PARENT
  R->>DB: month export · adherence · amends
  DB-->>R: the hidden parent AND its live children are absent

  P->>W: restore [ids] under token, keepInsteadOf?
  loop per item, in its own SAVEPOINT
    W->>DB: lock the item (FOR UPDATE), scoped
    alt not there, for this athlete and day
      W-->>P: expired if the token is past day 30, else not_found
    else already live
      W-->>P: ok (replay)
    else its 30 days are over
      W-->>P: expired — the holder is NEVER touched
    else hidden under a DIFFERENT token
      W-->>P: changed — the holder is NEVER touched
    else the day's weigh-in slot is held, no swap asked
      W-->>P: slot_taken + heldBy
    else swap
      W->>DB: hide the holder (owned · same slot · live)
      W->>DB: restore the item (guarded by the token and the 30 days)
      W-->>P: ok — or ROLLBACK TO SAVEPOINT
    end
  end

  P->>W: Clear this day (profile, day, confirm word) — today only, not archived
  W->>DB: clearDay — the day's live ids, locked ORDER BY id, scoped
  alt nothing live
    W-->>P: ok · count 0 (or a replay's count)
  else
    W->>DB: deleted_at = HIDE_CLOCK · hide_reason = clear_day · ONE token
    W-->>P: ok · count (no token leaves the action)
  end

  P->>W: Restore all (profile, day, token) — today or yesterday, not archived
  W->>DB: restoreClear — the clear's ids (clearEventOn, scoped)
  alt the clear has nothing left under it
    W-->>P: ok · 0 restored · 0 kept hidden
  else
    W->>DB: restoreHidden(ids, token) — the per-item loop above
    W-->>P: ok · restored and kept-hidden counts (the DAL counts, no held value)
  end
```

⚠️ **The savepoint is the half-swap guard.** "Use this one instead" hides a live weigh-in to make room
for the one being restored; without a per-item savepoint, a restore that then failed would commit the
holder's hide and leave the item hidden too — the person loses both. A refusal therefore leaves by
`throw`, because returning it would commit.

## 2f. The `prescribed` column — frozen at log time, live only as a fallback (V1-22 chunk 2)

```mermaid
flowchart TD
  L[log a strength set<br/>day role asserted] --> R[programDayRows<br/>BEFORE the transaction]
  R --> M["liveMatchesByKey()<br/>packages/shared/src/csv/prescribed.ts"]
  M --> F["freeze onto<br/>entries.prescribed_snapshot"]
  X[export a month] --> Q{snapshot IS NULL?}
  Q -- no --> U[use the frozen string<br/>including '']
  Q -- yes --> V[read today's program] --> M
  style M fill:#fde68a,stroke:#b45309,color:#111827
  style U fill:#bbf7d0,stroke:#15803d,color:#111827
```

⚠️ **The log-time half (top) was the legacy strength writer's, deleted by LEGACY-1.** The rows it
froze stay, and the export still reads them; only the fallback branch calls the highlighted node
now. It had two callers by design: both paths had to answer "what was prescribed" identically.

⚠️ **`''` is an answer, not a missing value** — it is what an `open()` prescription renders, and 11 of
the 13 seeded are open. Only `IS NULL` takes the fallback branch. NULL means "logged before chunk 2,
or logged with no day role"; everything else freezes, so chunk 4's edits cannot rewrite history.

**Since FAM-1 11b the snapshot had two freezing paths.** The flow above was the legacy strength
writer's (a day-role prescription, matched by movement). A program row (§2i) freezes its own prescription's text
inside its transaction, through `prescribedText` (`@mat-plan/shared/program/prescribed-text`), the
renderer the day page and the export share; its `''` (a Check) is the same real value as above. The
export's NULL fallback reaches only the first path's rows: a program row is never written NULL.

**Since FAM-1 14a the export folds a program row's entries first** ([plan](./plans/fam-1-14-export.md)):
a ✓ writes one entry per set, so `foldStrengthMonth` (beside the query, `queries/export-month.ts`)
makes one strength-log row per program item in a session, and the row carries the session's frozen
`workout_name` in a ninth column.

```mermaid
flowchart LR
  Q["strengthMonthRows<br/>sessions join: the athlete's own"] --> K{program row?}
  K -- yes --> P["one row per item<br/>key: date · entry's session · programItemKey"]
  K -- no --> E[one row per entry]
  P --> B["buildStrengthLog<br/>+ workout_name · RFC 4180"]
  E --> B
  style P fill:#fde68a,stroke:#b45309,color:#111827
```

## 2i. Logging a program row — `logRow` (FAM-1 11b)

```mermaid
sequenceDiagram
  autonumber
  participant A as Server Action (12b)
  participant D as Day DAL (one scope resolve, PERF-3 2a)
  participant W as logRow (packages/db)
  participant DB as Postgres (one transaction)
  Note over A: session, limiter, parse, today (no athlete read, no scope)
  A->>D: RowWrite, today
  D->>DB: membership → scope · athlete in scope (isLiveProfile), before the transaction
  Note over D: no scope or no athlete → not_found, resolve_profile reported, no writer call
  D->>W: scope, today, workout_item id, RowWrite
  W->>DB: lock_timeout · profile in scope (isLiveProfile) FOR SHARE, archived?
  Note over W: the athlete's lock domain: a schedule write for them waits, or this waits on it
  Note over W: outside the window (today, yesterday) → closed_day
  W->>DB: who holds clientId? (unguarded, pinned)
  alt held by this write
    DB-->>W: entry FOR SHARE · hidden → own_hidden · another ✓ took it over → slot_taken · changed since → ok, applied false · else ok with stored values
  else held by anything else
    DB-->>W: not_found
  end
  W->>DB: workout: templateBlockIn(scope) ∧ programBlockOfProfile
  W->>DB: prescription IN that workout + live quantities
  W->>DB: movement available to the household, FOR KEY SHARE (its name is copied)
  W->>DB: due that day (scheduleFacts, then workoutDueOn): its own weekday and not moved away, or moved here
  Note over W: not due → not_scheduled, or program_changed when off the program that day
  opt reps left empty, past set 1
    W->>DB: the item's logged earlier sets that day (rowCopy picks the nearest)
  end
  Note over W: set and values: fillRowWithOrigins(prescribedTarget, copy) → else bad_value
  W->>DB: INSERT session ON CONFLICT DO NOTHING → re-select exactly one
  W->>DB: INSERT superset (if grouped) → re-select exactly one
  W->>DB: INSERT entry ON CONFLICT DO NOTHING (client_id, row arbiter)
  alt not inserted
    W->>DB: classify the holder again, else a live row on the set → slot_taken
  else inserted
    W->>DB: INSERT entry_sets + entry_set_quantities
  end
  W-->>D: RowResult (a refusal after an insert rolls back by RowRefused)
  D-->>A: RowResult (a not_found reports which id missed: reportRowMiss)
```

🔴 **The order is the contract**, and every step has a `db:verify` proof with its own mutation
(`scripts/verify/day.ts`). The replay answers before the program checks, so a retry after the program
changed answers as the first call did. A refusal is thrown as `RowRefused` and caught at the
transaction's edge, so a session the call created is never left behind. Un-tick and re-tick are the
same profile and window steps, then `hideEntries` / `restoreHidden` (§2h) on a program row of that
athlete and day only. "Due that day" (Beta 1 P1, P2) is `isDueThatDay`: the contract's `workoutDueOn` over
`scheduleFacts`, which the day resolver reads too (§2d), so the page and the ✓ agree. A set of a
workout moved to the day saves; one on the day it left does not. Every row write (✓, un-tick, re-tick, Change) takes the athlete's profile `FOR SHARE`
first, under `lock_timeout`, so it never interleaves with a schedule write for that athlete
([day-writers.md](./features/day-writers.md) invariant 38).

**Change (`amendRow`) carries the numbers the screen showed,** so one from an out-of-date phone never
replaces a newer number (day-writers.md invariant 23):

```mermaid
sequenceDiagram
  participant P as Phone showing 30
  participant W as amendRow
  participant DB as Postgres (one transaction)
  P->>W: values 32, seenValues 30
  W->>DB: the entry, FOR UPDATE · then every refusal a Change has
  W->>DB: the row as stored
  alt stored is 30, or already 32
    W->>DB: write 32, mark the entry amended
    W-->>P: ok, 32
  else stored is 35, from another phone
    W-->>P: ok, applied false, 35 (nothing written)
    Note over P: shows 35 and says it was not saved
  end
```

## 2d. Program read path — the day resolver, `resolveDayPlan` (FAM-1 12a)

An athlete and a day → the `DayPlan` the day page shows (`packages/shared/src/program/day-shapes.ts`),
every field but `athletes`, which 12b's DAL adds. A read only, in `packages/db/src/queries/day/`; the
invariants are in [day-writers.md](./features/day-writers.md) (E1–E7) and the decisions in
[the plan](./plans/fam-1-12a-day-resolver.md).

```mermaid
flowchart TB
  DAL["12b DAL<br/>scope, profile public id, day, today"]
  P["profile: isLiveProfile(scope)<br/>missing or foreign → null"]
  W["writable = inWritableWindow(day, today) ∧ ¬archived (R1)<br/>future = day > today"]
  subgraph LIVE["Live branch — anchored on the assignment (E1)"]
    A["dayAssignments: liveAthleteTemplateBlockIn(scope, profile)<br/>flags: onProgramOn(day) · assignmentCurrentAsOf(today) · onProgramOn(day + 1) · assignmentDueOn(day)"]
    S["weekSlotsOn(blocks due on the day): weekSlotOn(day), live workouts; scheduleFacts beside it: the moves"]
    PR["live prescriptions + live quantities<br/>prescriptionTerms → target, unit, text (E5)"]
  end
  subgraph LOGGED["Logged branch — anchored on the athlete (E1)"]
    E["entries: programRowOf(profile, day) ∧ movement_id IS NOT NULL (E4) ∧ live (E3)"]
    J["⟕ scoped workout, ⟕ scoped prescription<br/>(each ⋈ its own block: athleteTemplateBlockIn)<br/>WHERE a set FK resolved in scope, and the session is the athlete's own,<br/>else the row is dropped"]
    H["heldEntriesOnDay (un-ticked slots)<br/>writable days only"]
    V["readStoredRows (values + origins): one live set per row, else throw"]
  end
  M["movements: movementIsAvailableTo(scope) (E2)"]
  PV["previousRows: same profile, movement, set; before the day;<br/>latest day, then created_at, then id (writable days only)"]
  OUT["Omit&lt;DayPlan, 'athletes'&gt;<br/>programs (R6, R7) · workouts: program order, week order,<br/>then left the week · items (E6, then R4) · rows (R3) · progress"]

  DAL --> P --> W
  W --> A --> S --> PR
  W --> E --> J --> V
  W -->|"writable only"| H --> V
  J -->|"live workouts that left the week"| PR
  PR --> M
  J --> M
  M --> PV --> OUT
  V --> OUT
```

🔴 **Two anchors, one scope.** What is on the day comes from the athlete's assignments on live template
blocks of the scope and of the athlete's own household; what was logged comes from the athlete's own
program rows, whose workout and prescription pointers are resolved through scoped subqueries. A
pointer that is set but does not resolve in scope (runbook pre-flight (f), (g)), or a session of
another profile ((i)), drops the row; a NULL one (a purge) keeps it with null ids. A logged workout of
a hidden program or a hidden workout carries an id only for what is still live (C21); a live one logged
on a day no assignment covers any more keeps its ids, read from the live block (C24). A weigh-in, a practice or a check-in never enters a `DayPlan`
(E4). Every rule has a `db:verify` proof in `scripts/verify/day-plan.ts`, against the contract's
fixtures with ids mapped exactly.

> **The V1-10 program card before it** (`resolveDayRole` → `getProgramDay` → `programDayRows`) is
> unmounted from the day page since V1-24 3b-page (#418). `programDayRows` still feeds the export's
> live fallback; the legacy snapshot writer (§2f) that also read it is deleted (LEGACY-1). Its history
> is in [ADR 0007](./decisions/0007-scheduling-model.md).

## 2j. The fold: where a moved workout is due (BETA1-G1)

**Built** (chunk 2w 2w6). The rule is [ADR 0007](./decisions/0007-scheduling-model.md) Amendment 6,
point 3, and the two must agree. The `workout_moves` table exists since migration `0036` (BETA1-G1
chunk 1 (c)); `moveWorkout` writes it, `scheduleFacts` reads it, and both pages, the move and the ✓
judge it by one set of pure rules (`packages/shared/src/program/dueness.ts`, `schedule-rules.ts`) ([spec](./specs/beta-1-g1-first-invited-family.md#workout-occurrences-k14)).

A workout occurrence is `(profile, assignment, workout, first_due_day)`, and **home** is that first
due day. Each move of the occurrence is a row, and the rows are a chain. The fold reads the chain
and answers one question: which day does this occurrence sit on? **It does not decide that the
workout is due there.** That is `workoutDueOn` (Amendment 6, point 4), and both of its branches
also need the live parents: the assignment's period covers the day, and the workout is live in the
program.

```mermaid
stateDiagram-v2
    [*] --> Home: the occurrence is first due
    Home --> MovedActive: a move inserts one row (its from_day is home)
    MovedActive --> Superseded: a second move, not to home (it inserts the next active row)
    MovedActive --> Cleared: a move home
    Superseded --> Cleared: the same move home (the row had no marker yet)
    Cleared --> Home: the occurrence is due at home again
    Cleared --> [*]: purged at a later schedule write, 48 hours on
```

**`Home` is the occurrence's state; the other three are a row's.**

| State         | What is stored                                                             | What the fold answers                                                                                             |
| ------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Home          | No row, or only cleared rows                                               | It sits at home. Due there only by `workoutDueOn`'s regular branch                                                |
| Moved, active | One row with `superseded_at` and `cleared_at` both NULL                    | It sits on that row's `to_day`, and the source day reads "Moved to …". Due there only while the live parents hold |
| Superseded    | `superseded_at` and `superseded_by_change_id`: the change that replaced it | Nothing by itself. It keeps its own reason, and a replay still finds it                                           |
| Cleared       | `cleared_at` and `cleared_by_client_id`: a move home's marker              | Nothing. It takes no occurrence off a day, and the cap does not count it                                          |

- **An active row names the destination and does not, on its own, make the workout due there.**
  A workout removed from the program, or an assignment taken off, stops an unlogged moved
  occurrence being due, and no row is rewritten.
- **At most one row of an occurrence is active.** The key is unique on the occurrence among rows
  that are neither superseded nor cleared.
- **A move home clears every row that carries no marker yet,** active and superseded alike, in one
  write. That is why both arrows into `Cleared` are the same move home. A row that already has a
  marker keeps it, so an earlier move home is still recognised by its own id.
- **A logged set on the destination, live or un-ticked, freezes the chain.** Neither arrow out of
  `MovedActive` is taken then: a further move or a move home answers `started`.
- **A move to the day the occurrence is already on** changes no state and writes nothing.
- **The purge** is the athlete's next schedule write, which hard-deletes cleared rows older than
  48 hours.

## 3. Offline outbox → sync

```mermaid
flowchart LR
  A["Log action<br/>(maybe offline)"] --> B[("IndexedDB outbox<br/>append, per-event UUIDv7")]
  B --> C{"Online?"}
  C -- no --> B
  C -- yes --> D["POST /api/sync<br/>batch, per-item results"]
  D --> E["DAL: authz + zod"]
  E --> F[("Neon: upsert ON CONFLICT client_id<br/>LWW = client-supplied timestamp — v1.5 TARGET, not today")]
  F --> G["per-item results"]
  G --> H["mark synced,<br/>clear from outbox"]
  G -->|"semantic dupe"| I["client-side dedupe<br/>(profile/date/activity/movement/set-idx)"]
```

## 4. Data model — v1 generalized model (target of V1-1)

The concrete tables the v0 thin slice (`units · profiles · entries · entry_sets`) generalizes into.
`households` is the authz root; the catalogs (`activity_types · movements · metric_definitions`, all
keyed by natural keys and seeded from `@mat-plan/shared` in V1-2) classify each `entry`; `sessions`
group a training day's entries. Full column detail in [spec.md](./spec.md) §4a.

📌 **`household_members` (AUTH-1 1b) is how a person reaches a household at all**, and it ships
**dark**: nothing reads it until 1c replaces `getHouseholdScope()`'s body with
session → `household_members` → household. It holds Clerk's own `user_…` and **no email** — the
address lives in Clerk, which is the point of using Clerk. One partial unique index on
`clerk_user_id WHERE deleted_at IS NULL` is **both** the one-live-household-per-account rule and the
resolver's access path. ⚠️ Its FK to `households` is `ON DELETE NO ACTION`, which made it the **19th**
table in the deletion order — `HOUSEHOLD_GRAPH`, the runbook's reference step 13, before `households`,
or the whole delete transaction aborts.

⚠️ **`households` is the authz root for everything that hangs off `profiles` — and two of the three
catalogs hang off nothing.** Global is right for `activity_types` and `metric_definitions` (seeded,
never written by the app) and **was wrong for `movements`**, which the strength form writes from free
text. TEN-1 1d proved the consequence: one household's typed name resolved to another household's
row, the first typist pinned that slug's `name` / `is_bodyweight` / `unit_default` for everyone, and
the row survived a session write the household seam refused.

**`TEN-2a` added the edge the ERD below draws** — `movements.household_id`, nullable, where `NULL`
means _reference data owned by no household_ (the seeded catalog) and a value means _this household
typed this name_ — plus the two partial unique indexes that give the table two namespaces.
✅ **`TEN-2b` lit it up**, so the edge is now in the behaviour as well as the schema: the resolver is
global-first (flowchart below), `seedProgram` reads the global namespace only, and the FK is
validated. **Two of 1d's three defects are closed**: a refused session's row lands in the caller's own
namespace, and a prescription can no longer resolve another household's movement — `seedProgram`
refuses loudly instead.

🔴 **One is not, and it is a schema window, not a code gap.** While the **non-partial**
`movements_slug_unique` lives, at most one row per slug exists in the whole table, so two households
cannot both hold one. `TEN-2a` chose, for that window, to hand the second household the first's row
(the pre-existing read leak) rather than fail its write forever with `23505` — availability over
confidentiality, bounded by the named invite precondition. ⚠️ **Its price:** the resulting
cross-household `entries.movement_id` **aborts the household-deletion procedure** (`23503`, measured),
which is why `runbooks.md` pre-flight (d) carries a repair step and `schema.ts` no longer claims the
reference is "prevented by construction". **`TEN-2c` dropped the constraint, and `db:verify` now
asserts pre-flight (d) reads ZERO across `entries` and `prescriptions` while step 11's `DELETE`
completes instead of aborting** — both assertions inverted rather than retired.

```mermaid
flowchart TD
  S["findOrCreateMovement(exec, scope, name)"] --> SL["slug = movementSlug(name)"]
  SL --> G{"slug WHERE household_id IS NULL?"}
  G -- yes --> GR["return the SEEDED row<br/>pattern · unit_default · is_bodyweight<br/>a human chose"]
  G -- no --> H{"slug WHERE household_id = scope?"}
  H -- yes --> HR["return this household's own row"]
  H -- no --> I["INSERT (scope, slug)<br/>ON CONFLICT (household_id, slug)<br/>WHERE household_id IS NOT NULL"]
  I -- ok --> RR["re-resolve in this household's namespace"]
  I -- "23505 movements_slug_unique" --> F["TEN-2b→2c WINDOW ONLY:<br/>another household owns this slug<br/>(the only reachable cause)"]
  F --> FB["log + resolve UNSCOPED → that household's row<br/>= the pre-existing read leak, not a 500"]
  FB --> P["⚠️ PRICE: a cross-household entries.movement_id<br/>→ household deletion aborts 23503"]
```

**Why global-first and not household-first** — the question a reader will ask: the only writer can
author `{publicId, slug, name, isBodyweight: false}` and never `pattern` or `unit_default`, so a
household row is always a **strictly worse** version of a curated one, and `programDayRows` reads
exactly those columns as _"the movement's declaration"_.

**A household row's slug follows a rename; a library row's never changes** (`MOV-1`). Typed text finds an
item by its slug, so a frozen one would keep sending the old typo to the item and make a second item from
the corrected name. A rename rewrites no log: the day page shows the group's own item by its current name.

```mermaid
flowchart TD
  R["renameHouseholdMovement(id, new name, name seen)"] --> L["lock the group's items<br/>(the lock newItem takes)"]
  L --> O{"the group's own live item?"}
  O -- "no: library, another group's, unknown" --> NF["not_found"]
  O -- yes --> S{"stored name?"}
  S -- "already the new name" --> OK["ok, nothing written"]
  S -- "not the name seen" --> ST["stale"]
  S -- "the name seen" --> N{"does the new name<br/>name another item?"}
  N -- "a library movement" --> C["catalog_name + its name"]
  N -- "one of the group's" --> T["name_taken + its name"]
  N -- "no, or same slug" --> U["update name and slug; ok"]
```

Two answers are not drawn: `invalid`, for an input that does not parse, before the lock; and, when only
the unique index sees the clash, `name_taken`, or `retry` if the other row is gone by then.

```mermaid
erDiagram
  households ||--o{ profiles : "scopes"
  households ||--o{ household_members : "claimed by (AUTH-1 1b; one live row per Clerk account)"
  households ||--o{ movements : "owns custom (TEN-2a; NULL = seeded, owned by nobody)"
  profiles ||--o{ sessions : "logs"
  profiles ||--o{ entries : "logs"
  profiles ||--o{ day_readiness : "gate 🟢🟡🔴"
  profiles ||--o{ ramp_targets : "weekly target (V1-6b)"
  sessions ||--o{ entries : "groups"
  entries ||--o{ entry_sets : "expands to"
  entry_sets ||--o{ entry_set_quantities : "measured quantities (GAP-3)"
  quantity_slots ||--o{ entry_set_quantities : "(slot, dimension)"
  units ||--o{ entry_set_quantities : "(unit, dimension)"
  activity_type_categories ||--o{ activity_types : "categorizes"
  activity_types ||--o{ entries : "classifies"
  movements ||--o{ entries : "set_list (0..1)"
  metric_definitions ||--o{ entries : "single_metric (0..1)"
  metric_definitions ||--o{ ramp_targets : "targets (V1-6b)"
  units ||--o{ activity_types : "default_unit"
  units ||--o{ movements : "unit_default"
  movements ||--o{ movement_equipment : "required equipment (CAT-3 A1)"
  equipment ||--o{ movement_equipment : "code"
  movements ||--o{ movement_muscles : "one primary, any secondaries (CAT-3 A1)"
  muscles ||--o{ movement_muscles : "code"
  units ||--o{ metric_definitions : "unit"
  units ||--o{ entries : "unit"

  profiles {
    bigint id PK
    uuid public_id UK "anti-IDOR — the athlete's id for life"
    uuid client_id "UNIQUE NON-partial (PROF-1 a-0) — the slot is never freed"
    bigint household_id FK "the authz root — isLiveProfile's household conjunct"
    text kind "kid｜adult — marks a row as a minor; NOT an authority input"
    timestamptz archived_at "not currently training — a LIST filter, never in isLiveProfile"
    timestamptz deleted_at "the soft delete — distinct from archived_at"
  }
  entries {
    bigint id PK
    uuid public_id UK "anti-IDOR"
    uuid client_id "UNIQUE non-partial (V1-9b B0) — the identity is never freed"
    bigint activity_type_id FK
    bigint movement_id FK "nullable — set_list only"
    text metric_key FK "nullable — single_metric only"
    numeric value_num "single_metric value"
    text raw_load "verbatim → lossless CSV export"
    text prescribed_snapshot "what was ASKED, frozen at log time (0013) — export-only"
    date activity_date "calendar date in the ACTIVE IANA tz (V1-6c), not UTC"
    text hide_reason "clear_day or NULL; never on a live row (V1-9b B2-0)"
    boolean amended "TRUE or NULL; set by the amend, cleared by the revive (0033)"
  }
  activity_types {
    text key UK "natural key"
    text category FK
    text input_shape "set_list, single_metric, boolean, timing"
  }
  ramp_targets {
    bigint id PK
    uuid public_id UK "anti-IDOR"
    bigint profile_id FK
    text metric_key FK "→ metric_definitions"
    date week_start "ISO-week Monday, UTC"
    numeric target_value "the weekly ramp target"
  }
```

> **Ramp targets (V1-6b):** `ramp_targets` holds a per-profile, per-week TARGET value for a calisthenics
> metric, so weekly adherence (actual `entries` vs target) is computable in **SQL** (spec.md §4). A
> coach-authored weekly calendar, not engine-computed progression — see
> [ADR 0002](./decisions/0002-calisthenics-ramp-targets.md). Config data → no `client_id`; idempotency
> is the partial natural-key UNIQUE `(profile_id, metric_key, week_start) WHERE deleted_at IS NULL`.

> **Tagged union (V1-1b):** an `entry` carries **at most one** of `{movement_id, metric_key}` —
> `CHECK (movement_id IS NULL OR metric_key IS NULL)`. `boolean`/`timing` activities (e.g. `wake`,
> `brain_rep`) reference **neither** and are typed by `activity_type_id` alone.

### 4a. How one activity maps to an entry (the tagged union)

```mermaid
flowchart TB
  AT["activity_type.input_shape"] --> D{"which shape?"}
  D -->|set_list| SET["movement_id set · metric_key NULL"] --> ES["N × entry_set (reps × load)"]
  D -->|single_metric| SM["metric_key set · movement_id NULL"] --> VN["value_num + unit"]
  D -->|boolean| BOOL["movement_id NULL · metric_key NULL"] --> ST["status = done"]
  D -->|timing| TIM["movement_id NULL · metric_key NULL"] --> EA["event_at (moment)"]
  ES --> CHK
  VN --> CHK
  ST --> CHK
  EA --> CHK
  CHK["✓ CHECK: at-most-one of movement_id / metric_key"]
```

### 4b. The program tables (FAM-1, through step 5)

A household's program is a `program_blocks` row (`kind` is `template` for a block built in the
app, `legacy` for the seeded one). Its workouts are `workouts`; the week template places them on weekdays through
`block_day_workouts`; a workout's items are `prescriptions`, with typed targets in
`prescription_quantities`. Two links run from the log side back to the plan: `sessions.workout_id`
and `entries.prescription_id`. Both are `ON DELETE SET NULL` and identity only: what was asked
is frozen on the log row (`sessions.workout_name`, `entries.prescribed_snapshot`), so a rename or
purge never rewrites history. Who is on which program is `program_assignments` (FAM-1 step 5): one
row per athlete and program from `active_from` through `active_to` (inclusive; NULL while open), with
`program_assignment_weekdays` saying which days it is due. A template block reaches an athlete only
through an assignment; "on day D" and "due on D" are spelled once, in
`packages/db/src/queries/program-assignments.ts`.

```mermaid
erDiagram
  households ||--o{ program_blocks : "owns (household_id)"
  program_blocks ||--o{ workouts : "block_id"
  program_blocks ||--o{ block_day_workouts : "the week template (block_id)"
  workouts ||--o{ block_day_workouts : "(workout_id, block_id) composite FK"
  program_blocks ||--o{ prescriptions : "block_id"
  workouts |o--o{ prescriptions : "(workout_id, block_id) composite FK (4b); NULL on legacy rows"
  workouts |o--o{ workouts : "copied_from_workout_id, SET NULL"
  movements ||--o{ prescriptions : "movement_id"
  prescriptions ||--o{ prescription_quantities : "typed targets (4b)"
  quantity_slots ||--o{ prescription_quantities : "(slot, dimension)"
  units ||--o{ prescription_quantities : "(unit, dimension)"
  prescriptions ||--o{ prescription_targets : "per-athlete load and reps (legacy)"
  profiles ||--o{ prescription_targets : "profile_id"
  workouts |o--o{ sessions : "workout_id, SET NULL (4a-ii)"
  prescriptions |o--o{ entries : "prescription_id, SET NULL (4a-ii)"
  program_blocks ||--o{ program_assignments : "block_id (5); template blocks only, writer-enforced"
  profiles ||--o{ program_assignments : "profile_id (5); same household, writer-enforced"
  program_assignments ||--o{ program_assignment_weekdays : "assignment_id (5)"
  profiles ||--o{ workout_moves : "profile_id (0036)"
  program_assignments ||--o{ workout_moves : "assignment_id (0036)"
  workouts ||--o{ workout_moves : "workout_id (0036)"
  household_members |o--o{ workout_moves : "moved_by, SET NULL (0036)"
  households |o--o{ admissions : "an invite's group, or the one setup made (0034)"
  household_members |o--o{ admissions : "invited_by, while unused, NO ACTION (0040)"

  program_blocks {
    bigint id PK
    uuid public_id UK "anti-IDOR"
    bigint household_id FK "the authz root"
    text kind "legacy or template (4a-i)"
    uuid client_id "UNIQUE per household; required on template"
    text starter_slug "one live copy of each starter per household (0038)"
    text name
  }
  workouts {
    bigint id PK
    uuid public_id UK "anti-IDOR"
    uuid client_id "UNIQUE per block (block_id, client_id)"
    bigint block_id FK
    text name
    bigint copied_from_workout_id FK "SET NULL"
    text copied_from_program_name "frozen on Copy"
  }
  block_day_workouts {
    bigint block_id FK
    int weekday "the week template"
    int idx "order within the day"
    bigint workout_id FK "composite with block_id"
    text label "optional"
  }
  prescriptions {
    bigint id PK
    uuid public_id UK "anti-IDOR"
    bigint block_id FK
    bigint workout_id FK "4b; XOR with day_role"
    text day_role "legacy rows only"
    uuid client_id "4b; on template rows; UNIQUE per workout"
    int sets "prescribed set count"
    text notes "the author's instructions"
    text rest_after "a superset's last item only"
    text superset_label "copied to supersets.prescription_group"
    int superset_order "place in the group"
  }
  prescription_quantities {
    bigint prescription_id FK
    text slot "FK as a pair with dimension"
    text dimension "denormalized for the two pair FKs"
    text unit "FK as a pair with dimension"
    numeric value_min "NULL means no target"
    numeric value_max "a range needs both ends"
  }
  sessions {
    bigint workout_id FK "identity only"
    text workout_name "frozen at log time"
  }
  entries {
    bigint prescription_id FK "identity only"
    int prescription_set "1-based; marks a row logged in a program"
    text prescribed_snapshot "what was asked, frozen"
  }
  program_assignments {
    bigint profile_id FK
    bigint block_id FK
    int idx "the athlete's program order"
    date active_from "NOT NULL"
    date active_to "inclusive last day; NULL while open"
  }
  program_assignment_weekdays {
    bigint assignment_id FK
    int weekday "0 is Sunday"
    date effective_from "inclusive first day; backfilled (0035); a CHECK refuses NULL (0039)"
    date effective_to "inclusive last day; NULL while open (0035)"
    uuid opened_by_change_id "the Change days clientId that opened it (0035)"
    uuid closed_by_change_id "the Change days clientId that closed it (0035)"
  }
  workout_moves {
    bigint id PK
    uuid change_id UK "the move's clientId (0036)"
    bigint profile_id FK
    bigint assignment_id FK
    bigint workout_id FK
    date first_due_day "home: the occurrence key with the three FKs"
    date from_day "where it sat before this move"
    date to_day "where it sits now; differs from from_day"
    text reason "MOVE_REASONS or NULL"
    bigint moved_by FK "the member who moved it; SET NULL"
    timestamptz superseded_at "a later move; with superseded_by_change_id"
    timestamptz cleared_at "a move home; with cleared_by_client_id"
  }
```

## 5. Deploy & CI topology

```mermaid
flowchart TB
  DEV["feature branch → PR"] --> CI
  subgraph CI["GitHub Actions — on every PR"]
    S["<b>changed-scopes.mjs</b> (base's copy)<br/>run_mutations · run_build · run_e2e<br/>skip only on a literal false<br/>catalog data: not a mutation trigger"]
    Q["<b>quality</b><br/>prettier · eslint · tsc · vitest · next build (scoped) · bundle size<br/>+ drizzle-kit check + drift guard + PGlite db:verify"]
    E["<b>e2e</b><br/>Postgres 17 service · migrate+seed · Playwright smoke<br/>skips docs-only PRs (scoped) · ci-skip-e2e label override"]
    M["<b>mutations</b> × 8 shards, only on a PR that touches the database layer<br/>(any other: skipped, and main proves it)<br/>each patch must turn db:verify RED<br/>→ <b>mutations-total</b>: every patch ran once"]
    S --> Q
    S --> E
    S --> M
    G["<b>gitleaks</b>"]
    V["<b>verifiers</b>: allowed by an Actions policy since 2026-12-18 · not yet required<br/>(pull_request_target: main's workflow and scripts)<br/>detect: a verifier path or a skip label? → wait for the maintainer<br/>then main's feature-guide · catalog · status · hold-the-bar checks<br/>on the PR's tree, read as data"]
  end
  CI --> PREV["Vercel preview<br/>(preview scope: seed-only Neon project,<br/>own Upstash, no prod secret)"]
  DEV -. "a writer comments @claude review<br/>(on request only)" .-> CR["<b>claude-review</b> (advisory, never required)<br/>gate: secret set? if not, a dormant notice<br/>review: model, read-only token, PR head as data<br/>→ post: no model; scans, then one comment"]
  CR -. "one review comment" .-> REV
  PREV --> REV["review + squash-merge to main"]
  REV --> MIG["migrate-on-deploy<br/>GH Actions single migrator<br/>migrate.yml (prod) + migrate-preview.yml"]
  REV --> PROD["Vercel prod (pooled Neon, Node runtime)"]
  REV --> MAIN["push to main: 4 mutation shards, every patch the push can affect; a burst of pushes coalesces to at most two runs<br/>red → one issue, 'mutation gate red on main'; every patch green → it is closed"]
  MIG --> NEON[("Neon: production")]
  MIG --> NEONP[("Neon: mat-plan-preview<br/>seed-only, separate project")]
  PROD --> NEON
  PREV --> NEONP
```

> `e2e` soaks as non-blocking until **PR 28**, then becomes a required check. Squawk (migration lint)
> and a Neon-branch apply are documented gates not yet wired into `ci.yml` (a follow-up).
>
> ⚠️ **Previews do NOT get a Neon branch of production, and never did.** This diagram said
> "Neon branch (prod-shaped)" in the present tense for months. A preview reads a **separate,
> seed-only Neon project** — a branch is a copy-on-write clone, so it would put every family's
> bodyweight in every preview ([OPS-1](./plans/ops-1-preview-isolation.md)). The unwired
> prod-shaped rehearsal is a different thing, and when it is built it must branch the **preview**
> project or use an anonymized snapshot, for the same reason.

## 6. Roadmap to MVP and beyond

```mermaid
flowchart LR
  B["Bootstrap ✅"] --> V0["v0 ✅<br/>thin slice"]
  V0 --> V1["v1 🚧<br/>online logger 🎯 MVP"]
  V1 --> AI1["AI-1<br/>NL logging + eval"]
  AI1 --> V15["v1.5<br/>offline PWA + Clerk"]
  V15 --> V2["v2<br/>PPL + engine"]
  V2 --> V3["v3<br/>AI depth + MCP/REST"]
```

## 7. v1 build order & parallelization

The serial spine (schema → catalogs) must land first; then the feature slices are additive on the
settled model and **fan out in parallel**, before the serial tail (edit → prefill → export → capstone).

```mermaid
flowchart LR
  V11["V1-1<br/>generalize schema<br/>(a → b → c)"] --> V12["V1-2<br/>seed catalogs<br/>+ coverage test"]
  V12 --> BAND
  subgraph BAND["parallelizable — additive on the generalized model"]
    direction TB
    V13["V1-3 profile tiles"]
    V14["V1-4 weigh-ins"]
    V15["V1-5 checkins / habits"]
    V16["V1-6 calisthenics totals"]
    V17["V1-7 life activities"]
    V18["V1-8 strength session"]
  end
  BAND --> V19["V1-9 fix-a-set (LWW)"]
  V19 --> V110["V1-10 block-template prefill"]
  V110 --> V111["V1-11 copy-set-to-kid"]
  V111 --> V112["V1-12 a11y pass"]
  V112 --> V113["V1-13 CSV export"]
  V113 --> V114["V1-14 full-day E2E<br/>🎯 MVP complete"]
```

> Migrations serialize by rule (one per PR, drift-checked, forward-only), so schema-touching PRs stay
> on the spine; the parallel band is app-layer (no new migrations). The **training-log day**
> (`2026-07-20`) becomes fully loggable once V1-4 + V1-8 + V1-5 + V1-6 land, and V1-13 exports it.

## 8. Household deletion — the only path that removes rows (PRIV-1)

The procedure is [runbooks.md](./runbooks.md) → "Delete a household and everyone in it"; this is its
shape. It spans three systems and is irreversible, which is why the ordering is drawn rather than
left in prose. Since `PRIV-3` 2b-ii the database part is the script `erase-household`, and three
edges carry the non-obvious constraints: **the sign-in accounts are captured before the apply**, from
the last dry run's `PERSONAL` block (after AUTH-1 the mapping lives in the rows the apply destroys);
**an unknown outcome is reconciled before anything outside the database is touched** (4b); and **no
Clerk account is deleted without a re-check**, which refuses what it can recognise as not
production (when H was the last household, its own last-household refusal is the check: no other
household and no live membership row), and whose `target:` host and households note the operator compares with the erasure's. A
`here: hidden` account is never deleted.

```mermaid
sequenceDiagram
  autonumber
  actor OP as Operator
  participant CH as Household<br/>(verified channel)
  participant LED as Deletion ledger<br/>(outside git + DB)
  participant APP as App
  participant PG as Neon Postgres
  participant CLK as Clerk

  CH->>OP: "please delete us"
  OP->>CH: confirm with the owner who asked, at their sign-in address
  Note over OP,CH: never the address that asked
  OP->>CH: scheduled for T+7, here is how to cancel
  OP->>CH: every other live owner told, at their sign-in address (may object)
  OP->>LED: request date · household public_id · Requester: owner · requester's address
  OP->>PG: read-only role check: the requester owns this household
  CH->>APP: household exports its own data
  Note over OP,CH: export is PARTIAL — offer a full extract
  OP->>PG: erase-household dry run (read only): counts, pre-flights, PERSONAL block
  OP->>LED: PERSONAL block (both marks) · target host · households note
  alt any pre-flight non-zero
    PG-->>OP: STOP: locate (letters table), correct, dry run again
  else clean
    OP->>PG: cut restore branch, no compute (whole DB — not a per-household net)
    OP->>CH: re-confirm, immediately before applying
    OP->>PG: --apply with the dry run's total: one transaction, graph order
    Note over PG: entries BEFORE sessions and supersets<br/>no deleted_at in any WHERE
    alt ✓ erased N row(s)
      PG-->>OP: PERSONAL block · restore point
    else no ✓ line (4b)
      OP->>PG: dry run again: NOT FOUND + households note, or start again
    end
  end
  OP->>PG: erasure-account-recheck (5b): a live membership? positions only
  OP->>CH: the waitlist, invitations of accounts to delete (read back)
  OP->>PG: erasure-account-recheck again (6)
  OP->>CLK: delete only "no" (or the last-household refusal) + here: live, keep the rest, with the reason
  OP->>LED: apply date · outcome · restore point · each account deleted or kept
  Note over OP,CH: same day: mailbox and operator copies deleted, every store read back
  OP->>CH: done + what remains (notice → Deleting your data) + when the copy goes
  OP->>PG: delete the restore branch (T+7 after apply)
  OP->>LED: branch-deleted date · requester's address removed, then clear the entry
  Note over OP,CH: then the confirmation thread is deleted
```

⛔ **Two preconditions this diagram assumes**: the household's `public_id` is **not a seed id** (an
older seed could re-create it; the seeded household goes with `CAT-3`'s fresh start instead, see
`runbooks.md` → "A household or athlete with a seed id"), and **`OPS-3`'s per-household restore has been
rehearsed** (without it a mistaken deletion is not practically recoverable, because the branch above
restores _everyone_).

### 8a. The erasure graph — one list, read by every deletion (PRIV-3)

`PRIV-3` turns the runbook's delete order into code: `HOUSEHOLD_GRAPH` in
`packages/db/src/erasure/graph.ts`, proved against the catalog by `db:verify` (P1, P2, P7, P8 in
`packages/db/scripts/verify/erasure.ts`). The guide is [erasure.md](./features/erasure.md). The graph,
the core (2a), the fresh start's one-shot erasure (CAT-3 R0), the standing `erase-household` (2b)
and the standing `erase-athlete` (3-ii) exist; the ledger replay is planned (`OPS-3`). The athlete grain is the graph's 11 tables reachable from `profiles`, which is `ATHLETE_GRAPH`.
Since `PRIV-3` 3b-i the core also has a program grain: a list of the household's template programs,
`PROGRAM_GRAPH`'s 5 tables, refused while anyone's row refers to them; its entry, `remove-programs`,
is 3b-ii's. Since 3c-i it also has a workout grain (`WORKOUT_GRAPH`'s 4 tables) and an item grain
(one typed item, `ITEM_GRAPH`'s 5 tables), each check counted own and foreign; their entries,
`remove-workout` and `remove-item` (3c-ii), run on `remove-programs`' skeleton: a dry run that prints
counts only, and an apply that restates the total and a digest read under the core's locks.

```mermaid
flowchart TD
  G["HOUSEHOLD_GRAPH<br/>23 tables, child before parent<br/>12 of them athlete grain, 5 program grain"]
  P["db:verify P1 P2 P7 P8<br/>the catalog and a household in every table"]
  C["delete core (PRIV-3 2a, athlete grain 3-i, program grain 3b-i,<br/>workout and item grains 3c-i)<br/>lock the grain's parent rows<br/>re-run pre-flights: a to h, a b c h for one athlete,<br/>or named checks for programs, a workout or an item<br/>delete in graph order"]
  EH["erase-household (PRIV-3 2b)<br/>household grain: all 23"]
  EA["erase-athlete (PRIV-3 3-ii)<br/>athlete grain: the 11"]
  RM["remove-programs, remove-workout, remove-item<br/>(PRIV-3 3b-ii, 3c-ii)<br/>refused while anyone's data refers to the target"]
  L["deletion ledger<br/>grain and public id"]
  OS["erase-seeded-household (CAT-3 R0)<br/>the fresh start, once, production only,<br/>tied to its dry run's total"]
  R["OPS-3 restore<br/>walks the graph in reverse,<br/>then replays the ledger through the core"]
  P -. proves .-> G
  G --> C
  C --> EH
  C --> EA
  C --> OS
  C --> RM
  RM --> L
  EH --> L
  EA --> L
  L --> R
  G --> R
```
