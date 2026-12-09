/**
 * The mutation gate's patches, listed once (Beta 1 chunk 0 PR 10, P67 (a)). The runner
 * (`mutations.mjs`) and its README test both read the directory through this module; the runner
 * itself cannot be imported, since it runs on load. No side effects here.
 */
import { readdirSync } from 'node:fs';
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
