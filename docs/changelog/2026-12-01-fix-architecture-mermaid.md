# Two architecture diagrams render again on GitHub

Docs only; nothing in the app changes.

- Two sequence diagrams in `docs/architecture.md` (the clear-day restore and the row write) showed
  GitHub's "Unable to render rich display" box. A `;` inside a message ends a Mermaid statement, so
  three messages split in two. The semicolons are now commas.
- `docs/lessons.md` records that trap, and a second one found the same day: a Mermaid keyword inside a
  Gantt task name.
