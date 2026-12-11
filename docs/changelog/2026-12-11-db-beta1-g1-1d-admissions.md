# The database can record who has been invited to set up a household

No screen changes; nothing writes the new table yet.

- **2026-12-11** — **Migration `0034`** (Beta 1 G1, chunk 1, letter (d);
  [plan](../plans/beta1-g1-chunk-1-migrations.md) → § (d)) creates `admissions`: an invited email
  that may set up a household at first sign-in (a create admission), or, reserved and not written
  yet, join one. Five CHECKs hold its state: the email is lower-case, printable ASCII and one
  unbroken token with an `@`; `used_at` and `used_client_id` are set together; an unused row has an
  email; a used row has no email and has a household, so using an admission removes the invitee's
  address in the same write; and an admission is used no later than it expires. `uq_admissions_live_create_email` allows one unused create admission per email, and
  `uq_admissions_used_client_id` is the setup replay's lookup. A new, empty table: no deploy window.
  `db:verify` refuses one bad row per CHECK arm by name, refuses a second live create admission for
  an email while a join for it coexists, and refuses one client id twice; mutations `762`, `763`,
  `764`, `780`, `781` and `793`–`798` prove those proofs can fail.
- **Erasure and restore:** `admissions` joins the household graph before `households`; an unused
  create admission belongs to no household, so only the admit correction's purge removes it. The
  restore skips the table (access is never restored by copy), and its round-trip proof now checks
  every skipped table rather than the memberships alone.
- **Docs:** the privacy inventory names the table (§1a, §2, §6, §7, §8), with the stores an
  invitation brings outside the app (the invitation at Clerk, the signed consent form, the
  maintainer's mailbox) and the waitlist's retention; a consent form for a household never set up
  is deleted, with its emails, when the invited address is (a new runbook section, owed by the
  purge's PR, says how); the privacy notice says the same; the erasure
  guide and the architecture diagram count 22 graph tables.
