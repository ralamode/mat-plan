import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/**
 * **The ✓'s revive reads its held row after its lock** (Beta 1 G1 chunk 2 plan D5). Another phone's
 * un-tick or revive between the ✓'s step 10 and the revive's `FOR UPDATE` would leave a stale held
 * origin if the held row were read earlier, so the read sits between the lock and the savepoint that
 * soft-deletes the held set.
 *
 * Pinned by statement order in the source, because `db:verify` runs on one PGlite connection and
 * cannot interleave two writers without a seam in the writer (no mutation can turn a proof red).
 * ⚠️ It reads text: it finds the revive's body and the first place each of the three statements is
 * written in it.
 */
const SOURCE = readFileSync(new URL('./log-row.ts', import.meta.url), 'utf8');

/** The revive's body: from its declaration to the next top-level helper, `place`. */
function reviveBody(source: string): string {
  const start = source.indexOf('const revive = async ');
  const end = source.indexOf('const place = async ', start);
  if (start < 0 || end < 0) throw new Error('log-row.ts: the revive or `place` moved');
  return source.slice(start, end);
}

/** Where each statement first appears in the body (-1: missing). */
function reviveOrder(body: string) {
  return {
    lock: body.indexOf(".for('update'"),
    heldRead: body.indexOf('readStoredRows('),
    savepoint: body.indexOf('tx.transaction('),
  };
}

const inOrder = ({ lock, heldRead, savepoint }: ReturnType<typeof reviveOrder>) =>
  lock >= 0 && heldRead > lock && savepoint > heldRead;

describe('the revive reads its held row after its lock (chunk 2 plan D5)', () => {
  it('lock, then the held read, then the savepoint', () => {
    expect(inOrder(reviveOrder(reviveBody(SOURCE)))).toBe(true);
  });

  it('the check fails on a held read before the lock, after the savepoint, or missing (the test of the test)', () => {
    const lock = ".for('update', { of: schema.entries });";
    const read = 'const held = await readStoredRows(tx, [pick.id]);';
    const save = 'await tx.transaction(async (sp) => {});';
    expect(inOrder(reviveOrder(`${lock}\n${read}\n${save}`))).toBe(true);
    expect(inOrder(reviveOrder(`${read}\n${lock}\n${save}`))).toBe(false);
    expect(inOrder(reviveOrder(`${lock}\n${save}\n${read}`))).toBe(false);
    expect(inOrder(reviveOrder(`${lock}\n${save}`))).toBe(false);
  });
});
