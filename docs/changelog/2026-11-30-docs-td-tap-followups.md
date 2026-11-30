# Two follow-ups from the kept-tap review recorded as tech debt

- A screen reader can hear "Couldn't save. Try again." in a sub-frame gap where the row then shows
  that the save could not be confirmed (PERF-3 PR 3, #845).
- A Change saved from the ✕ press watch's timer may send twice if a ✓ lands before its render:
  found by reading during #845's audit, not reproduced; the entry names the probe that settles it.
