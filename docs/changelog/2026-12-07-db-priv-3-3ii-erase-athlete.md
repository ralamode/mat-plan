# One athlete can be erased on request, by a guarded script

- `PRIV-3` 3-ii: `erase-athlete` erases one athlete of a household, and nothing else of it, through
  the same guarded skeleton as `erase-household`: a read-only dry run, then an `--apply` that checks
  production's pinned host, the migration ledger and the global catalog, and rolls back on any
  difference.
- It takes the requesting household's id and the athlete's id by hidden prompt, and who asked:
  the household's owner, or an adult athlete for themself. `adult` on a child's profile refuses, and
  the runbook sends that to the maintainer instead of re-running it as `owner`.
- Another household's athlete is "not in this household", never erased, and the dry run adds
  whether that id is in any other household, so a run after the apply can tell an erasure that
  committed from an athlete that moved. A hidden athlete is erased. A seed profile refuses.
- The runbook takes the requesting household's id from the requester's own sign-in, and checks it
  before the apply, never from the profile the request names.
- The dry run prints the athlete's name (control characters escaped) and the last characters of
  their id under a heading that says to record them nowhere, so the operator can match them with the
  request, and lists the programs only that athlete was on, by id only, for the household's
  keep-or-remove answer. It prints them only when the target passes production's pin: against the
  preview or a copy of production, counts only.
  `--apply` must restate the total, the id ending and a digest of that list, so a sibling with the
  same name, or a program added since, refuses.
- The runbook's "Erase one athlete" now runs the script; its hand transaction and count block are
  gone. An athlete whose household asks to remove a program only they were on waits for `PRIV-3` 3b;
  a copied workout or a typed item to remove does not wait, and is its own request afterwards. The
  notice and the data inventory say so, say what the deletion ledger keeps, and that a withdrawn
  request's entry is deleted then.
