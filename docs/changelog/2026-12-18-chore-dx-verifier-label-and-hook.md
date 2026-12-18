# A pull request that changes a verifier is labelled by CI, and agents cannot merge or approve it

- **Who it affects:** the maintainer and the agent sessions that work on this repository. Nothing in
  the app changes.
- **What changed:** a new `verifier-label.yml` workflow adds the `verifier-change` label to any pull
  request whose changed files match `main`'s verifier path list, on open, push, reopen, retarget and
  when the label is removed; `verifier-label.test.sh` (in `guards:test`) lints it as an allowlist. A
  new local hook, `.claude/hooks/guard-verifiers.mjs`, denies an agent session's merge of such a pull
  request without the maintainer's recorded approval for its current head, its review or environment
  approval, and the calls that would switch the gate off; an edit to a verifier path gets a notice.
  It is best-effort, not a boundary: `.github/SECURITY.md` names what gets past it. Plan:
  `docs/plans/dx-verifier-label-and-hook.md`.
- **Roadmap:** nothing moves; ops work from the maintainer's list.
