- **2026-12-28** — **A new Sentry setting inside an existing group can't start collecting data unnoticed.**
  Sentry collects by default anything the app doesn't turn off, and the check that every setting is
  decided only looked at the top level. It now covers the settings inside a group (GraphQL, AI and MCP
  content) too, using the type Sentry ships for this, so an update that adds one fails the typecheck
  until someone decides it. What the app sends today is unchanged. Roadmap: none moved.
