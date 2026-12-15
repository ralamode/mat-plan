#!/usr/bin/env node
// Fails when the git index holds a symbolic link (mode 120000).
//
//   node .github/scripts/check-no-symlinks.mjs      # inside `pnpm format:check` (verify, CI's Format check)
//
// Why it exists: changed-scopes.mjs decides which slow jobs a pull request skips from the paths its
// diff touches, and its INERT list (docs/, root markdown, .claude/, and some .github/ files, among
// others) is sound only while a path is the file it names. A link at packages/db/src/x.ts pointing at
// docs/x.ts makes docs/x.ts code, and a diff that edits only docs/x.ts would skip the proofs of the
// code it changed. This closes that one route; code that imports or reads an inert path is another,
// which only review guards (INERT's docblock; docs/plans/td-tracked-symlink-guard.md).
//
// The index, not HEAD: in CI they are the same checkout, and locally the index is what the next
// commit holds. It records mode 120000 whatever core.symlinks is. `-z`, so a path with a newline, tab
// or quote is read whole. Read as bytes: git stores a path as bytes, and decoded as text, two paths
// that differ only by a byte that is not valid UTF-8 would read the same and be named once. It lists
// from the top of the work tree with no pathspec, so it sees the whole repository from any directory
// and a GIT_*_PATHSPECS variable cannot narrow it.
import { spawnSync } from 'node:child_process';

const git = (args, cwd, encoding = 'utf8') =>
  spawnSync('git', args, { cwd, encoding, maxBuffer: 64 * 1024 * 1024 });

/** Exit 2: git could not answer. Never read that as "no links". */
function couldNotRun(what, run) {
  const why = run.error?.message ?? (String(run.stderr).trim() || 'no output');
  console.error(`Symlink guard could not ${what} (exit ${run.status}): ${why}`);
  process.exit(2);
}

const top = git(['rev-parse', '--show-toplevel']);
if (top.error || top.status !== 0 || !top.stdout.trim()) couldNotRun('find the work tree', top);
const run = git(['ls-files', '--stage', '-z'], top.stdout.trim(), 'buffer');
if (run.error || run.status !== 0) couldNotRun('run git ls-files', run);

/** The NUL-terminated records of a `-z` listing, each still bytes. */
function records(bytes) {
  const out = [];
  for (let start = 0, end; start < bytes.length; start = end + 1) {
    end = bytes.indexOf(0, start);
    if (end === -1) end = bytes.length;
    if (end > start) out.push(bytes.subarray(start, end));
  }
  return out;
}

/**
 * A path for the failure message: JSON when its bytes are valid UTF-8; otherwise every byte outside
 * printable ASCII is written \xNN, so two paths that differ only by an invalid byte print differently.
 */
function show(bytes) {
  const text = bytes.toString('utf8');
  if (Buffer.from(text, 'utf8').equals(bytes)) return JSON.stringify(text);
  let out = '';
  for (const byte of bytes) {
    if (byte === 0x22 || byte === 0x5c) out += `\\${String.fromCharCode(byte)}`;
    else if (byte >= 0x20 && byte < 0x7f) out += String.fromCharCode(byte);
    else out += `\\x${byte.toString(16).padStart(2, '0')}`;
  }
  return `"${out}" (not valid UTF-8)`;
}

// A repository always tracks files; an empty listing means git read some other index (a
// GIT_INDEX_FILE that does not exist, say), not that this one is clean.
const listing = records(run.stdout);
if (listing.length === 0) couldNotRun('read any tracked file from the index', run);

// Each record: "<mode> <object> <stage>\t<path>". The mode is the first field. A conflicted path
// has up to three stages, so the links are de-duplicated, by their bytes: latin1 maps each byte to
// one character, so two keys are equal exactly when the two paths' bytes are.
const MODE_LINK = Buffer.from('120000 ');
const links = new Map();
for (const record of listing) {
  if (!record.subarray(0, MODE_LINK.length).equals(MODE_LINK)) continue;
  const path = record.subarray(record.indexOf(0x09) + 1);
  links.set(path.toString('latin1'), path);
}

if (links.size === 0) {
  console.log('Symlink guard OK — the index holds no symbolic links.');
  process.exit(0);
}
console.error(
  `Tracked symbolic links (mode 120000) — commit the file itself, in a folder whose checks run on it, instead:\n` +
    [...links.values()].map((path) => `  ${show(path)}`).join('\n') +
    '\nA link can turn a path changed-scopes.mjs treats as inert into code, so a pull request would skip the proofs of what it changed.',
);
process.exit(1);
