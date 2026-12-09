# A scan of every branch and pull-request ref for personal data, run on the maintainer's machine

Tooling and docs only; the app does not change.

- **2026-12-08** — **`pnpm scan:refs`** searches the whole public remote for a list of names the
  maintainer keeps on their own machine (`OSS-1` follow-up, [plan](../plans/oss-1-scan-every-ref.md)):
  every branch, pull-request ref and tag, plus the heads a force-push replaced and the tips of deleted
  branches (on no ref, but still served by id); file contents, file and directory names (per tree, so
  a renamed file is still seen under its old name), commit and tag messages and author lines; and,
  through the API, every pull request's and issue's text and branch names, review, review comment,
  label, milestone and edit history. Third-party names must match nowhere; the household's own may
  match only where they were public before the maintainer's sign-off, for the terms it signed. It
  prints a term only as its line number, keeps its mirror clone in a temporary folder it always removes, records the ids of every
  failing match locally for the GitHub Support request and the proof of removal, and treats an
  incomplete run as no pass.
- **The pre-push hook** runs the same search over the commits being pushed, on the machine that has
  the list (worktrees included), and passes with one line everywhere else.
- **Docs:** a runbook entry, "Scan every ref for personal data"; the data inventory lists the term
  list and the scan's local files, with how long each is kept; `.local-secrets/README.md` lists them.
- The household's written acceptance and the reworded Beta 0 criterion follow in a second PR, after
  the maintainer signs.
