/**
 * The lane lists a milestone or spec declares in its frontmatter (`lane-<name>:`), parsed strictly.
 * Extracted unchanged from `check-feature-guides.mjs` in BETA1-G1 chunk 0 PR 13, so a second reader
 * (`apps/web/test/lane-imports.test.ts`, which holds that no lane's file imports another lane's)
 * uses the very parser `guides:check` uses instead of a copy. That script runs on import and exits,
 * so it cannot be imported itself. `check-feature-guides.test.sh` proves the script unchanged.
 */
import { readFileSync } from 'node:fs';

/**
 * Beta 1's two gate specs, whose lanes run beside each other (docs/plans/beta1-g2-f0-contract.md,
 * PR 3). `guides:check` compares them with each other as well as inside each, and
 * `lane-imports.test.ts` reads their lanes together. Any other document's lanes run at another time
 * and stay apart. To move a spec or end its lanes, take it off this list in a PR of its own first:
 * `verifiers` runs `main`'s copy, which refuses a tree where one of the specs it names has gone.
 * No underscore in the name: `run-base-verifiers.test.sh` refuses an import that has one.
 */
export const concurrentSpecs = [
  'docs/specs/beta-1-g1-first-invited-family.md',
  'docs/specs/beta-1-g2-three-to-five-groups.md',
];

const LANE_KEY = /^(lane-[a-z0-9-]+):\s*(.*)$/;
const NOT_AN_ENTRY = "is not a two-space-indented '- path' line";

/** A lane entry, trailing `/` dropped, or null when it is not the plain path syntax `owns:` uses. A
 *  glob, `./`, a leading `/`, `..`, `//`, quotes or a backslash would make the collision rule
 *  inexact, so they are refused (exit 2) rather than silently compared as strings. */
export function normalizeLaneEntry(entry) {
  if (/[*?"'`\\]/.test(entry) || entry.startsWith('./') || entry.startsWith('/')) return null;
  if (entry.includes('//') || entry.split('/').includes('..')) return null;
  return entry.replace(/\/$/, '');
}

/** The declared lanes of one document, or null when it declares none. Strict where `owns:` is
 *  lenient: inside a lane's list an unrecognised line is an error, never the end of the list —
 *  the silent truncation `parseGuide`'s comment above records cannot recur here. */
export function readLanes(path) {
  const text = readFileSync(path, 'utf8');
  const errors = [];
  if (/^\uFEFF/.test(text) || text.includes('\r')) {
    // A BOM or CRLF hides the frontmatter from the regex below, which would read as "no lanes".
    return /^lane-/m.test(text)
      ? {
          path,
          lanes: new Map(),
          errors: [`${path}: BOM or CRLF line endings; lanes cannot be read`],
        }
      : null;
  }
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) return null;
  const lanes = new Map();
  let current = null;
  for (const line of m[1].split('\n')) {
    if (line.startsWith('#')) continue; // a column-0 comment, inside a list or not, ends nothing
    if (/^\S/.test(line)) {
      // Column 0: a new top-level key, which is the only thing that ends a lane's list. Inside a
      // lane, a column-0 line that is not a key (`- path` unindented) is an error and the list
      // goes on: it used to end the list silently and drop every entry after it (#420's review).
      if (current !== null && !/^[^\s#-][^:]*:(\s|$)/.test(line)) {
        errors.push(`${path}: ${current}: '${line}' ${NOT_AN_ENTRY}`);
        continue;
      }
      const key = LANE_KEY.exec(line);
      current = null;
      if (!key) {
        if (/^lane/.test(line))
          errors.push(`${path}: '${line}' is not a lane key (lane-<a-z0-9->:)`);
        continue;
      }
      if (key[2].replace(/#.*$/, '').trim())
        errors.push(`${path}: ${key[1]} must be a list, not an inline value`);
      if (lanes.has(key[1])) errors.push(`${path}: ${key[1]} is declared twice`);
      current = key[1];
      lanes.set(current, []);
      continue;
    }
    if (current === null) continue;
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    // Exactly two spaces, a dash, one space, then the path: the shape every lane list is written
    // in. Any other indentation is refused rather than guessed at.
    const item = /^ {2}- (\S.*?)\s*$/.exec(line);
    if (!item) {
      errors.push(`${path}: ${current}: '${trimmed}' ${NOT_AN_ENTRY}`);
      continue;
    }
    const raw = item[1].replace(/\s+#.*$/, '').trim();
    const entry = normalizeLaneEntry(raw);
    if (entry === null)
      errors.push(`${path}: ${current}: '${raw}' is not a plain path or dir/ prefix`);
    else lanes.get(current).push(entry);
  }
  for (const [name, entries] of lanes) {
    if (entries.length === 0) errors.push(`${path}: ${name} declares no paths`);
  }
  return lanes.size === 0 && errors.length === 0 ? null : { path, lanes, errors };
}
