# Putting one group back no longer makes a copy of the deletion record

- **Who it affects:** the maintainer, when putting a deleted group back from a held database copy, and
  every group with a deletion on record. No screen, code or stored data changes.
- **What changed:**
  - The restore now reads the private record of deletions where it is kept. Before, the runbook had
    the operator save a copy of all of it, with other groups' email addresses and account ids.
  - The clean-up step also covers a restore that stops early, and says never to delete the record.
  - If a group asked us to clear a name from a workout copy and is then deleted and put back, the
    request still stands: its record is kept until the name is cleared.
- **Not tested yet:** no full restore has been run this way; the first drill will be the first.
- **Privacy:** one fewer copy of a requester's address and of account ids. The data inventory says so;
  the privacy notice is unchanged, since it never described the copy.
- **Roadmap:** nothing moves; this is a `PRIV-3` follow-up, wanted before the restore is first used.
