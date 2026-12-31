#!/usr/bin/env node
/**
 * hold-the-bar: fail a PR that reached green by quietly lowering the quality bar, and warn, with a
 * reason, where a person has to judge. Every condition is a read of the diff; no model is involved.
 *
 *   node .github/scripts/hold-the-bar.mjs [base]              # base: a stacked PR's base, else origin/main
 *   node .github/scripts/hold-the-bar.mjs [base] --committed  # commits only (pre-push), not the work tree
 *
 * Compares the merge-base of <base> and HEAD with the work tree (uncommitted edits count; untracked
 * files do not), or with HEAD under --committed. CI passes the resolved PR base
 * (resolve-pr-base.sh) and runs on pull requests only.
 *
 * FAILS (exit 1). Each is fixed by the author, never waived by a label:
 *   - a new suppression (@ts-ignore/-nocheck/-expect-error, eslint-disable, istanbul/c8/v8 ignore,
 *     squawk-ignore, gitleaks:allow) with no reason: words after the directive on its line, or a
 *     comment on the line directly above. squawk-ignore's reason is always above (Squawk reads the
 *     rest of its line as rule names, and the line under it must be the statement: AGENTS.md).
 *     A run of directives (SQL: ignore, statement, ignore, statement) shares the reason above the
 *     first one;
 *   - a focused test (.only, fit, fdescribe), always;
 *   - a skipped test (.skip, .fixme, .skipIf, .runIf, xit, xdescribe, xtest) with no reason: a
 *     comment on its line or directly above, or, when the call's first argument is not a string,
 *     a string of two or more words inside it (Playwright's `test.skip(cond, 'why')`; in
 *     `it.skip('title', fn)` the string is the title). `.todo` is not a skip: it runs nothing and
 *     is how a test file registers a test still owed;
 *   - a swallowed error: an empty `catch {}` or `.catch(() => {})` with no reason on its line or
 *     directly above. One that says why inside the block, `catch { /* why *\/ }`, is not empty.
 * A line counts wherever it was added: a moved or re-indented old line is checked as new. A
 * pattern inside a string or on a comment line is a mention, not a call. Known misses (a person
 * reviews the diff too): a call or catch split across lines, a pattern inside a template literal
 * that spans lines, and a "reason" that is two words of nothing.
 * WARNS (exit 0, printed, and a ::warning:: annotation in CI). Often right, so a person judges:
 *   - a deleted test file, a net drop in test cases, fewer expect() in a test file that stayed;
 *   - "not implemented" added to code;
 *   - an edit to the bar itself (AGENTS.md, the DoD, CI workflows and scripts, hooks, lint, ts and
 *     test configs). Tightening needs no comment; loosening needs a line in the PR saying why.
 *
 * Plain node + git, no dependencies: CI runs it before pnpm is set up. Its own two files are not
 * scanned (they name every pattern). Plan: docs/plans/dx-hold-the-bar-script.md.
 * Self-test: hold-the-bar.test.sh.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defaultBase } from './default-base.mjs';

const SELF = ['.github/scripts/hold-the-bar.mjs', '.github/scripts/hold-the-bar.test.sh'];

/** Only code and config carry live directives; markdown merely mentions them. */
const CODE_PATHSPECS = [
  '*.ts',
  '*.tsx',
  '*.js',
  '*.mjs',
  '*.cjs',
  '*.sql',
  '*.yml',
  '*.yaml',
  '*.json',
];
const EXCLUDE = [':!pnpm-lock.yaml', ...SELF.map((f) => `:!${f}`)];

const TEST_FILE = /(^|\/)(e2e|test)\/|\.(test|spec)\.[cm]?[jt]sx?$/;

/** The bar's own definition: AGENTS.md → "Review by risk" and hold-the-bar's SKILL.md. */
const BAR_PATHSPECS = [
  'AGENTS.md',
  'docs/definition-of-done.md',
  '.squawk.toml',
  '.gitleaks.toml',
  '.github/workflows/*',
  '.github/scripts/*',
  '.github/audit-exceptions.json',
  'packages/db/scripts/last-deploy/*.json', // what a migration may change under the code in production
  '.husky/*',
  ':(glob)**/tsconfig*.json',
  ':(glob)**/eslint.config.*',
  ':(glob)**/vitest*.config.*',
  ':(glob)**/playwright*.config.*',
  'commitlint.config.*',
  '.prettierrc*',
  ':(glob)**/.gitattributes', // `*.ts -diff` would hide every line from this check
];

/**
 * A directive is the first token of a comment (`//`, `/*`, JSX's `{/*`, SQL's `--`, YAML's `# `),
 * which is also where TypeScript, ESLint and Squawk look for one. A directive named in prose ("each
 * `@ts-expect-error` below…", a JSDoc ` * ` line) is a mention, not a suppression.
 */
const OPEN = String.raw`(?:\/\/+|\{?\/\*+|--|#)\s*`;
const directive = (body) => new RegExp(OPEN + body + String.raw`\b(.*)$`);

/** One family per directive: how to find it, and what on its own line counts as a reason. */
const DIRECTIVES = [
  { name: 'ts', re: directive('@ts-(?:ignore|nocheck|expect-error)'), reason: (rest) => rest },
  {
    name: 'eslint',
    re: directive('eslint-disable(?:-next-line|-line)?'),
    // ESLint's own description syntax: rule names, then ` -- why`.
    reason: (rest) => (/\s--\s?(.*)$/.exec(rest) ?? [, ''])[1],
  },
  {
    name: 'coverage',
    re: directive('(?:istanbul|c8|v8) ignore'),
    reason: (rest) => rest.replace(/^\s*(?:next|if|else|file|start|stop)\b/, ''),
  },
  // Squawk reads the rest of its line as rule names: the reason is always above.
  { name: 'squawk', re: directive('squawk-ignore'), reason: () => '' },
  { name: 'gitleaks', re: directive('gitleaks:allow'), reason: (rest) => rest },
];
const isDirective = (line) => DIRECTIVES.some((d) => d.re.test(line));
const directiveReason = (line) =>
  DIRECTIVES.some((d) => d.re.test(line) && isReason(d.reason(d.re.exec(line)[1])));

const FOCUSED = /\b(?:describe|it|test|suite)\.only\b|(?:^|[^\w.$])(?:fit|fdescribe)\(/;
const SKIPPED =
  /\b(?:describe|it|test|suite)\.(?:skip|fixme|skipIf|runIf)\b|(?:^|[^\w.$])(?:xit|xdescribe|xtest)\(/;
const SWALLOWED =
  /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}|\.catch\(\s*\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null)\s*\)/;
const STUB = /\b[Nn]ot [Ii]mplemented\b/;
const TEST_CASE = /^\s*(?:it|test)(?:\.each\b.*?\))?\s*\(/;
const EXPECT = /\bexpect\(/;

const git = (...args) =>
  execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });

/** Two or more words, each with a letter: enough to be a reason, not a rule name or a bare marker. */
function isReason(text) {
  const words = text
    .replace(/\*\/\}?\s*$/, '')
    .replace(/^[\s:—–\-*/#]+/, '')
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w));
  return words.length >= 2;
}

/** A comment line: `//`, `/*`, JSX's `{/*`, a block's ` * `, SQL's `--`, or `# ` (not `#field`). */
const COMMENT_LINE = /^\s*(?:\/\/+|\{?\/\*+|\*+(?!\/)|--+|#(?=\s|$))/;
const isCommentLine = (t) => COMMENT_LINE.test(t);

/** A plain comment line (no directive in it) that says something. */
function isReasonComment(line) {
  if (!isCommentLine(line) || isDirective(line)) return false;
  return isReason(line.replace(COMMENT_LINE, ''));
}

/**
 * Line `j` (0-based) is a comment that says why: a plain comment line, or the last line of a
 * block comment (` *\/`, JSX's `*\/}`) any of whose lines does. JSDoc blocks are this repo's usual
 * comment style, so a reason written in one, directly above, counts.
 */
function reasonCommentAt(lines, j) {
  const line = lines[j] ?? '';
  if (isReasonComment(line)) return true;
  // Only a comment's own last line: `x = 1 /* */` or `/x*/` ends in `*/` too, and is code.
  if (!/\*\/\}?\s*$/.test(line) || !(isCommentLine(line) || /^\s*\*+\/\}?\s*$/.test(line)))
    return false;
  for (let k = j; k >= 0 && j - k < 50; k--) {
    const l = lines[k] ?? '';
    const inner = l.replace(/^\s*\{?\/\*+|^\s*\*+(?!\/)/, '').replace(/\*\/\}?\s*$/, '');
    if (!isDirective(l) && isReason(inner)) return true;
    if (/\/\*/.test(l)) return false;
  }
  return false;
}

/**
 * Is there a reason on the lines above line `i` (0-based)? The line directly above is a comment
 * that says something, or a directive of any kind that carries its own reason, or a directive
 * whose own lines above have one: a run of directives shares one reason. In SQL, a run is
 * `-- squawk-ignore`, statement, `-- squawk-ignore`, statement, and a statement may span lines,
 * so the walk steps over code lines back to the previous directive (never past a blank line).
 */
function reasonAbove(lines, i, sql) {
  let j = i - 1;
  for (let hops = 0; j >= 0 && hops < 50; hops++) {
    const above = lines[j] ?? '';
    if (reasonCommentAt(lines, j)) return true;
    if (isDirective(above)) {
      if (directiveReason(above)) return true;
      j--;
      continue;
    }
    if (sql && above.trim() && !isCommentLine(above)) {
      let k = j - 1;
      while (k >= 0 && (lines[k] ?? '').trim() && !isCommentLine(lines[k]) && j - k < 50) k--;
      if (k >= 0 && isDirective(lines[k] ?? '')) {
        j = k;
        continue;
      }
    }
    return false;
  }
  return false;
}
const STRING = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const quotedStrings = (t) => [...t.matchAll(STRING)].map((q) => q[2]);
const stripStrings = (t) => t.replace(STRING, '$1$1');
/**
 * The argument text of the first call that starts at or after `from` in `text`, up to its
 * matching `)` (strings skipped), or to the end of `text` if it never closes.
 */
function callArgs(text, from) {
  const open = text.indexOf('(', from);
  if (open < 0) return '';
  let depth = 0;
  for (let k = open; k < text.length; k++) {
    const c = text[k];
    if (c === "'" || c === '"' || c === '`') {
      for (k++; k < text.length && text[k] !== c; k++) if (text[k] === '\\') k++;
    } else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return text.slice(open + 1, k);
  }
  return text.slice(open + 1);
}

/**
 * A skip's reason inside the call: Playwright's `test.skip(cond, 'why')` or `test.fixme(cond, 'why')`.
 * Only when the first argument is NOT a string: in `it.skip('renders the list', fn)` the string is
 * the test's title, not a reason. `call` is the line and the few lines after it (a wrapped call).
 */
function skipCallReason(call) {
  const m = SKIPPED.exec(stripStrings(call));
  if (!m) return false;
  const args = callArgs(call, m.index).trimStart();
  if (!args || /^['"`]/.test(args)) return false;
  return quotedStrings(args).some(isReason);
}

/** A trailing `// why` on a code line. */
const commentReason = (t) => {
  const m = /\/\/(.*)$|\/\*(.*?)\*\//.exec(stripStrings(t));
  return !!m && isReason(m[1] ?? m[2] ?? '');
};

/** Unquote a path git printed C-style ("a\tb"); core.quotePath=false leaves only odd bytes quoted. */
function unquote(p) {
  if (!p.startsWith('"')) return p;
  return JSON.parse(
    p.replace(/\\([0-7]{3})/g, (_, o) => `\\u00${parseInt(o, 8).toString(16).padStart(2, '0')}`),
  );
}

/** Parse a -U0 diff into added lines (with their new line number) and removed lines, per file. */
function parseDiff(text) {
  const files = new Map();
  let cur = null;
  let next = 0;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, ''); // a CRLF file: `.` does not match \r
    if (line.startsWith('diff --git ')) {
      cur = null;
      continue;
    }
    if (line.startsWith('--- ')) continue;
    if (line.startsWith('+++ ')) {
      const p = line.slice(4);
      if (p === '/dev/null') {
        cur = null;
        continue;
      }
      // git ends a `+++` path that holds a space with a TAB (so a trailing space stays visible).
      const path = unquote(p.replace(/\t$/, '')).replace(/^b\//, '');
      cur = { path, added: [], removed: [] };
      files.set(path, cur);
      continue;
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (h) {
      next = Number(h[1]);
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('+')) cur.added.push({ n: next++, text: line.slice(1) });
    else if (line.startsWith('-')) cur.removed.push(line.slice(1));
  }
  return files;
}

/** Removed lines of a file the diff deletes (its `+++` is /dev/null, so parseDiff drops them). */
function deletedFileLines(range, path) {
  return git('diff', '-U0', '--no-color', '--no-ext-diff', ...range, '--', path)
    .split('\n')
    .filter((l) => l.startsWith('-') && !l.startsWith('---'))
    .map((l) => l.slice(1));
}

export function holdTheBar({ base, committed = false, head = 'HEAD' } = {}) {
  // git prints paths from the top of the repository; read them from there too.
  process.chdir(git('rev-parse', '--show-toplevel').trim());
  const mergeBase = git('merge-base', base, head).trim();
  const range = committed ? [mergeBase, head] : [mergeBase];
  const read = (path) => {
    if (committed) {
      try {
        return execFileSync('git', ['show', `${head}:${path}`], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
          maxBuffer: 256 * 1024 * 1024,
        });
      } catch {
        return '';
      }
    }
    return existsSync(path) ? readFileSync(path, 'utf8') : '';
  };

  const fails = [];
  const warns = [];
  const add = (list, group, path, n, text) => list.push({ group, path, n, text });

  const diffArgs = ['diff', '-U0', '-M', '--no-color', '--no-ext-diff', ...range];
  const code = parseDiff(git(...diffArgs, '--', ...CODE_PATHSPECS, ...EXCLUDE));

  for (const { path, added } of code.values()) {
    if (added.length === 0) continue;
    const lines = read(path).split(/\r?\n/);
    const sql = path.endsWith('.sql');
    const isTest = TEST_FILE.test(path);
    for (const { n, text } of added) {
      // A directive inside a string (`"// @ts-ignore"`) is a mention: test the line without them.
      if (
        isDirective(stripStrings(text)) &&
        !directiveReason(text) &&
        !reasonAbove(lines, n - 1, sql)
      ) {
        add(fails, 'suppression', path, n, text);
      }
      // Calls, not mentions: a comment line, or the inside of a string, names a pattern harmlessly.
      if (isCommentLine(text)) continue;
      const bare = stripStrings(text);
      const reasoned = () => commentReason(text) || (n > 1 && reasonCommentAt(lines, n - 2));
      if (isTest && FOCUSED.test(bare)) add(fails, 'focused', path, n, text);
      else if (
        isTest &&
        SKIPPED.test(bare) &&
        !reasoned() &&
        !skipCallReason(lines.slice(n - 1, n + 5).join('\n'))
      ) {
        add(fails, 'skipped', path, n, text);
      }
      if (SWALLOWED.test(bare) && !reasoned()) add(fails, 'swallowed', path, n, text);
      else if (STUB.test(text)) add(warns, 'stub', path, n, text);
    }
  }

  // Tests: deleted files, a net drop in cases, fewer expect() in a file that stayed.
  const status = git('diff', '--name-status', '-M', '--no-color', ...range, '--')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'));
  let casesDelta = 0;
  const caseFiles = [];
  for (const [st, a, b] of status) {
    const path = st.startsWith('R') ? b : a;
    if (!TEST_FILE.test(path) || !/\.[cm]?[jt]sx?$/.test(path)) continue;
    if (st === 'D') {
      const gone = deletedFileLines(range, path);
      const cases = gone.filter((l) => TEST_CASE.test(l)).length;
      casesDelta -= cases;
      add(warns, 'deleted-test', path, 0, `${cases} test case(s) went with it`);
      continue;
    }
    const f = code.get(path);
    if (!f) continue;
    const plus = f.added.filter((l) => TEST_CASE.test(l.text)).length;
    const minus = f.removed.filter((l) => TEST_CASE.test(l)).length;
    casesDelta += plus - minus;
    if (plus < minus) caseFiles.push(`${path}: -${minus} / +${plus} test case(s)`);
    const ePlus = f.added.filter((l) => EXPECT.test(l.text)).length;
    const eMinus = f.removed.filter((l) => EXPECT.test(l)).length;
    if (st !== 'A' && eMinus > ePlus)
      add(warns, 'thinned', path, 0, `-${eMinus} / +${ePlus} expect()`);
  }
  if (casesDelta < 0) {
    add(
      warns,
      'fewer-cases',
      '',
      0,
      `${casesDelta} test case(s) net${caseFiles.length ? `: ${caseFiles.join('; ')}` : ''}`,
    );
  }

  const bar = git('diff', '--name-only', '--no-color', ...range, '--', ...BAR_PATHSPECS)
    .split('\n')
    .filter(Boolean);
  for (const path of bar) add(warns, 'bar', path, 0, '');

  return { fails, warns };
}

const HEADINGS = {
  suppression:
    'A checker was silenced with no reason (write why after the directive, or on the line directly above; a moved or re-indented line counts as added)',
  focused: 'A focused test (.only / fit / fdescribe) never ships',
  skipped:
    'A test was skipped with no reason (a comment on the line or above, or a reason string in the call)',
  swallowed: 'An error is swallowed (handle it, or say why inside the block: catch { /* why */ })',
  stub: '"Not implemented" was added: is the work finished?',
  'deleted-test':
    'A test file was deleted: say in the PR where its coverage went (moved? replaced? the code went too?)',
  'fewer-cases': 'The diff has fewer test cases than before: say in the PR why',
  thinned: 'Assertions were removed from a test that stayed: is the behaviour still asserted?',
  bar: 'The bar itself changed: confirm each is a tightening, or say in the PR why it loosens',
};

/** Workflow-command text: %, CR and LF are escaped, or a path or line could inject a command. */
const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escProp = (s) => esc(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

function report({ fails, warns }, baseLabel) {
  const ci = !!process.env.GITHUB_ACTIONS;
  const print = (list, mark, level) => {
    const groups = [...new Set(list.map((f) => f.group))];
    for (const g of groups) {
      console.log(`\n${mark} ${HEADINGS[g]}`);
      for (const f of list.filter((x) => x.group === g)) {
        const where = f.path ? `${f.path}${f.n ? `:${f.n}` : ''}` : '';
        // A path or line can hold CR or LF (a crafted file name): shown escaped, so no printed
        // line can start a workflow command.
        const shown = [where, f.text.trim()]
          .filter(Boolean)
          .join(': ')
          .replace(/[\r\n]/g, (c) => (c === '\n' ? '\\n' : '\\r'));
        console.log(`    ${shown}`);
        if (ci) {
          const props = f.path ? ` file=${escProp(f.path)}${f.n ? `,line=${f.n}` : ''}` : '';
          console.log(`::${level}${props}::${esc(`hold-the-bar: ${HEADINGS[g]}`)}`);
        }
      }
    }
  };
  print(fails, '✗', 'error');
  print(warns, '!', 'warning');
  if (warns.some((w) => w.group === 'bar' && w.path === 'AGENTS.md') && existsSync('AGENTS.md')) {
    const words = readFileSync('AGENTS.md', 'utf8').split(/\s+/).filter(Boolean).length;
    console.log(
      `  AGENTS.md is ${words} words (budget: 4,000 or fewer — docs/plans/dx-10-agents-md-diet.md)`,
    );
  }
  if (fails.length === 0) {
    console.log(
      `\n✓ hold-the-bar: no unexplained suppressions, focused or unexplained skipped tests, or swallowed errors in the diff vs ${baseLabel}` +
        (warns.length ? ` (${warns.length} warning(s) above for the PR to answer)` : ''),
    );
    return 0;
  }
  console.log(
    `\n${fails.length} failure(s). Each is fixed in the diff: add the reason, or remove the cause.`,
  );
  return 1;
}

const runAsScript = () => {
  try {
    return (
      !!process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
    );
  } catch {
    return false;
  }
};

if (runAsScript()) {
  const args = process.argv.slice(2);
  const committed = args.includes('--committed');
  const base = defaultBase(args.find((a) => !a.startsWith('--')));
  try {
    process.exitCode = report(holdTheBar({ base, committed }), base);
  } catch (err) {
    // Red, never a silent pass: a check that could not run has not checked anything.
    console.error(`hold-the-bar could not run against ${base}: ${err.message}`);
    process.exitCode = 2;
  }
}
