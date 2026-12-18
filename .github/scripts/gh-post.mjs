#!/usr/bin/env node
/**
 * Post text to a pull request or an issue, after checking the exact bytes that will be posted
 * (plan: docs/plans/dx-outbound-text-check.md). GitHub keeps every version of a public text, so the
 * checks run before `gh`, not after.
 *
 *   node <main checkout>/.github/scripts/gh-post.mjs <verb> …     with gh's own option names:
 *
 *   pr create · pr edit <n> · pr comment <n> · pr review <n>
 *   issue create · issue edit <n> · issue comment <n>
 *   comment-edit <comment id>      replaces one comment of this repository
 *   check                          runs the checks and posts nothing
 *
 * 1. The term scan (`scan-refs.mjs --text`), on the title and the body. A machine with no term list
 *    posts nothing: a person puts the list in place (docs/runbooks.md → "Scan every ref for personal
 *    data", step 1).
 * 2. The Mermaid check (`.github/mermaid-check`), when the body holds a fence. It never sees text the
 *    scan refused, because its report quotes the source. Its ~150 packages run under a person's
 *    account here, so the process may read its own folder and nothing else, and gets `PATH` alone.
 * 3. `gh`, with arguments built from the parsed values and the checked bytes on stdin.
 *
 * - **What it prints about a refused text** is line numbers and fixed words, never the text or an
 *   argument: a badly quoted title arrives as "an unexpected argument".
 * - **What is scanned** is the title and the body. Label, milestone and branch names are not.
 * - **Which list and which repository** come from this file's own place, not the caller's directory.
 * - **No setting skips a check**, and one replaces the list: `MAT_PLAN_PII_TERMS` (scan-refs.mjs).
 * - **What is not in VERBS is an error**: no merge, no approval, no label removal, and none of
 *   `--fill`, `--template`, `--editor`, `--web`, whose text is never seen here.
 * - Exit: 1 a check found something · 2 usage, or a check that could not run, and nothing was posted;
 *   also a `gh` that was killed, with a message that the text may be posted · otherwise gh's own.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { EXIT, git, mainCheckout, TEXT_CLEAN, TEXT_FOUND } from './scan-refs.mjs';

const HERE = dirname(realpathSync(fileURLToPath(import.meta.url)));
const MERMAID = join(HERE, '..', 'mermaid-check');
const FOUND = 1;
const STOPPED = 2;
const CHECK_TIMEOUT_MS = 30_000;
const MERMAID_SUMMARY = /^\d+ mermaid block\(s\), (\d+) failing$/;

/** A stop with its exit code. `message` is fixed text, or a check's own lines: never what was typed. */
class Stop extends Error {
  constructor(code, message) {
    super(message);
    this.exit = code;
  }
}

// ---------------------------------------------------------------- the verbs

const value = (short) => ({ type: 'string', short });
/** An option gh takes more than once; any other repeat is an error, not "the last one wins". */
const list = (short) => ({ type: 'string', short, many: true });
const flag = (short) => ({ type: 'boolean', short });

const BODY = { body: value('b'), 'body-file': value('F') };
const TEXT = { title: value('t'), ...BODY };
const REPO = { repo: value('R') };
const COMMENT = { ...BODY, 'edit-last': flag(), 'create-if-none': flag(), ...REPO };
const ISSUE_CREATE = {
  ...TEXT,
  label: list('l'),
  milestone: value('m'),
  assignee: list('a'),
  ...REPO,
};
const EDIT = {
  ...TEXT,
  'add-label': list(),
  milestone: value('m'),
  'add-assignee': list(),
  ...REPO,
};

/**
 * `needs`: the texts that must be given, because gh would prompt for a missing one, or post nothing.
 * `target`: the one positional. `oneOf`: exactly one of these flags.
 */
const VERBS = {
  'pr create': {
    options: {
      ...ISSUE_CREATE,
      base: value('B'),
      head: value('H'),
      draft: flag('d'),
      reviewer: list('r'),
    },
    needs: ['title', 'body'],
  },
  'pr edit': {
    target: 'number',
    options: { ...EDIT, base: value('B'), 'add-reviewer': list() },
    needs: [],
  },
  'pr comment': { target: 'number', options: COMMENT, needs: ['body'] },
  'pr review': {
    target: 'number',
    options: { ...BODY, comment: flag('c'), 'request-changes': flag('r'), ...REPO },
    needs: ['body'],
    oneOf: ['comment', 'request-changes'],
  },
  'issue create': { options: ISSUE_CREATE, needs: ['title', 'body'] },
  'issue edit': { target: 'number', options: EDIT, needs: [] },
  'issue comment': { target: 'number', options: COMMENT, needs: ['body'] },
  'comment-edit': { target: 'comment id', options: { ...BODY, ...REPO }, needs: ['body'] },
  check: { options: TEXT, needs: [] },
};

// ---------------------------------------------------------------- arguments

function usage(verb, why) {
  if (!verb)
    return new Stop(STOPPED, `${why}; nothing was posted. Verbs: ${Object.keys(VERBS).join(', ')}`);
  const { target, options } = VERBS[verb];
  const names = Object.entries(options).map(
    ([name, o]) => `${o.short ? `-${o.short}, ` : ''}--${name}${o.type === 'string' ? ' <…>' : ''}`,
  );
  return new Stop(
    STOPPED,
    `${why}; nothing was posted.\n  ${verb}${target ? ` <${target}>` : ''} takes: ${names.join(' · ')}`,
  );
}

/**
 * Each option in the `--name=value` form, read the way gh reads it: `parseArgs` alone refuses a value
 * that starts with `-` (a body that opens with a list item), and keeps the `=` of `-t=x`.
 */
function joinValues(verb, argv) {
  const { options } = VERBS[verb];
  const byShort = Object.fromEntries(
    Object.entries(options)
      .filter(([, o]) => o.short)
      .map(([name, o]) => [o.short, name]),
  );
  const out = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      i += 1;
      if (i >= argv.length) throw usage(verb, 'an option has no value');
      return argv[i];
    };
    if (arg === '--') return [...out, ...argv.slice(i)];
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      const takesValue = Object.hasOwn(options, name) && options[name].type === 'string';
      out.push(takesValue ? `${arg}=${next()}` : arg);
    } else if (arg.startsWith('-') && arg.length > 1) {
      // One word of short options: flags, then at most one option whose value is the rest of the word.
      for (let at = 1; at < arg.length; at += 1) {
        const name = byShort[arg[at]];
        if (!name) throw usage(verb, 'an option is not one this verb takes');
        if (options[name].type === 'boolean') {
          out.push(`--${name}`);
          continue;
        }
        const rest = arg.slice(at + 1);
        out.push(`--${name}=${rest ? rest.replace(/^=/, '') : next()}`);
        break;
      }
    } else out.push(arg);
  }
  return out;
}

function parse(argv) {
  // Word by word: "pr create" as one argument is not a verb, or the word after it would be lost.
  const verb = Object.keys(VERBS).find((v) => v.split(' ').every((word, i) => argv[i] === word));
  if (!verb) throw usage(null, 'the first words are not a verb of gh-post.mjs');
  const { options, target, needs, oneOf } = VERBS[verb];
  let parsed;
  try {
    parsed = parseArgs({
      args: joinValues(verb, argv.slice(verb.split(' ').length)),
      options: Object.fromEntries(
        Object.entries(options).map(([name, o]) => [name, { type: o.type, multiple: !!o.many }]),
      ),
      strict: true,
      allowPositionals: true,
      tokens: true,
    });
  } catch (e) {
    throw e instanceof Stop ? e : usage(verb, 'an option is not one this verb takes');
  }
  const { values, positionals, tokens } = parsed;
  const given = tokens.filter((t) => t.kind === 'option').map((t) => t.name);
  if (given.some((name, i) => !options[name].many && given.indexOf(name) !== i))
    throw usage(verb, 'an option that takes one value is given twice');
  if (positionals.length !== (target ? 1 : 0))
    throw usage(
      verb,
      target ? `exactly one ${target} is needed` : 'a word is not part of an option',
    );
  if (values.body !== undefined && values['body-file'] !== undefined)
    throw usage(verb, 'give --body or --body-file, not both');
  if (oneOf && oneOf.filter((name) => values[name]).length !== 1)
    throw usage(verb, `exactly one of --${oneOf.join(' and --')} is needed`);
  const hasBody = values.body !== undefined || values['body-file'] !== undefined;
  if (needs.includes('body') && !hasBody) throw usage(verb, 'a body is needed');
  if (needs.includes('title') && values.title === undefined) throw usage(verb, 'a title is needed');
  // gh opens its own prompts for an edit with nothing in it, and a check of nothing is not a pass.
  if (!given.some((name) => name !== 'repo')) throw usage(verb, 'there is nothing to do');
  return { verb, values, hasBody, positional: positionals[0] };
}

/** `owner/name` of the repository this file is in, from its `origin`. */
function thisRepo() {
  const url = git(['remote', 'get-url', 'origin'], { cwd: HERE }).out.trim();
  const m = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url);
  if (!m) throw new Stop(STOPPED, "this repository's origin is not on GitHub; nothing was posted");
  return m[1];
}

const sameRepo = (a, b) =>
  a.replace(/^(https:\/\/)?github\.com\//i, '').toLowerCase() === b.toLowerCase();

/** The number and repository `gh` gets. A URL keeps its repository: gh would read a bare number against the caller's. */
function resolveTarget({ verb, values, positional }) {
  const { target } = VERBS[verb];
  if (!target) return { repo: values.repo };
  if (/^[1-9][0-9]*$/.test(positional)) {
    if (target === 'number') return { number: positional, repo: values.repo };
    const here = thisRepo();
    if (values.repo !== undefined && !sameRepo(values.repo, here))
      throw usage(verb, 'this verb edits a comment of this repository only');
    return { number: positional, repo: here };
  }
  const url = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues)\/([1-9][0-9]*)$/i.exec(
    target === 'number' ? positional : '',
  );
  const here = url ? thisRepo() : null;
  if (!url || !sameRepo(url[1], here))
    throw usage(
      verb,
      target === 'number'
        ? "the target is not a number or this repository's pull request or issue URL"
        : 'the comment id is not a number',
    );
  if (values.repo !== undefined && !sameRepo(values.repo, here))
    throw usage(verb, 'the URL and --repo name two repositories');
  return { number: url[2], repo: `github.com/${here}` }; // the host too: GH_HOST would supply another
}

// ---------------------------------------------------------------- the text

/** The body's bytes, read once: what is checked is what `gh` gets, whatever happens to the file. */
function readBody(values) {
  if (values.body !== undefined) return Buffer.from(values.body, 'utf8');
  try {
    return readFileSync(values['body-file'] === '-' ? 0 : values['body-file']);
  } catch (e) {
    throw new Stop(STOPPED, `the body cannot be read (${codeOf(e)}); nothing was posted`);
  }
}

/** The checks read text and gh sends bytes, so bytes that are not exactly that text are refused. */
function decode(bytes) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Stop(STOPPED, 'the body is not valid UTF-8; nothing was posted');
  }
  if (text.includes('\0')) throw new Stop(STOPPED, 'the body holds a NUL; nothing was posted');
  if (!text.trim()) throw new Stop(STOPPED, 'the body is empty; nothing was posted');
  return text;
}

const codeOf = (e) => (/^[A-Z][A-Z0-9_]*$/.test(e?.code) ? e.code : 'no code');

// ---------------------------------------------------------------- the checks

const NO_LIST = `nothing was posted: this machine has no private-term list. A person puts it in place, in their own terminal: docs/runbooks.md → "Scan every ref for personal data", step 1. Do not create it from an agent session.`;

function scanTerms(texts) {
  const r = spawnSync(process.execPath, [join(HERE, 'scan-refs.mjs'), '--text'], {
    input: JSON.stringify(texts), // never an argument: `ps` shows those
    encoding: 'utf8',
    timeout: CHECK_TIMEOUT_MS,
    killSignal: 'SIGKILL',
  });
  // Exit 0 alone is not a pass: a scan that never ran its main() is silent and exits 0 too.
  if (r.status === EXIT.clean && r.stdout.trim() === TEXT_CLEAN) return;
  if (r.status === EXIT.noList) throw new Stop(STOPPED, NO_LIST);
  // Only the scan's own two shapes of line: a crash's stack trace is not one of them.
  const lines = (r.stderr ?? '')
    .split('\n')
    .filter((l) => /^(scan:refs: | {2}\[#\d+\] )/.test(l))
    .join('\n');
  if (r.status === EXIT.found && lines.startsWith(TEXT_FOUND))
    throw new Stop(
      FOUND,
      `${lines}\nnothing was posted. [#n] is a line of the private list. Reword the text lines named above; do not quote the term, or mention the hit, anywhere`,
    );
  throw new Stop(
    STOPPED,
    `${lines ? `${lines}\n` : ''}nothing was posted: the term scan could not run (${r.signal ?? codeOf(r.error ?? {})}, exit ${r.status})`,
  );
}

function checkMermaid(text) {
  const read = (path) => {
    try {
      return readFileSync(join(MERMAID, path));
    } catch {
      return null;
    }
  };
  const [wanted, installed] = [read('pnpm-lock.yaml'), read('node_modules/.pnpm/lock.yaml')];
  if (!wanted || !installed?.equals(wanted)) {
    const main = mainCheckout(HERE);
    throw new Stop(
      STOPPED,
      `nothing was posted: the Mermaid checker's packages beside this script are missing or out of date. They are installed in the main checkout only; run\n  pnpm --dir ${main}/.github/mermaid-check install --frozen-lockfile\nand post with ${main}/.github/scripts/gh-post.mjs`,
    );
  }
  const r = spawnSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${MERMAID}/*`, join(MERMAID, 'check-mermaid.mjs'), '--stdin'],
    {
      input: text,
      encoding: 'utf8',
      cwd: MERMAID,
      env: { PATH: process.env.PATH },
      timeout: CHECK_TIMEOUT_MS,
      killSignal: 'SIGKILL', // SIGTERM can be ignored, and spawnSync would then wait for ever
    },
  );
  const out = (r.stdout ?? '').trim();
  const failing = MERMAID_SUMMARY.exec(out.split('\n').at(-1))?.[1];
  if (r.status === 0 && failing === '0') return;
  // The scan has passed this text, so the checker's report may quote it.
  if (r.status === 1 && failing !== undefined)
    throw new Stop(FOUND, `${out}\nnothing was posted: fix the diagram named above`);
  throw new Stop(
    STOPPED,
    `${(r.stderr ?? '').trim().slice(0, 2000)}\nnothing was posted: the Mermaid check could not run (${r.signal ?? codeOf(r.error ?? {})}, exit ${r.status})`,
  );
}

// ---------------------------------------------------------------- gh

/** gh's arguments, built from the table and the parsed values: nothing typed passes through unread. */
function ghArgs({ verb, values, hasBody }, { number, repo }) {
  if (verb === 'comment-edit')
    return [
      ...['api', '--hostname', 'github.com'],
      ...['-X', 'PATCH', `repos/${repo}/issues/comments/${number}`],
      ...['-F', 'body=@-', '--jq', '.html_url'],
    ];
  const args = [...verb.split(' '), ...(number ? [number] : [])];
  for (const [name, o] of Object.entries(VERBS[verb].options)) {
    if (name === 'body' || name === 'body-file' || name === 'repo') continue;
    if (o.type === 'boolean') args.push(...(values[name] ? [`--${name}`] : []));
    else for (const v of [values[name] ?? []].flat()) args.push(`--${name}=${v}`);
  }
  if (repo !== undefined) args.push(`--repo=${repo}`);
  // Only with a body: on a title or label edit this would blank the description.
  if (hasBody) args.push('--body-file', '-');
  return args;
}

function main(argv) {
  const call = parse(argv);
  const { verb, values, hasBody } = call;
  const target = resolveTarget(call);
  if (values.title !== undefined && !values.title.trim())
    throw new Stop(STOPPED, 'the title is empty; nothing was posted');
  const bytes = hasBody ? readBody(values) : null;
  const text = bytes ? decode(bytes) : null;

  const texts = [];
  if (values.title !== undefined) texts.push({ where: 'title', text: values.title });
  if (text !== null) texts.push({ where: 'body', text });
  if (texts.length) scanTerms(texts);
  if (text !== null && /```|~~~/.test(text)) checkMermaid(text);

  if (verb === 'check') {
    process.stdout.write('gh-post: the checks pass; nothing was posted\n');
    return 0;
  }
  const r = spawnSync('gh', ghArgs(call, target), {
    input: bytes ?? undefined,
    stdio: [bytes ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
  if (r.error?.code === 'ENOENT') throw new Stop(STOPPED, 'gh is not on PATH; nothing was posted');
  if (r.status === null)
    throw new Stop(
      STOPPED,
      `gh did not finish (${r.signal ?? codeOf(r.error)}); check whether it posted before trying again`,
    );
  return r.status;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  process.exitCode = e instanceof Stop ? e.exit : STOPPED;
  process.stderr.write(
    `gh-post: ${e instanceof Stop ? e.message : `unexpected error (${codeOf(e)}); nothing was posted`}\n`,
  );
}
