# The privacy notice: how long a deletion's record is kept, and who can ask for a household back

The notice changes; the app's own copy of it is regenerated from it. No code, column or store changes.

- **2026-12-10** — **OPS-3: the privacy notice matches the deletion record's written format**
  ([plan](../plans/ops-3-restore-drill.md) → § 4, § 5 and PR 2n). "Deleting your data" now says:
  - every record of a deletion or removal, at every level (a household, one athlete, a program, a
    workout or a typed movement), is deleted 7 days and 6 hours after it is carried out, and a
    retention-table row says so. The record of removing a program, a workout or a movement on its
    own was not named before;
  - the household's record also holds which sign-in signed the consent form and whether the
    deletion is done, and, if the household is ever put back, when and on which thread that was
    asked and which copy it came from;
  - within the 7 days the restore point is held, a deleted household is put back only for the
    person who confirmed the deletion, on the same thread, after signing the consent form again, and
    only their sign-in gets access back. A withdrawal of consent or an adult athlete's own erasure
    is never undone on someone else's request, and one athlete's erasure is not put back. The
    restore is not built or rehearsed yet, so until it is, a deletion is final;
  - "Because this cannot be undone" becomes "Because a deletion is meant to be permanent", with the
    reason.
- The warnings in data-inventory.md and runbooks.md that the notice still gave the old periods are
  replaced by the inventory's dated re-read.
