# Beta 1 gate 1, chunk 0 — each lane's numbers, the regression register and the pending-screen rule

[Plan → § Refresh · PR 10](../plans/beta1-g1-chunk-0-refresh-pr-10.md) (P65–P72). Tests, test
helpers and the preview route only; nothing a person sees on a live page changes.

- **2026-12-08** — **BETA1-G1 chunk 0 PR 10: the lane blocks, the register and the pending marker.**
  `LANE_BLOCKS` records each lane's mutation-patch numbers, fixture ordinals and test athletes, and
  tests hold every committed patch, and every fixture id in the read maps and named results, to
  exactly one block (the patches below 640
  to the runs they already form). `register.ts` lists the spec's 40 live regression ids with their
  layer and the writer capabilities each waits on; its test reads the ids and gates from the spec
  and holds the cases to them, and the real runner now fails a register case whose steps never call
  its action. A screen built against a pending fixture marks itself and may be imported only from
  the preview route, which nothing outside its own folder (`app/design/program/`) imports. The preview lists the pending
  fixtures and seeds their fakes from their sources, and a spec-only change now runs the register's
  test before a push.
