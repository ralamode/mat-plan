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
// `--json` after the list file reads instead one JSON string per line (the API's `filename` and
// `previous_filename`, as verifier-label.sh asks for them); the input must end in a newline, and a
// line that is not one JSON string exits 2.
//
// Imported (not run) by .claude/hooks/guard-verifiers.mjs for VERIFIER_LABEL,
// FILES_API_MAX, parseList and matches; main() runs only when this file is the entry point.
//
// Plan: docs/plans/dx-verifier-integrity.md (b), docs/plans/dx-verifier-label-and-hook.md.
// Self-tests: run-base-verifiers.test.sh, verifier-label.test.sh.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The label CI puts on a verifier pull request. verifier-label.sh's literal is pinned to it. */
export const VERIFIER_LABEL = 'verifier-change';

/** The most files GitHub's "list pull request files" returns. A list this long may be cut, and
 * `changed_files` may be capped with it, so it counts as a verifier change. verifier-label.sh's
 * literal is pinned to it. */
export const FILES_API_MAX = 3000;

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
export function parseList(text) {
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

/** Newline-terminated JSON strings → the strings, or null when the input is malformed or cut. */
function splitJsonLines(raw) {
  if (raw === '') return [];
  if (!raw.endsWith('\n')) return null;
  const out = [];
  for (const line of raw.slice(0, -1).split('\n')) {
    let v;
    try {
      v = JSON.parse(line);
    } catch {
      return null;
    }
    if (typeof v !== 'string') return null;
    out.push(v);
  }
  return out;
}

/** The paths that match any glob. */
export function matches(globs, paths) {
  return paths.filter((p) => globs.some((g) => g.test(p)));
}

function main() {
  const listFile = process.argv[2];
  const json = process.argv[3] === '--json';
  if (!listFile || (process.argv.length > 3 && !json) || process.argv.length > 4) {
    console.error('usage: node verifier-paths.mjs <glob-list-file> [--json] < paths');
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
  const raw = readFileSync(0, 'utf8');
  const paths = json ? splitJsonLines(raw) : splitPaths(raw);
  if (paths === null) {
    console.error(
      json
        ? 'verifier-paths: expected one JSON string per line, ending in a newline'
        : 'verifier-paths: the path list does not end in NUL (expected git diff -z)',
    );
    process.exit(2);
  }
  const matched = matches(globs, paths);
  for (const p of matched) console.error(`verifier path: ${JSON.stringify(p)}`);
  process.stdout.write(matched.length > 0 ? 'true' : 'false');
}

function isEntryPoint() {
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false; // imported, or argv[1] unreadable
  }
}

if (isEntryPoint()) main();
