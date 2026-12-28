- **2026-12-27** — **The server can now rename a group; no page offers it yet** (`GROUP-1` PR 1).
  Only the group's admin can, and only their own group: the request names no group. A rename made
  from an out-of-date name is refused with the current one, and the same rename sent twice changes
  nothing the second time. The next PR shows the name in Group settings with a Rename button.
  [Plan](../plans/beta1-group-rename.md). Roadmap: none moved.
