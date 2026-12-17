# A deletion or restore is confirmed with the owner who asked, at the address they sign in with

- **Who it affects:** any household that asks for its data, or one athlete's, to be deleted, and the
  operator who carries the request out. Nothing in the app changes.
- **What changed:** the deletion and restore procedures confirmed a request on "the email thread the
  signed consent form was exchanged on", and they deleted that form at the end. mat-plan is now for
  people 13 and older, with accounts for adults only, so there is no consent form. The procedures
  now follow the rule that replaces it:
  - Any owner may ask, and confirms their own request: the operator writes to the address that
    owner signs in with and waits for a reply from it. Step 0 also checks that the requester is an
    owner, not a member.
  - Only the owner who asked can have a deleted household put back.
  - The ledger keeps that owner's address until the held restore copy is deleted, about 14 days, and
    then removes it.
  - The separate consent-withdrawal procedure is retired. What it did beyond the form now runs on
    every deletion's apply day: deleting the household's mail and the operator's copies, and reading
    back every store outside the database.
  - The athlete and item ledgers record how a request was confirmed, never an address.
- **Test:** `erasure-gates.test.ts` holds the output's "Leaving" step labels to that section's own
  steps, each exactly once. It fails on any consent-form, signer or withdrawal wording left in the
  runbook. The restore ledger test gains an address among the values a refusal must never print.
- **Privacy:** the data inventory records the requester's address and its retention row, the
  ledger's changed fields, and the weaker check this leaves until the in-app request ships. The
  notice still describes the form until the 13+ notice PR, so the runbook holds every outside
  household's request until then.
- **Roadmap:** nothing moves; this is a step in the 13+ direction's PRs, before the notice.
