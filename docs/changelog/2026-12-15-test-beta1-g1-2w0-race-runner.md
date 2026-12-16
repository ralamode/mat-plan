# Proofs that two requests at once stay correct now run on a real Postgres

- **Who it affects:** no one using the app; nothing on screen changes. It is the harness the next
  writers (setting up a household, the admit correction, moves) prove their races on.
- **What it adds:** `pnpm --filter @mat-plan/db db:concurrency` opens two connections to a real
  Postgres and interleaves two transactions at a named point, a barrier that waits until Postgres
  reports one session blocked on a lock (never a sleep). It refuses any database not on this machine
  before it connects, and runs on a database of its own that it creates, migrates, seeds and drops.
  Its first case proves the harness: a second `FOR UPDATE` on one row waits for the first.
- **Where it runs:** CI's `e2e` job, against its Postgres service, on every event, outside the
  smoke's skip and `ci-skip-e2e`; locally, `pnpm --filter web db:concurrency:local` on a throwaway
  embedded Postgres.
- **The mutation gate:** a patch can now name its gate in a sibling `.runner` file (`verify`, the
  default, or `concurrency`). `--runner` selects which patches a run applies; the PGlite shards run
  `verify`, the `e2e` job runs `concurrency`, and `mutations-total` checks that together they ran every
  patch once, each on its own gate. Patch `930` drops the harness proof's `FOR UPDATE` and turns the
  runner red.
- **Shared guard:** `assertLocalDbUrl` moved to `@mat-plan/shared`, beside `isLocalDbHost`; its
  message no longer names the host.
- **Numbers:** the contract owner's patch block gains `930`–`999`.
- **Roadmap:** nothing moves; `BETA1-G1` stays in flight.
