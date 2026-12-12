---
name: ui-screenshot
description: Capture Playwright screenshots of a mat-plan UI screen for a PR at three widths — the prod build on a throwaway database, saved to .screenshots/ and published to the PR. Use on ANY PR that changes the UI (a new or changed page, component or visible state), before opening the PR, or when the user says "screenshot this", "capture the screen".
---

# UI screenshot for a PR

**When:** every PR that changes something visible (a page, component, or state), before finalizing
the PR — and 🔴 **AFTER the review round on a PR deep enough to have one** _(maintainer, 2026-11-07)_.
A capture is a prod build plus an ephemeral Postgres; a review that changes a heading or a label
invalidates every image. `PROF-1` a-r paid for three capture-and-publish cycles on one screen because
the camera came first. **build → panel / review → reconcile → capture → open the PR.** The UX panel
itself still runs BEFORE implementation (AGENTS.md → UI PR rules); it is the camera that waits. Placement, the three widths and the `--note` rule are in AGENTS.md → "UI PR rules". Every
capture is taken at mobile (390), tablet (820) and desktop (1280) automatically (`VIEWPORTS` in
`apps/web/scripts/capture.ts`). PNGs go in the gitignored `.screenshots/` folder and are **never
committed**.

## Procedure — the ephemeral-DB script (primary)

Playwright is a real dev dependency and the capture is a committed script. No MCP needed.

🔴 **There is no login step (AUTH-1 1d).** The capture used to drive the same `e2e/login.ts` helper
the smoke used, entering the shared access code. The gate is deleted, and the harness authenticates
one level lower: `screenshot:ephemeral` sets `E2E_SESSION_BYPASS_USER_ID` before the server boots, so
every request already carries a session. ⚠️ **A session-gated route can only be captured under a
harness that sets it** — `pnpm --filter web screenshot` against a plain `pnpm dev` will shoot the
signed-out redirect instead.

**Default flow — self-contained, never touches live Neon.** `screenshot:ephemeral` boots a throwaway
**`embedded-postgres`** (a real Postgres binary on an ephemeral TCP port — no Docker, no creds),
migrates + seeds it via the `packages/db` scripts, runs `next start` against it, captures the route,
and tears everything down. It manages the server + DB itself — no manual build/start, no `.env.local`.

```bash
pnpm --filter web screenshot:ephemeral /                          # the PUBLIC landing
pnpm --filter web screenshot:ephemeral /p                         # the profile picker (also the default)
pnpm --filter web screenshot:ephemeral /p/<seed-id> --state empty           # a seeded profile's Today
pnpm --filter web screenshot:ephemeral /p/<seed-id> --state already-logged  # Today with a habit + a
                                                                            #   brush-teeth metric pre-logged
pnpm --filter web screenshot:ephemeral /p --theme dark            # the DARK half of the pair (UI-4)
```

- `<seed-id>` is `SEED_PROFILE_PUBLIC_ID` from `@mat-plan/db` (`e2e/steps.ts` builds
  `SEED_PROFILE_ROUTE` from it); that's where the check-ins/bodyweight/strength forms live. A Today
  capture is named `today`. **There is no `/p` shorthand any more** (OSS-2): `/p` is the real picker
  route, and the shorthand would have silently captured the wrong screen.
- ⚠️ **Every route is captured the same way now.** This used to say a route in `PUBLIC_PATHS` (and
  `/gate`) was captured _without_ the gate login, because a logged-in capture of `/` would show the
  picker the proxy redirected to. Both halves are gone: there is no login step, and `1c-3b` already
  deleted that forward, so `/` renders the landing for everyone.
- **`--theme light|dark`** (UI-4) emulates `prefers-color-scheme`, which the app's default `Auto`
  theme follows — so the dark capture needs no storage seeding and no clicking the toggle. The theme
  rides the filename **stem** (`design-tokens-dark-mobile.png`), so a light/dark pair sits side by
  side in `.screenshots/`. **Capture both themes whenever the change is visible in both** — i.e. any
  token, palette or surface change. Six files (3 widths × 2 themes); attach at least mobile + desktop
  of each.
- 🔴 **A capture fails on any console error, warning or uncaught exception** (DX-14), at any of the
  three widths. The PNGs are still written, and the run exits non-zero with every message tagged by
  width (`[mobile] error: …`). A screen that renders fine but logs a hydration mismatch or a CSP
  refusal is not evidence of a working UI. **Fix the cause.** `--allow-console` downgrades the
  failure to a printed warning. It is only for a state that is meant to error, or a known defect
  that already has its own row, and the PR says which.
- **Always pass `--build`** after changing UI: the script reuses an existing `.next`, so without it
  you capture whatever was last built (often `main`'s UI).

### ⚠️ If the state only exists after a TAP, capture it anyway — do not write it off

**There are two kinds of `--state`, and forgetting the second is how a PR ships with screenshots that
do not show the change.**

- **Seeded states** — `STATES` in `screenshot-ephemeral.ts` maps the name to a fixture seeder that
  writes rows before the capture (`already-logged`, `calisthenics`, `strength-session`,
  `status-badges`).
- **Interaction states** — `INTERACTIONS` maps the name to a Playwright function that **drives the
  running app** after load: click, type, toggle. The fixture entry is `null`. This is how transient
  CLIENT state gets captured — a scaffolded form, a collapsed card, a warning that only appears after
  a chip is tapped. None of it is in the database and none of it can be seeded.

**So the rule: if a reviewer cannot see the change in the default capture, add an entry — do not put
"not capturable" in the PR body.** Adding one is ~15 lines beside the existing examples.

Three things that bite:

- **Drive the UI to FIND the target, don't hardcode.** The YDP rotates A/B on date parity, so which
  movements are on today's card depends on the day the capture runs. `form-bw-warning` opens each
  card in turn and stops at the first that warns; a hardcoded "movement 5" would be right one day in
  two. Throw a message naming the fix (usually `--tz`) when the state is unreachable.
- **The capture's "today" is the app's default zone, not your machine's.** Without `--tz` the
  throwaway-DB capture runs the browser in `DEFAULT_TIME_ZONE`, the zone the seeders write "today"
  in, so a late-night run on another coast still finds today's seeded rows. With `--tz`, the
  browser's day moves and the seeded rows do not.
- **`sr-only` controls need `{ force: true }`.** The load-mode chips clip their input so the _label_
  can be the 44px tap target. They are genuinely in the a11y tree — `getByRole` finds them — but
  Playwright's actionability check treats a clipped element as not visible and times out.

- `--state already-logged` seeds fixture rows so the **data-dependent** "already logged today" state
  renders without writing to the real DB.
- The PNGs land in `apps/web/.screenshots/<slug>-<width>.png` (e.g. `today-mobile.png`,
  `today-already-logged-desktop.png`);
  the first run builds (`next build`) and is slower; later runs reuse `.next` (pass `--build` to force).
- Run `pnpm --filter web exec playwright install chromium` once if the browser isn't present.

**Opt-in — capture against a live/running server (the OLD behavior).** Only when you deliberately want
the running app's own DB (e.g. live Neon). This writes REAL rows for data-dependent states, so it is
gated behind an explicit flag:

```bash
pnpm build                                            # env: DATABASE_URL
(cd apps/web && node_modules/.bin/next start -p 3996 &)
for i in $(seq 1 30); do curl -s -o /dev/null http://localhost:3996/ && break; sleep 0.5; done
pnpm --filter web screenshot:ephemeral / --use-live-db     # or SCREENSHOT_ALLOW_LIVE_DB=1
```

⚠️ The readiness probe is `/`, not `/gate` — that route 404s after `1d`, so the old loop would have
spun for its full 30 iterations and then captured against a server it never confirmed was up. And a
**session-gated** route is not capturable this way at all: this server reads your real `.env.local`,
so it has no bypass principal. Use the default ephemeral flow for those.

Override the target with `SCREENSHOT_BASE_URL` if not on `:3996`. (The bare `pnpm --filter web
screenshot <route>` script still exists for this same already-running-server case.)

**Publish:** `pnpm --filter web screenshots:publish --pr <n> --comment` (add
`--note "<what changed>"` from the second round; the script refuses without it, and `--only <substr>`
filters files). It uploads to the orphan `screenshots` branch and posts `github.com/.../raw/...` links,
the form that renders; `raw.githubusercontent.com` and base64 `data:` URIs don't
([lessons.md](../../../docs/lessons.md) → GitHub / PRs). Confirm `git status` is clean (`.screenshots/` is gitignored). If you started a `--use-live-db`
server, kill it (`pkill -f "next start -p 3996"`) — the default ephemeral flow cleans up after itself.

## Fallback — the Playwright MCP (when the script can't run)

If Playwright/deps aren't installed or the script is unavailable, drive the running prod server with
the Playwright MCP directly (load via ToolSearch: `browser_navigate`, `browser_snapshot`,
`browser_type`, `browser_take_screenshot`, `browser_close`):

- ⚠️ **No code to enter (AUTH-1 1d).** This began with reading `ACCESS_GATE_PASSWORD` out of
  `.env.local`, navigating to `/gate`, and typing it. There is no gate; a **public** route (`/`,
  `/privacy`, `/sign-in`) needs no auth at all, and a session-gated route cannot be reached this way
  — Google sign-in is not drivable from a script, which is why the harness arms a bypass principal
  instead. Capture public routes here; use `screenshot:ephemeral` for everything else.
- `browser_navigate` → the target route; `browser_take_screenshot` (`fullPage: true`, `type: 'png'`).
- Move the PNG into `.screenshots/` (the MCP may drop it in the repo root); `browser_close`.

## Guidance

- Capture **each distinct changed screen/state** (e.g. empty state vs populated; error state). For a
  changed screen, a before/after pair is ideal.
- Prefer the **prod build** over `next dev` so the screenshot reflects real CSP/styling.
- Optional: capture light **and** dark (the app is theme-aware) when the change is visual/design-heavy.

## Red flags

- Capturing before the review round on a PR deep enough to have one: a reviewed label or heading invalidates every image (maintainer, 2026-11-07)
- "Not capturable" in a PR body for a state that only exists after a tap, instead of adding an `INTERACTIONS` entry (#171)
- Publishing a capture whose console logged an error or warning without saying so, or passing `--allow-console` with no reason in the PR (#390)
- A capture after a UI change without `--build`, which shoots whatever `.next` last held (hypothesis)

## Done when

- [ ] Captured after the review round, from a fresh `--build`.
- [ ] Three widths; both themes when the change shows in both; every changed state, interaction states included.
- [ ] The console was clean, or `--allow-console` is named in the PR with the reason.
- [ ] Published with `screenshots:publish` (`--note` from the second round on), and nothing committed.
