- **2026-12-28** — **Tech debt: a database connection that drops is no longer an uncaught error.** The
  app's pool had no `error` listener, and `attachDatabasePool` adds none. Now an idle drop logs one
  fixed line and the next query opens a new connection. A drop during a transaction fails that
  transaction, logs one fixed line and gives the connection's place in the pool back, `BEGIN`
  included, where drizzle never releases it. `lib/dal/db.test.ts` drops real connections from a small
  fake server.
