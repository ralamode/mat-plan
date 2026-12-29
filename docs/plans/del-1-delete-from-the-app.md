# DEL-1 — ask to delete a group, or one athlete, in the app

> Backlog: [plan.md](../plan.md#del-1) row `DEL-1`. This is PR 1 of 7, the plan; no code ships with
> it. On screen a household is a "group" and its owner an "admin"
> ([G1 spec § Delta 10](../specs/beta-1-g1-first-invited-family.md), item 6).

## Where this sits

- **Milestone:** [Beta 1](../milestones/beta-1.md), after the first invite and before the widening
  to 3–5 groups, which waits for it.
- **Needs first:** the first invite; the second adult's join plan's PR 0
  ([#1172](https://github.com/ralamode/mat-plan/pull/1172)), which builds and probes the
  recent-sign-in check; a free slot in the one-at-a-time migration queue.
- **Beside it:** the second adult's join and the group rename also change Settings. The three run
  there one after another.
- _Roadmap alignment (2026-12-23): advances `DEL-1`; the widening waits for it; answers `CRUD-1`'s
  Q11. Checked against `ID-1`'s six keep-open items (log below). This session did not open the
  private roadmap, so that check is owed at the maintainer's read._

## Goal

An admin can ask, in the app, for their group or one of its athletes to be deleted, and has at least
7 days to cancel. Until now this was an email. The deletion itself does not change: in Beta 1 the
operator still runs `PRIV-3`'s guarded scripts by hand. Those scripts gain one check: a request made
in the app must be the one named, not cancelled, not on hold, and 7 days past the day everyone was
told.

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
2. Every signed-in adult sees the date on the home page, for a group and for an athlete, archived
   ones included. From there one tap leads to Settings, where the asker can cancel, with an old
   sign-in too. The row put Cancel on the home page; the maintainer moved it _(2026-12-23)_.
3. The erase refuses an app request that was cancelled, is on hold or is not yet due, including one
   cancelled while the erase is starting. No screen says "nothing was deleted" unless that Cancel
   removed the request.
4. A cancelled request leaves no row in the live database.
5. The notice, the inventory and the runbooks are true on the day each screen goes live (the
   checklist under "The seven PRs").

## What exists today

- Nothing in the app deletes a household or an athlete. `erase-household` and `erase-athlete`
  (`packages/db/scripts/corrections/registry.ts:1299`, `:1365`) do, through one core
  (`packages/db/src/erasure/erase.ts`).
- Both entries have a `refusal` hook that runs inside the erase's transaction but before the core
  takes its locks (`runHouseholdErasure`, same file), so the new check can't live there (D6).
- Owner-only acts use `ownerScope()` (`packages/db/src/scope.ts:104`); archiving is the model
  (`archiveAthlete`, `apps/web/lib/dal/profiles.ts`).
- The app sends no email. Every message below is written by the operator, as today.

## Decisions

### D1. Requests are rows in two new tables

The row planned "who asked, and when, on households and profiles". This plan keeps those facts in
`household_deletion_requests` and `profile_deletion_requests` instead:

- **On `households` it makes a loop.** Members already point at their household; the household would
  point back at a member. The erase deletes members first, so it would abort, or need a `SET NULL`
  that weakens its fail-closed rule.
- **Restores copy `households` and `profiles` whole** (`packages/db/scripts/restore/plan.ts`). A
  restored group would come back with its deletion still pending. Separate tables are skipped with a
  line each.
- **Two tables, not one with two nullable targets.** The erase refuses any row it deletes whose
  household column is empty (`erase.ts:1314`), so one shared table would make every athlete erase
  abort, and the proof that both grains select the same rows (`scripts/verify/erasure.ts:956`) could
  not pass.

Both tables have the same columns, apart from the target:

| Column                              | Shape                                     | Why                                                                                             |
| ----------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `id`                                | bigint identity                           | house rule                                                                                      |
| `public_id`                         | uuid, unique                              | Cancel and the erase name this exact request                                                    |
| `household_id` or `profile_id`      | FK, not null, unique                      | the target; one open request each. An athlete's household is read from the profile              |
| `requested_by`                      | FK `household_members`, not null, indexed | who asked, as `workout_moves.moved_by` says who moved. Never read as whose profile it is        |
| `requested_at`                      | timestamptz, not null, default `now()`    | when                                                                                            |
| `told_at`                           | timestamptz, nullable                     | when the operator had written to everyone owed a message, the asker included. Starts the 7 days |
| `told_member_id`, `told_profile_id` | bigint, nullable, no FK                   | the newest member and profile when `told` ran, so the erase can see who was added since         |
| `held_at`                           | timestamptz, nullable                     | set while an objection or a question is open                                                    |

- **Due** means: `told_at` is set, `held_at` is empty, and 168 hours have passed since `told_at`.
  One exported predicate says so, over `DELETION_PAUSE_HOURS` in `packages/shared`. So if the alert
  is lost, the clock never starts and nothing can be deleted.
- **The date shown** is 7 days after `told_at`, or after `requested_at` until then. It can move
  later, never earlier, so "nothing is deleted before" stays true.
- `CHECK (told_at >= requested_at)`, and a CHECK that `told_at` and the two `told_…_id` columns are
  set together. A group with no athletes stores 0 for the profile. Every time is the database's own;
  the app never sends one, and "due" is worked out in SQL. No `deleted_at` and no history:
  cancelling deletes the row, because the ruling is that nothing is kept of a cancelled request. No
  `client_id` either: a retry is recognised by the target and the asker (D3 step 6).
- All foreign keys are `NO ACTION`, so an erase that missed a table would abort.
- **The erase's predicate needs both ends:** the target in this household and `requested_by` in its
  members, as `workout_moves` does. A row that straddles two households is then taken by neither
  erase, and P7 catches it, instead of wedging the second one with a bare foreign-key error.

```mermaid
erDiagram
  households ||--o| household_deletion_requests : "to delete"
  profiles ||--o| profile_deletion_requests : "to delete"
  household_members ||--o{ household_deletion_requests : "asked by"
  household_members ||--o{ profile_deletion_requests : "asked by"
  household_deletion_requests {
    uuid public_id
    bigint household_id
    bigint requested_by
    timestamptz requested_at
    timestamptz told_at
    bigint told_member_id
    bigint told_profile_id
    timestamptz held_at
  }
  profile_deletion_requests {
    uuid public_id
    bigint profile_id
    bigint requested_by
    timestamptz requested_at
    timestamptz told_at
    bigint told_member_id
    bigint told_profile_id
    timestamptz held_at
  }
```

### D2. Who may ask, and for whom

- **The group, or any athlete in it: any admin.** Checked again inside the write, never from the
  form.
- **The app never allows or refuses by age** (`ID-1` item 5) and never asks "is this you?". The
  operator reads the profile's kind and tells the adult, as the runbook does now.
- **A request made in the app is always an admin's request.** When the profile is an adult's, the
  operator first asks the asker whether it is their own, before telling anyone else. If it is, the
  operator cancels the app request and takes it by email as the adult's own, which no one can object
  to.
- **An adult's own request is never held up by an admin's.** Its erase (`ERASE_REQUESTER=adult`)
  goes ahead whatever request an admin has open on that profile. The operator cancels that request,
  and tells that admin, on the day the adult's own is accepted, so the app stops showing a date that
  no longer holds. If an admin asks again, the operator cancels that one too when its alert arrives,
  and the erase removes any row left.
- **Still by email:** an adult athlete who is not an admin, and anyone who has lost their sign-in.
  The first waits for `ID-1`.

### D3. Asking

`requestDeletion({ target, typedName })`, where `target` is `{ kind: 'household', householdId }` or
`{ kind: 'athlete', profileId }`, both public ids. The household acted on is always the session's; a
`householdId` that differs is `not_found`, so a form opened for one group cannot act on another.

1. Session and the shared limit (`enterMutation`), then the zod body.
2. Recent sign-in: the join plan's `hasRecentSignIn(10)`, on the server, failing closed →
   `confirm_again`.
3. A limit of its own: 5 an hour, for each adult (the Clerk id, as today) and each group (its
   `public_id`). It refuses when the limiter cannot be reached, as the join plan's J7 does.
4. One transaction, with the lock timeout set. For an athlete, lock the profile `FOR KEY SHARE`
   first; then the household row `FOR UPDATE`. That is the erase's own order.
5. Re-read the caller's live membership and role (`not_found`, `not_owner`), find the target in this
   household (`not_found`), and compare names with `foldName`, so case and outer spaces don't
   matter. `name_mismatch` carries the stored name, in case it was changed meanwhile.
6. An open request for the target: the caller's own → the same success again; another admin's →
   `already_pending`. An athlete, while the group has a request → `already_pending` too, since the
   group's covers them.
7. Insert. For a group, end every open join invite in the same transaction (the join plan's J8).
8. After the commit, and only if a row was written: clear those invites at Clerk (J8), and send one
   Sentry event with a fixed message, a tag saying `asked`, and no id. Its fingerprint is the word
   plus a random value, because Sentry drops a repeat of the last event and alerts once per issue.
   If Clerk fails, the operator's weekly clean-up removes them, as for any ended invite.

Lock timeouts and deadlocks answer `retry`; a profile erased while the ask waited answers
`not_found`. A refused non-admin is reported through `reportAuthorityRefusal`, as archiving does.

**Known limit:** a second copy of the same ask that is still in flight when a Cancel lands would ask
again. The button blocks a second press, the notice would show it, and nothing is deleted until the
asker answers an email. Preventing it means remembering cancelled requests, which the ruling
forbids.

### D4. What the admin proves (the row's open item 2)

**A Google sign-in in the last 10 minutes, plus the typed name.** The same helper and number as the
join and the Admit screen. The join plan's PR 0 builds it; nothing here builds its own.

It stops an old session and a mis-tap. **It does not stop someone holding the admin's unlocked
phone,** an athlete included: Google may sign back in with one tap, a sign-in made for something
else in the last 10 minutes also counts, and the same phone often holds the mailbox. What is left
then:

- every other admin, and each athlete 18 or older, is written to and can object;
- the notice on the home page, for at least 7 days;
- nothing is deleted without a reply to a last check, sent to the address the day-0 email went to.
  If the account's address at Clerk has changed since, the operator stops.

In a group with one admin and no adult athlete, nobody else is written to, so the notice is the real
protection. So in those groups the last check also uses a second channel, such as a phone call
_(maintainer, 2026-12-23)_.

### D5. Cancelling

`cancelDeletion({ requestId })`, for the adult who asked. **It needs no recent sign-in.** It only
keeps data, it must work if Clerk's check breaks, and being sent through a sign-out on day 6 is how
someone gives up.

- One statement deletes the row where the id matches and `requested_by` is the caller's live
  membership. It locks nothing else, so it cannot deadlock with the erase.
- **A row was deleted → `cancelled`,** the only answer that may say "nothing was deleted".
- **No row was deleted →** `not_yours` if that request is open in this group, otherwise
  `not_pending`. That covers a second tap, an athlete already erased and another group's id, and
  says nothing about which.
- One Sentry event like the ask's, saying `cancelled`, only when a row went. The operator then
  writes to the asker's sign-in address, so a Cancel tapped by someone else is noticed, and to
  whoever else was told; then the ledger entry and mail are deleted.

### D6. The operator's side

**`deletion-requests`**, a read-only correction, lists every open request: its id, group or athlete,
the target's `public_id`, its dates, and `not told yet`, `waiting`, `on hold`, `due` with the days
since, or `asker gone`. The asker's account id prints under `PERSONAL`, only against pinned
production.

**`settle-deletion-request`**, a guarded correction naming the request's id, dry run by default.
Each verb is one transaction, whose write names the id and the state it expects, and refuses unless
it changed exactly one row:

- `told`: sets `told_at` to the database's `now()` and clears a hold. Its dry run prints everyone
  owed a message and the newest member's and newest profile's ids; `--apply` restates those two ids
  and refuses if either has changed, so nobody added in between is missed, even if someone else
  left. It locks the household `FOR UPDATE` first, so it waits for any join or new athlete already
  in progress, then stores both ids on the request. Run once everyone owed a message has been
  written to, and again whenever someone is told late or a hold ends, since by the ruling everyone
  then gets a full 7 days. The dry run also prints the date to put in the emails.
- `hold`: for an objection, or while someone who must be told can't be found or reached.
- `cancel`: deletes the row. For anyone but the asker, an adult's own request taking over, an
  athlete found to be under 13, a lost sign-in, an objection upheld, and day-0 questions or a last
  check left unanswered for 7 days.

**Both erase entries need `ERASE_REQUEST`,** which has exactly one of three values:

| `ERASE_REQUEST`  | For                                                            | `--apply` goes on only if                                                                                                     |
| ---------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| the request's id | a request made in the app                                      | that exact row is open for this target and due; its asker is still a live admin; nobody owed a message was added since `told` |
| `email`          | D2's list                                                      | the target has no open request, or this is the adult's own (`ERASE_REQUESTER=adult`)                                          |
| `maintainer`     | an athlete found to be under 13; the maintainer's own clean-up | the target has no open request                                                                                                |

- **A missing row refuses as "cancelled or already settled"** and never suggests another value, so a
  request cancelled at the last minute cannot be pushed through as an email.
- **"Added since"** means a live admin, or for a group an adult profile, with an id above the ones
  `told` stored. Two transactions' start times can't be compared safely, and ids can. The runbook's
  own comparison on the day stays, because a changed kind or a birthday is not visible here.
- **A group's erase also refuses while any athlete in it has a request on hold or not yet due,**
  since that athlete's notice promised a date. The other way round, a held group request does not
  stop an athlete's own due request: those people were told about that athlete, and nobody objected.
- **Only `--apply` refuses.** The dry run reports the request's state and withholds the "to apply"
  line, but still prints everything else, because the runbook reads it on day 0 to find who to tell.
- **The check runs inside the core, after its locks,** through a new `gate` option on
  `eraseHousehold`, required by its type at the group and athlete grains. The dry run reads plainly,
  because it is a read-only transaction and Postgres refuses a row lock there. The existing
  `refusal` hook runs before the locks, so a request could appear in between. A Cancel that got
  there first leaves no row, and the erase refuses; one that arrives later waits, and answers
  `not_pending`.
- **Under `--apply` the gate locks first and judges after.** Before anything is counted, it locks
  every request row the erase will delete, chosen by target alone, in id order, `FOR UPDATE`. Only
  then does it look at the hold, the date and the id. A query for "held or not due" would miss a
  hold being written at that moment, and an objection would be lost.
- **For one athlete it also locks the household and the asker's membership row, `FOR UPDATE`.** The
  athlete's erase takes no household lock today, so a new admin, or a change of one, could slip
  past. The order is profile, household, membership, then the request rows; `told` takes the
  household before the request too, so the two can't deadlock. A writer that holds the household and
  then wants that profile can, and Postgres then stops one of them, as `erase.ts` already warns of
  log writes.
- **`erase-seeded-household` is the third entry at the group's grain.** It passes the fixed
  `maintainer` value, so any open request in the group, an athlete's included, refuses it.

```mermaid
sequenceDiagram
  participant A as Admin who asks
  participant S as App server
  participant D as Database
  participant O as Operator
  participant T as Other admins, athletes 18+
  A->>S: ask, with the typed name
  S->>S: session, limits, body, recent sign-in
  S->>D: lock, re-check the admin and the name, write the request
  S-->>A: pending, with the earliest date
  S->>O: alert, no id
  O->>A: by email, the questions
  O->>T: by email, what was asked and how to object
  O->>D: mark everyone told, the 7 days start
  alt the asker cancels
    A->>S: cancel
    S->>D: delete the request row
    O->>A: by email, it was cancelled
  else 7 days pass
    O->>A: last check, by email
    A-->>O: reply, still yes
    O->>D: the PRIV-3 erase, which locks and re-checks this request
  end
```

### D7. The steps outside the database

The row asks, for each, who does it now.

| Runbook step                               | After `DEL-1`                                                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Confirming who asked                       | The app does it. The email round trip stays for a request that arrives by email                                                                                |
| Telling other admins and athletes 18+      | The operator, by email, then `settle … told`. The notice in the app is extra, never instead. An adult who can't be reached: `hold`, and the maintainer decides |
| Whose each adult profile is; who turned 18 | The operator asks the asker, before telling anyone else. The app stores no answer                                                                              |
| Programs, copied workouts, typed movements | The operator asks by email, for one athlete, as now                                                                                                            |
| The ledger entry                           | The operator, from the list                                                                                                                                    |
| The asker's address                        | For a group only, written to the ledger at the apply, not on day 0. An athlete's entry never holds an address, as now                                          |
| The full copy                              | The operator, on request. It says a deletion was asked for; who asked goes only to the asker                                                                   |
| Open invites                               | The app ends them, in the database and at Clerk, when a group's deletion is asked for                                                                          |
| The last check before the erase            | The operator, by email, and by a second channel too where D4 says so. No reply in 7 days: `settle … cancel`                                                    |
| A missed alert                             | The weekly round compares the list with the ledger and the mailbox. An entry with no open request and no apply was cancelled, and is cleared then              |
| The restore point; sign-in accounts        | The operator, unchanged                                                                                                                                        |
| The signed form                            | No longer exists                                                                                                                                               |

## Screens

One column, checked at 360px, where the shell leaves 328px, and at 200% text down to 320px. Names
use `NAME_WRAP_CLASS`. Buttons are stacked, `CTA_CLASS`, and wrap. Every screen keeps the same
`<h1>` in all its states, has a static page title with no name in it, its own `loading.tsx`, and "←
Group settings" at the top.

### `/settings/delete`: choose

One link at the foot of Settings, admins only, under an `<h2>` "Delete": "Delete an athlete or this
group". The rows of the athlete list stay as they are. The page lists each athlete, archived ones
marked, then "The whole group". Anyone but an admin sees "Only an admin can do this." and the way
back, here and on the pages below.

### `/settings/delete/group` and `/settings/delete/[profileId]`: read, then confirm

**Step 1 needs no fresh sign-in,** since most people only want to know what this does.

For the group, `<h1>` "Delete this group?":

1. "Your group's name is “Home”. This deletes all 4 athletes, archived ones included, everything
   they've logged, and your programs. Everyone's sign-in to mat-plan is deleted too, unless they
   belong to another group."
2. "**Nothing is deleted for at least 7 days,** and you can cancel until it is. **After that it's
   permanent.** We can't bring it back."
3. "**We'll email the address you sign in with,** from matplandev@gmail.com, with a few questions.
   We check once more before deleting. If you don't answer, nothing is deleted. Heard nothing by
   tomorrow evening? Write to us."
4. **Who will know.** "Everyone who opens this group sees that it's set to be deleted, athletes
   included. We write to the other admins, and to athletes listed as 18 or older who have a sign-in.
   They can object. We don't say who asked, but in a small group people may guess, and anyone using
   your sign-in can see Cancel in Group settings. If that worries you, write to us before you ask."
5. **Keep a copy first.** One export per athlete, on this screen, named for each. "Exports have the
   training log, weigh-ins and check-ins. They leave out readiness, “how it felt” notes, each
   athlete's own targets and your programs. For a fuller copy, write to us before the date. It
   leaves out other athletes who are 18 or older, so export theirs here." (The last sentence is on
   the group's page only.) It links the notice.
6. Only if there are open invites: "Open invites stop working now, even if you cancel later."

For an athlete, `<h1>` "Delete Sam?", in `CRUD-1`'s order:

1. The export, with the same sentence on what it leaves out.
2. "Just not training right now? **Archive them instead.** It takes them off the home page and keeps
   everything." With the button, unless already archived.
3. "This deletes Sam and everything they've logged. Your programs stay, even with Sam's name typed
   in them. We'll ask by email about any that only Sam was on." Then lines 2, 3 and 4 above, about
   Sam.
4. Only for a profile listed as 18 or older: "Is this your own profile? Write to us instead: the
   other admins are told, but only you can cancel." And: "If Sam has no sign-in, we'll decide with
   you before anything is deleted."

Then "Continue", and "Keep this group" or "Keep Sam".

**Step 2.** If the sign-in is over 5 minutes old: "Sign in again to continue. Choose this same
account." It returns to `/settings/delete`, a path with no athlete in it, which says "You're signed
in. Choose again to continue."; if Clerk can't return there, the words say to open Group settings.
Then one field, "Type Home to confirm" with the name in quotes, empty on every visit, no autocorrect
or autofill. The button, `destructive`, "Ask to delete this group", works only when the name
matches, as `CRUD-1` acceptance 6 and Clear this day do; once the name matches, Enter moves to the
button, and it never sends. If the server answers with a newer name, the page compares with that
one. The page asks for 5 minutes and the action for 10, so at least 5 remain.

### While it is pending

**The same words for everyone, athletes and admins alike:**

| State                         | Words                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Before the date               | "This group is set to be deleted. Nothing is deleted before 30 December, or without the admin who asked confirming by email."  |
| After it, or on hold after it | "This group is set to be deleted. It hasn't been yet, and nothing is deleted without the admin who asked confirming by email." |
| One athlete                   | The same two, starting "Sam's profile is set to be deleted."                                                                   |

A hold is not shown, because in a small group it would name whoever objected. So the home page and
every day page say the same to everyone, and Cancel is only in Settings. **What can't be hidden:**
there, Cancel shows only to the asker, and with two admins each can work it out. Step 1 warns of
both.

- **`/p`**, where signing in lands: one notice, after the header. When the group and an athlete are
  both pending, the group's sentence comes first. If an athlete's date is earlier, one more follows:
  "Sam's profile may go sooner, from 26 December", or "2 athletes' profiles may go sooner, the first
  from 26 December." For athletes alone: Sam's sentence, or "2 athletes are set to be deleted, the
  first not before 30 December", with a "Group settings" link. No Cancel here, for anyone.
- **Settings:** the full notice, after the header, one paragraph per request, each with the asker's
  Cancel ("Cancel deletion", or "Cancel deletion of Sam"). This is the only place it can be
  cancelled. Below it: "Another admin, or an athlete 18 or older, can object by writing to us" for a
  group; for one athlete, "Another admin, or Sam if 18 or older, can object by writing to us." For
  the asker: "Didn't ask for this? Cancel it, then write to us."
- **A day page and the Programs list:** one sentence and the "Group settings" link, never a button.
  With both pending, that athlete's page shows the earlier date. On a day page it joins the existing
  state notice as a second paragraph, so there is still one notice (`docs/features/day-page.md`,
  invariant 20, amended). It is read on its own, never added to the shared day data a native client
  will use.
- **Not on** the add, edit, single-program and workout-editor pages: they are short tasks one tap
  from these.
- **Cancel asks once,** in place: "Cancel the deletion?" "Yes, cancel it" / "Go back". A second
  press from the same tap is ignored (`isSameTap`), and so is a held Enter. For an athlete it names
  them. Athletes use this phone, so one stray tap must not undo it.
- While a request is open, its page under `/settings/delete` shows this state, never the form. While
  the group's is open, so do the choose page and every athlete's.
- Every "Group settings" link here uses `QUIET_LINK_CLASS`, which is 44px tall.

### Focus and announcements

Focus never falls to the page. The model is `ClearDayBanner`: its outcome line is always in the
page, outside the part that disappears.

| After                                               | Focus, and what is said                                                                                                                                    |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Continue; signing in again                          | The step's first heading or its message                                                                                                                    |
| Asking, while sending                               | The button keeps focus, `aria-disabled`; a second press is ignored                                                                                         |
| Pressed, or Enter, before the name matches          | The field: "Type Home first." The button is `aria-disabled`, never `disabled`                                                                              |
| "Cancel deletion"                                   | The question, a labelled group, never "Yes, cancel it"                                                                                                     |
| "Go back"                                           | That request's "Cancel deletion" button                                                                                                                    |
| Asked                                               | The pending text on the same page: "Asked. Nothing is deleted before 30 December. Look for our email: nothing is deleted until you reply."                 |
| Archived from here                                  | A line in the same place: "Sam is archived."                                                                                                               |
| `cancelled`                                         | The outcome line: "Deletion cancelled. Nothing was deleted. To ask again, you'd start a new 7 days." With ended invites: "Invites need sending again."     |
| `not_pending`                                       | The outcome line: "This deletion isn't waiting any more. If you didn't cancel it, write to us today."                                                      |
| `not_yours`                                         | The outcome line: "Only the admin who asked can cancel in the app. Write to us, and we'll sort it out."                                                    |
| `name_mismatch`                                     | The field, marked invalid: "That doesn't match. The name is “Home”." What was typed stays                                                                  |
| `confirm_again`                                     | A message by the button: "Sign in again to finish. It's been more than 10 minutes since you signed in."                                                    |
| `already_pending`                                   | The pending state, which gives the date                                                                                                                    |
| `not_owner`, `retry`, the hourly limit, `not_found` | The same message: "Only an admin can do this." / "Try again in a minute." / "Too many requests. Try again later." / the app's one "couldn't save" sentence |

The notices are plain text, not alerts: they are there on every load. On `/p` and Settings they sit
in a `<section aria-label="Set to be deleted">`; elsewhere in a `<p>`. Dates use the reader's time
zone.

## The seven PRs

The row's list had the notice last. It rides with each screen instead, because the row also says the
notice changes "in the same PR as the behaviour". The operator's tools come before the first screen.

| PR  | What                            | Files                                                                                                                                                                                                                                                                                                                                                               | Lenses, by the risk table                             |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | This plan                       | the plan, its fragment, the row's link                                                                                                                                                                                                                                                                                                                              | below                                                 |
| 2   | The two tables, unused          | `packages/db/src/schema.ts` and its migration; `erasure/graph.ts` (the group's walk takes both tables, the athlete's only its own, before `profiles`); `erasure/erase.ts` (`ATHLETE_OWNER`); `scripts/verify/erasure.ts` (fixtures, P8); `scripts/restore/plan.ts` (`skip`); `DELETION_PAUSE_HOURS` in `packages/shared`; `docs/features/erasure.md`; the inventory | db-safety, privacy, correctness; external read        |
| 3   | Ask, cancel and read, unmounted | NEW `packages/shared/src/deletion-shapes.ts`; NEW `packages/db/src/writers/deletion-request.ts` and `queries/deletion-requests.ts` (the "due" and "group is pending" predicates, the second used by the join); NEW `apps/web/lib/dal/deletion.ts`; NEW `app/settings/deletion-actions.ts` and its registry; `lib/rate-limit.ts`; `test/server-actions.json`         | security, privacy, correctness; external read         |
| 4   | The erase's check and the list  | NEW `packages/db/src/erasure/request-gate.ts`; `erase.ts` (`gate`); `corrections/registry.ts`, `erasure-gates.ts`; every existing erase proof and registry patch, which must now name `ERASE_REQUEST`; `runbooks.md`, both erase sections, the ledger and "Every store"                                                                                             | db-safety, privacy, correctness; external read        |
| 5   | Told, hold and cancel           | `registry.ts`; `runbooks.md` (day 0, objections, lapse, the weekly round, the alert rule); the corrections README                                                                                                                                                                                                                                                   | db-safety, privacy, correctness; external read        |
| 6   | The group's screens and notices | NEW `app/settings/delete/` (choose, group); NEW `components/deletion/`; `settings/page.tsx`, `p/page.tsx`, the day page and Programs list; `day-page.md`; e2e; notice and inventory                                                                                                                                                                                 | UX ×3 (this plan's), privacy, security; external read |
| 7   | One athlete's screen            | NEW `app/settings/delete/[profileId]/`; the same notices for an athlete, `p/page.tsx` included; e2e; notice and inventory; `CRUD-1`'s Q11 cell                                                                                                                                                                                                                      | UX ×3 (this plan's), privacy, security; external read |

- **Until PR 6 mounts it, the actions have no caller.** An import test holds that, as it did for
  setup.
- **PRs 4 and 5 merge only with `db:concurrency` green on their last commit.** It isn't a required
  check, and several of these proofs run only there.
- **PR 6's merge gates:** PRs 4 and 5 on `main`; `MEMBER-1`'s PR 4 on `main`, so that removing an adult
  cancels what they asked for ([its plan](./member-1-remove-an-adult.md)); the join plan's PR 0 on `main` with its probes
  answered, probe 2 included (whether an old session can refresh its own claim without Google); the
  alert rule created.
- **Previews send nothing to Sentry,** so the alert is proven on production: the day PR 6 deploys,
  the maintainer asks to delete their own group and cancels, twice, and expects four alerts. A
  failure there costs nothing, since the 7 days don't start until `told`.
- **The join plan is not on `main` yet.** The invite rule is wired by whichever of PR 3 and the
  join's writer PR lands second.
- **The migration** creates two empty tables. Their foreign keys briefly lock `households`,
  `household_members` and `profiles` against writes, so `lock_timeout` is 2s and it merges outside
  logging hours, as `0037` did.

**What the notice must say differently,** checked off in the PR that makes it so:

| PR  | Places                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2   | Inventory: the two tables, holding nothing yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 6   | Notice: what we store; who sees a pending deletion, 13–17 included; "the app does not record who did what"; how long a request is kept, with no fixed limit on hold; "no Delete button yet"; confirming by email; "we do not tell them who asked", with its limit; the pause running from the day everyone is told; a cancelled request's mail, cleared when we see it and within a week; how long the asker's address is kept, now from the deletion; the rate-limit service, which gets a group id and keeps a count for an hour, not minutes; "cannot be undone", once a restore is rehearsed. Inventory: the same, the two Sentry events, the Clerk return path, and that nothing but the operator enforces the last check |
| 7   | Notice: the athlete arm, and that a request made in the app is an admin's, not the adult's own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Test plan

- **`db:verify`:** each CHECK, named in its assertion; one request per target; the group's walk and
  the restore plan name both tables, the athlete's walk only its own; a group and an athlete erased
  with requests open; a restore whose source holds both kinds of request brings back neither; for
  each table, a request straddling two households taken by neither erase (P7).
- **The writers:** every refusal word; a role changed after the page loaded; another household's
  athlete, request and admin; a form opened for another group; an archived athlete; the same ask
  twice; an athlete while the group is pending; Cancel twice, by another admin, by an asker whose
  membership was hidden, and **after the athlete was erased, asserting `not_pending`**.
- **The gate:** each value of `ERASE_REQUEST` against no row, not told, waiting, on hold and due;
  one minute early; a later request for the same target; the asker gone; an admin added since; a
  group with an athlete on hold; the adult's own over an admin's row; the dry run printing its
  blocks on day 0; `erase-seeded-household` with a request open. `db:verify` runs in one
  transaction, where `now()` never moves, so these set `told_at` back by hand.
- **`settle`:** each verb; `told` for a group with no athletes; `told` refusing when an admin or
  adult profile was added since its dry run, one leaving as another joins included; `told` twice
  moves the date strictly later, from a `told_at` set back by hand; each refuses an unknown id.
- **Mutation patches, each of which must turn a proof red:** Cancel without the asker; `not_pending`
  answered as `cancelled`; asking without the owner re-read; the gate without the date, the hold,
  the exact id, the asker or the athlete-in-group check; `told` with a shorter clock, or without the
  two ids; the erase's predicate with the target alone; the seeded entry without its gate.
- **`db:concurrency`, on real Postgres,** where the row-lock patch also runs, since `db:verify` has
  one connection: Cancel against the erase, both orders, **asserting the word Cancel returns**; an
  ask against each erase; two admins at once; an ask against a join; `hold`, and `told`, each
  against a group's erase, both orders; a join against `told`, and against an athlete's erase, which
  must refuse or make the join wait; `told` against an athlete's erase. Also the day-0 dry run,
  since only real Postgres refuses a lock in a read-only transaction.
- **The actions:** no session, not an admin, an old sign-in, a bad body, the limiter down; Cancel
  never calls the recent-sign-in check; invites cleared at Clerk, and Clerk failing; the request id
  reaches only the asker.
- **e2e:** ask, see the notice on `/p`, Settings and a day page, log a set, export, cancel; the same
  for a live and an archived athlete; a group and an athlete pending together, with the earlier date
  shown; every row of the focus table, with focus moved elsewhere first; the notice as asker and as
  another admin; 320px and 360px at 200% text with the longest names; axe; both themes.

**Unverified, and who settles it:** a Google sign-in resetting Clerk's age claim, and Clerk
returning to a named path, are the join plan's PR 0 probes. That the alert rule notifies on every
event, not only the first, is PR 6's production check.

## Risks and rollback

| Risk                                             | Answer                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Someone else asks, on an admin's unlocked phone  | D4, decision 3                                                                                            |
| The alert is lost                                | The clock doesn't start until `told`. The weekly round finds both a missed ask and a missed Cancel        |
| Someone cancels as the operator starts the erase | The gate's row lock, with a race test in both orders                                                      |
| The operator is away when a date passes          | "Not before" stays true, and Cancel keeps working                                                         |
| An admin or adult athlete is added meanwhile     | The gate refuses; the operator tells them and runs `told`, which starts a new 7 days                      |
| The asker is removed from the group              | The gate refuses; `settle … cancel`. The member-removal correction will do it itself (the join plan's J9) |
| Two admins ask, and one keeps cancelling         | The second writes to us; the maintainer decides                                                           |

**Rollback:** one constant stops new asks, on the page and in the action. The notices and Cancel
stay, because askers were promised them, and the operator settles what is open. Email works as it
does today.

## Alternatives rejected

- **Columns on `households` and `profiles`, or one table for both.** D1.
- **A Delete button on every athlete's row.** Four athletes would mean four, each beside Archive,
  for something done perhaps once. One entry costs one more tap.
- **Start the 7 days when the admin asks.** A lost alert or an unanswered question would use up
  other people's notice.
- **Erase from the app when the 7 days end.** The Pilot's, with its own plan. It would be the app's
  first automatic write that destroys data.
- **Move the last check into the app.** It would run through the same phone and session that asked.
  Email is at least a second place, though not always a second person (D4).
- **A passkey or an email code before asking.** Real protection for a passkey, but every family
  would have to set one up. If the join plan's decision 1 chooses one, this row uses it through the
  same helper.
- **Hide the pending deletion from athletes.** The app can't tell who is holding the phone.
- **Block logging or adding athletes during the pause.** The maintainer ruled that the group works
  normally.

## Out of scope

The automatic erase. An adult deleting or unlinking their own profile in the app (`ID-1`). Removing
an adult from a group, and so what happens to their 13+ statement: `DEL-1` builds no removal writer,
so that [tech-debt row](../tech-debt.md), which names `DEL-1` today, belongs to the member-removal
correction. Email sent by the app. An audit trail (G2). A native client: deletion is web-only ([ADR
0010](../decisions/0010-api-transports.md), "Household admin"). That ADR needs no change: no shape
here is one a native client calls, and its "membership state" read can gain a pending flag later.

## Decided by the maintainer (2026-12-23)

1. **Cancel is in Settings, not on the home page's notice.** Only the asker sees that button, so on
   the home page it told anyone using that phone who asked. The home page gives the date and a link.
   This replaces the row's "signing in offers Cancel deletion".
2. **Asking needs a Google sign-in in the last 10 minutes and the typed name. Cancelling needs
   neither.** The G2 draft is stricter on both, and would change to match.
3. **In a group with one admin and no athlete 18 or older, the last check also uses a second
   channel,** such as a phone call. Nobody else is written to there, and a teenager with that phone
   may have the mailbox too.
4. **The 7 days start when everyone has been told,** not when the admin asks.

## Review-response log (adversarial panel)

Rows matched: schema; auth and household scope; erasure; a new screen. **Lenses on this plan:**
`ux-reviewer` ×3 (interaction, a11y and 360px, trust), `privacy-reviewer`, `security-reviewer`,
`correctness-reviewer`, and one external read. That is the cap of three engineering lenses, so
`db-safety-reviewer` is not on the plan: it reads PRs 2, 4 and 5, where the SQL is.

### `ID-1`'s six keep-open items

| #   | Item                                      | Answer                                                                                                                                                                                                                                 |
| --- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The principal is a login, not a profile   | Held. `requested_by` is who acted, like `moved_by`; nothing reads it as whose profile it is, and the app never asks. Two things `ID-1` would relax by adding: the asker must be a household member, and a profile has one request slot |
| 2   | Access goes through `getHouseholdScope()` | Held. Both writers take the scope, then re-read the membership inside the write                                                                                                                                                        |
| 3   | Not "one household per person"            | Held. The asker is a membership, so a login with two would have two                                                                                                                                                                    |
| 4   | Nothing pins an athlete to a household    | Held. An athlete's request holds only `profile_id`. A transfer must end an open request; the column's comment says so                                                                                                                  |
| 5   | No age-based permission                   | Held. `kind` changes sentences on a screen, and allows or refuses nothing in the app                                                                                                                                                   |
| 6   | Roles stay a const and a CHECK            | Untouched                                                                                                                                                                                                                              |

### Round 1

> Panel cost: interaction 138k · 2m12s, trust 112k · 1m58s, a11y 167k · 2m45s, security 189k · 2m45s,
> correctness 189k · 7m33s; privacy 170k · 8m26s; external read not recorded.
> Models: high-stakes erasure · privacy: fable, correctness: fable, security: opus, ux ×3: opus;
> external read: Codex.

Lens ids: `I` interaction, `A` accessibility, `T` trust, `S` security, `P` privacy, `C` correctness,
`CX` external.

| Finding                                                                               | Raised by       | Verdict               | Resolution                                                                                                                                |
| ------------------------------------------------------------------------------------- | --------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A late Cancel says "nothing was deleted" about an erased athlete                      | S1, C2, T1, CX5 | **accepted**          | D5: `not_pending`                                                                                                                         |
| One table at two grains makes the erase abort                                         | C1              | **accepted**          | D1: two tables                                                                                                                            |
| Refusing the dry run removes the day-0 read                                           | C3, CX4         | **accepted**          | D6: only `--apply` refuses                                                                                                                |
| A held or waiting athlete request doesn't stop the group's erase                      | P2, C4, CX1     | **accepted, in part** | D6. The reverse is rejected: a group's hold is about the group, and the athlete's own people were told and did not object                 |
| The erase isn't tied to the confirmed request; the email value erases a cancelled one | CX2, S2, C6     | **accepted**          | D6: `ERASE_REQUEST`. S2's typed date for email requests is rejected: it would only repeat the operator's own ledger                       |
| A request can appear between the check and the locks                                  | CX3             | **accepted**          | D6: the check runs in the core, under its locks                                                                                           |
| The words reveal who asked, or that someone objected                                  | P1, T3          | **accepted**          | One sentence for all, no hold shown, a warning before asking, Cancel only in Settings                                                     |
| An athlete's pending deletion is missing from the home page                           | T2, I2          | **accepted**          | Screens, `/p`                                                                                                                             |
| "Permanent", and sign-ins going too, are never said                                   | T4              | **accepted**          | Step 1, lines 1 and 2                                                                                                                     |
| The export isn't where the words send people                                          | I1, A3          | **accepted**          | Exports on the delete screens                                                                                                             |
| No designed end, and no focus after most steps                                        | I3, A1, A2      | **accepted**          | The focus table                                                                                                                           |
| Asking for an athlete can deadlock with, or throw against, an erase                   | C5              | **accepted**          | D3 step 4 and the mapped errors                                                                                                           |
| The clock: restarts skip the CHECK, two clocks, holds lost on a re-ask, a lost alert  | C7, S5          | **accepted**          | D1: `told_at` replaces the stored date. A note of old objections is rejected: the ruling keeps nothing, and a re-ask tells everyone again |
| Three tests could not fail                                                            | C8              | **accepted**          | Test plan                                                                                                                                 |
| The asker may no longer be an admin                                                   | S3              | **accepted**          | D6                                                                                                                                        |
| An admin's request can delay an adult's own, or be mistaken for it                    | P5, S4, CX9     | **accepted**          | D2. Two admins blocking each other goes to the maintainer (Risks)                                                                         |
| Asking has no limit of its own                                                        | S6              | **accepted**          | D3 step 3                                                                                                                                 |
| The Sentry id is masked, and previews send nothing                                    | S7, P3          | **accepted**          | No id sent; proven on production. A daily run is rejected: `told_at` makes a miss harmless, so weekly is enough                           |
| D4 calls email independent; an old session may refresh itself                         | S8, T6          | **accepted**          | D4, PR 6's gates, decisions 2 and 3                                                                                                       |
| D1 misread `ID-1` item 1                                                              | P4              | **accepted**          | D1 and the table above                                                                                                                    |
| Ended invites stay at Clerk                                                           | P6, S           | **accepted**          | D3 step 8                                                                                                                                 |
| A lost Cancel alert leaves the ledger and mail                                        | P7, CX7         | **accepted**          | D7's weekly round; the address written only at the apply. A typed "they answered" is rejected: it proves nothing                          |
| The notice's changes aren't listed                                                    | P8              | **accepted**          | The checklist                                                                                                                             |
| The athlete ledger would gain an address                                              | CX8             | **accepted**          | D7                                                                                                                                        |
| Two copies of one ask can undo a Cancel                                               | CX6             | **rejected**          | D3's known limit                                                                                                                          |
| Someone added after the day-0 read is swept in                                        | CX10            | **accepted, in part** | D6 "added since". A digest of everyone is rejected: the runbook's comparison stays                                                        |
| A form for one group acts on another                                                  | CX11            | **accepted**          | D3: `householdId`                                                                                                                         |
| Removing links doesn't stop the feature                                               | CX12, C         | **accepted**          | Rollback                                                                                                                                  |
| "We'll tell them first" can't always be kept                                          | T5              | **accepted**          | Athlete step 1, line 4; `hold`                                                                                                            |
| Who can object is misstated                                                           | T7              | **accepted**          | Settings' notice; the own-profile line only for 18 or older                                                                               |
| An under-13 erasure the notice promises would be refused                              | T8              | **accepted**          | `maintainer`. The missing runbook steps predate this plan and are a tech-debt row                                                         |
| Program questions, the copy's limits, "today", "a last check"                         | T9–T12          | **accepted**          | Copy, D7                                                                                                                                  |
| Signing out before reading anything                                                   | I4              | **accepted**          | Two steps                                                                                                                                 |
| One-tap Cancel on a phone athletes use                                                | I5              | **accepted**          | It asks once; no button on day pages                                                                                                      |
| Stacked notices                                                                       | I6, A4          | **accepted**          | One notice per page                                                                                                                       |
| Type-to-confirm ignores the app's own pattern                                         | I7              | **accepted**          | Step 2. A11's always-active button is rejected: `CRUD-1` acceptance 6 says otherwise                                                      |
| A Delete on every row                                                                 | I8, A6          | **accepted**          | One entry                                                                                                                                 |
| Buttons side by side, banner position and label, titles and loading, thin e2e         | A5, A7, A8, A9  | **accepted**          | Screens; Test plan                                                                                                                        |
| The remaining NITs                                                                    | all             | **accepted**          | In the text                                                                                                                               |

### Fix re-checks

Each lens re-read the fixes to its own findings, once; Codex re-read the fixes to its three P0s and
found them resolved. No BLOCKING was left and no rejection was disputed. These were still open or
came from the fixes, all SHOULD:

| Finding                                                            | Raised by         | Verdict      | Resolution                                                            |
| ------------------------------------------------------------------ | ----------------- | ------------ | --------------------------------------------------------------------- |
| The question before Cancel has no focus rule                       | A13               | **accepted** | Three rows in the focus table                                         |
| After the date, the words drop the need to reply                   | I3                | **accepted** | "While it is pending"                                                 |
| The list of what exports leave out was out of date                 | T10               | **accepted** | Step 1, line 5, checked against `apps/web/lib/dal/export.ts`          |
| With two requests open, the date shown could be the later one      | T, P (both as N1) | **accepted** | Both dates shown; an adult's own request cancels the admin's on day 0 |
| Sentry would drop a second alert                                   | S9                | **accepted** | A random fingerprint; the production check expects four alerts        |
| The hourly limit changes what the rate-limit service gets          | P (N2)            | **accepted** | The notice checklist                                                  |
| Someone added between the day-0 read and `told` is missed          | C (N1)            | **accepted** | `told` restates the newest ids its dry run printed                    |
| The gate's row lock would fail the read-only dry run on production | C (N2)            | **accepted** | The dry run reads plainly, proven on real Postgres                    |

A last read of these eight fixes, by a reviewer who did not write them, found no P0 or P1 and five
P2 wording gaps, all fixed in the text.

### Database review

`db-safety-reviewer` read the plan after round 1 (Fable, 126k · 4m0s). With privacy and security it
is one of the three lenses this plan owes; correctness, past the cap, stays on record.

| Finding                                                                  | Severity | Verdict      | Resolution                                      |
| ------------------------------------------------------------------------ | -------- | ------------ | ----------------------------------------------- |
| DB1: the gate can miss a hold being written as the erase starts          | P1       | **accepted** | D6: lock by target, then judge                  |
| DB2: "added since" compares two transactions' start times                | P2       | **accepted** | D1's two id columns; `told` locks the household |
| DB3: the predicate for a request straddling two households is not stated | P2       | **accepted** | D1, P7                                          |
| DB4: the third erase entry at the group's grain has no gate              | P2       | **accepted** | D6                                              |
| DB5: two proofs could not fail inside one transaction                    | P2       | **accepted** | Test plan                                       |
| DB6: one athlete's erase reads household facts without a lock            | P2       | **accepted** | D6                                              |
| DB7: the race proofs run in a check that is not required                 | P2       | **accepted** | PRs 4 and 5's merge gate                        |

The recent-sign-in check also moved, to the join plan's PR 0, and the text now cites that.

Its re-check found DB1 closed and three P2 gaps in the new text (a group with no athletes, the
strength of the household lock, the lock order), all fixed. The four decisions above were applied
after it.
