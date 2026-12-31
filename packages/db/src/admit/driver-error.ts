/**
 * The driver's error: drizzle's wrapper's `cause`, or `err` itself when nothing wraps it. Moved here
 * from `scripts/corrections/redact.ts` (which re-exports it) so the admit core can tell a lost unique
 * index from any other failure: `src` may not import `scripts`.
 */
export function driverErrorOf(err: unknown): unknown {
  return (err as { cause?: unknown } | null | undefined)?.cause ?? err;
}
