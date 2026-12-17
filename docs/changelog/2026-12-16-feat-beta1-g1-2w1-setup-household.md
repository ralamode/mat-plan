# An invited adult's first setup creates their household, once

- **Who it affects:** no one yet; nothing on screen changes. The setup screen that calls this comes
  next (2w3). Until then the action has no caller, and a test fails if a page imports it.
- **What it adds:** the write behind household setup ([plan](../plans/beta1-g1-chunk-2w-writers.md)
  § 2w1). A signed-in adult with no household, whose verified primary email holds an unused,
  unexpired invitation, gets one household and becomes its owner. In the same step the invitation is
  marked used, records the household, and loses its email address. A retry of the same attempt
  answers exactly what the first one did; a member calling again is told the household already
  exists; anyone else, including an adult invited only to join a household, is told they are not
  linked yet, and nothing is written.
- **What it reads from Clerk:** for an adult with no household only, the verified primary email
  address, server-side, compared with the invitation and never stored, logged or sent to Sentry. A
  member or a retry costs no Clerk call. The privacy notice and the data inventory say so.
- **Two submits at once:** proved on a real Postgres, in both orders: one adult submitting twice
  (with one attempt id or two) gets one household; two adults racing with one attempt id get one
  household and a "not found" for the second, never an error. Patches `941` and `942` turn those
  proofs red; `931`–`939` turn the single-connection proofs red.
- **The case table:** RG10 (a retry after a lost response) and RG48 (an invitation to join does not
  set up a household) run on both the real writer and the preview's fake.
- **Also:** the race runner waits on the session a case names, a re-run cannot leave the mutation
  total green on an old race report, and a failing race step no longer skips the smoke. A
  tech-debt row records that each reload of the "not linked yet" page is one Clerk call, with no
  per-person limit.
- **Roadmap:** nothing moves; `BETA1-G1` stays in flight.
