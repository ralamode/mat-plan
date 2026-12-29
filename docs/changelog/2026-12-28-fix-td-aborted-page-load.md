- **2026-12-28** — **The browser test of the day page at 200% text no longer fails at random.**
  The test removes an extra, puts it back, then opens another page. When Undo came before Remove's
  refresh had finished, the day page sometimes reloaded itself and cancelled that next page load. The
  test now waits for the refresh first. The reload is a bug in the app, tracked separately, and this
  doesn't fix it. Roadmap: none moved.
