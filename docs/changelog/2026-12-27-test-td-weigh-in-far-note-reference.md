- **2026-12-27** — **The browser test that answers a far-weight note now checks which weigh-in it
  was compared with.** The weigh-in step used to tap the note's Save whatever the note said; it now
  names the earlier weight and day the note must measure from, and fails if the note names any other.
  The far-note's name builder moves into the shared e2e steps, so the weigh-in step and the
  receipt spec use one copy.
  Test-only; no behaviour changes. Roadmap: none moved.
