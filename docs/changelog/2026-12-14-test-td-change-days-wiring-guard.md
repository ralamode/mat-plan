# A test stops Put on's day choice from going live before the server accepts chosen days

- **Who it affects:** no one using the app; nothing on screen changes. It guards a later change.
- **What it proves:** Put on shows a choice of training days once the program pages carry the
  Change days action, but the server still accepts only all seven days until the dated Put on
  lands. `actions.test.ts` now fails if the program pages carry `changeDays` while `putOnAction`
  still refuses fewer than seven weekdays, so the two must change in the same PR. Before, only a
  written rule tied them. The test holds before and after that PR.
- **Probes:** adding `changeDays` to `PROGRAM_ACTIONS` with the seven-day check still in place
  turns it red; adding it and removing the check in the same change leaves it green.
- **Docs:** the program-writers guide's invariant 23 and the program builder guide's Put on note
  name the test.
