# Putting one group back no longer copies other groups' email addresses

- **Who it affects:** the maintainer, when putting a deleted group back from a held database copy, and
  every group with a deletion on record. No screen and no stored data changes.
- **What changed:**
  - The file made for a restore now holds three kinds of line from the deletion record: each
    entry's heading, the id of what was deleted with its state, and the database copy it was read
    from. Email addresses, sign-in account ids and every other field stay in the record itself.
  - Every group's entries are still in the file, because the restore refuses to bring back anything
    an entry says was deleted.
  - The runbook gives the exact command that writes the file, and a count to compare before the
    restore's trial run. The count also finds a mistyped entry that the command would leave out.
- **Privacy:** one fewer copy of a requester's address and of account ids. The data inventory says so;
  the privacy notice is unchanged, since it does not describe this file.
- **Roadmap:** nothing moves; this is a `PRIV-3` follow-up, wanted before the restore is first used.
