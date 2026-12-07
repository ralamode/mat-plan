# One athlete can be erased on request, by a guarded script

- `PRIV-3` 3-ii: `erase-athlete` erases one athlete of a household, and nothing else of it, through
  the same guarded skeleton as `erase-household`: a read-only dry run, then an `--apply` that checks
  production's pinned host, the migration ledger and the global catalog, and rolls back on any
  difference.
- It takes the requesting household's id and the athlete's id by hidden prompt, and who asked:
  the household's owner, or an adult athlete for themself. `adult` on a child's profile refuses, and
  the runbook sends that to the maintainer instead of re-running it as `owner`.
- Another household's athlete is "not in this household", never erased. A hidden athlete is erased.
  A seed profile refuses.
- The dry run prints the athlete's name and the last characters of their id under a heading that
  says to record them nowhere, so the operator can match them with the request, and lists the
  programs only that athlete was on, by id only, for the household's keep-or-remove answer.
  `--apply` must restate the total, the id ending and a digest of that list, so a sibling with the
  same name, or a program added since, refuses.
- The runbook's "Erase one athlete" now runs the script; its hand transaction and count block are
  gone. An athlete whose household asks to remove a program only they were on waits for `PRIV-3` 3b;
  the notice and the data inventory say so, and say what the deletion ledger keeps.
