# The household deletion runbook runs the script, and checks each sign-in account before deleting it

- "Delete a household and everyone in it" now runs `erase-household` for the database part: a dry
  run, then `--apply` with its total typed back, in one shell with the ids read by hidden prompt. No
  step types a `DELETE`. The hand SQL is gone; the delete order and a table of the pre-flight letters
  stay as reference, each letter with a read-only query that finds its rows and the correction that
  remedies them.
- A new report-only entry, `erasure-account-recheck`, says by position whether each sign-in account
  still has a live membership anywhere. It refuses the preview, a local or unnamed target, a
  connection to another database than the URL names, a database whose migrations differ from the
  checkout's, and a database with no live household: in each case it gives no answer rather than a
  `no` that would permit a deletion. It never prints an id, including when a read fails.
- Step 6 deletes a sign-in account only when the re-check, run again immediately before the Clerk
  dashboard, says it has no live membership and the erasure marked it a live member of the household.
  An account that is another household's sign-in too is kept, and so is the account of someone
  removed from the household before it is deleted. When the household was the last one, the
  re-check refuses with its own words, and only when it finds no other household and no live
  membership row for any account does step 6 delete the live members' accounts.
- A failure without a refusal (a dropped connection, a timeout, a failure at commit) is now an
  unknown outcome, reconciled by a dry run before anything outside the database is touched.
- `erase-household`'s output now points at the runbook's steps by label, before and after
  `--apply`; a unit test fails if a cited step is renumbered.
- The privacy notice says which sign-in accounts a household's deletion keeps, and why, and
  that only a removed person can ask for their own sign-in account to be deleted. The data inventory and the deletion ledger's fields match.
- When another household's records use one of the erased household's movements, the runbook gives
  that household its own copy, with only the name and slug from the typed text (no video link or
  cues), unless it has its own movement of that name; the notice says the name may stay there.
