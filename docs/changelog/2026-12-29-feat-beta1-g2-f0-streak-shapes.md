- **2026-12-29** — **The data the streak screens will read and send is defined, with example values.**
  The streak number on Today, its month view, its settings, and excusing days for an athlete each have
  an agreed shape, so the screens and the database work can be built apart
  ([plan](../plans/beta1-g2-f0-contract.md), PR 4). The shapes hold some of the rules themselves: no number is sent
  while counters are hidden for an athlete, and only an Admin's own read has the reason a day was excused.
  Nothing in the app uses them yet. Roadmap: none moved.
