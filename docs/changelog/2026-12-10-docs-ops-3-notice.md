# The privacy notice: how long a deletion's record is kept, and who can ask for a household back

The notice changes; the app's own copy of it is regenerated from it. No code, column or store changes.

- **2026-12-10** — **OPS-3: the privacy notice matches the deletion record's written format**
  ([plan](../plans/ops-3-restore-drill.md) → § 4, § 5 and PR 2n). "Deleting your data" now says:
  - every record of a deletion or removal, at every level (a household, one athlete, a program, a
    workout or a typed movement), is deleted 7 days and 6 hours after it is carried out, with the
    waiting, cancelled and put-back cases, and a retention-table row says so. For a removal on its
    own that is about four days longer than before, and the notice says so. The record of removing
    a program, a workout or a movement on its own was not named before;
  - the household's record also holds which sign-in signed the consent form, whether each sign-in
    was deleted or kept, the dates, whether a full copy was taken, and whether the deletion is done;
    if the household is ever put back, when and on which thread that was asked and which backup it
    came from;
  - **today a deletion cannot be undone**: the 7-day restore point is a copy of every family's data,
    so it is not used to put one household back until that is built and tested;
  - once it is, a deleted household is put back within the 7 days only if the adult who signed its
    consent form asks, confirmed on that form's email thread as for a deletion, with the form signed
    again; only that adult's sign-in gets access back. A household deleted because its consent was
    withdrawn is never put back because someone else asked. It puts back a whole household, not one
    athlete.
- The warnings in data-inventory.md and runbooks.md that the notice still gave the old periods are
  replaced by the inventory's dated re-read, which also records that `OPS-3` PR 5 updates the
  notice's "today" sentence with the drilled date.
