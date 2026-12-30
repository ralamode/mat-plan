- **2026-12-29** — **Tech debt: the household-scope guard that checks nothing above `lib/dal` names a
  resolver runs in milliseconds again.** It stripped comments under a different file name from every
  other guard in `packages/db/src/scope.test.ts`, so it missed their shared parse cache and parsed
  every `apps/web` source outside `lib/dal` a second time (544 files): 2.6 s of its 5 s limit under
  coverage, run alone, and the one failing test in main's coverage run. It now reuses the parse
  (2.6 s → under 0.1 s under coverage; 0.46 s → 0.03 s without), and still goes red when a page
  names a resolver. What it checks is unchanged. Roadmap: none moved ([lessons](../lessons.md) →
  Vitest).
