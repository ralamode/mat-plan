# A plan to prove every Server Action refuses a bad body and answers a replay the same way

- **Who it affects:** people working on the code. Nothing in the app changes.
- **What changed:** a plan, `DX-21`, and its backlog row. The project's rules require four boundary
  tests for every action that changes data. A shared test matrix already runs two of them
  (unauthenticated, wrong owner) over every action; the other two (a malformed request is refused
  before anything is written, and a repeated request gets the same answer) are hand-written for
  about half the actions. The plan adds them to the matrix, so a new action without them does not
  compile, and then puts the matrix's own files behind the maintainer's approval, with a checker run
  from `main`'s copy.
- **Test:** none in this PR; the plan names each PR's tests.
- **Roadmap:** nothing moves; `DX-21` is a CI-and-guards row outside the milestones.
