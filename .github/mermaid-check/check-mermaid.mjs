#!/usr/bin/env node
// check-mermaid: parse every Mermaid block in markdown with the Mermaid version GitHub renders with
// (DX-20, docs/plans/dx-20-pr-mermaid-check.md), and check the contrast its styles set. Parse only:
// nothing is laid out or rendered, so a diagram that parses can still fail later in GitHub's renderer
// (rare; not caught).
//
//   node check-mermaid.mjs --event "$GITHUB_EVENT_PATH"   # CI: the PR description in the payload
//   node check-mermaid.mjs --file a.md [--file b.md …]    # local: any markdown, e.g.
//                                                         #   gh pr view <n> --json body -q .body > f
//   node check-mermaid.mjs --stdin < a.md                 # what .github/scripts/gh-post.mjs runs,
//                                                         #   under node --permission, no copy on disk
// Through `pnpm --dir .github/mermaid-check check --file <path>`, a relative path is read against the
// directory pnpm was called from (INIT_CWD), not the package's.
//
// Exit codes: 0 every block passes (or there are none) · 1 at least one block does not parse, or sets
//             a `fill` without a readable `color` (contrastProblems) ·
//             2 usage or payload error (a re-run attempt included, see below) · 3 the checker crashed
// (a rejected main(), an uncaught exception or an unhandled rejection). A crash has its own code so a
// broken install never reads as a broken diagram. Every third-party import is dynamic, inside main().
//
// The description is untrusted (any fork, any Dependabot release note). In CI the whole run, from
// before the first import to the end, sits inside one stop-commands window with a random token, so
// nothing a description, a parser message or third-party code prints can act as a workflow command;
// only the closing marker, the one numbers-only annotation and the summary come after it. What this
// script prints from a description also goes through clean().
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

// C0/C1 controls (keeping \t and \n) and every Bidi_Control character (U+061C, U+200E-200F,
// U+202A-202E, U+2066-2069): no terminal escapes, no reordering.
const UNSAFE =
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const clean = (s) => String(s).replace(UNSAFE, '');

// Mermaid's config for this check, set once. A block's %%{init}%% directive does not carry over to
// the next block: mermaid.parse() resets the config to this before applying a block's directives
// (mermaid 12.3.0, processAndSetConfigs).
const BASE_CONFIG = { startOnLoad: false, securityLevel: 'strict' };

const inActions = process.env.GITHUB_ACTIONS === 'true';
const token = randomUUID();
let windowOpen = false;
function openWindow() {
  if (inActions) {
    console.log(`::stop-commands::${token}`);
    windowOpen = true;
  }
}
function closeWindow() {
  if (windowOpen) {
    console.log(`::${token}::`);
    windowOpen = false;
  }
}

class UsageError extends Error {}

function readSources(argv, env) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        event: { type: 'string' },
        file: { type: 'string', multiple: true },
        stdin: { type: 'boolean' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (e) {
    throw new UsageError(e.message);
  }
  const files = values.file ?? [];
  const given = [values.event !== undefined, files.length > 0, values.stdin === true];
  if (given.filter(Boolean).length !== 1) {
    throw new UsageError(
      'give one of --event <payload.json>, --file <markdown> (repeatable) or --stdin',
    );
  }
  if (values.stdin) return [{ where: 'stdin', text: readFileSync(0, 'utf8') }];
  // pnpm runs a script in the package's directory; INIT_CWD is where it was called from.
  const base = env.npm_lifecycle_event === 'check' && env.INIT_CWD ? env.INIT_CWD : process.cwd();
  const read = (path) => {
    try {
      return readFileSync(resolve(base, path), 'utf8');
    } catch (e) {
      throw new UsageError(`cannot read ${path}: ${e.code ?? e.message}`);
    }
  };
  if (values.event === undefined) return files.map((f) => ({ where: f, text: read(f) }));

  // A re-run replays the payload of the original event, so re-running an old green run would
  // report green for a description that has since been edited into a broken one.
  if (Number(env.GITHUB_RUN_ATTEMPT ?? '1') > 1) {
    throw new UsageError(
      'a re-run replays the description as it was when the event fired; edit the description or push to re-check',
    );
  }
  let event;
  try {
    event = JSON.parse(read(values.event));
  } catch (e) {
    throw e instanceof UsageError ? e : new UsageError(`the payload is not JSON: ${e.message}`);
  }
  const pr = event?.pull_request;
  if (pr === null || typeof pr !== 'object' || !('body' in pr)) {
    throw new UsageError('the payload has no pull_request.body (not a pull_request event?)');
  }
  if (pr.body !== null && typeof pr.body !== 'string') {
    throw new UsageError('pull_request.body is neither a string nor null');
  }
  return [{ where: `PR #${Number(pr.number)} description`, text: pr.body ?? '' }];
}

/** Every fenced block whose info string's first word is `mermaid`, as CommonMark (and GitHub) sees it:
 *  the info string's backslash escapes and character references decoded (```&#109;ermaid is mermaid). */
function mermaidBlocks(md, text) {
  const lang = (t) => md.utils.unescapeAll(t.info).trim().split(/\s+/)[0];
  return md
    .parse(text, {}) // markdown-it normalises CR and CRLF itself
    .filter((t) => t.type === 'fence' && lang(t) === 'mermaid')
    .map((t) => ({ line: t.map[0] + 1, code: t.content.replace(/\n$/, '') }));
}

/** WCAG relative luminance of `#rgb` or `#rrggbb`; null for anything else (a name, rgb(), an alpha). */
function luminance(color) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const FILL = /(?:^|[\s,])fill\s*:\s*([^\s,]+)/gi;
const COLOR = /(?:^|[\s,])color\s*:\s*([^\s,]+)/gi;
/** The value a style statement ends up with for a property: the last one wins. */
const lastValue = (statement, property) => [...statement.matchAll(property)].at(-1)?.[1];

/**
 * AGENTS.md's rule: a `style` or `classDef` that sets `fill` also sets `color`, at least 4.5:1 against
 * it. Without `color`, GitHub's dark theme draws light text on a light fill. Any value counts as set;
 * the ratio is computed only when both are plain hex.
 */
function contrastProblems(code) {
  const problems = [];
  const statements = code
    .split('\n')
    .filter((l) => !l.trim().startsWith('%%'))
    .flatMap((l) => l.split(';'))
    .map((s) => s.trim())
    .filter((s) => /^(style|classDef)\s/.test(s));
  for (const s of statements) {
    const fill = lastValue(s, FILL);
    if (!fill || /^(none|transparent)$/i.test(fill)) continue; // the text sits on the theme's own page
    const color = lastValue(s, COLOR);
    if (!color) {
      problems.push(`"${s}" sets fill but no color; add color:#111827 (dark text) or color:#fff`);
      continue;
    }
    const [a, b] = [luminance(fill), luminance(color)];
    if (a === null || b === null) continue;
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) problems.push(`"${s}" has text at ${ratio.toFixed(2)}:1, below 4.5:1`);
  }
  return problems;
}

async function loadParser() {
  const { JSDOM } = await import('jsdom');
  // No runScripts, no resources, no url: the DOM exists only so DOMPurify (inside Mermaid) can run.
  const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
    pretendToBeVisual: true,
  });
  for (const k of [
    'window',
    'document',
    'navigator',
    'Element',
    'HTMLElement',
    'SVGElement',
    'DOMParser',
    'MutationObserver',
  ]) {
    if (!(k in globalThis)) {
      Object.defineProperty(globalThis, k, {
        value: k === 'window' ? window : window[k],
        configurable: true,
      });
    }
  }
  const mermaid = (await import('mermaid')).default;
  mermaid.initialize(BASE_CONFIG); // outside any per-block try: its failure is the checker's
  return mermaid;
}

async function main(argv, env) {
  const sources = readSources(argv, env);
  const { default: MarkdownIt } = await import('markdown-it');
  const md = new MarkdownIt('commonmark');
  const mermaid = await loadParser();

  const report = [];
  let blocks = 0;
  for (const { where, text } of sources) {
    let i = 0;
    for (const { line, code } of mermaidBlocks(md, text)) {
      i += 1;
      blocks += 1;
      let problems;
      try {
        await mermaid.parse(code);
        problems = contrastProblems(code);
      } catch (e) {
        problems = String(e?.message ?? e).split('\n');
      }
      if (problems.length > 0) {
        const first = code.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%')) ?? '';
        report.push(
          `FAIL  ${where}  block ${i} at line ${line} (${first.trim()})\n      ${problems.join('\n      ')}`,
        );
      }
    }
  }

  if (!crashed) for (const r of report) console.log(clean(r));
  return { blocks, failing: report.length };
}

// process.exitCode, never process.exit(): stdout to a pipe can be asynchronous (macOS), and exit()
// would cut off the report, the window's closing marker and the summary.
let crashed = false;
// After a crash nothing is trusted to finish in order, so the window is (re)opened and never closed:
// whatever still prints, the crash text or a report main() goes on to print, stays inside it. In CI
// the crash text goes to stdout, the same stream as the window's markers, so their order holds.
function crash(e) {
  process.exitCode = 3;
  // Once only: a second error (an EPIPE from writing the first to a closed pipe) would loop.
  if (crashed) return;
  crashed = true;
  if (!windowOpen) openWindow();
  const say = inActions ? console.log : console.error;
  say(`check-mermaid crashed: ${clean(e?.stack ?? e)}`);
}
process.on('uncaughtException', crash);
process.on('unhandledRejection', crash);

openWindow();
main(process.argv.slice(2), process.env).then(
  ({ blocks, failing }) => {
    if (crashed) return;
    closeWindow();
    if (inActions && failing > 0) {
      console.log(
        `::error::${failing} of ${blocks} Mermaid block(s) fail; the log above names each one`,
      );
    }
    console.log(`${blocks} mermaid block(s), ${failing} failing`);
    process.exitCode = failing > 0 ? 1 : 0;
  },
  (e) => {
    if (!(e instanceof UsageError)) return crash(e);
    console.error(`check-mermaid: ${clean(e.message)}`);
    process.exitCode = 2;
    closeWindow();
  },
);
