# PRIV-3 — a deletion or restore is confirmed by the owner who asked, at their sign-in address

> Backlog: [plan.md](../plan.md) row PRIV-3. Branch: `fix/priv-3-admin-confirms-deletion`.
> A gated erasure-path PR: the maintainer double-checks it before merge.

## Goal

The deletion and restore procedures confirm a request on "the email thread the signed consent form was
exchanged on", bind a restored household to "the consent-form signer", and delete the form at step
5b. With mat-plan for people 13 and older and accounts for adults only, there is no consent form, and
the maintainer has stated none was ever stored _(maintainer, 2026-12-16, 13+ decided items 6 and 7)_.
This PR moves every procedure and the code text that names the form onto the rule that replaces it
(`process/deletion-confirmation`, amended by upkeep-16):

1. **Any owner may ask for a deletion, and confirms their own request.** Until the in-app request
   (`DEL-1`) ships, the operator writes to the address the owner's account signs in with (the one
   Clerk verified) and waits for a reply to that message from that address. That address is the
   verified channel for every later step.
2. **An adult athlete's own erasure is confirmed by that adult** (unchanged).
3. **A restore goes only to the owner who asked**, through the same address. The address is kept from
   the request until the held restore branch is deleted (the 7-day pause plus 7 days, about 14 days),
   then removed from the ledger entry.

It lands before the 13+ notice PR, so the notice can drop the form without describing a procedure the
runbook does not follow (`process/erasure-confirmation-pr`). It lands **after #1114**, which adds
new uses of the consent thread that this PR has to replace (Risks).

## Where this sits

- Pillar: privacy and erasure (`PRIV-3`'s procedures, `OPS-3`'s restore text).
- The 13+ direction's seven PRs: (1) the docs record (#1116, open); **this PR**; (2) the notice and
  inventory; (3) the tick's migration; (4) the screen copy; (5) the setup tick; (6) an "under 13"
  reason, if needed. This PR needs nothing from (1): their files are disjoint.
- Next: the notice PR (2) drops the form, the consent thread and the signer from `notice.md` and the
  tester guide, and lifts this PR's notice guard (below).
- Roadmap alignment (2026-12-17): implements 13+ decided items 6 and 7 for the runbooks; `DEL-1`'s
  in-app request later replaces the email step; `ID-1` is unaffected (a confirmation is a login's
  address, never a profile). Checked against the private roadmap; nothing to add here.

## What changes, by file

### `docs/runbooks.md`

**Delete a household:**

- **Precondition 1** is rewritten to rule 1, with two arms and a fallback:
  - **An owner**: the address their account signs in with, found in the production Clerk dashboard.
    The operator writes to it and waits for a reply to that message from that address. A request from
    any other address is answered at the sign-in address, never at the address it came from.
  - **Someone with no household yet** (an invitee; "Before setup", "A tester can't get in"): the
    address they were invited at. This is a stated exception: nothing of an athlete's is at stake
    there, and **this arm never authorises a bind** (`household-claim`), which stays on the owner's
    arm or the maintainer's (round 1b, P7). Someone not yet invited (#1114's "Admit a family") falls
    to the maintainer.
  - **Otherwise**, for example an owner who lost their Google account: take it to the maintainer.

  It also says plainly that, until `DEL-1`, anyone who can read that mailbox passes. The rejected
  invite-thread option had the same weakness, and for the first owner the sign-in address is the
  invited address.

  Precondition 1 also takes on:
  - "settle the scope, never infer it": the whole household here, one athlete in "Erase one athlete",
    no household yet in "Before setup";
  - the messages, which now point at "What the household is told";
  - **a ⛔ notice guard**: until the notice PR merges, `notice.md` still describes the form and the
    consent thread, so no outside household is invited, and any outside request goes to the
    maintainer first. The notice PR removes the guard. It replaces the withdrawal section's
    "⛔ Before first use".

  **Other owners** _(erasure-40 (a), answered 2026-12-17)_: every other live owner is told on day 0
  at their own sign-in address and may object; an objection pauses the request and goes to the
  maintainer.

- **Step 0:**
  - `Requester: owner` or `maintainer` (the maintainer's own household); `signer` and `another owner`
    go.
  - **The requester's role is checked**, by reusing the athlete step 0's read-only role query
    (runbooks.md ≈2822-2829). The `PERSONAL` block prints no role, and `member` is a real role. No row,
    or a `member` role: stop, and take it to the maintainer.
  - The entry records **the requester's address**, kept as the retention rule below says.
  - "Issue no new admission for this household while the request is open" moves here.
- **Step 3:** find the requester's account by the address step 0 recorded, and mark it in the account
  block with `asked: yes`, the requester mark.
- **Step 5b** is renamed "the waitlist and any invitation". Its form half goes: the unconditional
  household part, and "the file absent from Drive and its trash" in the read-back.
- **After step 6, the same day:** "Leaving" steps 1 and 2 (below). The mailbox clean-up and the
  read-back stay on the apply day, as the old withdrawal step 6 was.
- **Step 7 is the one close-out, in two parts** (round 1b, N1):
  - **On the apply day**, after the read-back: record completion and tell the household it is done,
    with the date the held copy goes.
  - **Once the branch's window has passed:** delete the held branch, then remove the address from
    the entry (recording the date), then delete the confirmation thread. Both stay until then,
    because a restore inside the window needs them. The old withdrawal step 8 is folded in here: the
    two were alternatives, and there is now one path.
- The (d) repoint's "at the close-out (step 7, or a consent withdrawal's step 8)" becomes "(step 7)".

**The deletion ledger:**

- **Requester's address (step 0)** replaces "The channel that verified it" at household grain.
  "Address removed" is a new date field, like "Restore-branch-deleted date".
- `Requester:` is `owner` or `maintainer`.
- "Requester mark" (`asked: yes`, at most one line; `Requester account: not in the block` otherwise)
  replaces "Signer mark".
- "Form deleted" goes.
- The Reversal field drops "the re-signed form's received date".
- The `reversing` state reads: "a restore is authorised by the owner who asked, confirmed through the
  entry's address (the maintainer, for the maintainer's own household), and not yet read back".
- **Retention of the address:**
  - It is removed when the held branch is deleted, **in every state**. The restore and its bind
    happen inside the branch's window, so they finish before then; a `reversing` entry is no
    exception. **A restored household not yet bound when the window ends** is erased again, or the
    maintainer decides (round 1b, C5).
  - The retention row's words: "from the request until the held restore branch is deleted; for a
    request that never reaches the apply, until it is cancelled or lapses". About 14 days is the
    usual case, not a ceiling (round 1b, P2).
  - A request that never reaches the apply: removed with the entry when the request is cancelled or
    lapses _(erasure-40 (b): an unanswered re-confirmation lapses 7 days after it is sent)_.
  - The address is written nowhere else: not in the ops notes, not in the corrections table.
- **Athlete and item grains record no address.** Their "channel" field becomes **how it was
  confirmed**: `owner's sign-in address` or `the adult's own address`. Neither grain has a restore to
  the requester, and an item entry can be kept 30 days or more. The address stays where it already
  is: in Clerk for an owner, and in the mailbox for an adult's own request (its thread is deleted at
  the athlete's close-out, step 6).

**Restore one household (OPS-3):**

- **Who may ask** follows rule 3:
  - The owner who asked for the deletion (`Requester: owner`) asks. The operator writes to the entry's
    address and waits for a reply to that message from it, never acting on the address the request
    came from.
  - For the maintainer's own household, the maintainer asks.
  - Any other `Requester:` value, or none (entries from before this PR), goes to the maintainer before
    `reversing`.
- "A deletion another owner asked for is not put back" goes: the owner who asked can put it back, and
  no one else can.
- The re-signed form condition goes from "Who may ask" and from sitting step 3.
- **The bind:** bind only the requester. That is the account marked `asked: yes` if it still exists
  (`here: live`). After step 6 that account is normally deleted, so it is usually the account whose
  verified email in production Clerk is the entry's address. Sign-in is by invitation, so the
  maintainer invites the entry's address. The owner signs in once and stops at the setup screen;
  then the operator confirms once more, at that address, and binds. Setting up a household first
  would make `household-claim` refuse (round 1b). Other adults are re-invited by that owner
  (unchanged). This is done before the held branch is deleted.

**Erase one athlete:**

- Precondition 1: for an adult's own request, **an owner confirms on the verified channel** which
  profile is the adult's. The adult's own two confirmations are unchanged.
- Step 0: find the account of the owner who confirmed, by the address the request was confirmed
  from. The role query it already runs stays.
- The athlete ledger's channel field becomes "How it was confirmed", as above.
- Step 5's "for a consent withdrawal, steps 5 and 5a are the verification steps …" goes.
- After step 5 (and 5a, if it ran), the same day: "Leaving" steps 1 and 2, for this athlete. Step 6
  is the one close-out, as the household's step 7 is.

**"A family withdraws consent (BETA1-G1 O5)" is retired as a procedure.** With no signed form, a
withdrawal is an owner's deletion request. The chooser (When, ⛔ Before first use, Preconditions,
Steps 1–5) goes, and its obligations move:

| Obligation                           | Where it goes                       |
| ------------------------------------ | ----------------------------------- |
| Any owner may ask; anyone else stops | Household Precondition 1 and step 0 |
| The intake pause                     | Household step 0                    |
| Settle the scope                     | Household Precondition 1            |
| `OPS-3` rehearsed                    | Already in Precondition 1           |
| The route to "Before setup"          | Precondition 1's scope line         |
| Messages 1–3                         | Pointed at from Precondition 1      |

What applies to every deletion stays, in place, under a new heading, **"Leaving: the mailbox, the
read-back and every store (BETA1-G1 O5)"**:

- **`### Steps`**, holding steps 1–2: the old steps 6–7, with the form removed.
  - Step 1 is the mailbox and the operator's copies, on the apply day. "A withdrawn child" becomes
    "an erased athlete", and the confirmation thread is kept until the close-out.
  - Step 2 is the read-back, without the form.
  - The old step 8 is in the household's step 7 and the athlete's step 6.
- **Before setup**: for an invited adult who never set up a household, verified at the invited
  address (Precondition 1's second arm). It removes no form. Its intra-section references ("as step
  6", "as step 7") are renumbered.
- **Every store**: the Drive row goes, "One child" becomes "One athlete", and the "Step 6" cells are
  renumbered.
- **What the household is told**: the re-signed form line goes, and so does "logging for the others
  should wait".
- **What is proven**: "step 7's readback" becomes "step 2's".

**Purge expired admissions**, step 1: "find its signed consent form and its consent-form email
thread … delete the form from Drive" becomes "find the invitation messages to that address". The
#1022 rule stays: ask whether **that person** set up a household. Delete the messages unless they are
kept. Edited on #1114's rewrite, after it merges.

### `packages/db/scripts/corrections/erasure-gates.ts` (+ test)

- `CONSENT_RUNBOOK_HEADING` becomes `OUTSIDE_STORES_RUNBOOK_HEADING = 'Leaving: the mailbox, the
read-back and every store'`.
- `HOUSEHOLD_RUNBOOK_CITES.consent` becomes `.outside: ['1', '2']`.
- `HOUSEHOLD_RUNBOOK_AFTER`:
  `next: … "Delete a household and everyone in it": steps 5, 5b and 6, then step 7. Delete a sign-in
account only as step 6 allows; one marked here: hidden is never deleted. After step 6, the same
day: "Leaving: the mailbox, the read-back and every store" steps 1 and 2.`
- **Test:**
  - **Labels are bounded to their own steps.** Each outside label must appear exactly once in the text
    between the section's `### Steps` heading and its next `### `. "Before setup" and "What the
    household is told" also number 1–3, so a section-wide match could not fail (C2).
  - The household labels are checked as today (1, 5, 5b, 6, 7). The text before the quoted heading
    must cite only household labels, and the text after it only `1` and `2`.
  - **A new assertion that the runbook names no form:** no `consent form`, `consent-form`,
    `consent thread`, `signer`, `re-signed`, `signed form`, `withdraws consent` or `consent
withdrawal` anywhere; and, within the erasure sections (household, restore, athlete, "Leaving",
    purge, read through the test's `section()`), no word-bounded `form` and no `Drive` (C8, round
    1b). It replaces the plan's grep-only acceptance.
- **Pointer output:** `db:verify` and the mutation `.expect` files do not assert this text.
  `HOUSEHOLD_RUNBOOK_AFTER` is read only by `registry.ts:1321` and the unit test; patch 913 names the
  import only as context.

### `packages/db/scripts/restore/plan.ts` + `mutations/793-restore-copies-admissions.patch`

- The skip text becomes `'Access is never restored by copy; the owner who asked for the deletion is
bound after verification (runbooks.md → The bind).'`.
- Patch 793's context line changes with it. `793.expect` is unchanged.

### `packages/db/scripts/restore/ledger.test.ts`

- `PROSE` becomes `'confirmed at the owner sign-in address'`.
- **An address-shaped value joins `VALUES`**, in the fixture entry as a `Requester's address:` line:
  `owner@example.com`. The ledger now holds an email, and the reader's refusals must not print one.

### `docs/privacy/data-inventory.md`

- **A §8 re-read entry** dated today:
  - Only the household entry holds an address, the requester's, removed when the held branch is
    deleted. The athlete and item entries record how a request was confirmed, never an address.
  - The signer mark becomes the requester mark, and `Requester:` is `owner` or `maintainer`.
  - No form step remains: the maintainer states none was stored (2026-12-16); this is a statement,
    not a read of Drive.
  - The interim channel's weakness is stated (anyone who can read the mailbox passes, until
    `DEL-1`).
  - A second adult no longer hears of every deletion by default: the signer's thread reached one,
    and the owner who asks now confirms their own request. erasure-40 (a)'s answer tells every other live
    owner on day 0 (round 1b, P1).
  - **⏳ Owed by the notice PR:** `notice.md`'s form, thread and signer lines (≈123-126, 207-208, 256,
    351, 427-431, 443-446, 455-459, 484).
- **The ledger paragraph** (≈1484), **the item entry** (≈1503) and **the athlete entry**: changed to
  match.
- **The retention table** (≈1479) gains a row for the requester's address.
- **The Drive row** (≈1303) and **the signed-form row** (≈1458): no form is collected, and the
  maintainer states none was stored (2026-12-16). Their retired runbook citations go. The notice PR
  deletes them with the notice's own lines.
- **The Gmail row** (≈1304) and **the mailbox row** (≈1459): the consent thread goes. "On a
  withdrawal …" becomes "On a deletion …", citing "Leaving" step 1 and the close-out. The
  confirmation thread (it records that a household asked to be deleted) is deleted at the close-out.
- The dated history entries (≈54, ≈118-151) stay as written.

### Other docs that state the verified channel

- `docs/beta/incident-procedure.md:23`: the affected household is told at the owner's sign-in address.
- `docs/architecture.md:1007`: "confirm on the consent-form thread" becomes "confirm at the owner's
  sign-in address".
- `docs/features/erasure.md`: the `erasure-gates.ts` row names the pointer's section, the label
  check and the no-form assertion. `guides:check` requires it.
- A changelog fragment.

### Not touched (owned elsewhere)

- `docs/privacy/notice.md`, `notice-content.ts` and `docs/beta/tester-guide.md`: the notice PR (2).
  The tester guide moves whole, so it never contradicts itself (P4).
- `.github/SECURITY.md`, `docs/plan.md`, the G1 spec, `MANUAL-1`: #1116. `plan.md:2942`'s "Consent
  withdrawal", "Before setup" is prose, not a link; it is listed for #1116 or the notice PR.
- Plans and changelog fragments are history.

## Acceptance

- `erasure-gates.test.ts` passes. It fails when:
  - a cited label is missing from its own steps;
  - the pointer cites a label it does not hold;
  - the runbook names the form, the signer or a consent withdrawal.
- `git grep -n -i -E "consent[- ]form|consent thread|signer|re-signed|consent withdrawal|withdraws
consent|Drive"` over `packages/`, `docs/runbooks.md`, `docs/architecture.md`, `docs/beta/incident-procedure.md`
  and `docs/features/` finds nothing but unrelated hits, each named in the PR. Over
  `docs/privacy/data-inventory.md`, it finds only the dated history entries, the statement that no
  form was stored, and the "owed by the notice PR" line. **Re-run after each merge of main.**
- `db:mutations --only 793` still applies and goes red.
- The inventory's ledger paragraph and retention row match the runbook's fields.

## Test plan

- Unit: `erasure-gates.test.ts` and `ledger.test.ts`.
- `db:mutations --only 793`.
- Probe: delete "Leaving" step 2's line from the runbook; the label test must go red.
- CI runs `pnpm verify` and the base-diff checks.

## Risks / rollback

- **#1114 lands first, then main is merged in.** #1114 is gated and open. It adds consent-thread uses
  that would otherwise merge clean: step 5b and "Before setup" step 2 ("every address on the
  consent-form thread"), "Remove an unused admission" and "What is proven". It also rewrites step 5b's
  read-back sentence and re-pads the inventory's retention table (`@@ -1445,38`) and the Drive and
  Gmail rows. erasure-40 (c) answered: the Clerk account's addresses plus the maintainer's own invitation
  messages; #1114's own amendment rewrites those lines, so this PR merges main in after it and the
  grep above re-runs.
- **#1113** (gated, open) edits `runbooks.md` beside the close-outs and `docs/features/erasure.md`
  rows 40–43. Whichever lands second merges main in. Conflicts keep their text and re-apply this PR's
  removals.
- **The notice is stale until the notice PR.** The ⛔ guard in Precondition 1 holds every outside
  request until then, and the §8 entry lists what the notice PR owes.
- **Existing ledger entries** with `Requester: signer` or `another owner`: none are expected. A
  restore sends any such entry to the maintainer.
- Rollback: revert. The change is docs, one constant's text and a test.

## Out of scope

- The notice, the tick, the screen words, `DEL-1`.
- Whether a restored household's owner must tick the 13+ statement again: the restore copies no
  membership. That is PR 3's plan, named in the handoff.

## Open questions

- erasure-40 (board #121): (a) are the other owners told on day 0; (b) when an unanswered
  re-confirmation lapses; (c) the address source for #1114's admissions steps once there is no
  thread. Each answer is one hunk of this PR. **Answered 2026-12-17, all three as recommended**
  (`pr/erasure-40/answers`), and applied.

## Review-response log (adversarial panel)

Lenses (AGENTS.md → Review by risk; `process/erasure-confirmation-pr`): correctness and privacy, on
Fable.

**Round 1** (2026-12-17, plan at c5d6ea09): correctness 3 BLOCKING, 5 SHOULD; privacy 2 BLOCKING, 5
SHOULD, 1 NIT. Every finding was checked against the files, and each holds.

| #   | Finding                                                                   | Verdict                       | What changed                                                                                                  |
| --- | ------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| C1  | Nothing checks the requester is an owner (`PERSONAL` prints no role)      | holds                         | Household step 0 runs the athlete's role query                                                                |
| C2  | Labels 1–3 recur in the section, so the test could not fail               | holds                         | Labels bounded to `### Steps`, exactly once; a probe in the test plan                                         |
| C3  | #1114 adds consent-thread uses and touches more files                     | holds                         | Lands after #1114; its uses listed; source asked (erasure-40 (c))                                             |
| C4  | No channel for people with no account                                     | holds                         | Two arms plus a maintainer fallback                                                                           |
| C5  | The address has no bounded end                                            | holds                         | Removed at branch deletion in every state; lapse asked (erasure-40 (b))                                       |
| C6  | Two close-outs, and the mailbox moved off the apply day                   | holds                         | Steps 1–2 on the apply day; one close-out; references renumbered                                              |
| C7  | Retiring the chooser orphans its obligations                              | holds                         | The obligations table                                                                                         |
| C8  | The acceptance grep is too narrow                                         | holds                         | Widened, and now a test assertion                                                                             |
| C-x | Ledger test value, bind wording, "tell every owner", title clash, label 1 | holds                         | Folded in above                                                                                               |
| P1  | Only the requester hears a deletion                                       | holds; maintainer's to decide | erasure-40 (a); a placeholder bullet in Precondition 1                                                        |
| P2  | "About 14 days" is false at other grains and states                       | holds                         | Only the household grain holds an address; a retention row; lapse asked                                       |
| P3  | Mailbox deletion slips to close-out                                       | holds                         | Same as C6                                                                                                    |
| P4  | The stale-notice guard is retired while still needed; the tester guide    | holds                         | The ⛔ guard in Precondition 1; the tester guide moves to the notice PR                                       |
| P5  | Gmail row missing; the grep excludes the inventory                        | holds                         | Gmail row added; the grep covers the inventory                                                                |
| P6  | "None was ever stored" reads as a fact someone checked                    | holds                         | Worded as the maintainer's statement                                                                          |
| P7  | The interim channel's weakness is unstated; "Before setup" contradicts it | holds                         | Stated in Precondition 1 and §8; "Before setup" a named exception; the bind re-confirms; reply to our message |
| P8  | Removal not evidenced                                                     | holds (NIT, one-line fixes)   | "Address removed" date field; written nowhere else; `example.com`                                             |

**Round 1b** (fix-only re-check, plan at 7933435a): privacy found no new BLOCKING, with P1, P2 and P7
partly fixed. Correctness found one new BLOCKING (N1, which privacy also raised), with C5 and C8
partly fixed and the bind wording open.

| #      | Finding                                                                      | Verdict     | What changed                                                                      |
| ------ | ---------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------- |
| N1     | Step 7 removes the address and thread before the restore window closes       | holds       | Step 7 in two parts; the address and thread go only after the branch is deleted   |
| C5     | A restore not bound when the window ends                                     | holds       | Erased again, or the maintainer decides                                           |
| C8     | A bare "form" or "Drive" escapes the assertion                               | holds       | `signed form` everywhere; word-bounded `form` and `Drive` in the erasure sections |
| C-bind | "Don't sign in" contradicts "after the account exists"; invite-only sign-in  | holds       | Invite the address, sign in once, stop at setup, re-confirm, bind                 |
| C4-nit | Someone not yet invited                                                      | holds (NIT) | Falls to the maintainer                                                           |
| P1     | The merge gate on (a) is unstated; §8 should say a second adult may not hear | holds       | Stated under Open questions; a §8 bullet                                          |
| P2     | The retention row's wording; "about 14 days" read as a ceiling               | holds       | The row's words are fixed in the plan                                             |
| P7     | The invitee arm must never authorise a bind                                  | holds       | Said in the arm                                                                   |

N1's fix is re-checked by both lenses in the diff review, which reads step 7 as written.

### Diff review, round 1 (head 12b7484b): Fable correctness and privacy, and Codex as the external read

No P0. Four P1s hold and are fixed at acde8bc6. One P1 from Codex is rejected as a finding against the
diff. Each verdict is in the PR's first comment, and in this table:

| Finding                                                                                            | Verdict               | Fix                                                                                                     |
| -------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------- |
| The no-form test misses a phrase split across a line; `signer` matches inside a word               | holds, P1             | The test reads flattened text; `\bsigners?\b`; `Drive` is matched case-sensitively                      |
| A request cancelled after the (d) repoint, or one refused at step 0, keeps the address with no end | holds, P1             | The address is removed at the cancel; the role check runs first, so a refused request is never recorded |
| A full copy sent on the confirmation thread survives the apply-day mailbox deletion                | holds, P1             | The copy goes as its own message; any message in the thread carrying an athlete's data goes that day    |
| The bind leaves out the invitation that invite-only sign-in needs                                  | holds, P1             | Invite the address, the owner stops at setup, confirm again, then bind                                  |
| The merge conditions, erasure-40 (a) and (b), are still open                                       | rejected as a finding | The PR's merge gate, stated in the PR body; the PR stays a draft until both are answered                |

Both lenses re-checked only the fix. Neither found a new P0 or P1. Their P2 leftovers are fixed as
one-liners:

- the cancel step itself removes the address;
- the ledger field covers a cancel;
- an unbound restore revokes its invitation and deletes the new account;
- the ledger export is named wherever "written nowhere else" appears;
- Leaving step 1's second "the rest" is reworded.

One older gap goes to tech-debt.md: the step-citation parser misses a capitalised "Step" and a range.

### erasure-40 answered (2026-12-17): applied at 790b2d3b, then read by the privacy lens

All three answers were applied as recommended:

- (a) other owners are told on day 0;
- (b) an unanswered re-confirmation lapses after 7 days;
- (c) the purge reads the Clerk account's addresses and the maintainer's invitation mail.

The privacy lens read only that change and raised two P1s. Both hold and are fixed at 6fbc57b7:

- **Day 0:** the other owners were found from the sitting's dry run, 7 days late. They are now
  found on day 0, from step 3's read-only dry run and step 0's role query.
- **A paused request:** a request paused by an objection had no stated retention. Its address is
  now kept, with no date limit, until the maintainer decides; on a cancel, both go.

Its P2s are fixed as well: one message per owner, copying no address and not naming who asked; the
lapse is added to the notice PR's owed list. The lens re-checked the fix: no new P0 or P1.
