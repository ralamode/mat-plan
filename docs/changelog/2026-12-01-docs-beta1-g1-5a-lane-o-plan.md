# Beta 1 gate 1 — lane O's plan: household setup, the starter screen and the launch documents

[Plan](../plans/beta1-g1-5a-onboarding-and-ops.md). Docs only; nothing in the app changes.

- **The server can read an adult's verified primary email** (the spec's assumption A3), checked on
  the pinned Clerk SDK. Setup matches the primary address's own verification status, never "any
  verified address", and reads Clerk only for a signed-in adult with no household. The live check on
  production is the maintainer's.
- **Lane O's queue, in order:** the data-inventory test (before migration (a)), the runbook sections in
  one PR (before migration (c)), the no-age-fields test, the tester guide and incident page, then the
  setup and "not linked yet" screens, their e2e, and the starter screen.
- **A testing trap recorded in lessons:** Clerk's backend SDK binds `fetch` at import, so a stub must
  come first.
