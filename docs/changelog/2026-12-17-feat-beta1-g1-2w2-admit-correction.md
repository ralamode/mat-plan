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
- **One run at a time:** a session lock on one dedicated connection; a second run refuses.
- **The runner:** a correction now declares its flags, and `db:correct` refuses any other.
- **Proofs:** the purge predicate and its counts on PGlite (patches `946`, `947` turn them red); the
  correction's K13 rows, RG49 and RG50 (a)–(e) against a fake Clerk in `admit.test.ts`.
