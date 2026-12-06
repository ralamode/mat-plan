# The plan for erasing one athlete is brought up to date with the household erasure as built

- `PRIV-3` PR 3 (`erase-athlete`) was planned on 2026-11-17, before the shared erasure core and the
  household script existed. A dated "Refresh · PR 3" section in the plan now supersedes its D7 and
  its file table.
- It ships as two PRs: 3-i runs the shared core at athlete grain and moves step 5's proof into the
  erasure proofs; 3-ii adds the guarded `erase-athlete` entry, its gates and the runbook commands.
- The athlete is a required part of the core's options, so a missing argument cannot widen an
  athlete erasure to the household. Every walked row is checked against the athlete before it is
  deleted, and the lock and the pre-flight list are named per grain.
- Decided with the maintainer: a household that asks to remove the athlete's own programs waits for
  PR 3b, and the athlete's ledger entry keeps the requesting household's id and the list of programs
  only that athlete was on, with each keep-or-remove answer, never a name. Plan only; no code
  changes.
