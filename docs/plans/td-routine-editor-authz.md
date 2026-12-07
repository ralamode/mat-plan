# Tech debt — the routine editor: who may edit it, another household's athlete, and the two-tab overwrite

> Backlog: [tech-debt.md → "Coach routine editor: no real authz, and two accepted write semantics"](../tech-debt.md#coach-routine-editor-no-real-authz-and-two-accepted-write-semantics-v1-18-pr-2)
> (ranked 3 in the Tech-Debt (Beta 1) list). Branch: `docs/td-routine-editor-authz`. A plan only;
> the follow-up it asks for is docs only (§ File-by-file).

_Roadmap alignment (2026-12-06): advances no milestone and gates nothing. Who may act for an athlete
belongs to `ID-1` (athlete logins, the age policy), and the routine editor's replacement belongs to
`ACT-1`. This plan keeps both open and takes from `ID-1` only its six keep-open items. Checked
against the private roadmap; nothing to add here._

## Goal

The maintainer re-scoped this row on 2026-12-06: **any adult member of a household may edit any
child's routine in that household, by design**, because the household's adults are trusted (both
parents, an adult sibling). This plan does not restrict adults. It checks the three things that are
**not** intended, and for each one says whether it is already closed, and how we know:

1. a non-adult, or a signed-in person who is not a member of the household, reaching the editor or
   its action;
2. a member reaching **another household's** athlete by putting that athlete's id in the URL or the
   form;
3. the two accepted write semantics: the last-write-wins overwrite between two open tabs, and the
   default-freeze on first save. Keep, document or fix.

## What the code does today

| Step                                                    | Where                                                                                                                        | What it enforces                                                                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The page needs a session                                | `apps/web/app/p/[profileId]/routine/page.tsx:44` (`requireSession()`), kept there by `app/pages-need-a-session.test.ts`      | A signed-out request never renders the editor                                                                                                                             |
| The page resolves the athlete in the caller's household | `page.tsx:46` → `getProfileByPublicId` (`apps/web/lib/dal/profiles.ts:186-251`)                                              | No household for this login (`getHouseholdScope()` is `null`), an unknown id or another household's id → `notFound()`. One answer for all three (ADR 0006, 404 never 403) |
| The action needs a session and a rate-limit slot        | `apps/web/app/p/[profileId]/actions.ts:443` → `enterMutation` (`apps/web/app/p/mutation-entry.ts:100-131`)                   | A signed-out POST is refused before any read                                                                                                                              |
| The action validates the body first                     | `actions.ts:445-457` (`validateRoutineForWrite`)                                                                             | Empty, unknown-key or duplicate orders write nothing                                                                                                                      |
| The action re-resolves the athlete                      | `actions.ts:459-464` → `getProfileByPublicId`                                                                                | Same three-way refusal as the page                                                                                                                                        |
| The write is scoped again                               | `profiles.ts:268-284`: `UPDATE profiles … WHERE isLiveProfile(publicId, scope)` (`packages/db/src/writers/ownership.ts:184`) | Zero rows for a foreign, unknown or soft-deleted id → `null` → typed refusal. Defence in depth (write-path.md invariant 3)                                                |
| Who can hold a session that resolves a household        | `household_members` (`packages/db/src/schema.ts:205-219`), roles `owner` and `member` (`packages/shared/src/enums.ts:41`)    | A login is a household member or it resolves nothing. There is no child login                                                                                             |
| Where the editor is linked                              | Nowhere in `apps/web/app` or `apps/web/components` since PROF-1 a-r (`docs/features/programming.md:66`, CRUD-1 spec M30)     | Reached by URL only. It still matters: the routine chooses the day page's Life activities (`apps/web/app/p/[profileId]/page.tsx:217-220`)                                 |

## 1. A non-adult, or a signed-in non-member

**A signed-in non-member is already refused, at the page and at the action**, because both resolve
the athlete through `getHouseholdScope()`, which returns `null` for a login with no live membership
(`apps/web/lib/dal/household.ts:99-...`). Proofs that exist: `apps/web/lib/dal/profiles.test.ts`
(state B, no scope → `null`, and the update emits the `household_id` conjunct, `:106-117`);
`actions.test.ts:600-609` (an unresolved profile writes nothing and revalidates nothing).

**A non-adult cannot be a principal today, so there is nothing for a server check to see.** Every
session belongs to a `household_members` row, a named adult's Clerk account (schema docblock at
`schema.ts:187-195`). A child who uses a signed-in parent's phone _is_ that parent to the server;
AGENTS.md says profile tiles are "a UX switch, **not** a security boundary". Two checks we could
add are both wrong:

- **Refusing when the edited athlete is a child** refuses exactly the adults the maintainer means to
  allow.
- **A check on `profiles.kind` or an age** is age-based permission logic in an auth path, which
  `ID-1` keep-open item 5 forbids until `ID-1`'s one age policy exists (`docs/plan.md:1529`).

When `ID-1` gives an athlete a login of their own, that row decides what a child's own login may
change, including their routine. This plan records that as a question owed to `ID-1` (§ Owed), not an
answer.

The second adult of the first invited family is bound as an owner through the existing claim
correction (Beta 1 spec D17, `docs/specs/beta-1-g1-first-invited-family.md:1435`), and in-app
member invites are G2's (`:193`). So in G1 every login that reaches the editor is an adult of that
household: the case the maintainer allows.

**Verdict: closed, nothing to build.** The tech-debt entry is rewritten to say so (§ File-by-file).

## 2. Another household's athlete, by id

**Closed since AUTH-1 1c-4**, by three layers that do not depend on each other: the page's resolve,
the action's resolve, and the write's own `WHERE`. All three use `isLiveProfile(publicId, scope)`,
the one predicate (`ownership.ts:183-186`).

What proves it, and the one gap:

- `profiles.test.ts:106-117` proves the routine `UPDATE` emits `public_id`, `deleted_at is null` and
  `household_id = <the resolved household>`.
- `db:verify` runs `renameProfile` against two real households (`packages/db/scripts/verify.ts`,
  "PROF-1 a-r", from `:6611`), through the same `isLiveProfile`. Mutation `01-drop-household-conjunct` (it turns the predicate's
  `household_id` conjunct into a tautology, in `ownership.ts`) is expected to turn `db:verify` red;
  the panel is asked to confirm it is the rename proof that catches it.
- ⚠️ **The gap:** no real-database proof runs the routine `UPDATE` itself, because it is DAL-local
  (`apps/web/lib/dal/profiles.ts`) and `db:verify` can only import `packages/db`. The emitted-SQL test
  and the shared predicate together cover it; neither alone does.

**Verdict: keep as is.** `docs/features/write-path.md:106` already bounds this writer: it stays
DAL-local until `ACT-1` retires the editor, "because moving a shipped writer is a diff with no
behavioural question in it". Moving it now to buy a row-count proof for an unlinked page that
`ACT-1` replaces is the same trade, and the answer has not changed. `ACT-1`'s writer is a new writer,
so it lands in `packages/db` with its own `db:verify` proof from the start (§ Owed).

## 3. The two accepted write semantics

### The two-tab overwrite (last write wins)

The write is an unconditional `SET routine_config = …` (`profiles.ts:276-280`). Two adults with the
editor open, or one adult with two tabs, each save the whole order; the second save replaces the
first without a word. It does not touch logged data: logging writes `entries`, a different table.

| Option                                                                                                                                                                              | What it costs                                                                                                                                                                                     | Why                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Keep and document (recommended)**                                                                                                                                              | Docs only                                                                                                                                                                                         | The page is unlinked, reached by URL only, edited rarely, and `ACT-1` replaces it. The overwrite loses an ordering, never a log, and the loser can see the result and redo it                   |
| B. Refuse a stale save (the form sends the order it showed; the `UPDATE` matches only if the stored order is still that one; a third result arm says "changed since you opened it") | A shared-shape change, an action arm, editor copy, a UX reviewer, a `db:verify` proof, and the default case (a `NULL` column shows a resolved default, so "what it showed" is not what is stored) | The rename already has this shape (`renameProfile`'s `stale` arm, `packages/db/src/writers/profile.ts:53-58`), so it is buildable. Spent on a page nobody is sent to, it is cost without a user |
| C. Retire the editor now                                                                                                                                                            | Removes the only way to change an athlete's Life activities                                                                                                                                       | Not before `ACT-1` exists                                                                                                                                                                       |

### The default-freeze

A child whose `routine_config` is `NULL` sees the default; the first save stores it, so they stop
picking up later default changes. **Keep and document.** Authoring a routine is an opt-out of the
default, and `ACT-1` decides whether a household's activities have a default at all.

**Verdict: A for both,** and `ACT-1` inherits the requirement: its editor refuses a stale save
(option B's shape, reusing the rename's `stale` arm rather than inventing one) — § Owed.

## Acceptance

The tech-debt row's own criterion, as re-scoped (maintainer, 2026-12-06): _"The plan checks what is
NOT intended: a non-adult or a non-member editing, another household's athlete, and the two accepted
write semantics (the LWW clobber). It checks against ID-1's roles and what AUTH-1 already covers."_

Done when:

- each of the three has a verdict with its evidence (above), reviewed by the panel;
- the follow-up docs PR rewrites the tech-debt entry to match, and the Tech-Debt (Beta 1) row moves
  to closed with a pointer to it;
- `ACT-1`'s row carries the two requirements in § Owed, so they are not rediscovered.

## File-by-file changes (the follow-up PR, docs only, after the maintainer approves)

| Path                                | Change | What & why                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/tech-debt.md`                 | EDIT   | Rewrite "Coach routine editor: no real authz…" to the verdicts above: any adult member may edit (maintainer, 2026-12-06); non-member and another household closed, with the proofs; the overwrite and the default-freeze kept by decision, owed to `ACT-1`. The two "sharp edges" paragraphs stay as they are (not in this re-scope). Retitle to what is left, e.g. "The routine editor overwrites a save made in another tab" |
| `docs/plan.md`                      | EDIT   | `ACT-1`'s bullet (not a table row, so no re-padding) gains the two requirements in § Owed                                                                                                                                                                                                                                                                                                                                      |
| `docs/features/programming.md`      | EDIT   | The `routine/` row gains one sentence: who may edit (any adult member, by design) and a pointer to this plan                                                                                                                                                                                                                                                                                                                   |
| `docs/changelog/<date>-<branch>.md` | NEW    | The fragment                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/roadmap.md`                   | —      | Nothing moves; the PR says so                                                                                                                                                                                                                                                                                                                                                                                                  |

No app, test or database file changes. **This PR itself** adds only this plan, its changelog fragment
and a one-line pointer from the tech-debt entry.

## Test plan

No test changes. The verdicts rest on tests that exist and run in CI's `quality` job:
`apps/web/lib/dal/profiles.test.ts`, `apps/web/app/p/[profileId]/actions.test.ts`,
`apps/web/app/pages-need-a-session.test.ts`, and `db:verify` with the mutation proof. The panel is
asked to confirm each citation goes red when the property it is cited for breaks.

## Risks / rollback

- **The non-adult answer rests on "no child login exists".** It stops being true the day `ID-1`, or
  any row, links a login to an athlete. Mitigation: the requirement is written on `ID-1` (§ Owed), and
  `ID-1` keep-open item 1 already forbids tying a profile to a login before then.
- **The page is unlinked today; a later PR could link it again.** Then the overwrite reaches more
  people. Mitigation: `programming.md:66` already says "nobody should restore the link"; the follow-up
  repeats the reason next to it.
- Rollback: docs only.

## Out of scope

- The two "sharp edges" (removing `strength`, remove-then-re-add moves a row to the bottom). They are
  the same tech-debt entry but not the re-scoped question.
- An audit of who edited a routine. Trusted adults, by decision; no row asks for it.
- Moving `updateProfileRoutine` into `packages/db` (§ 2).

## Owed

- **To `ACT-1` (written onto its row by the follow-up):** (1) its activities writer lives in
  `packages/db` with a two-household `db:verify` proof and a mutation; (2) its editor refuses a stale
  save, reusing the rename's `stale` shape.
- **To `ID-1`:** when an athlete can have a login, decide what that login may change about the
  athlete's own routine and activities, in the one age policy.

## Open questions (for the maintainer; held for the morning)

1. **Option A for the two-tab overwrite**, with option B owed to `ACT-1`? (Recommended: yes.)
2. **The default-freeze kept**, with `ACT-1` deciding whether activities have a default? (Recommended:
   yes.)

## Review-response log (adversarial panel)

_Filled after round 1._

### ID-1's six keep-open items

| #   | Item                                                          | This plan                                                                             |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | The principal is a login, never a profile                     | Kept: § 1's answer depends on it. No column ties a profile to a login                 |
| 2   | Every access decision goes through `getHouseholdScope()`      | Kept: the page, the action and the write all resolve through it; nothing new is added |
| 3   | Two memberships throwing is a Beta 0 invariant, not the model | Untouched: nothing here assumes one household per person                              |
| 4   | Nothing pins an athlete to a household                        | Untouched: no key, index or cache key added                                           |
| 5   | No age-based permission logic in an auth chunk                | Kept, and load-bearing: it is why § 1 adds no `kind` check                            |
| 6   | Household roles stay a shared const plus a CHECK              | Untouched: no role added; `owner` and `member` both edit, by decision                 |
