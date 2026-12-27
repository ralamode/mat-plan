#!/usr/bin/env node
// No Server Action escapes the boundary matrix (DX-21; docs/plans/dx-21-action-checker.md).
//
//   node .github/scripts/check-server-actions.mjs      # `pnpm server-actions:check`, CI's quality job
//
// Every registered action module is run through four boundary tests (apps/web/test/action-matrix.ts).
// This script fails when an action could exist where those tests do not look: a module nobody
// registered, an export form the matrix cannot read, or an import nobody pinned. Its list is
// apps/web/test/server-actions.json, read from the tree being checked, because main's list would be
// red on every pull request that adds a module; a change to the list is what waits for approval.
//
// 🔴 Everything here is a FORBID rule over raw text, never a REQUIRE rule. For a forbid rule, matching
// too much is the safe mistake: a comment that trips one is a false alarm, fixed by rewording it, and
// no comment or string can hide a real hit. Do not add a tokenizer (the parked plan's grew a new
// misread every round), and do not add a rule that looks for something that must be there: those are
// in apps/web/test/action-wiring.test.ts, on the compiler's syntax tree.
//
// Plain Node, no dependencies, and it starts only git: run-base-verifiers.sh runs main's copy against
// a pull request's tree, and passes a base commit this whole-tree check ignores. Failures name a
// JSON-quoted path, a line and a reason, never a line of the file. Changing the LIST'S SHAPE takes two
// pull requests, because main's copy reads the pull request's list.
//
// Exit 0: clean. 1: a finding. 2: git could not answer. Self-test: check-server-actions.test.sh.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LIST = 'apps/web/test/server-actions.json';
const DIRECTIVE = 'use server';
const SOURCE = /\.[cm]?[jt]sx?$/i;
/** Where the pinned NAMES matter as well as the specifier: the modules that read and write rows. */
const DATA_LAYER = /^(?:@\/lib\/dal|@mat-plan\/db)(?:\/|$)/;
/** The names `next build` looks for, any other spelling, and a folder of that name. Vitest reads none. */
const BABEL_CONFIG = /(?:^|\/)(?:\.babelrc[^/]*|babel\.config\.[^/]*)(?:\/|$)/i;

const findings = [];
const red = (path, line, reason) =>
  findings.push(`${JSON.stringify(path)}${line ? `:${line}` : ''}  ${reason}`);
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// ── The tree ─────────────────────────────────────────────────────────────────────────────────────
let top;
let records;
try {
  top = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).replace(
    /\n$/,
    '',
  );
  records = execFileSync('git', ['ls-files', '-s', '-z'], {
    cwd: top,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
} catch {
  console.error('Server Action check: git could not list the tree.');
  process.exit(2);
}

const texts = new Map();
for (const record of records) {
  // "<mode> <object> <stage>\t<path>"; a conflicted path repeats, once per stage.
  const path = record.slice(record.indexOf('\t') + 1);
  const mode = record.slice(0, 6);
  if (BABEL_CONFIG.test(path))
    red(path, 0, 'a Babel config: the build would rewrite the code, and the tests would not');
  if (mode === '120000') red(path, 0, 'a symbolic link: the file it names is not the one checked');
  else if (mode === '160000') red(path, 0, 'a submodule: its files are not checked');
  else if (SOURCE.test(path) && !texts.has(path)) {
    try {
      texts.set(path, readFileSync(join(top, path), 'utf8'));
    } catch {
      red(path, 0, 'a tracked source file that cannot be read');
    }
  }
}

// ── The list ─────────────────────────────────────────────────────────────────────────────────────
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');
const hasKeys = (v, keys) => isObject(v) && Object.keys(v).sort().join() === keys;

/** The list, or the reason it cannot be used. Node's own parse error quotes the input, so it is dropped. */
function readList() {
  let text;
  let list;
  try {
    text = readFileSync(join(top, LIST), 'utf8');
    list = JSON.parse(text);
  } catch {
    return 'cannot be read as JSON';
  }
  // A repeated key parses, and the last one wins without a word. Writing the parsed value back gives
  // the same text, spaces aside, only when nothing was dropped.
  if (JSON.stringify(list).replace(/\s/g, '') !== text.replace(/\s/g, ''))
    return 'holds a repeated key, or a string written with an escape';
  if (!hasKeys(list, 'mentions,modules') || !isStrings(list.mentions) || !isObject(list.modules))
    return 'must hold exactly "modules" (an object) and "mentions" (a list of paths)';
  const modules = Object.values(list.modules);
  if (modules.length === 0) return 'lists no modules';
  for (const pins of modules) {
    if (!hasKeys(pins, 'data,imports') || !isStrings(pins.imports) || !isObject(pins.data))
      return 'has a module that does not hold exactly "imports" (a list) and "data" (an object)';
    if (!Object.values(pins.data).every(isStrings)) return 'has a "data" entry that is not a list';
    if (pins.imports.some((s) => DATA_LAYER.test(s)))
      return 'has a data-layer import under "imports": it goes under "data", with its names';
    if (!Object.keys(pins.data).every((s) => DATA_LAYER.test(s)))
      return 'has an import under "data" that is not the data layer: it goes under "imports"';
  }
  return list;
}

const list = readList();
if (typeof list === 'string') {
  red(LIST, 0, list);
  finish();
}

// ── Every source file ────────────────────────────────────────────────────────────────────────────
/** `text` with JavaScript's string escapes decoded, everywhere: a spelling cannot hide a word. */
const decode = (text) =>
  text.replace(
    /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]+)\}|([0-7]{1,3})|(\r\n|[\n\r\u2028\u2029])|([^nrtbfv0-9xu]))/g,
    (all, x, u, brace, octal, newline, plain) => {
      const hex = x ?? u ?? brace;
      if (hex) return parseInt(hex, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(hex, 16)) : all;
      if (octal) return String.fromCharCode(parseInt(octal, 8));
      return newline ? '' : plain;
    },
  );
const count = (text) => text.split(DIRECTIVE).length - 1;

/** Ways to make the bundler register an action with no directive in sight. Built from parts, so this file passes. */
const BACK_DOORS = [
  'turbopack' + 'Loader',
  'private-next' + '-rsc-',
  '__next_internal' + '_action_entry_do_not_use__',
];

/**
 * The directive wherever one can stand: opening a file or a block, or after another statement or a
 * comment. Two spellings of the quote, matched to itself.
 */
const DIRECTIVE_POSITION = /(^|[\n\r\u2028\u2029{;]|\*\/)\s*(['"])use server\2/g;

const listed = new Set([...Object.keys(list.modules), ...list.mentions]);
const twins = new Map();
for (const [path, text] of texts) {
  const decoded = decode(text);
  if (count(text) !== count(decoded))
    red(
      path,
      0,
      'spells the directive with a string escape: the compiler reads it, a search does not',
    );
  if (/data:[^\s,'"`/]*\/[^\s,'"`]*script/i.test(decoded))
    red(
      path,
      0,
      'holds a script as a URL of the data scheme: the bundler compiles it, and nothing can read it',
    );
  if (BACK_DOORS.some((word) => decoded.includes(word)))
    red(path, 0, "holds one of the bundler's internal words for registering or loading an action");
  if (!/\.d\.[cm]?ts$/i.test(path)) {
    const stem = path.replace(SOURCE, '');
    const twin = twins.get(stem);
    if (twin)
      red(
        path,
        0,
        `differs from ${JSON.stringify(twin)} only in its extension: the bundler and the tests can load different ones`,
      );
    else twins.set(stem, path);
  }
  if (count(text) > 0 && !listed.has(path))
    red(path, lineAt(text, text.indexOf(DIRECTIVE)), `names the directive and is not in ${LIST}`);
}

for (const path of list.mentions) {
  const text = texts.get(path);
  if (text === undefined || count(text) === 0)
    red(path, 0, `is in ${LIST} → mentions and does not name the directive: drop it`);
  else
    for (const m of text.matchAll(DIRECTIVE_POSITION))
      red(
        path,
        lineAt(text, m.index + m[0].length),
        'is listed as a mention and holds a real directive',
      );
}
if (new Set(list.mentions).size !== list.mentions.length) red(LIST, 0, 'repeats a mention');

// ── Every registered module ──────────────────────────────────────────────────────────────────────
/** What can legally follow the keyword besides `async function`; anything else after it is prose. */
const EXPORT_FORM =
  /^\s*(?:[{=@/]|\*\s*(?:as\s+\S+\s+)?from\b|(?:default|const|let|var|function|class|async|type|interface|enum|abstract|declare|namespace|module|import)\b)/;

function checkExports(path, text) {
  for (const m of text.matchAll(/\bexport\b/g)) {
    const rest = text.slice(m.index);
    const startsLine = m.index === 0 || /[\n\r]/.test(text[m.index - 1]);
    if (startsLine && /^export async function [A-Za-z0-9_$]+[(<]/.test(rest)) continue;
    if (/^export (?:type|interface) [A-Za-z0-9_$]+/.test(rest)) continue;
    if (/^export async function`/.test(rest)) continue; // a docblock quoting the form
    if (EXPORT_FORM.test(rest.slice('export'.length)))
      red(
        path,
        lineAt(text, m.index),
        'an export that is not `async function <name>(` at the start of a line, or a declared type',
      );
  }
}

/**
 * An import clause as this repo writes one: names, braces, commas, one star. A comment or a quote in
 * it is red, so a statement cannot begin in a comment and swallow the next one.
 */
const CLAUSE = /^(type\s)?\s*(?:([\w$]+)\s*,?\s*)?(?:(\*\s*as\s+[\w$]+)|\{([\w$\s,]*)\})?\s*$/;

function checkImports(path, text, pins) {
  const statements = new Set();
  const found = new Map(); // specifier → the names it is imported for
  for (const m of text.matchAll(/^import\s([^;'"`]*?)\bfrom '([^'\n]+)';/gm)) {
    const line = lineAt(text, m.index);
    statements.add(m.index + m[0].lastIndexOf("from '"));
    const [, clause, spec] = m;
    const parts = clause.match(CLAUSE);
    if (!parts) {
      red(path, line, 'an import whose names cannot be read (a comment inside it?)');
      continue;
    }
    let [, typeOnly, name, star] = parts;
    const braces = parts[4];
    // `import type from '…'` is a default import of a value that is called `type`.
    if (typeOnly && !name && !star && braces === undefined) [typeOnly, name] = [undefined, 'type'];
    if (typeOnly) continue;
    const names = [];
    for (const item of (braces ?? '').split(',').map((s) => s.trim())) {
      if (!item) continue;
      const words = item.split(/\s+/);
      // `type X` and `type X as Y` are erased; `type as x` imports a value that is called `type`.
      if (words[0] === 'type' && words.length > 1 && words[1] !== 'as') continue;
      names.push(words[0]);
    }
    if (DATA_LAYER.test(spec) && (name || star))
      red(path, line, 'a star or default import of the data layer: import the names');
    if (!name && !star && names.length === 0 && braces?.trim()) continue; // every name was a type
    found.set(spec, [...(found.get(spec) ?? []), ...names]);
    if (!pins.imports.includes(spec) && !Object.hasOwn(pins.data, spec))
      red(path, line, `imports ${JSON.stringify(spec)}, which is not pinned in ${LIST}`);
    else if (Object.hasOwn(pins.data, spec))
      for (const n of names)
        if (!pins.data[spec].includes(n))
          red(
            path,
            line,
            `imports ${JSON.stringify(n)} from the data layer, which is not pinned in ${LIST}`,
          );
  }
  for (const spec of pins.imports)
    if (!found.has(spec)) red(path, 0, `no longer imports ${JSON.stringify(spec)}: drop its pin`);
  for (const [spec, names] of Object.entries(pins.data))
    for (const n of names.length ? names : [null])
      if (n === null || !found.get(spec)?.includes(n))
        red(
          path,
          0,
          `no longer imports ${JSON.stringify(n)} from ${JSON.stringify(spec)}: drop its pin`,
        );

  // Every `from '…'` or `from "…"` anywhere must be one of the statements above. A lookahead, so a
  // match that starts in a comment cannot swallow the next import.
  const FROM = /\bfrom(?=\s*(?:'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*"))/g;
  for (const m of text.matchAll(FROM))
    if (!statements.has(m.index))
      red(
        path,
        lineAt(text, m.index),
        "a `from` and a string that is not a plain `import … from '…';`",
      );
  const forbid = (re, reason) => {
    for (const m of text.matchAll(re)) red(path, lineAt(text, m.index), reason);
  };
  forbid(/\bimport\s*\(/g, 'a dynamic import');
  forbid(/\bimport\s*['"]/g, 'an import for its side effects');
  forbid(/\brequire\s*(?:\?\.\s*)?\(/g, 'a call to the CommonJS loader');
  forbid(
    /\b(?:import|from|require)\s*(?:\?\.\s*)?\/[*/]/g,
    'a comment between an import and its specifier',
  );
}

for (const [path, pins] of Object.entries(list.modules)) {
  const text = texts.get(path);
  if (text === undefined || count(text) === 0) {
    red(path, 0, `is in ${LIST} → modules and is not a tracked module: drop it`);
    continue;
  }
  const directives = [...text.matchAll(DIRECTIVE_POSITION)];
  if (!/^(['"])use server\1/.test(text) || directives.length !== 1)
    red(path, 0, 'must hold the directive exactly once, as the very first thing in the file');
  checkExports(path, text);
  checkImports(path, text, pins);
}
finish();

function finish() {
  if (findings.length === 0) {
    console.log(
      `Server Action check OK — ${texts.size} source files, ${Object.keys(list.modules).length} action modules, ` +
        `${list.mentions.length} mentions.`,
    );
    process.exit(0);
  }
  console.error(
    `Server Action check: ${findings.length} finding(s). These are text rules: if a comment trips one, reword it.\n` +
      findings.map((f) => `  ${f}`).join('\n') +
      '\nHow an action module is added: apps/web/app/p/[profileId]/mutating-actions.ts.',
  );
  process.exit(1);
}
