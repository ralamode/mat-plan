# PR descriptions open with "Summary", and highlighted diagram steps stay readable in dark mode

Docs and the PR template only; nothing a person using the app sees changes.

- **2026-12-08** — **The PR description's opening section is `## Summary`** (was "In plain words"),
  in the template, `AGENTS.md` and the `ship-pr` skill; what goes in it is unchanged. **Every
  Mermaid `fill` now comes with a `color`**: the four `style` lines in `docs/architecture.md` and
  `docs/roadmap.md` gain `color:#111827`, and `AGENTS.md`, the template and `ship-pr` name the
  highlight (`fill:#fde68a,stroke:#b45309,color:#111827`). `docs/lessons.md` gains two entries: the
  dark-theme contrast trap, and a newly published production advisory that turns `quality` red on
  `main` with no code change (the four red merge commits of 2026-12-01 and 2026-12-03).
