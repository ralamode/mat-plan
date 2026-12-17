# One guarded command admits an invited adult, removes one, and purges expired admissions

- **Who it affects:** the operator only; nothing on screen changes. It is the step that lets an
  invited adult's email set up a household once the setup screen goes live (2w3).
- **What it adds:** the admit correction ([plan](../plans/beta1-g1-chunk-2w-writers.md) § 2w2, D7),
  run as `db:correct admit`. With the address in `ADMIT_EMAIL`, a dry run reads the database only and
  calls nothing at Clerk. `--apply` reads what already stands (an admission, an account, the
  address's invitations), then sends one invitation and writes the admission, or writes it for a
  matching pending invitation without sending a second, or refuses and writes nothing. `--recover`,
  `--fresh`, `--remove` and `--purge` cover an existing account, an expired admission, an undo, and
  K13's weekly delete of admissions 30 days past expiry, with their invitations.
- **What it sends to Clerk:** the email, and nothing else. A failure at Clerk prints its HTTP status
  and error code only; the address and the key are never printed.
- **The key matches the target:** `--apply` connects through `DATABASE_URL_UNPOOLED` only. A
  production key runs only against production's exact direct host; a development key refuses every
  spelling of production and runs only against a local database or a well-formed remote one.
- **A run that stops part-way says what it did:** an invitation sent or deleted lives outside any
  transaction, so a failure names the counts. A `--fresh` that sent and then failed to write is
  finished by `--fresh` again, with no second email; `--recover` also replaces an expired admission.
- **The purge deletes as of its dry run:** `--purge --apply` takes the dry run's instant as
  `PURGE_AS_OF`, so it deletes the list the operator checked by hand.
- **One run at a time:** a session lock on one dedicated connection; a second run refuses.
- **The runner:** a correction now declares its flags, and `db:correct` refuses any other.
- **Proofs:** the purge predicate and its counts on PGlite (patches `946`, `947` turn them red); the
  correction's K13 rows, RG49 and RG50 (a)–(e) against a fake Clerk in `admit.test.ts`, and in
  `db:verify` (patches `948`–`961`, `963`–`965`); two runs at once on `db:concurrency` (`962`).
