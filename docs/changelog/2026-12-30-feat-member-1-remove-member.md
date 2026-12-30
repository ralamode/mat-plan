- **2026-12-30** — **An operator can remove an adult from a group, and take it back (`MEMBER-1` PR 2).**
  When an admin asks for another adult to be removed, or an adult asks to leave, `db:correct
remove-member` ends their access on their next request. Nothing is deleted: the group's data stays,
  and so does the membership record, hidden. It is a dry run by default, never removes a group's last
  admin, and leaves a request by the admin who joined later to the maintainer. `--undo` brings the adult
  back, and `--replay` repeats a removal on a restored database. The runbook has the procedure and what
  each person is told, and the privacy notice says who may ask. Ending the adult's own invites and
  deletion requests is the next two PRs.
  Roadmap: none moved.
