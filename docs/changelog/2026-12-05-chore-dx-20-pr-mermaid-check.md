# A PR whose description holds a Mermaid diagram that does not parse gets a red check

Developer tooling; no change to what the app does or ships.

- A new workflow, `pr-mermaid`, parses every Mermaid block in a pull request's description when
  the PR is opened, pushed to, or its description is edited. A block that does not parse turns the
  check red and the log names it, its line, and the parser's message. It checks syntax only;
  nothing is rendered. Until now the only signal
  was GitHub's "Unable to render rich display" box, found by eye after posting.
- It parses with Mermaid 12.3.0, the version GitHub's renderer uses (read from GitHub's viewer
  bundle on 2026-12-05), and finds blocks the way GitHub does: inside block quotes and list items,
  not inside HTML comments or quoted examples.
- Its dependencies are its own package under `.github/mermaid-check/`, with its own lockfile and a
  7-day minimum release age, so no other CI job, deploy or worktree installs them.
- The description is untrusted input: it is read from the event payload and printed inside a
  stop-commands window, so nothing in it can act as a workflow command.
- Advisory, not a required check. Comments and tracked docs are not checked yet
  ([tech-debt](../tech-debt.md)).
