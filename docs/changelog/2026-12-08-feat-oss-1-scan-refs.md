# A scan of every branch and pull-request ref for personal data, run on the maintainer's machine

Tooling and docs only; the app does not change.

- **2026-12-08** — **`pnpm scan:refs`** searches the whole public remote for a list of names the
  maintainer keeps on their own machine (`OSS-1` follow-up, [plan](../plans/oss-1-scan-every-ref.md)):
  every branch and pull-request ref, file contents, paths, commit messages and author fields, and,
  through the API, every pull request's and issue's text, review, review comment and edit history.
  Third-party names must match nowhere; the household's own may match only inside the snapshot the
  maintainer signs off. It prints a term only by its line number, keeps its mirror clone in a
  temporary folder it always removes, and records the commit and blob ids of every match locally
  for the GitHub Support request and the proof of removal.
- **The pre-push hook** runs the same search over the commits being pushed, on the machine that has
  the list (worktrees included), and passes with one line everywhere else.
- **Docs:** a runbook entry, "Scan every ref for personal data"; the data inventory lists the term
  list and the scan's local files, with how long each is kept; `.local-secrets/README.md` lists them.
- The household's written acceptance and the reworded Beta 0 criterion follow in a second PR, after
  the maintainer signs.
