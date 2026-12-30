# Plan: removing an adult from a group

- **Who it affects:** nobody yet. This is a plan; no code ships with it.
- **What it plans:** a script the operator runs when an admin asks for another adult to be removed,
  or an adult asks to leave. That adult loses access from their next request, any invites the group has open
  end, and a deletion they asked for is cancelled. The group's data stays. No database migration.
- **What happens in a disagreement:** when two admins each ask to remove the other, the one who
  joined earlier is believed unless the maintainer finds otherwise, and nobody is removed until the
  maintainer has looked. The maintainer settled this and four other questions on 2026-12-29.
- **Found on the way:** restoring the whole database would have brought a removed adult back, so a
  removal is recorded for as long as such a restore is possible.
- **Backlog:** `MEMBER-1` has a plan. It still has to be built before inviting is turned on.
- **Roadmap:** none moved.
