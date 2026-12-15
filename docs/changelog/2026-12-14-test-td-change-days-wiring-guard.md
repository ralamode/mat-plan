# A test stops Put on's day choice going live while the server still refuses chosen days

- **Who it affects:** no one using the app; nothing on screen changes. It guards a later change.
- **What it proves:** Put on shows a choice of training days once the program pages' actions
  (`PROGRAM_ACTIONS`) carry Change days, but `putOnAction` refuses fewer than seven weekdays until
  the dated Put on lands. `actions.test.ts` now fails if `PROGRAM_ACTIONS` carries `changeDays`
  while that refusal stands, so the day choice cannot go live first. Before, only a written rule
  tied them. It does not prove the writer stores the chosen days (its DAL is mocked): the refusal
  goes only with the dated Put on writer, never alone, and the test's comment says so. It is a
  standing rule that the dated Put on keeps.
- **Probes:** adding `changeDays` to `PROGRAM_ACTIONS` with the seven-day check still in place
  turns it red; adding it and removing the check in the same change leaves it green.
- **Docs:** the program-writers guide's invariant 23 and the program builder guide's Put on note
  name the test.
