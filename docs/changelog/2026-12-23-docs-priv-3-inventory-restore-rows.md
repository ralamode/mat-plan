# The data inventory describes the restore's copies as fully as the runbook does

- **Who it affects:** whoever reads the data inventory, the evidence behind the privacy notice. No
  screen and no stored data changes.
- **What changed:**
  - The file a restore reads is now described as a copy of the whole deletion record, every
    group's entries with their sign-in account ids and requester addresses, not only the group
    being put back, kept by hand: nothing checks where it is written or that it is deleted.
  - A copy cut from the held restore point to fix a schema difference is now listed with it: it
    has its own compute and holds every group's data until the sitting ends, and no step resets
    its password.
  - The list of what a group's deletion record holds now names every field the runbook does: the
    request and apply dates, the grain, the re-check dates, the restore point's name, expiry and
    deletion date, each copy a restore read, the waitlist and invitation clearing, and the fresh
    start's export outcome.
- **Privacy:** nothing new is stored, received or kept longer. The privacy notice is unchanged: it
  already says the record holds "the dates" and whether a full copy was taken, the restore's file
  is the operator's own working copy of that record, and every copy still goes within 7 days.
- **Roadmap:** nothing moves; this is a `PRIV-3` follow-up.
