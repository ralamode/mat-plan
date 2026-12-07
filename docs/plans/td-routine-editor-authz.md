# Tech debt — the routine editor: who may edit it, another household's athlete, and the two-tab overwrite

> Backlog: [tech-debt.md → "Coach routine editor: no real authz, and two accepted write semantics"](../tech-debt.md#coach-routine-editor-no-real-authz-and-two-accepted-write-semantics-v1-18-pr-2)
> (ranked 3 in the Tech-Debt (Beta 1) list). Branch: `docs/td-routine-editor-authz`. The follow-up
> (§ File-by-file: docs, two test cases, three stale comments) rides on this PR once the maintainer
> answers § Open questions.

_Roadmap alignment (2026-12-06): advances no milestone and gates nothing. What a member may do is
the CRUD-1 rule of 2026-11-06 (cited below); what an athlete's own login may do is `ID-1`'s; who an
owner may invite as a member is `INVITE-1`'s and G2's; a read grant across households is `COACH-1`'s,
and since the page, the action and the write share one predicate, that row must not widen it for
writes by accident. The editor's replacement is `ACT-1`, converging with `ITEM-1`. Checked against
the private roadmap; nothing to add here._

## Goal

The household already has one authority rule, stated once so no plan re-derives it
([CRUD-1 spec → "Who may do what in a household (2026-11-06)"](../specs/crud-1-fix-it-yourself.md),
`:632-644`): **anyone in the household records and corrects; the owner decides who belongs to it.**
The maintainer's decision of 2026-12-06 places editing an athlete's routine under "records and
corrects": any member may edit any athlete's routine in their household, by design. Members are
adults by who is admitted, not by a check the server makes (§ 1).

This plan checks the three things that are **not** intended, and for each says what is enforced,
what proves it, and what is accepted:

1. a signed-in person outside the household, or a child, reaching the editor or its action;
2. a member reaching **another household's** athlete by id;
3. the two accepted write semantics: the overwrite between two open tabs, and the default-freeze.

## The editor today

Since FAM-1 12f PR 5 the editor lists **Life items only**, and `LIFE_ACTIVITIES` holds one: Wrestling
practice (`apps/web/lib/life/life-activities.ts:12-14`, `apps/web/lib/routine/catalog.ts:147-151`).
`strength` is in every saved routine and never listed, so the editor cannot switch it off. **A save
changes one thing: whether practice is in the athlete's routine.** The page is linked from nowhere in
`apps/web/app` or `apps/web/components` since PROF-1 a-r (`docs/features/programming.md:66`), and
`apps/web/e2e/athletes.spec.ts:125` fails if the day page links to `/routine` again; no test
watches the other screens.

That bit matters more than it looks: the day page shows the Life section only for activities in the
routine (`apps/web/app/p/[profileId]/page.tsx:217-222`), and `LifeSection` renders nothing when none
is (`apps/web/app/p/[profileId]/life-section.tsx:57-58`). **Taking practice off the routine hides
every logged practice on every day, with its Change and Clear.** The entries stay in the database,
in the export and in "Clear this day"'s count (`apps/web/lib/entries/clear-summary.ts:57`).

## What the code does today

| Step                                                           | Where                                                                                                               | What it enforces                                                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| The page needs a session                                       | `apps/web/app/p/[profileId]/routine/page.tsx:44`, kept there by `app/pages-need-a-session.test.ts`                  | A signed-out request never renders the editor                                                                                  |
| The page resolves the athlete in the caller's household        | `page.tsx:46` → `getProfileByPublicId` (`apps/web/lib/dal/profiles.ts:186-251`)                                     | No live membership, an unknown id or another household's id → `notFound()`. One answer for all three (ADR 0006)                |
| The action needs a session, and checks the mutation rate limit | `apps/web/app/p/[profileId]/actions.ts:443` → `enterMutation` (`apps/web/app/p/mutation-entry.ts:109-130`)          | A signed-out POST is refused before any read. The limiter fails open on its own error, by design                               |
| The action validates the body                                  | `actions.ts:445-457` (`validateRoutineForWrite`)                                                                    | An empty, unknown-key or duplicate order writes nothing. A signed-in non-member reaches this step, then is refused at the next |
| The action re-resolves the athlete                             | `actions.ts:459-464` → `getProfileByPublicId`                                                                       | Same three-way refusal as the page                                                                                             |
| The write resolves the scope again                             | `profiles.ts:268-284`: `UPDATE … WHERE isLiveProfile(publicId, scope)` (`packages/db/src/writers/ownership.ts:184`) | Zero rows → `null` → `actions.ts:467`'s typed refusal. A fresh membership lookup: `cache()` does not memoise inside an action  |

The three checks are **three call sites of one resolver and one predicate**, not three independent
layers. They protect against a forgotten call, not against a wrong predicate; a defect in
`inHousehold` breaks all three at once.

## 1. A signed-in non-member, or a child

**A signed-in non-member: closed.** A login with no live membership is state C
(`apps/web/lib/dal/household.ts:41, 152-167`): `getHouseholdScope()` answers `null`, so the page
404s and the action refuses. Proofs that go red:

- `apps/web/lib/dal/household.test.ts:148` (state C → `null`);
- `apps/web/lib/dal/profiles.test.ts:289-327` (no scope → no `UPDATE` emitted);
- the action matrix's wrong-household suite, run for `editRoutineAction` (`apps/web/test/action-matrix.ts:563-601`,
  driven at `apps/web/app/p/[profileId]/actions.test.ts:202`), which also checks the refusal is
  byte-identical to the no-session one;
- mutations `07`, `08` and `09` on a real database (a soft-deleted membership, a membership in the
  wrong household, a soft-deleted household);
- `apps/web/e2e/landing.spec.ts:211-260`, a signed-out replay of the routine Save against a real
  server.

No path resolves a scope without a live membership: the test bypass arms only for the committed
fixture id on a local database (`apps/web/lib/env.ts:222-253`); no Clerk keys, or the membership
table missing, give `null`; any other database error throws; two memberships throw.

**A child with their own login: none exists today, by admission, not by a check.** Nothing in the
schema knows a login is an adult's. Today the only writer of a membership, `insertHouseholdMember`
(`packages/db/src/writers/ownership.ts:345-351`), is called only by two maintainer-run corrections
(`packages/db/scripts/corrections/registry.ts:990, 1107`), and the published notice says "Children
do not have accounts" (`docs/privacy/notice.md:105`). The first thing that can change that is **not**
`ID-1`: G2's in-app invites and `INVITE-1` make a `member` for an email an owner picks
(`docs/specs/beta-1-g1-first-invited-family.md:190-193, 864`), with no link to an athlete, so `ID-1`
keep-open item 1 does not guard it. That member gets every member right, this editor included. §
Owed puts this on the invite.

**A child on an adult's signed-in phone: reachable, and accepted.** `.github/SECURITY.md:9-11` names
this actor. To the server that child _is_ the adult, and the profile tiles are a UX switch, not a
security boundary. A child who types `/p/<id>/routine` passes every check and can save. The
mitigations are the missing link (pinned on the day page by `athletes.spec.ts:125`) and how little the editor now
changes. Two checks we could add are both wrong: refusing when the edited athlete is a child refuses
the adults the maintainer allows, and any check on `profiles.kind` or an age is age-based permission
logic in an auth path, which `ID-1` keep-open item 5 forbids until `ID-1`'s one policy
(`docs/plan.md:1529`). Supervision is answered by `household_members.role`, not by age
(`docs/plan.md:1539-1543`).

**Two same-household cases, classified:**

- **A member edits an adult athlete's routine.** Allowed: "records and corrects" has no `kind`
  conjunct, and FAM-1 15 accepted the same for programs (`docs/plans/fam-1-15-put-on-wired.md:173`).
  Which athlete is a login's own is `ID-1`'s question (`docs/plan.md:1571`).
- **A member edits an archived athlete's routine.** Allowed, as a rename is (`profiles.ts:214-217`;
  `profiles.test.ts:136-145`): archived means "not currently training", never locked. The amend
  actions refuse to clear a value for an archived athlete (`actions.ts:296, 387`); logging is
  turned off in the UI, not refused. A routine is a setting, like a name.

## 2. Another household's athlete, by id

**Closed since AUTH-1 1c-4**: the page, the action and the write all resolve through
`isLiveProfile(publicId, scope)`, and the write re-resolves the scope.

What proves it, corrected after the panel:

- `profiles.test.ts:106-117` proves the routine `UPDATE` emits the `public_id`, `deleted_at is null`
  and `household_id = <resolved household>` conjuncts. It uses `toContain`, so a WHERE that gained an
  `or` would still pass. The follow-up asserts the exact WHERE (§ File-by-file).
- Mutation `01-drop-household-conjunct` proves the shared `inHousehold` conjunct is load-bearing on a
  real database; its first failure is the picker's (`packages/db/scripts/verify.ts:4163`), so it
  never reaches the rename proof. Mutation `33-rename-preread-drops-household` pins the rename.
  **Neither runs the routine `UPDATE`.**
- The action's last refusal (`actions.ts:467`, a write that matched no rows) has **no test**: the
  mock always returns a row (`actions.test.ts:87`), and the matrix nulls only the resolve. It is
  reachable when the athlete is erased or the membership changes between the resolve and the write.
  The follow-up adds the case.

**The remaining gap, accepted:** no real-database proof runs the routine `UPDATE` itself, because the
writer is DAL-local and `db:verify` imports only `packages/db`. `docs/features/write-path.md:106`
records this writer as the named exception to invariant 3 (`:524-526`), bounded until the editor is
retired. The gap is accepted because the predicate is proven on a real database through its other
callers, and the routine write has the same proof level as the `getProfileByPublicId` gate every
profile page relies on. Moving the writer to buy a row-count proof for an unlinked page with one
toggle is the trade `write-path.md:106` already declined.

## 3. The two accepted write semantics

### The two-tab overwrite

The write is an unconditional `SET routine_config = …` (`profiles.ts:275-283`). Two open editors
each save the whole routine and the later save wins without a word. Today that is **one bit: practice
on or off** (§ The editor today). Its real cost: if the later save took practice off (a stale tab
wins), the athlete's logged practice disappears from the day page until someone puts it back
_(re-stated 2026-12-07; it said "if the losing save took practice off", which names the wrong save)_. No entry is lost. The first
saver was told "Routine saved." (`routine/routine-editor.tsx:48-68`) and sees the winning value only
on a fresh load.

**Recommendation: keep and document it.** It needs two editors open at once, on a page reached only
by URL, saving opposite values of one switch, and the fix is a fresh load and one tap. A refusal now
(the form sends what it showed; the write matches only if storage still holds it) is not cheap: what
the editor shows is the _resolved_ routine, which differs from storage for a `NULL` column and for
stored keys the resolver drops (`catalog.ts:21-23`); a replay of the same save must answer success;
an ordered list needs a token the rename's scalar `seenName` does not give; and a real-database proof
needs the writer moved (§ 2). **It reopens** when the editor lists a second activity, or when a link
to it comes back.

### The default-freeze

A routine whose column is `NULL` renders the default. The first save stores it, even when nothing
changed, so later changes to the default stop reaching that athlete; a saved routine whose items all
leave the catalog falls back to the default again (`catalog.ts:66-90, 179-190`;
`packages/shared/src/routine.ts:109-140`). With one listed item this is invisible today.
**Recommendation: keep and document it.** Whether activities have a default at all is `ACT-1`'s.

## Acceptance

The tech-debt row's own criterion, as re-scoped (maintainer, 2026-12-06): _"The plan checks what is
NOT intended: a non-adult or a non-member editing, another household's athlete, and the two accepted
write semantics (the LWW clobber). It checks against ID-1's roles and what AUTH-1 already covers."_

Done when:

- each case has a verdict with its evidence (above), reviewed by the panel and reconciled;
- the follow-up lands on this PR: the tech-debt entry rewritten, the acts table carrying the routine
  row, the two test cases, the three comments, and the owed lines written onto `ACT-1` and the invite
  work;
- the Tech-Debt (Beta 1) row moves to closed, pointing at the rewritten entry.

## File-by-file changes (the follow-up, on this PR, after the maintainer answers)

| Path                                                        | Change         | What & why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/tech-debt.md`                                         | EDIT           | Rewrite the entry to four or five lines plus a link here: the rule (CRUD-1's, routine under "records and corrects"); what is closed; what is accepted (a child on an adult's phone, the overwrite, the default-freeze) and the trigger that reopens each. Mark sharp edge 1 closed by FAM-1 12f PR 5 and sharp edge 2 moot with one listed item; drop "a new check-in won't appear" and the "Proposed fix" paragraph's "paid down with the offline/sync LWW work" (ADR 0010 §5, `docs/decisions/0010-api-transports.md:241-243`, rules the stale tab an optimistic-concurrency item, not a sync one). Retitle to "The routine editor: a second open editor overwrites a save"; keep the old anchor with an `<a id>` so this plan's header link and any other still resolve |
| `docs/specs/crud-1-fix-it-yourself.md`                      | EDIT           | One row in the acts table (`:639-644`): "Edit an athlete's routine — any member — records and corrects", dated 2026-12-06. The rule's one home, instead of a second statement in a guide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `docs/features/programming.md`                              | EDIT           | `:316-320` in place: the "other halves stay open" pointer now names the retitled entry and the acts row. `:66` is left alone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `docs/plan.md`                                              | EDIT           | `ACT-1`'s bullet (a list item, so no table re-padding): two questions for its brainstorm (§ Owed). The invite rows get their line (§ Owed) in `INVITE-1`'s bullet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/milestones/beta-1.md`                                 | EDIT           | `:62`'s "confirm-on-remove, restore default" cell: both are moot with one listed item; point at the entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/app/p/[profileId]/actions.test.ts`                | EDIT           | One case: `updateProfileRoutine` resolves `null` → the typed refusal, and nothing is revalidated (`actions.ts:467`). Also makes the comment at `:87` ("The not-found test overrides to null") true by naming the new case                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/web/lib/dal/profiles.test.ts`                         | EDIT           | `:106-117` asserts the routine `UPDATE`'s exact WHERE, not `toContain`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/web/app/p/[profileId]/routine/page.tsx`               | EDIT (comment) | `:20-28`: drop "Linked from Today since V1-23 D3" and "coach"; it is unlinked since PROF-1 a-r                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/lib/dal/profiles.ts`                              | EDIT (comment) | `:253-258`: the placement reason is `write-path.md:106`'s bound, not "no IDOR-load-bearing SQL"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `docs/features/write-path.md`                               | EDIT           | `:106` (the `lib/dal/profiles.ts` row) in the same push: `guides:check` requires it, since the guide owns `apps/web/lib/dal/` and `actions.ts`. Its bound on `updateProfileRoutine` is unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/app/p/[profileId]/actions.ts`                     | EDIT (comment) | `:434-435`: the authz gap is closed; point at the acts row                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `docs/changelog/2026-12-06-docs-td-routine-editor-authz.md` | EDIT           | The follow-up's lines                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Tech-Debt (Beta 1) sheet, row "Coach routine editor…"       | Not a file     | Status → closed, with the PR and the rewritten entry's title                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `docs/roadmap.md`                                           | —              | Nothing moves; the PR says so                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

`write-path.md` and `programming.md` own the code files touched; both are edited above, so
`pnpm guides:check` passes. The test cases put this
PR on the full CI path (`e2e` included).

## Test plan

- The two new cases above, each run red first: delete `actions.ts:467` and the new action case
  fails; add `or true` to the routine WHERE and the exact-WHERE case fails.
- Everything else rests on tests that exist and are cited by line in § 1 and § 2, all in CI's
  `quality` job, plus the `mutations` shards for 01, 07, 08, 09 and 33.

## Risks / rollback

- **"No child login" holds by who is admitted.** It stops holding the day an invite can admit a
  member an owner chooses (G2, `INVITE-1`), before any login is linked to an athlete. Mitigation: the
  owed line on the invite (§ Owed).
- **The link could come back, or the editor grow a second item.** Then the overwrite reaches more
  people and changes more. Mitigation: `athletes.spec.ts:125` fails on a day-page link (other screens are unwatched; a link added there is a review item); the entry names both
  triggers.
- **A child on an adult's phone can turn practice off**, which hides their logged practice. Accepted:
  any member can, by decision, and putting practice back shows it again.
- Rollback: docs, two test cases and comments.

## Out of scope

- Logged practice disappearing when practice leaves the routine. That is how the day page has drawn
  the Life section since 12f PR 5, a product question, not this row's. Filed as its own Tech-Debt
  (Beta 1) row.
- `updateProfileRoutine` does not bump `updated_at` (`profiles.ts:278`). Nothing reads it; noted in
  the rewritten entry for whoever builds a stale-save refusal.
- An audit of who edited a routine. Trusted members, by decision.
- Moving `updateProfileRoutine` into `packages/db` (§ 2).

## Owed

- **To `ACT-1` and `ITEM-1` (two questions for the brainstorm, written onto `ACT-1`'s bullet):**
  (a) a save must not silently replace a concurrent save, and a replay of the same save is success;
  which refusal it uses is the surface's own (ADR 0010 §5); (b) what retires `updateProfileRoutine`
  and the stored `routine_config`, including whether activities have a default.
- **To G2's in-app invites and `INVITE-1`:** an invited member gets every member right, this editor
  included, so the invite is where "members are adults" is kept or changed: who an owner may invite,
  and what the invite tells them a member can change.
- **To `ID-1`:** nothing new. Its one policy already owns what an athlete's own login may change
  (`docs/plan.md:1511-1513`, item 1 at `:1521`).

## Open questions (for the maintainer; held for the morning)

> ✅ **Answered 2026-12-07 (maintainer): all three as recommended.** (1) Keep the two-tab overwrite and
> document it, with its true cost; `ACT-1` is owed (a). (2) Keep the default-freeze; `ACT-1` decides
> whether activities have a default. (3) The follow-up rides on this PR. Done in § File-by-file as
> written, with one addition: `routine/page.tsx`'s history note now says the link came out again.

1. **Keep the two-tab overwrite**, now that its real cost is known (a stale save can take practice
   off, which hides that athlete's logged practice until it is put back)? Recommended: yes, with (a)
   owed to `ACT-1`.
2. **Keep the default-freeze**, with `ACT-1` deciding whether activities have a default? Recommended:
   yes.
3. **Ride the follow-up on this PR**, which then carries two test cases and three comment edits, not
   docs only? Recommended: yes; one review and one CI run instead of two.

## Review-response log (adversarial panel)

### Engineering panel (round 1, head da015fc1)

> Panel cost: security 171k · 5m06s, correctness 186k · 6m40s, architecture 125k · 5m14s, Codex 54k
> Models: high-stakes authorization and household scope · security: fable, correctness: fable,
> architecture: fable; Codex read alongside. Scope and reuse lenses not run: the desk scoped this
> panel to security, correctness and architecture.
> Verdicts: security P0 0 · P1 3 · P2 3 · correctness P0 0 · P1 5 · P2 2 · architecture P0 0 · P1 4 · P2 2 · Codex P0 0 · P1 1 · P2 5

| #               | Lens                                | Critique (short)                                                                                                                                     | Verdict                  | Resolution                                                                                                                                                   |
| --------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1, K3, CX3     | Security, Correctness, Codex        | Mutation 01 never reaches the rename proof (first failure is the picker); 33 pins the rename; neither runs the routine UPDATE                        | **accepted**             | § 2 rewritten with the real chain                                                                                                                            |
| S2              | Security                            | "Closed" is wrong for a child on an adult's session; "every session belongs to a membership" is false (state C)                                      | **accepted**             | § 1 split three ways; the child-on-a-phone case is accepted, not closed                                                                                      |
| S3, K4, CX1     | Security, Correctness, Codex        | "No child login" holds by who runs the insert, and G2/`INVITE-1` reopen it before `ID-1`                                                             | **accepted**             | § 1 cites the insert and its callers; owed line to the invite work; rule worded "any member, adults by admission"                                            |
| S4, K-P2-2      | Security, Correctness               | The three layers share one resolver and predicate; `toContain` is loose                                                                              | **accepted**             | Stated as three call sites; the follow-up asserts the exact WHERE                                                                                            |
| S5, K-P2-2, CX2 | Security, Correctness, Codex        | Wrong state (B → C), wrong test lines, dangling range, stronger proofs uncited                                                                       | **accepted**             | § 1 cites `household.test.ts:148`, `profiles.test.ts:289-327`, the matrix, mutations 07–09, the landing e2e                                                  |
| S6, K-P2-2      | Security, Correctness               | Adult-athlete and archived-athlete cases unclassified                                                                                                | **accepted**             | Both classified in § 1: allowed, with reasons                                                                                                                |
| K1, CX4         | Correctness, Codex                  | The overwrite flips practice on or off and can hide logged practice; "never a log" understates it                                                    | **accepted**             | § The editor today and § 3 state the cost; open question 1 carries it                                                                                        |
| K2              | Correctness                         | `actions.ts:467` (zero-row write) has no test                                                                                                        | **accepted**             | One test case in the follow-up, run red first                                                                                                                |
| K5, A4          | Correctness, Architecture           | The sharp edges and the default-freeze example predate 12f PR 5; the editor lists one item                                                           | **accepted**             | § The editor today; the follow-up marks edge 1 closed and edge 2 moot; `beta-1.md:62` updated                                                                |
| K-P2-1, A2      | Correctness, Architecture           | Option B's cost understated; naming the rename's `stale` shape prescribes a contract for a row with no plan; ADR 0010 §5 uncited                     | **accepted**             | § 3 lists the real costs; `ACT-1` gets a requirement, not a shape; ADR cited; obligation "writer in `packages/db`" dropped (it restates `write-path.md:106`) |
| A1              | Architecture                        | Re-derives the authority rule; "adult member" describes a check that does not exist                                                                  | **accepted**             | Goal cites the CRUD-1 rule; the follow-up adds an acts-table row instead of a guide sentence                                                                 |
| A3              | Architecture                        | Follow-up list incomplete (`programming.md:316-320`, the anchor, the sheet row, `tech-debt.md:1588-1589`, no backing edit for the `ID-1` mitigation) | **accepted**             | All named in § File-by-file; the `ID-1` line reworded (it already owns the question)                                                                         |
| A-P2-1          | Architecture                        | Alignment line omits `COACH-1` and the invite rows                                                                                                   | **accepted**             | Alignment line names both                                                                                                                                    |
| A-P2-2          | Architecture                        | Two PRs for one result                                                                                                                               | **accepted**             | Follow-up rides on this PR (open question 3)                                                                                                                 |
| CX6             | Codex                               | "Requires a rate-limit slot" overstates; the limiter fails open on its own error                                                                     | **accepted**             | Table row reworded                                                                                                                                           |
| CX5             | Codex                               | Default-freeze happens on an unchanged save; the resolver can fall back again                                                                        | **accepted**             | § 3 states both conditions                                                                                                                                   |
| Outside         | Security, Correctness, Architecture | Three stale docblocks (`routine/page.tsx:20-28`, `profiles.ts:253-258`, `actions.ts:434-435`)                                                        | **accepted**             | Comment edits in the follow-up (it is no longer docs-only, so the guard on code files does not bar them)                                                     |
| Outside         | Correctness                         | Logged practice hides when practice leaves the routine; no row covers it                                                                             | **rejected for this PR** | A day-page product question; filed as a Tech-Debt (Beta 1) row                                                                                               |
| Outside         | Correctness                         | `updateProfileRoutine` leaves `updated_at` unchanged                                                                                                 | **rejected for this PR** | Nothing reads it; noted in the rewritten entry for `ACT-1`'s refusal                                                                                         |

### Re-check (round 2, fix diff only, head b95a0ce6)

> Re-check: security, correctness and architecture together, Opus, effort medium, 110k · 2m36s.
> P0 0 · P1 0 · P2 5. No new P1, so the chain stops here (decisions.md, 2026-12-06).

| #   | Critique (short)                                                                                | Verdict      | Resolution                                                                     |
| --- | ----------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------ |
| R1  | The logging actions don't refuse an archived athlete; `:296, :387` refuse only clearing a value | **accepted** | § 1 sentence corrected; the verdict rested on the rename comparison and stands |
| R2  | `write-path.md` will be required by `guides:check` (it owns `lib/dal/` and `actions.ts`)        | **accepted** | Row added to § File-by-file                                                    |
| R3  | CRUD-1 spec lines off by about three                                                            | **accepted** | Now `:632-644` (rule) and `:639-644` (acts table)                              |
| R4  | The comment at `actions.test.ts:87` says a test overrides the write to `null`; none does        | **accepted** | The follow-up's `actions.test.ts` row makes it true                            |
| R5  | `athletes.spec.ts:125` watches the day page only, not every screen                              | **accepted** | Three sentences narrowed to the day page; other screens stated as unwatched    |

### Re-check (round 3, the follow-up diff only, head 66ce51fa)

> Re-check: the correctness lens, Opus, 108k · 2m58s. P0 0 · P1 0 · P2 5, all fixed. No P1, so the
> chain stops here.

| #   | Critique (short)                                                                                 | Verdict      | Resolution                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | The new action test's comment says an archived athlete matches no row; it does                   | **accepted** | Now "deleted or erased, or the membership ended"; an archived athlete still matches                                                                      |
| F2  | The overwrite's cost named the losing save; the later (winning) save is the harm                 | **accepted** | Fixed in the tech-debt entry, and re-stated in § 3 with what it said                                                                                     |
| F3  | The entry tied "a child on an adult's phone" to the invite trigger with a "so"                   | **accepted** | Two sentences: admission (reopens at `INVITE-1`/G2) and the shared phone (accepted)                                                                      |
| F4  | "Removing `strength` is closed" holds for the editor screen, not the action                      | **accepted** | "Closed in the editor; the action still accepts an order without it, from a member"                                                                      |
| F5  | The DAL test types `'strength'`, not `STRENGTH_KEY`                                              | **accepted** | All three uses in `profiles.test.ts` take the shared constant                                                                                            |
| —   | Also found: `actions.ts:426` still said "kid" and "coach"; the INVITE-1 line lacked "maintainer" | **accepted** | Both fixed                                                                                                                                               |
| —   | Also found: the null-write test checks `ok: false`, not the refusal's text                       | **rejected** | The suite takes refusal copy only through the registry (`actions.test.ts:122-124`); `toHaveBeenCalledTimes(1)` already proves the refusal is the write's |

### ID-1's six keep-open items

| #   | Item                                                          | This plan                                                                                                                |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | The principal is a login, never a profile                     | Kept, and § 1 depends on it. It does not guard an invited member with no athlete link; that is owed to the invite work   |
| 2   | Every access decision goes through `getHouseholdScope()`      | Kept: the page, the action and the write all resolve through it; nothing new is added                                    |
| 3   | Two memberships throwing is a Beta 0 invariant, not the model | Untouched: nothing here assumes one household per person                                                                 |
| 4   | Nothing pins an athlete to a household                        | Untouched: no key, index or cache key added                                                                              |
| 5   | No age-based permission logic in an auth chunk                | Kept, and load-bearing: it is why § 1 adds no `kind` check and words the rule "any member"                               |
| 6   | Household roles stay a shared const plus a CHECK              | Untouched: no role added. Both roles edit, under the 2026-11-06 rule's "records and corrects" (`docs/plan.md:1539-1543`) |
