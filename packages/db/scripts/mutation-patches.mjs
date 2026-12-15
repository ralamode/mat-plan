/**
 * The mutation gate's patches, listed once (Beta 1 chunk 0 PR 10, P67 (a)). The runner
 * (`mutations.mjs`) and its README test both read the directory through this module; the runner
 * itself cannot be imported, since it runs on load. No side effects here.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PATCH_DIR = join(dirname(fileURLToPath(import.meta.url)), 'mutations');

/** Every committed patch, by file name, in the one order every selection and shard is cut from. */
export function allPatches(dir = PATCH_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.patch'))
    .sort();
}

/** A patch's number: the digits its file name starts with (`288-foo.patch` → 288), or `NaN`. */
export function patchNumber(name) {
  return Number(/^(\d+)-/.exec(name)?.[1]);
}

/**
 * **Which gate a patch must turn red** (Beta 1 G1 chunk 2w, 2w0). `verify`, the default, is
 * `db:verify` on PGlite. `concurrency` is `db:concurrency`, the two-connection runner on a real
 * Postgres (`scripts/concurrency/`), for a mutation only an interleaving reaches (a lost re-check, a
 * dropped lock), which PGlite's one connection can never show. A patch names its runner in a sibling
 * `<name>.runner` file holding one of these words; no file means `verify`.
 */
export const RUNNERS = ['verify', 'concurrency'];
export const DEFAULT_RUNNER = 'verify';

/** The gate script each runner spawns (`pnpm <script>` in `packages/db`). */
export const RUNNER_SCRIPT = { verify: 'db:verify', concurrency: 'db:concurrency' };

/** `patch`'s runner, from its `.runner` file. Throws on a value that is not a runner. */
export function runnerOf(patch, dir = PATCH_DIR) {
  const file = join(dir, patch.replace(/\.patch$/, '.runner'));
  if (!existsSync(file)) return DEFAULT_RUNNER;
  const value = readFileSync(file, 'utf8').trim();
  if (!RUNNERS.includes(value)) {
    throw new Error(`${patch}: its .runner file says "${value}", not one of ${RUNNERS.join(', ')}`);
  }
  return value;
}

/** Every `.runner` file in `dir`, by file name: the README test checks each has its patch. */
export function runnerFiles(dir = PATCH_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.runner'))
    .sort();
}
