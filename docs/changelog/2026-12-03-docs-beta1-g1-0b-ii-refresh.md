# Beta 1 gate 1, chunk 0 — the plan for the move and Change days shapes (PR 5), refreshed before its code

[Plan → § Refresh · PR 5](../plans/beta1-g1-chunk-0-contract.md#refresh--pr-5-0b-ii--2026-12-03-before-its-code).
Docs only; nothing in the app changes.

- **2026-12-03** — **BETA1-G1 chunk 0, PR 5: the file table, the shapes and their tests are written
  down, ahead of any code.** PR 5 adds what moving a workout and changing an athlete's days take
  and answer, the move reasons and limits, and the read fields that show a move on a day.
- **A move names the workout and the day it was first due,** not the day it sits on, because a day
  can hold both a workout's regular session and a moved one. A move to a day nothing could name
  now has an answer of its own.
- **"Moved to …" sits on the workout's home day,** as its own list, so the shipped day screens
  neither show nor count it before lane L builds its line.
- **Put on now sends the athlete's weekdays.** Until the dated writer lands, only all seven are
  accepted. The 33 put-ons in the database proofs go through one builder, so each refusal proof
  still tests its own defect.
- **Two screens were found with nothing to read:** the missed-workout sheet and Move day on the
  program page. They are put to the maintainer, not added here. A conflict in the merged migration
  plan's move-marker check went to the Q&A Desk.
- **Size:** about 140 source lines, under the target. Four lenses panelled it; every finding is in
  the plan's log.
