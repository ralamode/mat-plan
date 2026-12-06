#!/usr/bin/env node
// check-mermaid: parse every Mermaid block in markdown with the Mermaid version GitHub renders with
// (DX-20, docs/plans/dx-20-pr-mermaid-check.md). A syntax check: parse only, nothing is laid out or
// rendered, so a diagram that parses can still fail later in GitHub's renderer (rare; not caught).
//
//   node check-mermaid.mjs --event "$GITHUB_EVENT_PATH"   # CI: the PR description in the payload
//   node check-mermaid.mjs --file a.md [--file b.md …]    # local: any markdown, e.g.
//                                                         #   gh pr view <n> --json body -q .body > f
//
// Exit codes: 0 every block parses (or there are none) · 1 at least one block does not parse ·
//             2 usage or payload error (a re-run attempt included, see below) · 3 the checker crashed.
// A crash has its own code so a broken install never reads as a broken diagram.
//
// The description is untrusted (any fork, any Dependabot release note). Everything printed from it
// goes through clean(), and in CI the per-block report sits inside a stop-commands window with a
// random token, so no text from a description or a parser message can act as a workflow command.
// Every third-party import is dynamic, inside main(), so a missing package exits 3, not 1.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

// C0/C1 controls (keeping \t and \n) and every Bidi_Control character (U+061C, U+200E-200F,
// U+202A-202E, U+2066-2069): no terminal escapes, no reordering.
const UNSAFE =
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const clean = (s) => String(s).replace(UNSAFE, '');

// Mermaid's defaults for this check. Applied before EVERY block: a %%{init}%% directive in one block
// otherwise changes the global config the next block parses under (probed), and GitHub renders each
// block on its own.
const BASE_CONFIG = { startOnLoad: false, securityLevel: 'strict' };

class UsageError extends Error {}

function readSources(argv, env) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: { event: { type: 'string' }, file: { type: 'string', multiple: true } },
      strict: true,
      allowPositionals: false,
    }));
  } catch (e) {
    throw new UsageError(e.message);
  }
  const files = values.file ?? [];
  if (values.event === undefined && files.length === 0) {
    throw new UsageError('give --event <payload.json> or --file <markdown> (repeatable)');
  }
  if (values.event !== undefined && files.length > 0) {
    throw new UsageError('give --event or --file, not both');
  }
  const read = (path) => {
    try {
      return readFileSync(path, 'utf8');
    } catch (e) {
      throw new UsageError(`cannot read ${path}: ${e.code ?? e.message}`);
    }
  };
  if (values.event === undefined) return files.map((f) => ({ where: f, text: read(f) }));

  // A re-run replays the payload of the original event, so re-running an old green run would
  // report green for a description that has since been edited into a broken one.
  if (Number(env.GITHUB_RUN_ATTEMPT ?? '1') > 1) {
    throw new UsageError(
      'a re-run replays the description as it was when the event fired; edit the description to re-check',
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
    .parse(text.replace(/\r\n?/g, '\n'), {})
    .filter((t) => t.type === 'fence' && lang(t) === 'mermaid')
    .map((t) => ({ line: t.map[0] + 1, code: t.content.replace(/\n$/, '') }));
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
  return {
    // Outside the per-block try below: a failure here is the checker's, not the diagram's.
    reset: () => mermaid.initialize(BASE_CONFIG),
    parse: (code) => mermaid.parse(code),
  };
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
      mermaid.reset();
      try {
        await mermaid.parse(code);
      } catch (e) {
        const first = code.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%')) ?? '';
        const message = String(e?.message ?? e)
          .split('\n')
          .join('\n      ');
        report.push(
          `FAIL  ${where}  block ${i} at line ${line} (${first.trim()})\n      ${message}`,
        );
      }
    }
  }

  const inActions = env.GITHUB_ACTIONS === 'true';
  if (report.length > 0) {
    const token = randomUUID();
    if (inActions) console.log(`::stop-commands::${token}`);
    for (const r of report) console.log(clean(r));
    if (inActions) {
      console.log(`::${token}::`);
      console.log(
        `::error::${report.length} of ${blocks} Mermaid block(s) do not parse; the log above names each one`,
      );
    }
  }
  console.log(`${blocks} mermaid block(s), ${report.length} failing`);
  return report.length > 0 ? 1 : 0;
}

// process.exitCode, never process.exit(): stdout to a pipe can be asynchronous (macOS), and exit()
// would cut off the report, the window's closing marker and the summary.
main(process.argv.slice(2), process.env).then(
  (code) => {
    process.exitCode = code;
  },
  (e) => {
    if (e instanceof UsageError) {
      console.error(`check-mermaid: ${clean(e.message)}`);
      process.exitCode = 2;
      return;
    }
    console.error(`check-mermaid crashed: ${clean(e?.stack ?? e)}`);
    process.exitCode = 3;
  },
);
