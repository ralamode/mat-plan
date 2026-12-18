#!/usr/bin/env node
// Does a pull request touch a verifier path? Reads the changed paths NUL-separated on stdin
// (`git diff -z --name-only --no-renames`, so both sides of a rename, unquoted) and matches them
// against the glob list in the file named by argv[2] (.github/verifier-paths). Prints exactly
// `true` or `false` on stdout, and each matched path on stderr, JSON-quoted so a newline or an
// escape in a file name shows as text. No dependency: verifiers.yml runs it from main's copy with
// the runner's Node, and nothing is installed.
//
// Globs: `**` matches any run of characters including `/`, so `**/.gitattributes` also matches the
// root file; `*` and `?` stay within one path segment. Everything else is literal. A blank line or
// one starting with `#` is skipped. An empty list, an unreadable list or a path list that does not
// end in NUL (a truncated read) exits 2: the caller treats any non-zero exit as "changed".
//
// Plan: docs/plans/dx-verifier-integrity.md (b). Self-test: run-base-verifiers.test.sh.
import { readFileSync } from 'node:fs';

/** One glob → an anchored RegExp. */
function globToRegExp(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') {
        i++;
        out += '(?:.*/)?'; // `**/x`: x at any depth, the root included
      } else {
        out += '.*';
      }
    } else if (c === '*') {
      out += '[^/]*';
    } else if (c === '?') {
      out += '[^/]';
    } else {
      out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`, 's');
}

/** The glob list file's text → RegExps. */
function parseList(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map(globToRegExp);
}

/** NUL-terminated paths (git's -z) → the paths, or null when the input is not NUL-terminated. */
function splitPaths(raw) {
  if (raw === '') return [];
  if (!raw.endsWith('\0')) return null;
  return raw.slice(0, -1).split('\0');
}

function main() {
  const listFile = process.argv[2];
  if (!listFile) {
    console.error('usage: node verifier-paths.mjs <glob-list-file> < paths (NUL-separated)');
    process.exit(2);
  }
  let globs;
  try {
    globs = parseList(readFileSync(listFile, 'utf8'));
  } catch (e) {
    console.error(`verifier-paths: cannot read ${listFile}: ${e.message}`);
    process.exit(2);
  }
  if (globs.length === 0) {
    console.error(`verifier-paths: ${listFile} lists no globs`);
    process.exit(2);
  }
  const paths = splitPaths(readFileSync(0, 'utf8'));
  if (paths === null) {
    console.error('verifier-paths: the path list does not end in NUL (expected git diff -z)');
    process.exit(2);
  }
  const matched = paths.filter((p) => globs.some((g) => g.test(p)));
  for (const p of matched) console.error(`verifier path: ${JSON.stringify(p)}`);
  process.stdout.write(matched.length > 0 ? 'true' : 'false');
}

main();
