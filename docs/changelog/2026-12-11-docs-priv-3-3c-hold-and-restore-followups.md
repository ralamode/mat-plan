# A program removal's record is kept until a kept copy's "clear the name" answer has run

- **Who it affects:** a household that asked for a program to be removed and for the name it left on
  a kept workout copy to be cleared, and the operator who runs deletions and restores.
  - Before, the ledger entry holding that answer was deleted 7 days and 6 hours after the removal,
    while the script that clears the name has not been written yet: the answer would have been lost
    before it could run. Now the entry is kept until the name is cleared (then 7 days and 6 hours
    after that) or the copy is removed. This covers every such answer recorded since the program
    removal shipped on 2026-12-10. Nothing new is kept in the entry.
  - The privacy notice says so, with a "What changed on 11 December 2026" entry.
  - The restore runbook: a deleted household may be put back only at the request of the adult who
    signed its consent form, as the notice already tells families (it said "the deletion's verified
    requester"), and the `reversing` ledger state now records that the re-signed consent form is on
    file.
- **Data inventory:** §8's ledger rows carry the hold. The three restore rows read "built, not yet
  drilled" now that the restore runner exists, and the restore's copy row lists what the runner
  prints (endpoint hosts, membership counts, the ledger entry's number, its refusals; never a value).
