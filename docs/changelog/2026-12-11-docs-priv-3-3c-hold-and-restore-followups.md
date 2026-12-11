# A program removal's record is kept until a kept copy's "clear the name" answer has run

- **Who it affects:** a household that asked for a program to be removed and for the name it left on
  a kept workout copy to be cleared, and the operator who runs deletions and restores.
  - Before, the ledger entry holding that answer was deleted 7 days and 6 hours after the removal,
    while the script that clears the name has not been written yet: the answer would have been lost
    before it could run. Now the entry is kept until the name is cleared (then 7 days and 6 hours
    after that) or the copy is removed. This covers every such answer recorded since the program
    removal shipped on 2026-12-10, has no date limit until the name-clearing script ships (the maintainer's decision), and ends
    early if the answer is withdrawn or the household is erased. Nothing new is kept in the entry.
  - The privacy notice says so, lists "clear the name" among the choices with the fact that it
    cannot be done yet, and adds a "What changed on 11 December 2026" entry.
  - The restore runbook (confirmed by the maintainer): a deleted household may be put
    back only when the adult who signed its consent form both asked for the deletion and asks for
    it back, which meets both the plan's "the deletion's verified requester" and the notice's "the
    adult who signed". A deletion another owner asked for is not put back by this procedure. The
    household's ledger entry records who asked (signer, another owner, or the maintainer for their
    own household; no name), and the `reversing` state records the signer's re-signed form. The
    notice's restore sentence and its list of what the deletion record holds say the same.
- **Data inventory:** §8's ledger rows carry the hold and the new requester field. The three restore
  rows read "built, untested until the drill passes" now that the restore runner exists, and the restore's copy row lists what the runner
  prints (endpoint hosts, membership counts, the ledger entry's number, its refusals; never a value).
