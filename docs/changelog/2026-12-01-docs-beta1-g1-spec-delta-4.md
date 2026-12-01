# Beta 1 gate 1 spec — Delta 4: admission in one step, and joining a household reserved

[Spec → § Delta 4](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- Decisions (maintainer, 2026-12-01):
  - **Signing in with a new account creates a household**, for an admitted email. The first sign-in
    goes straight to setup (the privacy notice, the household's name, the first athlete).
  - **Later, an email can be invited to join an existing household.**
- **The admission stays the gate.** Production runs Clerk's Waitlist mode and the server can't read the
  access mode, so the server checks an admission (email-bound, single use, expiring) before any household
  exists.
- **One step for the maintainer.** The guarded admit command also creates the Clerk invitation. If Clerk
  refuses, nothing is written (RG49); an invitation that already exists is not an error (RG50).
- **Joining is reserved, not built.** An admission issued with its household already set means "join it
  as a member". G1 answers it "not linked yet" and writes nothing (RG48). The setup result reserves a
  `joined` outcome, and migration (d) adds no rule that forbids it, so `INVITE-1` and G2's in-app invites
  add it without rework.
