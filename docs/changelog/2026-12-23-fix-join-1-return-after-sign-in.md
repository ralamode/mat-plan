# Signing in again from Settings brings you back to Settings

- Someone sent to sign in from Settings now returns to Settings. Before, our redirect to the sign-in
  page dropped the destination, so they landed on the athlete list.
- The way back comes from a short fixed list in the code (Settings, for now), never from the address a
  visitor typed. Pages whose address holds an athlete's or a program's id are not on it.
- Seen on the development site. Whether production had the same fault is inferred, not confirmed.
- Plan: [join-1-return-after-sign-in.md](../plans/join-1-return-after-sign-in.md).
