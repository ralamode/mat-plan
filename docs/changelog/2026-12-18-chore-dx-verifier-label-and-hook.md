# A pull request that changes a verifier is labelled by CI, and agents cannot merge or approve it

- **Who it affects:** the maintainer and the agent sessions that work on this repository. Nothing in
  the app changes.
- **What changed:** this PR carries the plan (`docs/plans/dx-verifier-label-and-hook.md`), reviewed
  before any code. The code follows on this branch: a `verifier-label.yml` workflow that adds the
  `verifier-change` label to any pull request whose files match `main`'s verifier path list, and a
  local guard that stops an agent session from merging or approving such a pull request without the
  maintainer's recorded approval, or from switching off the checks that hold it.
- **Roadmap:** nothing moves; ops work from the maintainer's list.
