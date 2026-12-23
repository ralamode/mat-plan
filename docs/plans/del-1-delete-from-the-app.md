# DEL-1 — ask to delete a group, or one athlete, in the app

> Backlog: [plan.md](../plan.md#del-1) row `DEL-1`. This is PR 1 of 7, the plan; no code ships with
> it. On screen a household is a "group" and its owner an "admin"
> ([G1 spec § Delta 10](../specs/beta-1-g1-first-invited-family.md), item 6).

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md), after the first invite and before the widening to
  3–5 groups, which waits for it.
- **Needs first:** the first invite; the Admit screen plan's PR 2, which builds the recent-sign-in
  check; a free slot in the one-at-a-time migration queue.
- **Beside it:** the second adult's join and the group rename also change Settings. The three run
  there one after another.
- _Roadmap alignment (2026-12-23): advances `DEL-1`; the widening waits for it; answers `CRUD-1`'s
  Q11. Checked against `ID-1`'s six keep-open items (log below), and item 1 changed the design (D1).
  This session did not open the private roadmap, so that check is owed at the maintainer's read._

## Goal

An admin can ask, in the app, for their group or one of its athletes to be deleted, and has at least
7 days to cancel. Until now this was an email. The deletion itself does not change: in Beta 1 the
operator still runs `PRIV-3`'s guarded scripts by hand, which now also refuse a request that is
cancelled, on hold or not yet due.

## Acceptance

From the row, verbatim: _"the owner confirms in Household settings, and the household is pending for
7 days. Nothing is removed during the pause, and signing in offers **Cancel deletion**."_ And: _"in
Beta 1 the erase is the operator's guarded `PRIV-3` run, reading the pending state"_; _"During the
pause the household works normally, with a banner giving the date and Cancel, and export keeps
working"_; _"only the adult who asked can cancel in the app"_; _"Deleting one athlete gets the same
7-day pause."_

Done when:

1. An admin with a recent sign-in, who types the name, gets a pending request and sees its date.
   Anyone else, or a wrong name, changes nothing.
2. Every signed-in adult sees the date. Only the asker sees Cancel, and it works on the first try
   with an old sign-in.
3. The erase refuses a request that was cancelled, is on hold, or is not yet due, including one
   cancelled while the erase is starting.
4. A cancelled request leaves no row in the live database.
5. The notice, the inventory and the runbooks are true on the day each screen goes live.

## What exists today

- Nothing in the app deletes a household or an athlete. `erase-household` and `erase-athlete`
  (`packages/db/scripts/corrections/registry.ts:1299`, `:1365`) do, through one core
  (`packages/db/src/erasure/erase.ts`).
- Both entries have a `refusal` hook that runs inside the erase's transaction, before the core
  (`runHouseholdErasure`, same file). The due check goes there.
- Owner-only acts use `ownerScope()` (`packages/db/src/scope.ts:104`); archiving is the model
  (`archiveAthlete`, `apps/web/lib/dal/profiles.ts`).
- The app sends no email. Every message below is written by the operator, as today.

## Decisions

### D1. The request is a row in its own table

The row planned "who asked, and when, on households and profiles". This plan stores the same two
facts in a new table, `deletion_requests`, for three reasons:

1. **`ID-1` item 1 says "Add no column that ties a profile to a login".** Who-asked on `profiles`
   would be one. The row told this plan to check exactly that.
2. **On `households` it makes a loop.** Members already point at their household; the household would
   point back at a member. The erase deletes members first, so it would abort, or need a
   `SET NULL` that weakens its fail-closed rule.
3. **Restores copy `households` and `profiles` whole** (`packages/db/scripts/restore/plan.ts`). A
   restored group would come back already due for deletion. A table of its own is skipped with one
   line.

| Column         | Shape                                     | Why                                                                 |
| -------------- | ----------------------------------------- | ------------------------------------------------------------------- |
| `id`           | bigint identity                           | house rule                                                          |
| `public_id`    | uuid, unique                              | Cancel names this request, and it is the only id sent to Sentry     |
| `household_id` | FK `households`, unique, nullable         | the target, for a group                                             |
| `profile_id`   | FK `profiles`, unique, nullable           | the target, for one athlete. Its household is read from the profile |
| `requested_by` | FK `household_members`, not null, indexed | who asked. The membership, not a copy of the Clerk id               |
| `requested_at` | timestamptz, not null, default `now()`    | when                                                                |
| `not_before`   | timestamptz, not null                     | the earliest the erase may run                                      |
| `held_at`      | timestamptz, nullable                     | set by the operator while an objection or a question is open        |

- `CHECK ((household_id IS NOT NULL) <> (profile_id IS NOT NULL))`: exactly one target.
- `CHECK (not_before - requested_at >= interval '168 hours')`: the database itself refuses a pause
  shorter than 7 days. A `db:verify` proof pins it to `DELETION_PAUSE_HOURS` in `packages/shared`.
- One open request per target, by the two unique columns. No key on `(household_id, profile)`.
- No `deleted_at` and no history. Cancelling deletes the row, because the ruling is that nothing is
  kept of a cancelled request. No `client_id`: the target is the natural key (D3).
- All foreign keys are `NO ACTION`, so an erase that missed this table would abort.

```mermaid
erDiagram
  households ||--o| deletion_requests : "group to delete"
  profiles ||--o| deletion_requests : "athlete to delete"
  household_members ||--o{ deletion_requests : "asked by"
  deletion_requests {
    uuid public_id
    bigint household_id
    bigint profile_id
    bigint requested_by
    timestamptz requested_at
    timestamptz not_before
    timestamptz held_at
  }
```

### D2. Who may ask, and for whom

- **The group, or any athlete in it: any admin.** Checked again inside the write, never from the form.
- **Athletes 18 or older are not treated differently by the app.** It never allows or refuses by
  `kind` (`ID-1` item 5) and never asks "is this you?", since storing that would tie a profile to a
  login. The operator reads the kind, and tells or asks the adult, as the runbook does now. The
  screen says so before the admin confirms.
- **Still by email:** an adult athlete who is not an admin, asking about their own profile; an admin
  asking as the adult whose profile it is, when they want nobody else able to object; anyone who has
  lost their sign-in. The first two wait for `ID-1`.

### D3. Asking

`requestDeletion({ target, typedName })`, where `target` is `{ kind: 'household' }` or
`{ kind: 'athlete', profileId }`. The household never comes from the request. In order:

1. Session and rate limit (`enterMutation`), then the zod body.
2. Recent sign-in: the Admit plan's `hasRecentSignIn(10)`, on the server, failing closed →
   `confirm_again`.
3. One transaction: set the lock timeout; lock the household row `FOR UPDATE`; re-read the caller's
   live membership and its role (`not_found`, `not_owner`); find the target in this household
   (`not_found`); compare names.
4. **The typed name must match the stored one** by `foldName`, so case and outer spaces don't matter
   (`CRUD-1` acceptance 6). It is compared on the server: `name_mismatch`.
5. An open request for the target: the caller's own → the same success again, so a repeated submit is
   harmless; another admin's → `already_pending`.
6. Insert, with `not_before = now() + 168 hours`. For a group, end every open join invite in the same
   transaction, as the join plan's J8 says.
7. After the commit: one Sentry event with a fixed message and the request's `public_id` only.

**Known limit:** a copy of the request replayed after a Cancel would ask again. Browsers and Next do
not resend a Server Action by themselves, it would need the sign-in still to be recent, the banner
would show it, and nothing is deleted for 7 days. Remembering cancelled requests to prevent it would
break the "nothing kept" ruling.

### D4. What the admin proves (the row's open item 2)

**A Google sign-in in the last 10 minutes, plus the typed name.** The same helper and number as the
Admit screen and the join, counted once between them.

It stops an old or stolen session and a mis-tap. **It does not stop someone holding the admin's
unlocked phone,** an athlete included: Google may sign back in with one tap. What catches that is
outside the app session:

- the operator writes to the asker's sign-in address the same day;
- every other admin, and each athlete 18 or older, is told and can object;
- nothing is deleted without a reply to a last check sent to that address. No reply means no
  deletion.

The same phone often holds the mailbox too, so this narrows the risk rather than closing it. The
7 days and the group-wide banner are the rest of the answer.

### D5. Cancelling

`cancelDeletion({ requestId })`, for the adult who asked. **It needs no recent sign-in.** It only
keeps data, it must work if Clerk's check breaks, and being sent through a sign-out on day 6 is how
someone gives up. The G2 spec draft lists cancelling among the acts that need fresh confirmation;
that is question 2 below.

- One statement deletes the row where the id matches and `requested_by` is the caller's live
  membership. It takes no household lock, so it cannot deadlock with the erase (D6).
- No row deleted: if the request still exists in this group, `not_yours`; otherwise success, since
  nothing by that id is pending. So a repeated Cancel gives the same answer, and a foreign id learns
  nothing.
- It cannot revive invites. The screen says so.
- One Sentry event, as for asking. The operator then tells the asker at their sign-in address, so a
  Cancel tapped by someone else is noticed, and tells whoever else was written to. Then the mail is
  deleted, as the ledger's rules already say.

### D6. The operator's side: due, hold, restart, cancel

**`deletion-requests`**, a read-only correction, lists every open request: its id, group or athlete,
the target's `public_id`, asked and earliest dates, and `waiting`, `on hold` or `due`. The asker's
account id prints under `PERSONAL`, only against pinned production. The operator looks the sign-in
address up from it in Clerk.

**Both erase entries check the request**, in their `refusal` hook, dry run and apply alike:

| The target's request                   | The erase                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| none                                   | refuses, unless `ERASE_ASKED_BY=email` says the request came by email (D2's list) |
| on hold, or `not_before` in the future | refuses, always. `ERASE_ASKED_BY` does not override it                            |
| due                                    | goes on, to every check it has today                                              |

Under `--apply` the hook reads the row `FOR UPDATE`, before the core takes its locks. A Cancel that
got there first leaves no row, so the erase refuses. A Cancel that arrives later waits, then finds
the group gone. Whoever cancelled therefore always gets a true answer.

**`settle-deletion-request`**, a guarded correction, dry run by default:

- `hold`: sets `held_at`. For an objection, or a question about who must be told.
- `restart`: clears `held_at` and sets `not_before` to 7 days from now. For a hold that ends, and for
  anyone told late, who by the ruling is owed a new full 7 days.
- `cancel`: deletes the row. For anyone but the asker, a lost sign-in, an objection upheld, and a
  last check unanswered for 7 days.

```mermaid
sequenceDiagram
  participant A as Admin who asks
  participant S as App server
  participant D as Database
  participant O as Operator
  participant T as Other admins, athletes 18+
  A->>S: ask, with the typed name
  S->>S: session, limit, body, recent sign-in
  S->>D: lock the group, re-check the admin and the name
  S->>D: write the request, end open invites
  S-->>A: pending, with the earliest date
  S->>O: alert with the request id only
  O->>A: same day, by email, the date and the questions
  O->>T: same day, by email, what was asked and how to object
  alt the asker cancels
    A->>S: cancel
    S->>D: delete the request row
    O->>A: by email, it was cancelled
  else 7 days pass
    O->>A: last check, by email
    A-->>O: reply, still yes
    O->>D: the PRIV-3 erase, which locks and re-checks the request
  end
```

### D7. The steps outside the database

The row asks, for each, who does it now.

| Runbook step                               | After `DEL-1`                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Confirming who asked                       | The app does it. The email round trip stays only for a request that arrives by email                 |
| Telling other admins and athletes 18+      | The operator, by email, on day 0. The banner is extra, never instead                                 |
| Whose each adult profile is; who turned 18 | The operator asks, in the day-0 email. The app stores no answer                                      |
| The ledger entry                           | The operator, from the `deletion-requests` list. The format does not change                          |
| The asker's address                        | The operator, in the ledger, for about 14 days. The app stores none                                  |
| The full copy                              | The operator, on request. The screen offers the in-app export and says what it leaves out            |
| Open invites                               | The app ends them when a group's deletion is asked for                                               |
| The last check before the erase            | The operator, by email. No reply in 7 days lapses the request, with `settle-deletion-request cancel` |
| The restore point, held 7 days             | The operator                                                                                         |
| Sign-in accounts                           | The operator, after `erasure-account-recheck`                                                        |
| The signed form                            | No longer exists                                                                                     |

## Screens

One column, checked at 360px, where the shell leaves 328px. Names use `NAME_WRAP_CLASS`, full-width
buttons `CTA_CLASS`, and every target is at least 44px tall.

### `/settings/delete`: the group

Reached from a quiet "Delete this group" link in its own last section of Settings, admins only. Its
own route, so Back works and signing in again has a place to return to.

**If the sign-in is over 5 minutes old,** first: "Sign in again to delete this group. You need to
have signed in within the last 10 minutes." Button: "Sign out and sign in again". The page asks for 5
and the action for 10, so there is always time to finish.

**Then,** `<h1>` "Delete this group?":

1. "This deletes **Home** for everyone in it: all 4 athletes, archived ones included, and everything
   they've logged, and your programs."
2. "**Nothing is deleted before 30 December.** Until then everyone can keep using it, and anyone
   signed in to the group will see the date. You can cancel in the app at any time."
3. "**Watch for our email today,** at the address you sign in with. We'll ask who in the group is 18
   or older, and check with you once more before anything is deleted. If you don't answer, nothing is
   deleted."
4. "We'll also tell the group's other admins, and athletes who are 18 or older. They can object."
5. "Open invites stop working now, even if you cancel later."
6. "Want to keep the training log? Download each athlete's export from Settings first. It leaves out
   some things, like readiness and notes. Ask us for a full copy." It links the notice.
7. A field, "Type the group's name to confirm", with the name shown above it. Button, `destructive`:
   "Ask to delete this group". Beside it, "Keep this group", a link back.

### `/settings/athletes/[profileId]/delete`: one athlete

Reached from "Delete" on an athlete's row in Settings, admins only, in both the Athletes and Archived
lists. The same steps, in `CRUD-1`'s order: export, archive, delete.

- `<h1>` "Delete Sam?" Then: "Just not training right now? **Archive them instead.** It takes them off
  the home page and keeps everything." With an Archive button, unless already archived.
- "This deletes Sam and everything they've logged. Your programs stay."
- The same lines about the date, the email and cancelling. For an athlete shown as 18 or older:
  "Sam is 18 or older, so we'll tell them first, and they can object." For anyone else: "If Sam has
  turned 18, tell us when we email you."
- "Asking about your own profile? Write to us instead, and nobody else can object."
- A row holds Edit, Archive and Delete: about 60 + 80 + 72px plus two 8px gaps, 228px of the 294px
  a bordered row leaves.

### While it is pending

| Reader      | Words                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| The asker   | "You asked to delete this group. Nothing is deleted before 30 December." Button: "Cancel deletion"                    |
| Anyone else | "An admin asked to delete this group. Nothing is deleted before 30 December. If you object, write to us." With a link |
| Date passed | "…It hasn't been deleted yet. We're making a last check." The asker still has Cancel                                  |
| On hold     | "This group's deletion is on hold. Nothing will be deleted until we've written to you." The asker still has Cancel    |
| One athlete | The same, naming them: on their row in Settings, and at the top of their own day page                                 |

- **Where:** the group's banner is in full on `/p`, where signing in lands, and on Settings. A day
  page and Programs show one line linking to Settings: "This group may be deleted from 30 December."
- **It never says who asked, or that anyone objected.** Either could put a person at risk at home.
- The banner is plain text in a labelled `<section>`, not an alert: it is there on load, on every
  visit. The date is `not_before` in the reader's time zone.
- **Cancel takes one tap.** Then, focused and announced: "Deletion cancelled. Nothing was deleted." For
  a group with ended invites: "Invites you'd sent need sending again."

### Refusals

| Word              | What the admin sees                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `confirm_again`   | "Sign in again to finish. It's been more than 10 minutes since you signed in." With the button |
| `name_mismatch`   | On the field: "That doesn't match. Type Home." The typed text stays                            |
| `already_pending` | "Another admin already asked for this. Nothing is deleted before 30 December."                 |
| `not_owner`       | "Only an admin can do this."                                                                   |
| `not_yours`       | "Only the admin who asked can cancel in the app. Write to us, and we'll sort it out."          |
| `not_found`       | The app's one "couldn't save" sentence, the same as with no session                            |
| `retry`           | "Try again in a minute."                                                                       |

## The seven PRs

The row's list had the notice last. It rides with each screen instead, because the row also says the
notice changes "in the same PR as the behaviour". The operator's tools come before the first screen,
so no one can ask for something the operator can't yet serve.

| PR  | What                               | Files                                                                                                                                                                                                                                                                         | Lenses, by the risk table                             |
| --- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | This plan                          | `docs/plans/del-1-delete-from-the-app.md`, its fragment, the row's link                                                                                                                                                                                                       | below                                                 |
| 2   | The table, unused                  | `packages/db/src/schema.ts` and its migration; `erasure/graph.ts` (household and athlete lists, before `profiles`); `scripts/restore/plan.ts` (`skip`); `DELETION_PAUSE_HOURS` in `packages/shared`; proofs; `docs/features/erasure.md`; `data-inventory.md`                  | db-safety, privacy, correctness; external read        |
| 3   | Ask, cancel and read, unmounted    | NEW `packages/shared/src/deletion-shapes.ts`; NEW `packages/db/src/writers/deletion-request.ts` and `queries/deletion-requests.ts`; NEW `apps/web/lib/dal/deletion.ts`; NEW `apps/web/app/settings/deletion-actions.ts` and its registry; `apps/web/test/server-actions.json` | security, privacy, correctness; external read         |
| 4   | The due list and the erase's check | `scripts/corrections/registry.ts`, `erasure-gates.ts`; `runbooks.md`, both erase sections                                                                                                                                                                                     | db-safety, privacy, correctness; external read        |
| 5   | Hold, restart, cancel              | `registry.ts`; `runbooks.md` (objections, lapse, told late); the corrections README                                                                                                                                                                                           | db-safety, privacy, correctness; external read        |
| 6   | The group's screen and banner      | NEW `app/settings/delete/page.tsx` and its form; NEW `components/deletion/`; `settings/page.tsx`, `p/page.tsx`, the day and Programs pages; e2e; the notice and inventory for a group                                                                                         | UX ×3 (this plan's), privacy, security; external read |
| 7   | One athlete's screen               | NEW `app/settings/athletes/[profileId]/delete/page.tsx`; `athlete-list.tsx`; the day page's line; e2e; the notice and inventory for an athlete; `CRUD-1`'s Q11 cell                                                                                                           | UX ×3 (this plan's), privacy, security; external read |

- **Until PR 6 mounts it, the action has no caller.** An import test holds that, as it did for setup.
- **PR 6's merge gates:** PRs 4 and 5 on `main`; the recent-sign-in check on `main` with its probes
  answered; the Sentry alert seen to reach the operator from a preview; the notice hunk in the PR.
- **The rule about invites** is wired by whichever of PR 3 and the join's writer PR lands second.
- **The migration** creates one empty table. Its foreign keys briefly lock `households`,
  `household_members` and `profiles` against writes, so `lock_timeout` is 2s and it merges outside
  logging hours, as `0037` did.

## Test plan

- **`db:verify`:** each CHECK, and the constant pinned to it; one request per target; the graph and
  restore completeness proofs, which fail until both lists name the table; a group and an athlete
  erased with a request open; a restored group has none.
- **The writers:** every refusal word; a role changed after the page loaded; another household's
  athlete, request and admin; an archived athlete; the same ask twice; Cancel twice; Cancel by
  another admin; Cancel by an asker whose membership was hidden.
- **The erase check:** no request; waiting; on hold; due; one minute early; `ERASE_ASKED_BY=email`
  over a waiting request, which still refuses.
- **Mutation patches, each of which must turn a proof red:** Cancel without the asker; asking without
  the owner re-read; the erase check without the date, without the hold, and without the row lock.
- **`db:concurrency`, on real Postgres:** Cancel against the erase, both orders; two admins asking at
  once; asking against a join.
- **The action:** no session, not an admin, an old sign-in, a bad body, and that Cancel never calls
  the recent-sign-in check.
- **e2e:** ask, see the banner on `/p` and a day page, log a set, export, cancel. Axe and 360px on
  each new screen.
- **By hand, once, on the preview:** the alert arrives; a full ask, hold, restart and cancel.

**Unverified, and who settles it:** a Google sign-in resetting Clerk's age claim, and Clerk returning
to a named path after sign-out, are the Admit plan's probes. That a per-request Sentry fingerprint
sends one alert for every request is PR 3's, on the preview.

## Risks and rollback

| Risk                                               | Answer                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Someone else asks, on an admin's unlocked phone    | D4: 7 days, the banner, same-day emails, and no erase without a reply to the last check                                  |
| The alert is lost, so nobody is told on day 0      | `deletion-requests` also runs in the operator's weekly round. Anyone told late gets a new 7 days, by `restart`           |
| Someone cancels as the operator starts the erase   | The row lock in D6, with a race test in both orders                                                                      |
| The operator is away when a date passes            | "Not before" stays true, and Cancel keeps working                                                                        |
| An adult athlete joins the group during the 7 days | The apply-day check already re-reads the adult profiles; anyone new means `restart`                                      |
| The asker is removed from the group                | The member-removal correction ends their request (the join plan's J9). Until it exists, `settle-deletion-request cancel` |

**Rollback:** remove the screens' links. Open requests stay visible to the operator, and email works
as it does today. The table stays, empty and unused.

## Alternatives rejected

- **Columns on `households` and `profiles`.** D1.
- **Erase from the app when the 7 days end.** The Pilot's, with its own plan. It would be the app's
  first automatic write that destroys data.
- **Move the last check into the app.** It would run through the same phone and session that asked.
  Email is the one independent step.
- **A passkey or an email code before asking.** Real protection for a passkey, but every family would
  have to set one up. If the join plan's decision 1 chooses one, this row uses it through the same
  helper.
- **Hide the pending deletion from athletes.** The app can't tell who is holding the phone.
- **Block logging or adding athletes during the pause.** The maintainer ruled that the group works
  normally.

## Out of scope

The automatic erase. An adult deleting or unlinking their own profile in the app (`ID-1`). Removing an
adult from a group, and so what happens to their 13+ statement: `DEL-1` builds no removal writer, so
that [tech-debt row](../tech-debt.md) belongs to the member-removal correction. Email sent by the app.
An audit trail (G2). A native client: deletion is web-only ([ADR 0010](../decisions/0010-api-transports.md),
"Household admin"). That ADR needs no change: no shape here is one a native client calls, and its
"membership state" read can gain a pending flag later.

## Questions for the maintainer

1. **Is its own table fine, instead of columns on households and profiles?** Recommended: yes (D1).
2. **Asking needs a recent sign-in and the typed name; cancelling needs neither. Agreed?**
   Recommended: yes. The G2 draft would ask for confirmation on Cancel too, so it would change.
3. **The banner is seen by everyone using the group, athletes of 13–17 included. Agreed?**
   Recommended: yes. The app can't tell who is holding the phone, and hiding it helps a wrong request
   go unnoticed.
4. **The last check stays an email that must be answered. Agreed?** Recommended: yes, for Beta 1. It is
   the main protection on a shared phone.

## Review-response log (adversarial panel)

Rows matched: schema; auth and household scope; erasure; a new screen. **Lenses on this plan:**
`ux-reviewer` ×3 (interaction, a11y and 360px, trust), `privacy-reviewer`, `security-reviewer`,
`correctness-reviewer`, and one external read. That is the cap of three engineering lenses, so
`db-safety-reviewer` is not on the plan: it reads PRs 2, 4 and 5, where the SQL is.

### `ID-1`'s six keep-open items

| #   | Item                                      | Answer                                                                                                                          |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, not a profile   | Held, and it chose D1. `requested_by` says which membership asked, never whose profile it is. The app never asks "is this you?" |
| 2   | Access goes through `getHouseholdScope()` | Held. Both writers take the scope, then re-read the membership inside the write                                                 |
| 3   | Not "one household per person"            | Held. The asker is a membership, so a login with two would have two                                                             |
| 4   | Nothing pins an athlete to a household    | Held. An athlete's request holds only `profile_id`. A future transfer must end an open request                                  |
| 5   | No age-based permission                   | Held. `kind` changes one sentence on a screen, and allows or refuses nothing                                                    |
| 6   | Roles stay a const and a CHECK            | Untouched                                                                                                                       |
