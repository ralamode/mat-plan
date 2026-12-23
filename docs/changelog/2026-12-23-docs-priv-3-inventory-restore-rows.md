# The data inventory describes the restore's copies as fully as the runbook does

- **Who it affects:** whoever reads the data inventory, the evidence behind the privacy notice. No
  screen and no stored data changes.
- **What changed:**
  - The file a restore reads is now described as a copy of the whole deletion record, every
    group's entries and their requester addresses, not only the group being put back.
  - A copy cut from the held restore point to fix a schema difference is now listed with it: it
    has its own compute and holds every group's data until the sitting ends.
  - The list of what a group's deletion record holds now names every field the runbook does: the
    request and apply dates, the grain, the restore point's name, expiry and deletion date, the
    waitlist and invitation clearing, and the fresh start's export outcome.
- **Privacy:** nothing new is stored, received or kept longer. The privacy notice is unchanged: it
  already says the record holds "the dates" and whether a full copy was taken.
- **Roadmap:** nothing moves; this is a `PRIV-3` follow-up.
