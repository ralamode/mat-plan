# The e2e household gets room for retries: a test-only athlete cap

_Tech debt: "The e2e suite spends about 22 of its household's 25 athlete slots per run, leaving
about 3 for retries" (`docs/tech-debt.md`). Status: **plan, reconciled after a three-lens panel
(round 1).** The maintainer picked "B: test-only cap" (2026-11-26): raise the household athlete cap
only while the e2e sign-in bypass is armed. Built by lane S (board, 2026-11-30)._

## Where this sits

- **Owning row:** the tech-debt entry above. Its trigger has fired: "the next spec that adds an
  athlete must pick one of the two" fixes.
- **Standalone tech debt**, Beta 0. It gates nothing.
- _Roadmap alignment (2026-11-30): checked against the private roadmap; nothing to add here._
  Roadmap: none moved.
- **`ID-1`:** answered in the log; none of the six is touched. Production behaviour does not
  change.
- **Gate 1 (2026-11-30, from `gh pr list`):**

  | Shared file                                | Open PRs   |
  | ------------------------------------------ | ---------- |
  | `apps/web/scripts/screenshot-ephemeral.ts` | #845, #851 |
  | `apps/web/e2e/steps.ts`                    | #845       |
  | `apps/web/lib/constants.ts`                | #845, #851 |
  | `docs/tech-debt.md`                        | #849, #851 |
  | `docs/features/write-path.md`              | #851       |

  Every hunk is small and in a different region. **Order: this PR merges after #845 and #851,
  merging `main` in.** The board records the order (lanes do not edit `docs/roadmap.md`).

## The defect

- **The budget is nearly spent.** The e2e database is fresh per run and holds one household, capped
  at `MAX_HOUSEHOLD_ATHLETES` (25, `packages/shared/src/profiles.ts:210`). A fresh run spends about
  22 slots (`apps/web/e2e/steps.ts:293-297`), and archiving frees none.
- **A retry re-adds its athletes.** CI retries once (`playwright.config.ts:53`), so two or three
  retries in one run reach the cap.
- **The failure is misattributed.** At the cap, `createProfile` answers `full`, and the retried spec
  fails looking like the feature under test broke.

## Acceptance

1. **The cap is raised under the bypass.** While the test session bypass is armed,
   `createAthlete` passes `E2E_HOUSEHOLD_ATHLETES` (100) to the writer, which then accepts athletes
   past 25 and refuses at 100. Both comparisons, `full` and the duplicate warning's `atCap`, read
   the passed cap.
2. **Production is unchanged.** Unarmed, the cap is `MAX_HOUSEHOLD_ATHLETES`.
3. **Contained like the bypass, pinned in `bypass-is-contained.test.ts`.**
   - `householdAthleteCap` is named only in `lib/dal/session.ts` (the chooser) and
     `lib/dal/profiles.ts` (the one caller).
   - `athleteCap` appears among app sources only in `lib/dal/profiles.ts`, on a line matching
     `athleteCap: householdAthleteCap()`, so a literal `{ athleteCap: 100 }` fails.
   - `E2E_HOUSEHOLD_ATHLETES` is named only in `lib/constants.ts`, `session.ts` and
     `scripts/screenshot-ephemeral.ts`. It lives in `apps/web`, which packages cannot import, so the
     scan's `apps/web` root covers it.
4. **The writer fails closed.** An absent or `undefined` cap means production's cap (a destructure
   default, `{ athleteCap = MAX_HOUSEHOLD_ATHLETES } = {}`). Any other value that is not a safe
   integer of at least 1 throws, `null` and `NaN` included, so a cast cannot remove the quota.
5. **The capture state still renders at its cap.** `screenshot:ephemeral` arms the bypass. Its
   at-cap fixture fills to `E2E_HOUSEHOLD_ATHLETES`, and the state's interaction waits for the
   at-cap callout, so a fixture that misses the live cap throws instead of capturing the ordinary
   warning.

## Design

- **`apps/web/lib/constants.ts`:** `E2E_HOUSEHOLD_ATHLETES = 100`, beside the household copy. Its
  docblock says why 100: 4 seeded athletes plus about 22 added per run, doubled for one retry of
  every spec, is about 48, and 100 leaves room for specs not yet written.
  - **Why `apps/web` and not `packages/shared`** (panel): only app code reads it, and a package
    cannot then reference it unseen by the containment scan.
- **`packages/db/src/writers/profile.ts`:**
  - `createProfile(exec, scope, input, options: { athleteCap?: number } = {})`, with the cap
    defaulting to `MAX_HOUSEHOLD_ATHLETES`. That is the shape of `:111` in the same file. It is
    validated at the top (Acceptance 4) and threaded through the locked path to `addProfile`, whose
    two comparisons read it.
  - The cap is a **separate argument, never part of `input`**: `profile-actions.ts` spreads `input`
    from the request. The docblock says so. A per-household limit, if `ID-1` or a plan ever stores
    one, would arrive through this argument.
  - The import of `MAX_HOUSEHOLD_ATHLETES` stays, so patches `13` and `33` keep applying.
- **`apps/web/lib/dal/session.ts`:** `export function householdAthleteCap(): number`, which returns
  `sessionBypassUserId() ? E2E_HOUSEHOLD_ATHLETES : MAX_HOUSEHOLD_ATHLETES`. It lives here because
  the predicate may be named in this module alone; any other home widens `READS_PREDICATE`. The
  module docblock gains a line for it.
- **`apps/web/lib/dal/profiles.ts`:** `createAthlete` passes `{ athleteCap: householdAthleteCap() }`.
- **`apps/web/scripts/screenshot-ephemeral.ts`:**
  - `seedHouseholdAtCap` fills to `E2E_HOUSEHOLD_ATHLETES`. It is a direct insert.
  - It also gains a locality assertion (`assertDbTargetAllowed(dbUrl, false)`): it takes any URL
    today and is safe only by call order, and 100 rows raises the cost of a mis-wire.
  - The `duplicate-at-cap` interaction waits for `HOUSEHOLD_FULL`.
- **`packages/db/scripts/verify.ts`:** the 28 existing calls are unchanged (the default). A raise
  case goes after the replay-at-cap case (`:7658`) and before the cleanup (`:7660`), so the
  "still at 25" checks before it stay true and patches `22` to `25` still fail on their own lines
  first. Its keys use fresh `clientId`s outside `45100-45124` and `45999` (`:7603`), or the replay
  step would answer them. With household B at 25, in this order:
  - a duplicate name with cap 26 answers `atCap: false`;
  - `{ athleteCap: MAX_HOUSEHOLD_ATHLETES + 1 }` creates the 26th (`deepEqual` an ok result);
  - one more answers exactly `{ ok: false, reason: 'full' }`;
  - a `NaN` cap and a `null` cap throw;
  - the new rows are added to the section's cleanup (`:7658`).
- **Mutation patches:**
  - **regenerated:** `22`, `24`, `30` and `31` (the comparisons), and `446`, `447` and `591` (the
    locked path's argument). Each still mutates what it did, and their README rows are refreshed.
    The source is committed before the patches are cut.
  - **new `431`:** the `full` comparison ignores `athleteCap`; the raise case turns RED.
  - **new `432`:** the `atCap` comparison ignores it; the `atCap: false` case turns RED.
  - The numbers are lane S's block, confirmed with the board before they are claimed.

## File-by-file changes

| File                                                                           | Change                                                                                                               |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `packages/db/src/writers/profile.ts`                                           | EDIT. The optional, validated `athleteCap`.                                                                          |
| `packages/db/scripts/verify.ts`                                                | EDIT. The raise, `atCap` and `NaN` cases.                                                                            |
| `packages/db/scripts/mutations/{22,24,30,31,446,447,591}-*.patch`, `README.md` | Regenerated.                                                                                                         |
| `packages/db/scripts/mutations/{431,432}-*.patch` (+ `.expect`)                | NEW.                                                                                                                 |
| `apps/web/lib/constants.ts`                                                    | EDIT. `E2E_HOUSEHOLD_ATHLETES`.                                                                                      |
| `apps/web/lib/dal/session.ts`                                                  | EDIT. `householdAthleteCap()`, and the docblock.                                                                     |
| `apps/web/lib/dal/session.test.ts`                                             | EDIT. Unarmed gives `MAX_HOUSEHOLD_ATHLETES`, armed gives `E2E_HOUSEHOLD_ATHLETES`; a pin that the second is larger. |
| `apps/web/lib/dal/profiles.ts`                                                 | EDIT. Pass the cap.                                                                                                  |
| `apps/web/lib/dal/profiles-duplicate.test.ts`                                  | EDIT. `householdAthleteCap` mocked to a sentinel (7); `createProfile`'s fourth argument matches `{ athleteCap: 7 }`. |
| `apps/web/lib/dal/profiles.test.ts`, `profiles-authority.test.ts`              | EDIT. Their `./session` mocks gain `householdAthleteCap`.                                                            |
| `apps/web/test/bypass-is-contained.test.ts`                                    | EDIT. Acceptance 3's three pins; its header no longer says "exactly one reader" of the bypass's effects.             |
| `apps/web/scripts/screenshot-ephemeral.ts`                                     | EDIT. As Design.                                                                                                     |
| `apps/web/e2e/steps.ts`                                                        | EDIT. The budget comment names the new cap, the one place the number lives.                                          |
| `apps/web/lib/env.ts`                                                          | EDIT. The `:218-219` comment: the predicate now feeds two things in `session.ts`.                                    |
| `packages/shared/src/profiles.ts`                                              | EDIT. The cap's docblock: the writer enforces the cap it is passed, which defaults to this.                          |
| `.github/SECURITY.md`                                                          | EDIT. The bypass section: it also raises the athlete cap, under the same containment.                                |
| `docs/features/write-path.md`                                                  | EDIT. One line, as it owns `lib/dal/` and `writers/`.                                                                |
| `docs/tech-debt.md`                                                            | EDIT. The entry is closed.                                                                                           |
| `docs/changelog/…`                                                             | NEW fragment.                                                                                                        |
| `.github/workflows/ci.yml`                                                     | **No change**: the smoke step's env already arms the bypass, and the mutation shards pick up new patches.            |

About 300 lines, plus the regenerated patches.

## Test plan

- **The DAL test** (`profiles-duplicate.test.ts`). Probe: hardcode `MAX_HOUSEHOLD_ATHLETES` in the
  DAL call, and it must turn red.
- **The chooser test** (`session.test.ts`). Probe: swap the ternary's arms.
- **The containment pins.** Probe each of:
  - an aliased import of `householdAthleteCap` in another DAL file;
  - a literal `{ athleteCap: 100 }` in `profiles.ts`;
  - `E2E_HOUSEHOLD_ATHLETES` named in a component.
- **`db:verify`'s raise, `atCap` and `NaN` cases.** Patches `431` and `432` turn the raise and
  `atCap` cases RED, and `433` (added in review: the validation deleted) turns the `NaN` case RED;
  the regenerated patches stay RED on their original lines.
- **The e2e suite**, unchanged; it simply has room.

## Alternatives considered

- **(A) Specs reuse athletes:** the maintainer's other option. Not picked.
- **A separate env var for the cap:** a second test-only switch to contain, instead of riding the one
  that has a boot refusal and a locality check.
- **A required `athleteCap` argument** (the first draft): it touches 28 `verify.ts` calls and every
  locked-path patch, and pushes the PR past 400 lines. The default fails toward production's rule.
  The DAL test, the containment pins and the validation cover what "required" was meant to.
- **The constant in `packages/shared`** (the first draft): no package reads it, and a package could
  reference it unseen.
- **The chooser in `lib/env.ts`**, frozen beside `BYPASS_PRINCIPAL`, as `catalogLibraryName()` is: a
  household rule in the env module. `session.ts` keeps it beside the principal it derives from.
- **Reading the bypass inside `packages/db`:** the writer has no env access.
- **Raising the cap at build time:** `e2e:local` and CI build the same production bundle that ships.

## Risks and limits

- **The bypass now changes a business rule, not only who is signed in.** Its containment is
  unchanged: it arms only against a local database (`lib/env.ts`'s boot refusal;
  `check-preview-isolation.mjs` refuses the variable in any Vercel scope). `SECURITY.md` says so.
- **Three zod bounds still assume 25 athletes:**
  - `program-shapes.ts:349` (`programListSchema`, parsed on every `/programs` load);
  - `program-shapes.ts:503` (`assignDraftSchema`, the Put on action);
  - `day-shapes.ts:256` (DayPlan `athletes`, parsed only in `db:verify`).

  Each is reached only by **more than 25 un-archived athletes on one program**, or in the household.
  No spec does that, and the capture's fillers are on no program. Cleanup is best-effort, though
  (`archiveAdded` swallows errors), so a leak that 25 used to bound is now bounded at 100. These
  files are `packages/shared/src/program/`, which lanes do not edit.

- **`HOUSEHOLD_FULL` says 25** when the e2e household is refused at 100. Under the bypass only; no
  spec asserts it.
- **The capture's rail** lists about 100 athletes on `/p/new`; it scrolls (`nav-rail.tsx:82`).
- **Rollback:** revert. No migration, no data.

## Out-of-scope

- Freeing a slot on archive.
- The three zod bounds above.
- The stale "25" budget comments in seven specs and `nav-rail.tsx:75`. Two of those specs are
  guide-owned; `steps.ts` becomes the one place the number lives.
- `session.test.ts:175,180` re-typing the bypass id (found outside the diff).

## Review-response log (adversarial panel)

### Engineering panel (round 1), 2026-11-30

> Models: Fable for the security, correctness and scope lenses.

| #           | Lens                                | Critique (short)                                                                               | Verdict      | Resolution                                                              |
| ----------- | ----------------------------------- | ---------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------- |
| C-B1        | Correctness (BLOCKING), Security S3 | No test fails if the DAL never passes the raised cap                                           | **accepted** | A sentinel DAL test, plus a containment pin on the call line.           |
| C-B2        | Correctness (BLOCKING)              | Cap-of-2 proves the wrong direction, and only `full`                                           | **accepted** | Raise cases for `full` and `atCap`; patches `431` and `432`.            |
| Sc-1        | Scope, Correctness S2               | Required argument: 28 call sites, over 400 lines                                               | **accepted** | Optional, defaulting to production's cap; covered by the tests above.   |
| Se-S4       | Security, Correctness S3            | A `NaN` or `undefined` cap fails open                                                          | **accepted** | Validated, throws; a `db:verify` case.                                  |
| Se-S1       | Security                            | Containment scan is `apps/web` only; the constant was in `shared`                              | **accepted** | The constant moved to `apps/web/lib/constants.ts`.                      |
| Se-S2       | Security                            | `householdAthleteCap` unpinned                                                                 | **accepted** | Pinned to `session.ts` and `profiles.ts`.                               |
| Se-S5, Sc-2 | Security, Scope                     | `SECURITY.md`, `env.ts`, the test header, the guide and the shared docblock go stale           | **accepted** | All in the file table.                                                  |
| C-S1        | Correctness                         | Patches `446`, `447` and `591` break too                                                       | **accepted** | Regenerated; the import kept for `13` and `33`.                         |
| C-S4, Se-N1 | Correctness, Security               | Three zod bounds, two parsed at runtime                                                        | **accepted** | Recorded in Risks with the real condition.                              |
| C-S6        | Correctness                         | Nothing fails if the capture misses the live cap                                               | **accepted** | The interaction waits for the at-cap callout.                           |
| Sc-3        | Scope                               | Gate 1 was wrong                                                                               | **accepted** | Restated from `gh pr list`; the order goes to the board.                |
| Sc-4        | Scope                               | The constant's home                                                                            | **accepted** | `apps/web/lib/constants.ts`.                                            |
| Se-out      | Security                            | `seedHouseholdAtCap` has no locality check                                                     | **accepted** | `assertDbTargetAllowed` inside it.                                      |
| Se-S2 alt   | Security                            | Put the chooser in `lib/env.ts`                                                                | **rejected** | A household rule in the env module; the pins give the same containment. |
| N           | All                                 | Stale comments, the `HOUSEHOLD_FULL` copy, named test files, `ci.yml` no-change, literal tests | **accepted** | Out-of-scope, Risks and the file table.                                 |

### `ID-1` keep-open items (security lens)

| #   | Item                                                            | Touched?                                                                   |
| --- | --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                       | No. No column, no profile-to-login link.                                   |
| 2   | Every access decision goes through `getHouseholdScope()`        | No. The cap is a quota, read after the scope resolves.                     |
| 3   | Nothing outside the resolver relies on one household per person | No. The cap is per process.                                                |
| 4   | Nothing pins an athlete to a household                          | Nearest, not broken. The count by household is unchanged; no key or index. |
| 5   | No age-based permission logic                                   | No. `kind` is not read.                                                    |
| 6   | Roles stay a shared const plus a CHECK                          | No.                                                                        |

### Correctness re-review (round 2), 2026-11-30

Both round-1 blockers are confirmed closed, and 431 and 432 are free in the tree and in the open
PRs. Two SHOULDs, both **accepted**:

- **The raise case's position.** Placed right after `:7640`, it broke the "still at 25" check that
  follows. It now runs after the replay-at-cap case, duplicate first, with fresh keys.
- **Acceptance 4 contradicted the default.** It is reworded: absent or `undefined` means 25 through
  a destructure default; `null`, `NaN` and any other non-integer throw.
