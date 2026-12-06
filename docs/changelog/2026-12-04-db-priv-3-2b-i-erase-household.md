# A household deletion can now run as a guarded, dry-run-first script

- `erase-household` (`PRIV-3` 2b-i) deletes one household and everything in it through the erasure
  core, the same pre-flights, locks and delete order the fresh start's one-shot used. The household
  id comes from the environment through a hidden prompt, never the command line, and a second
  target set beside it refuses.
- It refuses any database it can recognise as not production: unset, local, a host override, a URL
  with no database name. A dry run may read the preview, where it prints the household's sign-in
  accounts as counts only; `--apply` refuses the preview. A seed household, or one holding a live
  seed athlete, refuses.
- The dry run reads in one read-only snapshot. `--apply` needs the dry run's row total typed back,
  refuses when the database and the operator's checkout disagree about which migrations have run,
  refuses if any shared catalog row would disappear, and prints a restore point. Every refusal
  rolls everything back.
- Sign-in account ids print only under a `PERSONAL` heading, for the private deletion ledger, each
  marked as a live or a removed member here and whether it belongs to another household too. No
  other line, refusal or error prints an id.
- The one-shot fresh-start erasure now runs on the same shared code. A failure that is not a
  refusal now says the outcome is unknown if it failed at commit, instead of "nothing committed".
- The procedure people follow is still the hand runbook until 2b-ii, which adds the account
  re-check before any Clerk deletion and rewrites the runbook around the script.
