- **2026-12-30** — **BETA1-G2 F0: what a group's list of adults, its role changes and an export request will hold is now fixed.**
  Changing an adult's role, removing one, leaving, and asking for an export each have an agreed shape
  ([plan](../plans/beta1-g2-f0-contract.md), PR 10). A Member's list has no place for an invited address or
  another adult's id. The audit's columns are listed whole, with no free text. An export request's record is
  kept at most 25 hours: a request stops working after 10 minutes, and a daily clean-up takes it an hour after it was made.
  Nothing in the app uses them yet. Roadmap: none moved.
