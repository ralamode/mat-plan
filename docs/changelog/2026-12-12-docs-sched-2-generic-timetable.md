# The backlog no longer quotes an athlete's real training timetable

- **Who it affects:** the household whose athletes' timetable the backlog quoted. Nothing changes in the
  app.
  - `docs/plan.md`'s `SCHED-2` row quoted the household's real weekly training times by weekday. It now
    describes the week in general terms ("private lessons on some weekdays, team practice, and an
    occasional early-morning private"), which is all the row's reasoning needs. Six other files that
    repeated the time the household logs at now say "in the evening"; two of them are code comments.
  - `docs/privacy/data-inventory.md` §9 records it as residual 7: the times remain in git history and
    in an old pull request's description history, and adding them to the ref scan's term list is still owed.
