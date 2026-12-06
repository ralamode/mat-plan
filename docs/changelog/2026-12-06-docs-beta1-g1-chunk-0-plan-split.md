# Beta 1 gate 1, chunk 0 — each refresh of the contract plan moves to its own file

[Plan → § The refreshes](../plans/beta1-g1-chunk-0-contract.md#the-refreshes).
Docs only; nothing in the app changes.

- **2026-12-06** — **BETA1-G1 chunk 0: the six dated refreshes (PRs 6, 5, 9, 7, 8 and 10) leave the
  3,012-line chunk 0 plan, one file each, with their own panel logs.** The plan keeps everything
  else and lists the six files under § The refreshes.
- **Moved, not rewritten:** every line of the old plan is in one of the seven files, apart from the
  five "Refreshed" pointers, which now link to the files. The changelog entries that cite a refresh
  link there too.
- **One duplicate dropped:** the merge of #917 left a second, older copy of PR 9's § As built (#915's
  text, every line of which the first copy holds). PR 9's file keeps one copy and says so.
- **One amendment rides along:** erasure's mutation-test block is 800–823 (maintainer,
  2026-12-05), recorded in PR 10's refresh file, so PR 10's code encodes it.
- **Why:** a refresh and a build PR's as-built note no longer edit one file, so they stop queueing
  behind each other's merges and fresh CI runs.
