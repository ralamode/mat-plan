# The deletion ledger is written in a form the restore tool can check

Docs only: the runbook and the privacy inventory. No code changes, and nothing changes in the app.

- **2026-12-10** — **OPS-3 PR 2: the deletion ledger's written format**
  ([plan](../plans/ops-3-restore-drill.md) § 4). Every entry, at every grain, opens with a fixed
  heading and carries exactly one `target: <grain> <public_id> <state>` line, which the restore's
  ledger reader (#966) checks before it brings a household back.
  - Five states: `pending`, `removed`, `renamed`, and `reversing` then `reversed` for a household
    restore, the second written only after the restore's commit is read back.
  - A household entry gains the consent-form signer's mark and, at a restore sitting, `source:` lines
    naming the held branch's endpoint.
  - Ledger entries are kept 7 days and 6 hours after their apply at every grain (item entries were
    kept 3 days), and no branch of production outlives 7 days from the point its data was taken
    from; a child branch inherits its parent's expiry.
  - The replay after a whole-database restore reads each entry's target state.
  - The household deletion's banner saying not to run the script before the account re-check shipped
    is removed: that re-check shipped.
  - The privacy inventory lists the branch with compute for a restore sitting, the ledger file a
    restore reads and the restore's in-memory copy. The notice's matching sentences change in the
    next PR.
