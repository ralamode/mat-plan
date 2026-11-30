- **2026-11-30 — `API-1`: ADR 0010 records how a native client will call the app, before any of it
  is built.** One server, several transports: reads as `GET /api/v1`, logging writes through the
  offline outbox's `/api/sync`, planning writes online-only, the web app unchanged. It fixes the
  versioning rules, Clerk session tokens as bearers (with a probe still to run, and local token
  verification owed before the API ships), read DTOs as shared zod schemas, last-writer-wins on the
  client's timestamp with household-scoped replays, and the HTTP and RFC 9457 mapping of the existing
  typed refusals (401 for a bad credential, decided from the header alone). SECURITY.md now separates
  the native app's session token from the MCP token. Nothing is wired. AGENTS.md and the
  `write-spec` and `add-server-action` skills send any contract being finalized to the ADR, so the two
  are amended together instead of drifting.
