# Review findings are verified before they are fixed, and minor ones are filed instead

Docs only; the app does not change.

- **2026-12-09** — `AGENTS.md` → "Review by risk" now says three things the review practice already
  follows. The author checks every P0 and P1 against the code, the spec and the tests and records a
  verdict on each (holds, held at P2, or rejected with the reason) before fixing any, so a
  reviewer's severity is a claim until then, and only a finding that holds is fixed and re-checked.
  A P2 is fixed in the PR only when it is a one-line change needing no re-check; every other P2,
  and every rejected or out-of-diff finding left unfixed, becomes a tech-debt row that the shipit
  names. The external read runs once per PR, in the first round; a second read only checks the fix
  to a P0 that read raised. The `review-pr` skill's re-review, external-read and shipit steps say
  the same.
