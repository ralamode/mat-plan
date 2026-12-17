# The docs say who mat-plan is for: athletes 13 or older, with accounts for adults only

- The maintainer decided on 2026-12-16 that mat-plan is a training log for anyone 13 or older. Only
  adults (18 or older) hold accounts, an adult adds the athletes they train, and a known under-13 is
  never added. It holds from the first invite.
- The G1 spec gains § Delta 10. D18's signed consent form per household becomes a tick each adult
  makes at setup or when they join ("I'm 18 or older, and everyone I add will be 13 or older"), its
  version and time stored per adult (decided, not built). No birthday or age is asked. Any admin may
  ask for a deletion and confirms their own request; an adult's own-profile deletion is confirmed by
  that adult; a restore goes only to the admin who asked, by email to an address kept from the request until the restore point is deleted (the 7-day pause plus 7 days, about 14 days), then deleted. Until `DEL-1` ships, confirming is an email from the person's sign-in address and a
  reply from that same address. Households created before the tick get none, nor does an adult
  attached by the claim correction before the in-app join; both gaps are recorded.
- The milestone says 3–5 groups and records the direction. `SECURITY.md`'s actors and minors
  section, `docs/spec.md`'s auth row (which had said the COPPA review was done while `docs/plan.md`'s
  decisions list said COPPA stays deferred), `AGENTS.md`, the README and `design.md` describe the 13+ audience.
- In `docs/plan.md`: `ID-1` records that the tick is a statement, not age-based permission logic;
  `ONB-2`'s age-gate question is closed; `MANUAL-1`'s consent process is retired, in its inventory
  too; `DEL-1`'s verification and wording follow the new rule.
- Nothing in the app changes yet. The notice and data inventory, the migration that stores the
  tick, and the screen copy ("Group", "Admin", "13–17", "18 or older") follow in their own PRs.
