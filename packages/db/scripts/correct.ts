import { createDb, createDbPool } from '../src/client';
import { correctionTargetUrl } from './corrections/target-url';
import { CORRECTIONS } from './corrections/registry';
import { summarize } from './corrections/summary';

/**
 * Apply a guarded, idempotent data correction (`pnpm --filter @mat-plan/db db:correct <name>`).
 *
 * **Dry run by default.** Without `--apply` this prints what it WOULD change and writes nothing —
 * because the whole category exists for data that is already wrong, and a correction aimed at the
 * wrong rows is worse than the bug it fixes.
 *
 * Runs against `DATABASE_URL_UNPOOLED` (the direct string), like migrate: a correction is DDL-adjacent
 * ops work, not app traffic, and should not go through PgBouncer.
 *
 * See `scripts/corrections/README.md` for the rules and how to add one.
 */
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const name = args.find((a) => !a.startsWith('--'));

if (!name) {
  console.log('Usage: pnpm --filter @mat-plan/db db:correct <name> [--apply]\n');
  console.log('Available corrections:');
  for (const c of CORRECTIONS) {
    console.log(`  ${c.name}`);
    console.log(`      ${c.what}  (cause: ${c.issue})`);
  }
  process.exit(CORRECTIONS.length === 0 ? 1 : 0);
}

const correction = CORRECTIONS.find((c) => c.name === name);
if (!correction) {
  console.error(`No correction named '${name}'. Run without a name to list them.`);
  process.exit(1);
}

// A correction declares its own flags (Beta 1 G1 chunk 2w plan D7, the admit correction's modes);
// the runner refuses any other, so a mistyped mode never runs as a plain admit or a plain dry run.
const flags = new Set(args.filter((a) => a.startsWith('--') && a !== '--apply'));
// The flag itself is never printed: a mistyped `--email=<address>` would echo its value.
if ([...flags].some((f) => !(correction.flags ?? []).includes(f))) {
  console.error(
    `'${correction.name}' takes no such flag. Its flags: --apply` +
      (correction.flags ?? []).map((f) => `, ${f}`).join(''),
  );
  process.exit(1);
}
const positional = args.filter((a) => !a.startsWith('--'));
if (positional.length > 1) {
  console.error('One correction name only; nothing else on the command line.');
  process.exit(1);
}

// Single-sourced in `corrections/target-url.ts` so a correction's own guard resolves the SAME
// string this connects with (AUTH-1 1c-4a). See that file for why the ordering is the hazard.
const url = correctionTargetUrl();
if (!url) {
  console.error('Set DATABASE_URL_UNPOOLED (or DATABASE_URL) to the database to correct.');
  process.exit(1);
}

// Show WHICH database, so a prod correction is never run against a local one by accident (or the
// reverse). Host only — never the credentials.
const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return '(unparseable)';
  }
})();

const pool = createDbPool(url);
const db = createDb(pool);

// TEN-2c: a `kind: 'report'` entry only READS, with or without `--apply`, so all three of the
// runner's write-shaped strings would be lies about it — "already corrected, or the guard did not
// match" on an empty result (for a reporter that is the GOOD outcome, reported as the wrong thing),
// and "Re-run with --apply to write them" on a non-empty one (a reporter can never do that). One
// discriminator, branched here, rather than each reporter hedging its own output lines.
const isReport = correction.kind === 'report';

console.log(`\n${correction.name}`);
console.log(`  ${correction.what}`);
console.log(`  cause: ${correction.issue}`);
console.log(`  target: ${host}`);
console.log(
  `  mode: ${
    isReport
      ? 'REPORT ONLY — this reads and never writes, with or without --apply'
      : apply
        ? 'APPLY — this writes'
        : 'dry run — nothing will be written'
  }\n`,
);

// A correction may REFUSE. `bodyweight-duplicates-2026-09-30` is the first one designed to:
// its guard throws when a target row has moved since the read, and when the row it is keeping has
// gone (deleting the others would leave the day with no weight — worse than the duplicate). So the
// throw path needs a readable landing and the pool must close either way; without the `finally` a
// refusal surfaced as a raw unhandled rejection with the pool still open.
try {
  // Only changes are counted; a note ("already claimed … no change") is printed and never counted.
  // A correction that cannot tell "already applied" from "the guard refused" should say so from
  // inside `run` — see the bodyweight one, which throws rather than returning nothing.
  for (const line of summarize(await correction.run(db, apply, flags), { isReport, apply })) {
    console.log(line);
  }
} catch (err) {
  console.error(
    '\n✗ REFUSED/FAILED — if the error came from inside a single transaction it rolled back, ' +
      'unless it failed at COMMIT, whose outcome is unknown until a dry run shows it; re-run the ' +
      'dry run to see the current state.',
  );
  console.error(`  ${err instanceof Error ? err.message : String(err)}`);
  // Print the cause too. A driver/connection failure arrives as drizzle's "Failed query: …", whose
  // message says nothing about WHY — the reason (ENOTFOUND, auth, a constraint name) is on `cause`,
  // and without it a refusal is undiagnosable. Found by the first prod dry run doing exactly that.
  const cause = err instanceof Error ? err.cause : undefined;
  if (cause) console.error(`  cause: ${cause instanceof Error ? cause.message : String(cause)}`);
  // The stack, so a crash in a correction's own code is locatable (an unhandled rejection used to
  // print it). ⚠️ A stack starts with the message, so it is only as safe as the message: a
  // correction whose input is personal data (the erasure recheck's account list) rethrows through
  // `corrections/redact.ts`, whose errors carry counts, a SQLSTATE and a constraint name only.
  if (err instanceof Error && err.stack) console.error(`\n${err.stack}`);
  console.error('');
  process.exitCode = 1;
} finally {
  await pool.end();
}
