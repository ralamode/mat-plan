# A plan for the code that saves the first family's setup, moves, extras and starter

- **Who it affects:** people working on the code. Nothing changes for a person using the app yet.
- **Why:** the screens for setting up a household, moving a workout, choosing training days, adding
  an extra and copying the starter program are built and shown on the preview page, but none of
  them saves anything yet. This plan sets out how each one gets its real save, one at a time, and
  when each screen is switched on.
- **What changed:**
  - A new plan in thirteen steps, in the order the release needs them: a way to test two saves at
    the same moment, household setup and the invitation command first, then training days and
    moves, extras, and the starter last.
  - It proposes answers to the three questions the invitation command had to settle before it is
    built: among them, an invitation is deleted at Clerk, with its email copies, when the admission
    it belongs to is removed or expires. It records the maintainer's six decisions.
  - Its review found 21 issues, one of them blocking (invitations were revoked, which leaves the
    address at Clerk); each is answered in the plan's review log.
  - The backlog row links the plan.
