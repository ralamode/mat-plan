# A new group can only be set up in the app now: the by-hand script refuses

- **Who it affects:** the maintainer, as the operator. For people using the app, only one line of the privacy notice changes.
- **What changed:** the `create-household` correction, the script that made a group by hand (the
  fresh start's household, and one invited adult's group before the setup screen), refuses every run,
  dry run and `--apply`, before it reads anything. A new group has one way in: setup, where its adult
  ticks the 13+ statement. The by-hand runbook entry is retired with it. Its name stays in the
  register, with both dates it ran.
- **Also:** adding a member to a group by hand now fails loudly if a script ever passes a statement
  kind the code does not know, and two checks are tighter: no maintenance script may call setup's
  writer, and a comment can no longer hide a recorded tick from the scan that checks who records one.
- **Not covered:** an adult bound to an existing group by hand (`household-claim`) still has no
  statement on record, as before; that gap closes with the join screen.
- **Privacy:** no new data is held. The notice no longer says that only the maintainer's group was set
  up before the 13+ statement, which had stopped being true. The data inventory records that the
  by-hand path is gone.
- **Roadmap:** nothing moves; this is the last 13+ step before the invite week (bar `a13r`).
