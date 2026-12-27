# Plan: a second adult joins a group from the app

- **Who it affects:** nobody yet. This is a plan; no code ships with it.
- **What it plans:** an admin invites another adult's Google address from Settings. That adult signs
  in, sees which group they are invited to, ticks the 13+ statement and joins. The invite is for one
  address, works once and expires after 7 days. Seven PRs, after the first invite; the first, a
  check for a recent sign-in, can go earlier.
- **What it replaces:** the operator adding a second adult by hand, with no statement on record.
- **Backlog:** the work gets its own row, `JOIN-1`, and removing an adult from a group gets
  `MEMBER-1`, which has to be built before inviting is turned on.
- **Roadmap:** none moved.
