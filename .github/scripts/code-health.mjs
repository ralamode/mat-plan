#!/usr/bin/env node
/**
 * Code-health report: ranks tracked source files and tests by how hard they are to work in.
 *
 * Read-only. It lists tracked files with `git ls-files`, measures each one, and prints a queue (the
 * files that cross the most thresholds first) and the worst files per measure. `--json` prints every
 * file's numbers in a stable form, for a later CI check to compare against.
 *
 * Every measure is a line-based approximation, not a parser. That is deliberate: the report ranks and
 * gates nothing, and a count that is the same every time matters more than one that matches a
 * compiler. The rules are in docs/plans/td-code-health-measure.md → "The measures".
 *
 * It never prints a partial number: a tracked file it cannot read or classify, or a category with no
 * file, exits 2 and says why.
 *
 * Usage:
 *   node .github/scripts/code-health.mjs [--json] [--top <n>] [--root <dir>]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SCANNER_PATTERN } from './test-changed.mjs';

/** A file over any of these crosses that threshold (all are "greater than"). */
export const THRESHOLDS = Object.freeze({
  lines: 400,
  commentShare: 0.35,
  historyMarkers: 10,
  duplicatedLines: 30,
  mocks: 5,
  readsSourceAsText: 0,
});

const EXTENSION = /\.(ts|tsx|mjs)$/;

/**
 * Generated, forward-only, or config: never measured. A file is also out of scope when its first five
 * lines carry GENERATED_MARK. Any other tracked source file in no category fails the run.
 */
export const OUT_OF_SCOPE = [
  /^packages\/db\/migrations\//,
  /^apps\/web\/(eslint|postcss)\.config\.mjs$/,
  /^apps\/web\/(next|vitest|playwright|playwright\.drift)\.config\.ts$/,
  /^apps\/web\/sentry\.(edge|server)\.config\.ts$/,
  /^commitlint\.config\.mjs$/,
  /^packages\/db\/drizzle\.config\.ts$/,
];
export const GENERATED_MARK = 'GENERATED — DO NOT EDIT';
export const isGenerated = (source) =>
  source.split('\n', 5).some((l) => l.includes(GENERATED_MARK));

/** Checked in order, so a test under a product folder is a test. */
const CATEGORIES = [
  ['test', [/\.test\.tsx?$/, /^apps\/web\/e2e\//, /^apps\/web\/test\//]],
  [
    'product',
    [
      /^apps\/web\/(app|components|lib)\//,
      /^apps\/web\/(proxy|instrumentation)\.ts$/,
      /^packages\/[^/]+\/src\//,
    ],
  ],
  [
    'tooling',
    [
      /^packages\/[^/]+\/scripts\//,
      /^apps\/web\/scripts\//,
      /^\.github\/scripts\//,
      /^\.github\/mermaid-check\//,
      /^\.claude\/hooks\//,
    ],
  ],
];
const CATEGORY_NAMES = CATEGORIES.map(([name]) => name);

export function categoryOf(path) {
  for (const [name, patterns] of CATEGORIES) if (patterns.some((re) => re.test(path))) return name;
  return null;
}

// History markers, counted inside comment lines only.
const NOT_IDS = new Set([
  'UTF',
  'UTC',
  'SHA',
  'CRC',
  'ISO',
  'RFC',
  'ES',
  'CVE',
  'GHSA',
  'TLS',
  'HTTP',
]);
const BACKLOG_ID = /\b([A-Z][A-Z0-9]{1,9})-\d+[a-z]?\b/g;
const PR_REF = /#\d{2,5}(?!\w)/g;
const PICTOGRAPH = /\p{Extended_Pictographic}/gu;

function historyMarkers(text) {
  let n = 0;
  for (const m of text.matchAll(BACKLOG_ID)) if (!NOT_IDS.has(m[1])) n++;
  n += (text.match(PR_REF) ?? []).length;
  n += (text.match(PICTOGRAPH) ?? []).length;
  return n;
}

// Tests that read source as text: the scanner pattern test-changed.mjs defines, or a named helper.
const SCANNER = new RegExp(`\\b(${SCANNER_PATTERN})\\b`);
const SOURCE_PATH_LITERAL = /(['"`])[^'"`\n]*\.(tsx?|mjs)\1/;
// An import specifier is never a path being read: a static import or re-export (its last line too),
// and the argument of import(), require() or vi.mock().
const IMPORT_LINE = /^(import\s|export\s.*\sfrom\s|\}\s*from\s)/;
const SPECIFIER_CALL = /\b(import|require|vi\.mock|vi\.doMock)\(\s*(['"`])[^'"`\n]*\2/g;
const STRING_LITERAL = /(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g;
/** A code line with its strings emptied and any trailing comment dropped: what it calls. */
const callsOn = (line) => line.replace(STRING_LITERAL, "''").replace(/\/\/.*$/, '');
const SOURCE_READING_HELPERS =
  /(from\s+|require\(\s*|import\(\s*)['"][^'"]*\b(source-scan|import-graph)(\.ts)?['"]/;

/**
 * Classifies one trimmed, non-blank line. A comment opens only at the start of a line (`//`, `/*`,
 * or JSX's `{/*`); a line with code after a closed comment is code. Returns the comment's text for
 * a comment line, so ids in code or strings are never counted.
 */
function classifyLine(line, state) {
  let rest = line;
  let text = '';
  const closeBlock = (from) => {
    const end = from.indexOf('*/');
    if (end < 0) return null;
    text += from.slice(0, end) + ' ';
    let after = from.slice(end + 2).trimStart();
    if (state.jsx && after.startsWith('}')) after = after.slice(1);
    state.inBlock = false;
    return after.trim();
  };
  if (state.inBlock) {
    const after = closeBlock(rest);
    if (after === null) return { comment: true, text: rest };
    rest = after;
  }
  while (rest) {
    if (rest.startsWith('//')) return { comment: true, text: text + rest.slice(2) };
    const opener = rest.startsWith('{/*') ? 3 : rest.startsWith('/*') ? 2 : 0;
    if (!opener) return { comment: false, text: '' };
    state.jsx = opener === 3;
    state.inBlock = true;
    const after = closeBlock(rest.slice(opener));
    if (after === null) return { comment: true, text: text + rest.slice(opener) };
    rest = after;
  }
  return { comment: true, text };
}

/** Everything about one file except duplication, which needs every file. */
export function measureFile(path, source) {
  const category = categoryOf(path);
  const state = { inBlock: false, jsx: false };
  let lines = 0;
  let commentLines = 0;
  let markers = 0;
  const code = [];
  source.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    lines++;
    const { comment, text } = classifyLine(line, state);
    if (comment) {
      commentLines++;
      markers += historyMarkers(text);
    } else {
      code.push({ text: line, line: i + 1 });
    }
  });
  const result = {
    category,
    lines,
    // Unrounded here, so a threshold compares the real share; rounded only when printed.
    commentShare: lines ? commentLines / lines : 0,
    historyMarkers: markers,
  };
  if (category === 'test') {
    const codeText = code.map((c) => c.text);
    result.mocks = codeText.reduce(
      (n, l) => n + (callsOn(l).match(/\bvi\.mock\(/g) ?? []).length,
      0,
    );
    // File-level: the scanner call and the source path need not share a line (a list of names
    // read in a loop counts), but an import specifier is never a path being read.
    const helper = codeText.some((l) => SOURCE_READING_HELPERS.test(l));
    const scans =
      codeText.some((l) => SCANNER.test(l)) &&
      codeText.some(
        (l) => !IMPORT_LINE.test(l) && SOURCE_PATH_LITERAL.test(l.replace(SPECIFIER_CALL, '')),
      );
    result.readsSourceAsText = helper || scans ? 1 : 0;
  }
  return { result, code: code.filter((c) => !/^import\s/.test(c.text)) };
}

const WINDOW = 6;
const WINDOW_MIN_CHARS = 120;

/**
 * Marks every line covered by a 6-line window of one file's kept code that also occurs elsewhere
 * (this file or another). Windows never span two files. Returns path → { lines: Set, partners: Set }.
 */
export function duplication(codeByPath) {
  const seen = new Map();
  for (const [path, code] of codeByPath) {
    for (let i = 0; i + WINDOW <= code.length; i++) {
      const window = code.slice(i, i + WINDOW);
      if (window.reduce((n, c) => n + c.text.length, 0) < WINDOW_MIN_CHARS) continue;
      const key = createHash('sha1')
        .update(window.map((c) => c.text).join('\n'))
        .digest('hex');
      const hits = seen.get(key) ?? [];
      hits.push({ path, window });
      seen.set(key, hits);
    }
  }
  const out = new Map(
    [...codeByPath.keys()].map((p) => [p, { lines: new Set(), partners: new Set() }]),
  );
  for (const hits of seen.values()) {
    if (hits.length < 2) continue;
    for (const { path, window } of hits) {
      const entry = out.get(path);
      for (const c of window) entry.lines.add(c.line);
      for (const other of hits) if (other.path !== path) entry.partners.add(other.path);
    }
  }
  return out;
}

class Refusal extends Error {}

const git = (args, what) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Refusal(`${what}: ${String(e.stderr || e.message).trim()}`);
  }
};

/**
 * The work tree's top folder. `git ls-files` lists paths relative to the folder it runs in, so a
 * subfolder would list paths no category matches: refuse it rather than report on them.
 */
export function resolveRoot(given) {
  const top = git(
    ['-C', given ?? '.', 'rev-parse', '--show-toplevel'],
    `${given ?? 'this folder'} is not in a git work tree`,
  ).trim();
  if (given && realpathSync(given) !== realpathSync(top))
    throw new Refusal(`--root ${given} is not the top of its work tree; use --root ${top}`);
  return top;
}

/** Every measured file, sorted by path, with duplication filled in. */
export function measureRepo(root) {
  const listed = git(['-C', root, 'ls-files', '-z'], `git ls-files failed in ${root}`);
  const unreadable = [];
  const unclassified = [];
  const measured = new Map();
  const codeByPath = new Map();
  const paths = listed
    .split('\0')
    .filter((path) => EXTENSION.test(path) && !OUT_OF_SCOPE.some((re) => re.test(path)))
    .sort();
  for (const path of paths) {
    let source;
    try {
      source = readFileSync(join(root, path), 'utf8');
    } catch {
      unreadable.push(path);
      continue;
    }
    // The header is read before the category, so a generated file anywhere is out of scope.
    if (isGenerated(source)) continue;
    if (!categoryOf(path)) {
      unclassified.push(path);
      continue;
    }
    const { result, code } = measureFile(path, source);
    measured.set(path, result);
    codeByPath.set(path, code);
  }
  if (unreadable.length)
    throw new Refusal(
      `tracked files that cannot be read (commit or restore them):\n  ${unreadable.join('\n  ')}`,
    );
  if (unclassified.length)
    throw new Refusal(
      `tracked files in no category (add them to a category or OUT_OF_SCOPE in code-health.mjs):\n  ${unclassified.join('\n  ')}`,
    );
  const empty = CATEGORY_NAMES.filter(
    (name) => ![...measured.values()].some((r) => r.category === name),
  );
  if (empty.length) throw new Refusal(`no file measured in: ${empty.join(', ')}`);
  for (const [path, dup] of duplication(codeByPath)) {
    const r = measured.get(path);
    r.duplicatedLines = dup.lines.size;
    r.duplicatePartners = [...dup.partners].sort();
  }
  return measured;
}

export function crossed(result) {
  return Object.keys(THRESHOLDS).filter((k) => k in result && result[k] > THRESHOLDS[k]);
}

export function queue(measured) {
  return [...measured]
    .map(([path, r]) => ({ path, r, over: crossed(r) }))
    .filter((q) => q.over.length)
    .sort(
      (a, b) =>
        b.over.length - a.over.length || b.r.lines - a.r.lines || (a.path < b.path ? -1 : 1),
    );
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeys(value[k])]),
    );
  return value;
}

export function toJson(measured) {
  return (
    JSON.stringify(
      sortKeys({
        version: 1,
        thresholds: THRESHOLDS,
        files: Object.fromEntries(
          [...measured].map(([path, r]) => [
            path,
            { ...r, commentShare: Math.round(r.commentShare * 1000) / 1000 },
          ]),
        ),
      }),
      null,
      2,
    ) + '\n'
  );
}

export function toMarkdown(measured, top) {
  const fmt = (k, v) => (k === 'commentShare' ? `${Math.round(v * 100)}%` : String(v));
  const out = [
    '# Code health',
    '',
    `${measured.size} files measured. Line-based approximations, not a parser: they rank, they do not gate.`,
    `Thresholds: ${Object.entries(THRESHOLDS)
      .map(([k, v]) => `${k} > ${fmt(k, v)}`)
      .join(', ')}.`,
    '',
    '## Queue',
    '',
    'Files crossing the most thresholds first, then the largest.',
    '',
    '| # | File | Category | Over |',
    '| - | ---- | -------- | ---- |',
  ];
  queue(measured).forEach(({ path, r, over }, i) => {
    const detail = over.map((k) => `${k} ${fmt(k, r[k])}`);
    if (over.includes('duplicatedLines') && r.duplicatePartners.length)
      detail.push(
        `copies in ${r.duplicatePartners.slice(0, 3).join(', ')}${r.duplicatePartners.length > 3 ? ', …' : ''}`,
      );
    out.push(`| ${i + 1} | \`${path}\` | ${r.category} | ${detail.join(' · ')} |`);
  });
  for (const k of Object.keys(THRESHOLDS)) {
    const rows = [...measured]
      .filter(([, r]) => k in r && r[k] > 0)
      .sort(([pa, a], [pb, b]) => b[k] - a[k] || (pa < pb ? -1 : 1))
      .slice(0, top);
    out.push('', `## ${k}`, '', '| File | Value |', '| ---- | ----- |');
    for (const [path, r] of rows) out.push(`| \`${path}\` | ${fmt(k, r[k])} |`);
  }
  return out.join('\n') + '\n';
}

function parseArgs(argv) {
  const opts = { json: false, top: 15, root: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--top') {
      const v = argv[++i];
      if (!/^[1-9]\d*$/.test(v ?? ''))
        throw new Refusal(`--top needs a positive integer, got ${v}`);
      opts.top = Number(v);
    } else if (a === '--root') {
      opts.root = argv[++i];
      if (!opts.root) throw new Refusal('--root needs a directory');
    } else throw new Refusal(`unknown argument: ${a}`);
  }
  return opts;
}

function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const measured = measureRepo(resolveRoot(opts.root));
    process.stdout.write(opts.json ? toJson(measured) : toMarkdown(measured, opts.top));
    return 0;
  } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    console.error(`code-health: ${e.message}`);
    return 2;
  }
}

// Run when executed, not when imported: compared by real path, as changed-scopes.mjs does. An
// argv[1] that no longer exists (an importer run from a deleted path) means "imported".
const runAsScript = () => {
  try {
    return (
      !!process.argv[1] &&
      realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
};
if (runAsScript()) process.exitCode = main();
