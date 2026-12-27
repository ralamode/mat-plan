- **2026-12-27** — **A test fails if Next.js's own usage reporting comes back on.** It loads
  `next.config.ts` the way a build does and asks the installed Next.js whether it would report, so
  it catches the opt-out line being removed and an upgrade that stops honouring it. Tests only;
  nothing is sent and nothing in the app changes. Roadmap: none moved.
