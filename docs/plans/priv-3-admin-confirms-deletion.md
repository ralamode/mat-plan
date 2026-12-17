# PRIV-3 — a deletion or restore is confirmed by the owner who asked, at their sign-in address

> Backlog: [plan.md](../plan.md) row PRIV-3. Branch: `fix/priv-3-admin-confirms-deletion`.
> A gated erasure-path PR: the maintainer double-checks it before merge.

## Goal

The deletion and restore procedures confirm a request on "the email thread the signed consent form was
exchanged on", bind a restored household to "the consent-form signer", and delete the form at step
5b. With mat-plan for people 13 and older and accounts for adults only, there is no consent form, and
none was ever stored _(maintainer, 2026-12-16, 13+ decided items 6 and 7)_. This PR moves every
procedure and the code text that names the form onto the rule that replaces it
(`process/deletion-confirmation`, amended by upkeep-16):

1. **Any owner may ask for a deletion, and confirms their own request.** Until the in-app request
   (`DEL-1`) ships, that is an email to the address the owner signs in with (the one Clerk verified),
   and a reply from that same address. That address is the verified channel for every later step.
2. **An adult athlete's own erasure is confirmed by that adult** (unchanged).
3. **A restore goes only to the owner who asked**, confirmed through the same address. The address is
   kept from the request until the held restore branch is deleted (the 7-day pause plus 7 days after
   the apply, about 14 days), then removed from the ledger entry.

It has to land before the 13+ notice PR, so the notice can drop the form without describing a
procedure the runbook does not follow (`process/erasure-confirmation-pr`).

## Where this sits

- Pillar: privacy and erasure (`PRIV-3`'s procedures, `OPS-3`'s restore text).
- The 13+ direction's seven PRs: (1) the docs record (#1116, open); **this PR**; (2) the notice and
  inventory; (3) the tick's migration; (4) the screen copy; (5) the setup tick; (6) an "under 13"
  reason, if needed. This PR needs nothing from (1): their files are disjoint.
- Next: the notice PR (2), which drops the form and consent-thread lines from `notice.md`.
- Roadmap alignment (2026-12-17): implements 13+ decided items 6 and 7 for the runbooks; `DEL-1`'s
  in-app request later replaces the email step; `ID-1` is unaffected (a confirmation is a login's
  address, never a profile). Checked against the private roadmap; nothing to add here.

## What changes, by file

### `docs/runbooks.md`

**Delete a household:**

- **Precondition 1** is rewritten to rule 1. Any owner may ask (the screen will call an owner the
  group's Admin). Find the account in the production Clerk dashboard by the address it signs in with,
  write to that address, and wait for a reply from it. A request from any other address is answered at
  the sign-in address, never at the address it came from. An address no account signs in with is not
  a channel. Step 3 still proves the account is a live member of the household. The pause, the
  re-confirmation and the held branch are unchanged. "Settle the scope, never infer it" (whole
  household, or one athlete) moves here from the withdrawal section.
- **Step 0:** `Requester: owner` (the owner who asked) or `maintainer` (the maintainer's own
  household). `signer` and `another owner` go: every owner's request can now be put back by that
  owner. The entry also records **the requester's address**: kept until the held restore branch is
  deleted (step 7), or for a restored household until the bind, then removed from the entry. "Issue
  no new admission for this household while the request is open" moves here from the withdrawal
  section.
- **Step 3:** find the requester's account "by the address step 0 recorded" (not "by the
  consent-form thread's address"), and mark it in the account block: `asked: yes`, the requester mark.
- **Step 5b:** the form half goes ("The household's part is unconditional: …"). The waitlist and
  invitation half stays as written.
- **Step 7 (close-out)** now runs "Leaving: the stores outside the database" steps 1–3 (below) for
  every household deletion, not only for a withdrawal. Removing the mailbox copies, reading back every
  outside store and closing out were reached only through the withdrawal path. Data inventory §8
  already says a household's messages are deleted "when they leave", so this makes the procedure do
  what the inventory says, and adds no new promise.
- **The (d) repoint's "tell the household again at the close-out (step 7, or a consent withdrawal's
  step 8)"** becomes "at the close-out (step 7)".

**The deletion ledger:**

- The "channel that verified it" field becomes **Requester's address (step 0)**, with its retention
  in the cell.
- The Requester field becomes `owner` or `maintainer`.
- "Signer mark" becomes **Requester mark**: `asked: yes` on the account step 3 found, at most one
  line; `Requester account: not in the block` otherwise.
- "Form deleted (step 5b)" is removed.
- The Reversal field drops "the re-signed form's received date".
- The `reversing` state reads: "a restore is authorised by the owner who asked, confirmed through the
  entry's recorded address (the maintainer, for the maintainer's own household), and not yet read
  back".
- The Retention bullet gains one line: the address is removed from the entry when the held branch is
  deleted, or after the bind for a restored household.

**Restore one household (OPS-3):**

- **Who may ask** becomes rule 3. The owner who asked for the deletion (`Requester: owner`, with a
  requester mark or a recorded address) asks. The operator writes to the entry's recorded address and
  waits for a reply from it, never acting on the address the request came from. For the maintainer's
  own household, the maintainer asks. Any other `Requester:` value, or none (entries written before
  this PR), goes to the maintainer before `reversing`.
- "A deletion another owner asked for is not put back" goes: that owner can put it back, and no one
  else can.
- The re-signed form condition goes from "Who may ask" and from sitting step 3.
- **The bind:** bind only the requester, meaning the account marked `asked: yes` if it is still
  `here: live`, or else the account whose verified email in production Clerk is the recorded address.
  Other adults are re-invited by that owner (unchanged).

**Erase one athlete:**

- Precondition 1: for an adult's own request, an owner confirms **on the verified channel** (their own
  sign-in address) which profile is the adult's. The adult's own two confirmations are unchanged.
- Step 0: find the sign-in account of the owner who confirmed, by the address the request was
  confirmed from (not "the adult who signed the consent form").
- The athlete ledger's "channel that verified it" becomes "The address that verified it", with the
  same retention (removed with the held branch at the close-out).
- Step 5's "for a consent withdrawal, steps 5 and 5a are the verification steps …" is removed.
- Step 6 (close-out) runs "Leaving" steps 1–3 for this athlete, as the household's step 7 does.

**"A family withdraws consent (BETA1-G1 O5)" is retired as a procedure.** With no signed form, a
withdrawal is an owner's deletion request, so the chooser (When, Before first use, Preconditions,
Steps 1–5) goes. What applies to every deletion stays, in place, under a new heading, **"Leaving: the
stores outside the database (BETA1-G1 O5)"**:

- **Steps 1–3**, the old steps 6–8 with the form removed. Step 1 is the mailbox and the operator's
  own copies ("a withdrawn child" becomes "an erased athlete"). Step 2 is the read-back, without "the
  form absent from Drive". Step 3 is the close-out.
- **Before setup**, renamed to "an invited adult who never set up a household". It is verified at the
  address they were invited at, which is also the address they would sign in with. It removes no form.
  Its other steps stay as #1114 leaves them.
- **Every store** loses the Drive row, and its "One child" column becomes "One athlete".
- **What the household is told** loses the re-signed form line.
- **What is proven** is unchanged.

Editing in place keeps #1114's open hunks in this section (Before setup step 2, the stores table,
What is proven) apart from this PR's lines.

**Purge expired admissions** step 1 ("find its signed consent form … delete the form from Drive")
becomes: find the address's invitation thread, if one exists. Ask whether **that person** set up a
household (the same person, two addresses: the #1022 lesson), and delete the thread unless it is kept.
#1114 rewrites this section around `admit --purge`. This PR edits only the form clause of step 1, and
it goes after #1114 (Risks below).

### `packages/db/scripts/corrections/erasure-gates.ts` (+ test)

- `CONSENT_RUNBOOK_HEADING` → `OUTSIDE_STORES_RUNBOOK_HEADING = 'Leaving: the stores outside the
database'`.
- `HOUSEHOLD_RUNBOOK_CITES.consent` → `.outside: ['1', '2', '3']`.
- `HOUSEHOLD_RUNBOOK_AFTER`:
  `next: … "Delete a household and everyone in it": steps 5, 5b and 6, then step 7. Delete a sign-in
account only as step 6 allows; one marked here: hidden is never deleted. Step 7 runs "Leaving: the
stores outside the database" steps 1, 2 and 3.`
- **Test:** the section check reads the new heading and its `1. **`-style labels. The split check
  splits on the quoted heading: what comes before must cite only household labels (5, 5b, 6, 7), and
  what comes after only the outside labels. It also asserts `here: hidden is never deleted` and that
  no consent heading remains.
- **Pointer output:** `db:verify` and the mutation `.expect` files do not assert this text (checked:
  `HOUSEHOLD_RUNBOOK_AFTER` is read only by `registry.ts:1321` and the unit test). Patch 913 names the
  import only as context.

### `packages/db/scripts/restore/plan.ts` + `mutations/793-restore-copies-admissions.patch`

- The `household_members` skip text becomes `'Access is never restored by copy; the owner who asked
for the deletion is bound after verification (runbooks.md → The bind).'`.
- Patch 793's context line changes with it, or the patch stops applying. `793.expect` is unchanged.

### `packages/db/scripts/restore/ledger.test.ts`

- The `PROSE` filler, `'verified on the consent-form thread'`, becomes `'confirmed at the owner's
sign-in address'`. It is a value the reader must not mistake for an id; the meaning is unchanged.

### `docs/privacy/data-inventory.md`

- **A §8 re-read entry** dated today. The household and athlete entries' channel is now the
  requester's address, kept about 14 days. The signer mark becomes the requester mark. `Requester:`
  is `owner` or `maintainer`. The reversal drops the re-signed form. No form step remains, because no
  form was ever stored (decided item 7).
- **The ledger paragraph** (≈1484) changes to match.
- **The Drive processor row** (≈1303) and **the signed-form retention row** (≈1458) record that no
  form is collected and none was stored. The notice PR then deletes them with the notice's own line.
- **The mailbox row** (≈1459): "On a withdrawal …" becomes "On a deletion …", citing "Leaving" steps
  1 and 3.
- **The athlete entry's fields** follow the runbook.

### Other docs that state the verified channel

- `docs/beta/tester-guide.md` "Leaving, or taking a child out": confirmed at the address you sign in
  with; no re-signed form. Its "consent form comes back first" lines (14–16) are the notice PR's: they
  change with the 13+ tick, not with deletion.
- `docs/beta/incident-procedure.md:23`: the affected family is told at the owner's sign-in address.
- `docs/architecture.md:1007`: the deletion sequence's "confirm on the consent-form thread" becomes
  "confirm at the owner's sign-in address".
- `docs/features/erasure.md`: the `erasure-gates.ts` row names the pointer's new section.
  `guides:check` requires it.
- A changelog fragment.

### Not touched (owned elsewhere)

- `docs/privacy/notice.md` and `notice-content.ts`: the notice PR (2), the maintainer's wording.
- `.github/SECURITY.md`, `docs/plan.md`, the G1 spec, `MANUAL-1`: #1116 (PR 1). `plan.md:2942`'s
  pointer to "Consent withdrawal", "Before setup" is listed for #1116 or the notice PR. It is prose,
  not a link, and no check reads it.
- Plans and changelog fragments are history and stay as written.

## Acceptance

- `git grep -n -i -E "consent[- ]form|signer|re-sign|withdraws consent"` over `docs/runbooks.md`,
  `packages/`, `docs/beta/`, `docs/architecture.md` and `docs/features/` finds nothing except
  `scan-refs.mjs`'s unrelated "re-sign" (a sign-off).
- `erasure-gates.test.ts` passes, and fails if a cited label is missing under either heading.
- `db:mutations --only 793` still applies its patch and goes red.
- The runbook never asks for a form, a re-signed form or a form thread. Every step that confirms,
  delivers or tells uses the verified channel as Precondition 1 defines it.
- The inventory's ledger paragraph and retention rows match the runbook's fields word for word.

## Test plan

Unit: `erasure-gates.test.ts` (the pointer checks) and `ledger.test.ts`. `db:mutations --only 793`.
`pnpm verify` and the three base-diff checks run on CI. No `db:verify` proof changes: no output that
a proof reads changes.

## Risks / rollback

- **Merge order with #1114 and #1113** (both gated, both edit `runbooks.md`). This PR is built on main
  and merges main in after each lands. The hunks that touch theirs: Before setup and Purge step 1
  (#1114), and the household step 7 and athlete step 6 close-outs (#1113's neighbours). Conflicts
  resolve by keeping their text and re-applying this PR's form removals.
- **The notice is stale between this PR and the notice PR.** It still names the form and the consent
  thread. No outside household exists before the first invite, and the notice PR is next in the
  order, so no one is told something false about a request they make.
- **Existing ledger entries** with `Requester: signer` or `another owner`: none are expected (no
  outside household has been deleted). The restore sends any such entry to the maintainer.
- Rollback: revert. The change is docs plus one constant's text.

## Out of scope

- The notice, the tick, the screen words.
- `DEL-1`'s in-app request.
- **Whether a restored household's owner must tick the 13+ statement again.** The restore copies no
  membership, so it depends on where PR 3 stores the tick. That belongs to PR 3's plan, and the
  handoff names it.

## Open questions

- **The mark's word:** `asked: yes` rather than `requester: yes`. `erase-athlete` already prints
  `requester: owner|adult`, and the athlete ledger copies that line, so `requester:` would mean two
  things in one file. To be confirmed by the panel.

## Review-response log (adversarial panel)

_Lenses (AGENTS.md → Review by risk; `process/erasure-confirmation-pr`): correctness and privacy, on
Fable. Round 1 pending._
