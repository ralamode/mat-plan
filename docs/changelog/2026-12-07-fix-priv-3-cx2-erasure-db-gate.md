# The erasure scripts refuse a copy of production on another host

- `PRIV-3` CX2: the erasure scripts' database check only refused targets it could recognise as not
  production. A writable copy of production on another host (a Neon branch given compute, a dump
  restored elsewhere) keeps the database name, rows and migration journal, so it passed, and an
  erasure there would have reported success while production still held the person.
- Every `--apply`, and the account re-check that decides which sign-in accounts are deleted, now
  needs production's own host: a SHA-256 of it is pinned in `erasure-gates.ts`. Connection settings
  that could reach another server by a different route (extra URL parameters, `PGOPTIONS`, `PGPORT`,
  `PGPASSWORD`, another port, a Neon endpoint in the password, no TLS) are refused on that path.
- Dry runs still read any non-local target, including the preview, and now print
  `production pin: yes` or `no`, never the host; the runbook's step 3 requires `yes`, and the
  deletion ledger records the apply's line and the checkout's commit.
- `db:verify` rehearses the entries with a host under the reserved `.invalid` name, the one other host
  the check accepts, with TLS required; mutations `828` and `829` prove the two new refusals, and
  `336` is regenerated.
