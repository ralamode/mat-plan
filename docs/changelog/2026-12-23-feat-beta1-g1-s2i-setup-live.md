# An invited adult can set up their own group in the app

- **Who it affects:** an adult who holds an open invitation and is in no group yet. Everyone else's
  home page is unchanged.
- **What changes:** the home screen (`/p`) shows them "Set up your group": a short privacy summary
  and a group name, with "Home" filled in. Create makes the group and goes on to Add an athlete.
  Before this, the same person saw "No group for this account" and an operator had to make the group.
- **Who still sees the no-group screen:** an account with no open invitation, and an invited one while
  Clerk cannot be reached; a reload then shows setup.
- **Privacy:** the group's name is typed by a person for the first time. The notice and the inventory
  say what it is, that no screen shows it, that the export leaves it out and how to change it.
- **Order:** merges after the 13+ statement is on the screen, so no group is made without it.
- **Tests:** `home-account-line.test.tsx` (invited, not invited, a member). No end-to-end test reaches
  the live screen yet: that waits on the admission seam (chunk 2w PR 2w2b).
