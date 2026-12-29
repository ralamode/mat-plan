import { parseArgs } from 'node:util';

import { HISTORY_SEED, HISTORY_UNTIL } from './history';
import { loadHistory } from './load';

/**
 * `pnpm --filter @mat-plan/db db:history`: load the invented history into the local database in
 * `DATABASE_URL_UNPOOLED` (or `DATABASE_URL`) and leave it there, for a measurement that needs the rows
 * and its own process. The database must be migrated and seeded with the real movement library (no
 * `SEED_FIXTURES`). Loading twice is refused by the ids, which are the same each time.
 *
 * `--groups <n>`: one by default. `--owner <login>`: make that login the first group's owner.
 */
const { values } = parseArgs({
  options: { groups: { type: 'string', default: '1' }, owner: { type: 'string' } },
});
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error('db:history: set DATABASE_URL to a local Postgres');
const groups = Number(values.groups);
if (!Number.isInteger(groups) || groups < 1)
  throw new Error('db:history: --groups takes 1 or more');

const { profilePublicId } = await loadHistory(url, {
  seed: HISTORY_SEED,
  until: HISTORY_UNTIL,
  groups,
  owner: values.owner,
});
console.log(
  `✓ db:history: ${groups} group(s) loaded; the first one's athlete is ${profilePublicId}`,
);
