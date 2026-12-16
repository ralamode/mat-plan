# MANUAL-1 — what the maintainer still does by hand, and what should stop being manual

> **Status: an inventory for a decision, NOT scheduled.** Written 2026-12-12 against `main` at
> `88af3eb3`. It is **not yet a `write-spec` spec**: it has no acceptance criteria, and most rows
> have no settled model. It records every process the app depends on that a person runs by hand
> today, so that the discussion after Beta 1 starts from one list instead of from memory.
> **When:** the first item after Beta 1's exit (the maintainer, 2026-12-12), and before the Pilot's
> milestone document is written, because a club of 50–70 athletes is where a by-hand step stops
> scaling. Backlog row: [plan.md → BETA → MANUAL-1](../plan.md#manual-1).
> ⚠️ _Changed 2026-12-16:_ the maintainer decided ten rows early, for Beta 1 (A1, A3 to A5, B1, B2,
> C1, D1, D2, E1; [G1 spec § Delta 9](./beta-1-g1-first-invited-family.md)). Their Proposal cells
> say "Decided". The other rows are still the discussion after Beta 1's exit.
>
> _Roadmap alignment (2026-12-12): checked against the private roadmap; nothing to add here. The
> joining rows below belong to gate 2's in-app invites and `INVITE-1`; deletion belongs to `DEL-1`;
> the scheduled purge to `PURGE-1`._

## How to read this

Each row is one process. **Today** says how it runs and where the steps live. **Owner** is the
backlog row or spec that would change it, or **none** when nothing would. **Proposal** is a starting
position for the discussion, not a decision, unless it starts with **Decided**:

- **Flow:** becomes part of a person's normal use of the app.
- **Job:** becomes automatic (a scheduled or event-driven job), with no person in the loop.
- **Keep:** stays a by-hand step on purpose, because a person's judgement is the control, or
  because it runs too rarely to be worth building. A kept row still needs its runbook to be current.

Every by-hand change to a household's data goes through a guarded correction (`db:correct`), never
the database console ([runbooks.md](../runbooks.md) → "Correct wrong data in prod"). Every request
from a family is confirmed on the verified channel first (runbooks → "Delete a household",
Precondition 1).

## A. Getting in: invitations, households and members

| #   | Process                                       | Today                                                                                                                                                                                             | Owner                                                                                                   | Proposal                                                                                                                                                                                                                                                                                                      |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Admitting an adult (the invitation)           | After the signed consent form is back, the maintainer invites from the Clerk dashboard. The admit correction, which will store a create admission (K13, § Delta 4), is chunk 2w's 2w2 (not built) | gate 1, chunk 2w (as a correction); `INVITE-1` for strangers asking in                                  | **Decided 2026-12-16:** **Flow for the operator.** The first family is admitted by the CLI (2w2, as approved); after the invite and before the widening, an operator Admit screen replaces it. The maintainer still decides who is admitted. Whether a club admin admits is the Pilot's, and needs roles (A5) |
| A2  | Creating the household                        | The `create-household-2026-11-17` correction, run by the maintainer (runbooks → "The fresh start", step 7)                                                                                        | gate 1, chunk 2w: `setupHousehold`                                                                      | **Flow.** Specified (K13; [5a plan](../plans/beta1-g1-5a-onboarding-and-ops.md) → "What the setup DAL owes"); the plan is chunk 2w's 2w1                                                                                                                                                                      |
| A3  | A second adult joins a household              | `household-claim-2026-10-25` correction, as an owner, after the household's owner confirms (spec D17; runbooks → "A tester can't get in", step 4)                                                 | Beta 1, after the invite ([G1 spec § Delta 9](./beta-1-g1-first-invited-family.md)); **no backlog row** | **Decided 2026-12-16:** **Flow**, in the first free slot after the invite: joining, revoking a pending invite, step-up on invite. Joiners stay owners. Until then, `household-claim`                                                                                                                          |
| A4  | Removing a member                             | No correction removes a membership. The Clerk user is deleted in the dashboard, which ends its sessions; the membership row stays (runbooks → "A tester can't get in", step 6)                    | gate 2, with in-app invites; **no backlog row**                                                         | **Flow** for an owner removing a member, at gate 2. **Decided 2026-12-16 for Beta 1 only:** it does not come with the join; until gate 2, a guarded correction, still to be written, so a removed member's row does not stay forever                                                                          |
| A5  | Roles: who may invite, remove or delete       | None. Every adult is an owner at gate 1 (spec D17)                                                                                                                                                | gate 2; Beta 1 exit criterion "only an owner can invite, remove or delete"                              | **Flow**, with step-up (A7). **Decided 2026-12-16 for Beta 1 only:** not with the join: joiners stay owners (spec D17)                                                                                                                                                                                        |
| A6  | An adult loses access to their Google account | The owner confirms which membership was theirs; the old Clerk user is deleted; the new address is admitted (A1) and bound (A3) (runbooks → "A tester can't get in", step 6)                       | none                                                                                                    | **Keep**: proving who someone is needs a person. Shrinks to "admit, then the owner invites" once A3 is a flow                                                                                                                                                                                                 |
| A7  | Confirming it is really the requester         | Email on the verified channel, for every request below                                                                                                                                            | gate 2, "confirm-it's-you" (step-up)                                                                    | **Flow** for in-app actions. **Keep** email for requests that arrive outside the app                                                                                                                                                                                                                          |

## B. Retention: clearing what should not be kept

| #   | Process                                                                      | Today                                                                                                                                                       | Owner                                                   | Proposal                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Clearing the waitlist                                                        | Closed in December 2026; entries made before then are removed by hand in Clerk: on invite, every 30 days and on request (runbooks → "Clear the waitlist")   | none: `PURGE-1`'s waitlist half is dropped (2026-12-16) | **Decided 2026-12-16:** **Keep**, once: the entries from before the close are cleared by hand, and `PURGE-1`'s waitlist half (its PR 2) is not built                                          |
| B2  | Purging expired unused admissions                                            | Weekly, by hand, once the admit correction's purge exists (runbooks → "Purge expired admissions")                                                           | `PURGE-1`                                               | **Decided 2026-12-16:** **Job that reminds; a person deletes** (`PURGE-1` option A), while the form lives in Drive. `PURGE-1` PR 1 is built after the invite; until then, a calendar reminder |
| B3  | Deleting the consent form and its email thread for an adult who never set up | By hand in Drive and the mailbox, with a judgement about whether the signer was admitted at another address (runbooks → "Purge expired admissions", step 1) | none                                                    | **Keep** while forms live in Drive: the judgement is the control. Disappears if consent moves in-app (C1)                                                                                     |

## C. Consent

| #   | Process             | Today                                                                                                                                                 | Owner                                                                                                                    | Proposal                                                                                                                                                                                                                                      |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Giving consent      | One signed form per household, exchanged by email and held in Google Drive; no child is added before it is back (spec D18)                            | after Beta 1, only if a legal read allows ([G1 spec § Delta 9](./beta-1-g1-first-invited-family.md)); **no backlog row** | **Decided 2026-12-16:** **Keep** the signed form through Beta 1 (spec D18). A legal read is commissioned now, with the decision draft's eleven questions; if it allows an in-app record, the **Flow** is built after Beta 1, before the Pilot |
| C2  | Withdrawing consent | A runbook that picks household or athlete erasure, runs it, then clears Drive, the mailbox and the waitlist (runbooks → "A family withdraws consent") | none                                                                                                                     | **Flow** once C1 and D1 exist: withdrawing is deleting with the reason recorded                                                                                                                                                               |

## D. Deleting

| #   | Process                                        | Today                                                                                                                                                                              | Owner                                                                      | Proposal                                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Deleting a household                           | The family asks by email; the maintainer confirms, waits out a 7-day pause, then runs `PRIV-3`'s guarded script (runbooks → "Delete a household")                                  | `DEL-1`, placed in Beta 1 (2026-12-16)                                     | **Decided 2026-12-16:** **Flow** for the request, the 7-day pause and Cancel, after the invite and before the widening (`DEL-1`). The household works normally during the pause. The day-7 erase stays the operator's guarded `PRIV-3` run; a **Job** at the Pilot |
| D2  | Erasing one athlete                            | `erase-athlete` correction (runbooks → "Erase one athlete")                                                                                                                        | `DEL-1` decision 3: one athlete gets the same 7-day pause                  | **Decided 2026-12-16:** **Flow**, the same shape as D1, in the same `DEL-1` PRs (the athlete's page)                                                                                                                                                               |
| D3  | Removing a program, workout or item on request | Unused program: `remove-programs`. A used program: by hand. A workout or typed item: by hand until `PRIV-3` 3c (runbooks → "Remove one program, workout or typed item on request") | gate 2 "program copy and archive" (`CLONE-1`, `RETIRE-1`) for ordinary use | **Flow** for everyday tidying; **Keep** the scripted path for an erasure request, where the ledger is the point                                                                                                                                                    |

## E. Fixing data the app cannot fix

| #   | Process                                     | Today                                                                                                                                   | Owner                                                                               | Proposal                                                                                                                                                                                                                                      |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Renaming the household                      | No control and no correction yet: the runbook says to write one when first needed (runbooks → "A tester reports a wrong entry", step 3) | Beta 1, after the invite ([G1 spec § Delta 9](./beta-1-g1-first-invited-family.md)) | **Decided 2026-12-16:** **Flow**: a rename in Household settings, together with showing the name there, which no screen does today. Setup asks the owner to type the name (the field starts at "Home"), so the first mistyped name needs this |
| E2  | Renaming an athlete                         | In the app since #350 (the athlete's page → Rename). The runbook "Rename / correct a seeded profile in prod" is for old seeds only      | `PROF-1` rename, "placed by nothing yet" (beta-1 milestone)                         | **Flow**                                                                                                                                                                                                                                      |
| E3  | Wrong data in a shape the app cannot change | A guarded correction, and the defect is filed as its own backlog row (runbooks → "A tester reports a wrong entry")                      | each filed row                                                                      | **Keep** as the escape hatch. The list of corrections used is the measure of what is still missing from the app                                                                                                                               |

## F. Operator work that stays manual on purpose

Listed so nobody plans them away by accident. Each has a runbook section.

| #   | Process                                                         | Why it stays manual                                   |
| --- | --------------------------------------------------------------- | ----------------------------------------------------- |
| F1  | Rotating a secret                                               | Rare, and it needs the providers' consoles            |
| F2  | Restoring one household from a branch (`OPS-3`)                 | The tool is built; choosing to restore is a judgement |
| F3  | Resetting the preview database; re-seeding production on demand | Rare, and destructive enough to want a person         |
| F4  | Scanning every ref for personal data (`OSS-1`)                  | The term list is private and the review is a person's |
| F5  | Triaging the scope-miss and owner-only alerts                   | An alert is a question for a person, not an action    |

## Stopgaps and what retires them

_Added 2026-12-16 (maintainer)._ A by-hand step kept until its replacement ships is a stopgap. It
retires with that replacement: the replacing feature's plan lists what it removes (the script, its
runbook section, its tests), and its PR deletes them. Beta 1's exit criteria check that every
stopgap whose replacement shipped is gone. No tech-debt row is filed for these.

| Row | Stopgap                                                                                    | Retired by                         |
| --- | ------------------------------------------------------------------------------------------ | ---------------------------------- |
| A1  | Admitting from the CLI (2w2's create path; `--recover`, `--fresh` and `--remove` stay)     | The operator Admit screen (Beta 1) |
| A3  | `household-claim` used to bind a co-parent (it stays for the restore and production binds) | The in-app join (Beta 1)           |
| B2  | Calendar reminders for unused admissions                                                   | `PURGE-1` PR 1 (Beta 1)            |
| D1  | The operator-run day-7 erase, for D1 and D2                                                | The automated erase (the Pilot)    |

## What the discussion has to decide

1. **For each row, Flow, Job or Keep,** starting from the proposal above.
2. **Who owns the rows with no owner:** A4 and A5 (member removal, roles) and C2 (withdrawal).
   Each becomes a backlog row or a line in gate 2's spec, or is recorded as Keep. ⚠️ _Changed
   2026-12-16:_ A3, C1, D2 and E1 are decided (their Proposal cells).
3. **The order,** against the Pilot: which of these must be a flow before a club's 50–70 athletes,
   and which can stay by hand for a handful of families.
4. **The legal read for C1:** whether an in-app consent record can stand in for the signed form.
   ⚠️ _Changed 2026-12-16:_ commissioned; spec D18 stands until it answers.

## What this inventory is not

It is not a plan and changes no behaviour. The rows already owned (`PURGE-1`, `DEL-1`, chunk 2w,
gate 2's invites) keep their own plans; this file points at them and does not restate them.
