#!/usr/bin/env node
/**
 * Scan every ref on the public remote for personal data (OSS-1 follow-up; plan:
 * docs/plans/oss-1-scan-every-ref.md; procedure: docs/runbooks.md → "Scan every ref for personal data").
 *
 *   pnpm scan:refs                 every branch, pull-request ref, tag, replaced head and public text
 *   pnpm scan:refs --sign-off      record today's refs and household terms as accepted (once)
 *   node scan-refs.mjs --push ...  the pre-push hook: only the objects the remote does not have yet
 *   node scan-refs.mjs --text      text about to be posted, as JSON on stdin (gh-post.mjs runs this)
 *
 * It runs on the machine that holds the term list, never in CI: Actions logs on this repo are public.
 *
 * - **The term list** is `.local-secrets/pii-terms.txt` under the MAIN checkout (so a worktree finds
 *   it), or the path in `MAT_PLAN_PII_TERMS`; mode 0600. Two classes, one term per line:
 *       [third-party]          must match nowhere
 *       [household]            may match only where the signed acceptance allows
 *       <term> | allow=<blob id>,<blob id>   blobs this term may match (a name that is a common word)
 *       <term> | author-ok                   a household term accepted as a commit author (Q1)
 *   A file git tracks, or would track, is refused. With no file, `--push` passes with one line and
 *   `--text` exits 4. `MAT_PLAN_PII_TERMS` naming a file that is not there is an error in every mode.
 * - **What it reads:** every object a walk reaches, once, through one `cat-file --batch` stream: each
 *   blob's text, each tree's entry NAMES (a blob or tree can sit under many names; `rev-list` reports
 *   one), each commit's message and people lines, each annotated tag. The walks are the refs, one per
 *   class, plus the heads a force-push replaced and the tips of deleted branches, fetched by id (they
 *   are on no ref, and GitHub still serves them). Then, through the API, every public text.
 * - **Matching:** NFKC, case-insensitive, a term's words with any whitespace between them; a term under
 *   four characters on word boundaries.
 * - **Nothing it prints or writes contains a term.** Only the untrusted values in a line (ref names,
 *   addresses, git's errors) are redacted, to `[#<line>]`; fixed text and object ids never are, so a
 *   gap cannot spell a term. A value that would still show one is withheld.
 * - **The mirror clone holds the data**, so it lives in a private temporary folder that is removed on
 *   exit, failure and every catchable signal; a folder a killed run left is removed by the next run.
 * - **Before any removal** it writes the ids of every failing match (blob, tree, commit, tag), the
 *   commits that introduced each, the refs that still reach them and the public text's addresses, to a
 *   NEW `.local-secrets/pii-scan-ids-<time>.json` each run: the proof by id needs the ids from before.
 * - **Household acceptance** (the plan's Q1), for the terms the sign-off recorded: objects reachable
 *   from the signed-off refs of THIS remote, or from a head replaced or deleted before the sign-off;
 *   pull-request text and activity-log branch names dated before it; author lines for signed
 *   `author-ok` terms. A match still present after the 2026-10-08 rename is listed on its own line.
 *   A third-party match is never accepted.
 * - **`--text`** reads `[{ "where": "title" | "body", "text": "…" }]`, finds the list from this file's
 *   own place (never the caller's directory or `GIT_DIR`), counts every match in both classes, and
 *   prints each term's list line, class and the text lines it is on. It never prints what it read, in
 *   an error included.
 * - Exit: 0 both classes hold · 1 a term matched where it may not · 2 could not scan · 3 clean but
 *   incomplete (`--no-api`, a text or replaced head it could not read) · 4 `--text` found no term
 *   list. Only 0 is a pass.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TERMS_FILE = '.local-secrets/pii-terms.txt';
export const SIGNOFF_FILE = '.local-secrets/pii-signoff.json';
const IDS_PREFIX = '.local-secrets/pii-scan-ids-';
/** The working tree's names were replaced on this date (docs/plan.md, OSS-1 follow-up 2). */
export const RENAME_DATE = '2026-10-08';
const AFTER_RENAME = `${RENAME_DATE}T23:59:59Z`;
const CLASSES = /** @type {const} */ (['third-party', 'household']);
const SHORT_TERM = 4;
const ZERO = /^0+$/;
const OID_RUN = /([0-9a-f]{40}(?:[0-9a-f]{24})?)/;
const TEMP_PREFIX = 'scan-refs-';
const NO_REF = 'commits on no ref';
export const EXIT = { clean: 0, found: 1, error: 2, incomplete: 3, noList: 4 };
/** What `--text` prints on a pass: gh-post.mjs posts only when it sees this line and exit 0. */
export const TEXT_CLEAN = 'scan:refs: the text carries no listed term';
/** Its first line when it found one. */
export const TEXT_FOUND = 'scan:refs: the text carries a listed term';
/** The only names `--text` takes for a text, so a caller cannot make it print one. */
const TEXT_PLACES = ['title', 'body'];
const API_TIMEOUT_MS = 60_000;

/** A refusal or failure. `message` is fixed text; `detail` is untrusted and printed redacted. */
class ScanError extends Error {
  constructor(message, detail = '') {
    super(message);
    this.detail = detail;
  }
}

// ---------------------------------------------------------------- terms, redaction, output

let TERMS =
  /** @type {{line:number, cls:string, text:string, norm:string, re:RegExp|null, allow:Set<string>, authorOk:boolean, allowed:number}[]} */ ([]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.normalize('NFKC').toLowerCase();
const when = (s) => (s ? Date.parse(s) : NaN);
/** A term's words, escaped, with any run of whitespace between them (a wrapped or double-spaced name). */
const termBody = (t) => t.norm.split(/\s+/u).map(escapeRe).join('\\s+');
const termRe = (t, flags) =>
  t.text.length < SHORT_TERM
    ? new RegExp(`(?<![\\p{L}\\p{N}])${termBody(t)}(?![\\p{L}\\p{N}])`, flags)
    : new RegExp(termBody(t), flags);
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
/** What the sign-off signs for one term: its class, its text and its options. */
export const digest = (t) =>
  sha256(`${t.cls}\n${t.norm}\n${t.authorOk ? 'author-ok' : ''}\n${[...t.allow].sort().join(',')}`);
/** A ref name or remote in the sign-off: a digest, so no name is stored and line numbers can move. */
const nameKey = (s) => sha256(`name\n${s}`);
/** A remote address without any user or token in it (up to the last `@` before the path). */
const bareRemote = (s) => String(s).replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, '$1');
/** One remote, however it is written: host and path, lower-cased host, no user, no `.git`. */
const remoteId = (s) => {
  const b = bareRemote(s).trim();
  const ssh = /^[^/@:]+@([^:/]+):(.+)$/.exec(b); // git@github.com:owner/repo
  const url = /^[a-z][a-z0-9+.-]*:\/\/([^/]*)(\/.*)?$/i.exec(b);
  const [host, path] = ssh ? [ssh[1], ssh[2]] : url ? [url[1], url[2] ?? ''] : ['', b];
  return `${host.toLowerCase()}/${path
    .replace(/^\/+/, '')
    .replace(/\.git\/?$/, '')
    .replace(/\/+$/, '')}`;
};

/**
 * An untrusted value with every term replaced by `[#<line>]` (the same matching as the scan, longest
 * first), object ids left alone. If a term still shows, the value is withheld.
 */
export function redact(value) {
  const parts = String(value).normalize('NFKC').split(OID_RUN);
  const out = parts
    .map((p, i) =>
      i % 2
        ? p
        : [...TERMS]
            .sort((a, b) => b.text.length - a.text.length)
            .reduce((acc, t) => acc.replace(termRe(t, 'giu'), `[#${t.line}]`), p),
    )
    .join('');
  const rest = out
    .split(OID_RUN)
    .filter((_p, i) => i % 2 === 0)
    .join(' ');
  // Each run of %XX on its own, twice (a double-encoded value): one bad escape spoils nothing else.
  const decodeRuns = (v) =>
    v.replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
      try {
        return decodeURIComponent(run);
      } catch {
        return Buffer.from(run.replaceAll('%', ''), 'hex').toString('latin1');
      }
    });
  const decoded = decodeRuns(decodeRuns(rest));
  return termsIn(rest).length ||
    termsIn(decoded).length ||
    termsIn(decoded.replace(/[+_.-]/g, ' ')).length
    ? '(withheld)'
    : out;
}
/** Marks a value this script composed from fixed words, numbers and ids: printed as it is. */
const T = (s) => ({ trusted: String(s) });
/** A line: fixed text and `T()` values as written, every other value redacted. A tagged template. */
const line = (strings, ...values) =>
  strings.reduce(
    (acc, s, i) => acc + s + (i < values.length ? (values[i]?.trusted ?? redact(values[i])) : ''),
    '',
  );
let quietPipe = false;
const say = (strings = [''], ...values) => {
  if (!quietPipe) process.stdout.write(`${line(strings, ...values)}\n`);
};
const warn = (strings, ...values) => process.stderr.write(`${line(strings, ...values)}\n`);

export function parseTerms(text) {
  const terms = [];
  let cls = null;
  text.split('\n').forEach((raw, i) => {
    const lineNo = i + 1;
    const t = raw.trim();
    if (!t || t.startsWith('#')) return;
    const section = /^\[(.+)\]$/.exec(t);
    if (section) {
      if (!CLASSES.includes(section[1]))
        throw new ScanError(`term list line ${lineNo}: unknown class`);
      cls = section[1];
      return;
    }
    if (!cls) throw new ScanError(`term list line ${lineNo}: a term before any [class] line`);
    const [termPart, ...opts] = t.split('|').map((p) => p.trim());
    if (termPart.length < 2)
      throw new ScanError(`term list line ${lineNo}: a term needs two characters or more`);
    const allow = new Set();
    let authorOk = false;
    for (const o of opts) {
      const m = /^allow=([0-9a-f,\s]+)$/i.exec(o);
      if (m) {
        m[1]
          .split(',')
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
          .forEach((x) => allow.add(x));
      } else if (o === 'author-ok' && cls === 'household') authorOk = true;
      else
        throw new ScanError(
          `term list line ${lineNo}: unknown option (allow=<blob ids>; author-ok on a household term)`,
        );
    }
    terms.push({
      line: lineNo,
      cls,
      text: termPart,
      norm: norm(termPart),
      re: null,
      allow,
      authorOk,
      allowed: 0,
    });
  });
  if (!terms.length) throw new ScanError('the term list holds no terms');
  for (const t of terms) t.re = termRe(t, 'u');
  return terms;
}

/** The terms found in `text`; `oid` applies the per-term allow-list (and counts what it let through). */
function termsIn(text, oid) {
  const n = norm(text);
  const hits = [];
  for (const t of TERMS) {
    if (!t.re.test(n)) continue;
    if (oid && t.allow.has(oid)) t.allowed += 1;
    else hits.push(t);
  }
  return hits;
}

/** Q1 accepts the maintainer's commit author: a household term marked `author-ok`, in a people line. */
const isPeopleOk = (m) =>
  m.where === 'author' && m.term.cls === 'household' && m.term.authorOk && !m.term.unsigned;

// ---------------------------------------------------------------- git

/** A child git's environment without any GIT_* variable (docs/lessons.md: a hook exports GIT_DIR). */
const cleanEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

export function git(args, { cwd, input, env = cleanEnv(), allowFail = false } = {}) {
  const r = spawnSync('git', args, { cwd, input, env, maxBuffer: 1 << 30 });
  if (r.error) throw new ScanError('git could not start', r.error.message);
  if (r.status !== 0 && !allowFail) {
    const verb =
      args.find((a, i) => /^[a-z][a-z-]*$/.test(a) && args[i - 1] !== '--git-dir') ?? 'command';
    throw new ScanError(`git ${verb} failed`, r.stderr.toString().trim().split('\n').pop());
  }
  return { ok: r.status === 0, out: r.stdout.toString('utf8') };
}

const insideWorkTree = (dir) => {
  const r = git(['rev-parse', '--is-inside-work-tree'], { cwd: dir, allowFail: true });
  return r.ok && r.out.trim() === 'true';
};

/**
 * Throws unless `file` is outside every work tree, or inside one that neither tracks nor would track
 * it. Symlinks are resolved first, so a link cannot point the check at another place.
 */
export function assertUntracked(file) {
  let real;
  try {
    real = realpathSync(file);
  } catch {
    try {
      real = join(realpathSync(dirname(file)), basename(file));
    } catch {
      return; // the folder does not exist: nothing can track it
    }
  }
  const dir = dirname(real);
  if (!insideWorkTree(dir)) return;
  const tracked = git(['ls-files', '--error-unmatch', '--', basename(real)], {
    cwd: dir,
    allowFail: true,
  });
  const ignored = git(['check-ignore', '-q', '--no-index', '--', basename(real)], {
    cwd: dir,
    allowFail: true,
  });
  if (tracked.ok || !ignored.ok) {
    throw new ScanError(
      'a term-list or record file is in a work tree that tracks it or does not ignore it; refusing',
    );
  }
}

export function mainCheckout(cwd, env) {
  return dirname(
    git(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, env }).out.trim(),
  );
}

/**
 * Streams `git cat-file --batch` over `oids`, calling `each(oid, type, buf)` once per object. A missing
 * object, a short read or a count that does not add up is an error, never a silent skip.
 */
function readObjects(gitDir, oids, each, env = cleanEnv()) {
  if (!oids.length) return Promise.resolve();
  return new Promise((ok, fail) => {
    const p = spawn('git', ['--git-dir', gitDir, 'cat-file', '--batch'], { env });
    let chunks = [];
    let have = 0;
    let want = null;
    let seen = 0;
    let failed = false;
    const bail = (e) => {
      if (failed) return;
      failed = true;
      p.kill();
      fail(
        e instanceof ScanError
          ? e
          : new ScanError('reading objects failed', e?.message ?? String(e)),
      );
    };
    const take = (n) => {
      const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
      chunks = all.length > n ? [all.subarray(n)] : [];
      have = all.length - n;
      return all.subarray(0, n);
    };
    p.stdout.on('data', (chunk) => {
      if (failed) return;
      chunks.push(chunk);
      have += chunk.length;
      try {
        for (;;) {
          if (!want) {
            const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
            chunks = all.length ? [all] : [];
            const nl = all.indexOf(10);
            if (nl < 0) return;
            const [oid, type, size] = take(nl + 1)
              .subarray(0, nl)
              .toString()
              .split(' ');
            if (type === 'missing' || !/^\d+$/.test(size ?? ''))
              throw new ScanError('an object is missing', oid);
            want = { oid, type, size: Number(size) };
          }
          if (have < want.size + 1) return;
          const body = take(want.size + 1);
          if (body[want.size] !== 10) throw new ScanError('cat-file output is out of step');
          each(want.oid, want.type, body.subarray(0, want.size));
          seen += 1;
          want = null;
        }
      } catch (e) {
        bail(e);
      }
    });
    p.stdin.on('error', bail);
    p.on('error', bail);
    p.on('close', (code) => {
      if (failed) return;
      if (code !== 0) bail(new ScanError('git cat-file failed'));
      else if (seen !== oids.length) bail(new ScanError(`read ${seen} of ${oids.length} objects`));
      else ok();
    });
    p.stdin.end(oids.join('\n') + '\n');
  });
}

/** Tree entries are `<mode> <name>\0<20-byte oid>`, repeated. Yields [name, oid]. */
function* treeEntries(buf) {
  let i = 0;
  while (i < buf.length) {
    const sp = buf.indexOf(32, i);
    const nul = buf.indexOf(0, sp);
    if (sp < 0 || nul < 0 || nul + 21 > buf.length)
      throw new ScanError('a tree object did not parse');
    yield [
      buf.subarray(sp + 1, nul).toString('utf8'),
      buf.subarray(nul + 1, nul + 21).toString('hex'),
    ];
    i = nul + 21;
  }
}

/**
 * Splits a commit or tag into its people lines, its date and the rest: every header but the ids
 * (`tree`, `parent`, `object`, `type`) and the signatures (`gpgsig*`, and the armoured block inside a
 * `mergetag`, whose tag text is kept), then the message. Base64 matches short names at random, so a
 * signature is not text; a signed tag's signature at the end of its message is cut too. Read both as
 * the `encoding` header says and as UTF-8, so a wrong label hides nothing.
 */
const ID_HEADERS = /^(tree|parent|object|type) /;
// A whole-line BEGIN..END block whose every line is base64: anything else between them is text.
const ARMOUR =
  /^-----BEGIN [A-Z ]+SIGNATURE-----\n(?:[A-Za-z0-9+/=]*\n)*-----END [A-Z ]+SIGNATURE-----$/gm;
function splitHeaders(buf) {
  const raw = buf.toString('latin1');
  const end = raw.indexOf('\n\n');
  const head = end < 0 ? raw : raw.slice(0, end);
  const enc = /^encoding (.+)$/m.exec(head)?.[1]?.trim();
  const readings = [(b) => b.toString('utf8')];
  try {
    if (enc) {
      const d = new TextDecoder(enc);
      readings.push((b) => d.decode(b));
    }
  } catch {
    // an encoding Node does not know: the UTF-8 reading stands
  }
  const people = [];
  const rest = [];
  let date = null;
  for (const decode of readings) {
    let inSig = false;
    for (const l of decode(buf.subarray(0, end < 0 ? buf.length : end)).split('\n')) {
      if (l.startsWith(' ')) {
        if (!inSig) rest.push(l.slice(1));
        continue;
      }
      inSig = /^gpgsig/.test(l);
      if (inSig || ID_HEADERS.test(l)) continue;
      const m = /^(author|committer|tagger) (.*) (\d+) [+-]\d{4}$/.exec(l);
      if (m) {
        people.push(m[2]);
        if (m[1] !== 'author') date = new Date(Number(m[3]) * 1000).toISOString();
      } else if (/^(author|committer|tagger) /.test(l)) people.push(l);
      else rest.push(l);
    }
    if (end >= 0) rest.push(decode(buf.subarray(end + 2)));
  }
  return {
    people: people.join('\n'),
    date,
    rest: rest.join('\n').replace(ARMOUR, ''),
  };
}

/** A blob's text: UTF-16 when it opens with a byte-order mark, else UTF-8; null when binary. */
function blobText(buf) {
  if (
    buf.length >= 2 &&
    ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))
  ) {
    const even = buf.subarray(0, buf.length - (buf.length % 2));
    return buf[0] === 0xff
      ? even.toString('utf16le')
      : Buffer.from(even).swap16().toString('utf16le');
  }
  return buf.subarray(0, 8000).includes(0) ? null : buf.toString('utf8');
}

// ---------------------------------------------------------------- the walk

const refClass = (ref) =>
  ref.startsWith('refs/heads/')
    ? 'branches'
    : ref.startsWith('refs/pull/')
      ? 'pull requests'
      : ref.startsWith('refs/tags/')
        ? 'tags'
        : 'other refs';

/** One `rev-list --stdin` input per ref class: the walk the plan asks for (one per class, not one of all). */
const walksOf = (refs) => {
  const walks = new Map();
  for (const r of refs)
    walks.set(refClass(r.name), [...(walks.get(refClass(r.name)) ?? []), r.oid]);
  return walks;
};

const objectsOf = (gitDir, lines, env) =>
  git(['--git-dir', gitDir, 'rev-list', '--objects', '--no-object-names', '--stdin'], {
    input: lines.join('\n') + '\n',
    env,
  })
    .out.split('\n')
    .filter(Boolean);

/**
 * Every object the walks reach, each read once. `walks` maps a class name to `rev-list --stdin` lines.
 * Returns the matches and the binary blobs left unread (by class and by extension). `dates` adds, for
 * each matched blob or tree, the commits that introduced it and the earliest date.
 */
async function scanObjects(
  gitDir,
  walks,
  { accepted = new Set(), dates = true, env = cleanEnv(), tips = [] } = {},
) {
  const classesOf = new Map(); // oid → Set<class>
  for (const [cls, lines] of walks) {
    for (const oid of objectsOf(gitDir, lines, env)) {
      if (!classesOf.has(oid)) classesOf.set(oid, new Set());
      classesOf.get(oid).add(cls);
    }
  }
  const classes = (oid) => [...(classesOf.get(oid) ?? [])];
  const matches = [];
  const add = (m) =>
    matches.push({ refClasses: classes(m.id), accepted: accepted.has(m.id), ...m });
  const binary = [];
  const extOf = new Map();
  const rootOf = new Map(); // root tree → commits
  const seenPath = new Set();
  const commitDate = new Map();

  await readObjects(
    gitDir,
    [...classesOf.keys()],
    (oid, type, buf) => {
      if (type === 'blob') {
        const text = blobText(buf);
        if (text === null) binary.push(oid);
        else
          for (const t of termsIn(text, oid))
            add({ where: 'file content', kind: 'blob', term: t, id: oid });
      } else if (type === 'tree') {
        for (const [name, child] of treeEntries(buf)) {
          if (!extOf.has(child)) extOf.set(child, extname(name).toLowerCase() || '(none)');
          for (const t of termsIn(name)) {
            if (seenPath.has(`${oid}:${t.line}`)) continue;
            seenPath.add(`${oid}:${t.line}`);
            add({ where: 'path', kind: 'tree', term: t, id: oid });
          }
        }
      } else if (type === 'commit' || type === 'tag') {
        const text = buf.toString('latin1');
        const { people, date, rest } = splitHeaders(buf);
        const commits = type === 'commit' ? [oid] : [];
        if (type === 'commit') {
          const tree = /^tree ([0-9a-f]+)/.exec(text)?.[1];
          if (tree) rootOf.set(tree, [...(rootOf.get(tree) ?? []), oid]);
          commitDate.set(oid, date);
        }
        for (const t of termsIn(rest))
          add({ where: `${type} message`, kind: type, term: t, id: oid, date, commits });
        for (const t of termsIn(people)) {
          const m = { where: 'author', kind: type, term: t, id: oid, date, commits };
          add({ ...m, accepted: isPeopleOk(m) });
        }
      }
    },
    env,
  );

  const unread = { byClass: {}, byExt: {} };
  for (const oid of binary) {
    for (const c of classes(oid)) unread.byClass[c] = (unread.byClass[c] ?? 0) + 1;
    const ext = extOf.get(oid) ?? '(none)';
    unread.byExt[ext] = (unread.byExt[ext] ?? 0) + 1;
  }

  // For every matched blob or tree: the commits that introduced it, and the earliest date (one pass).
  const want = new Set(
    matches.filter((m) => m.kind === 'blob' || m.kind === 'tree').map((m) => m.id),
  );
  const introducedBy = new Map();
  const note = (oid, h, d) => {
    if (!introducedBy.has(oid)) introducedBy.set(oid, new Map());
    introducedBy.get(oid).set(h, d);
  };
  if (dates && want.size) {
    let current = null;
    const raw = git(
      [
        '--git-dir',
        gitDir,
        'log',
        '--all',
        '--stdin',
        '--root',
        '-m',
        '-t',
        '--no-renames',
        '--raw',
        '--no-abbrev',
        '--format=%x01%H %ct',
      ],
      { env, input: tips.join('\n') + '\n' },
    ).out;
    for (const l of raw.split('\n')) {
      if (l.startsWith('\x01')) {
        const [h, ct] = l.slice(1).split(' ');
        current = { h, d: new Date(Number(ct) * 1000).toISOString() };
      } else if (l.startsWith(':') && current) {
        const dst = l.split(' ')[3];
        if (want.has(dst)) note(dst, current.h, current.d);
      }
    }
    for (const oid of want) for (const h of rootOf.get(oid) ?? []) note(oid, h, commitDate.get(h));
  }
  for (const m of matches) {
    const intro = introducedBy.get(m.id);
    if (!intro) continue;
    m.commits = [...intro.keys()];
    m.date = [...intro.values()].filter(Boolean).sort((a, b) => when(a) - when(b))[0] ?? m.date;
  }
  return { matches, unread };
}

// ---------------------------------------------------------------- the GitHub API

async function apiFetch(url, token, init = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        ...init.headers,
      },
    });
    const throttled =
      res.status === 429 ||
      (res.status === 403 &&
        (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')));
    if (throttled && attempt < 3) {
      await waitOut(res);
      continue;
    }
    if (!res.ok && !(init.allow ?? []).includes(res.status)) {
      throw new ScanError(`the API answered ${res.status}`, new URL(url).pathname);
    }
    return res;
  }
}

async function waitOut(res) {
  const after = res?.headers.get('retry-after');
  const reset = Number(res?.headers.get('x-ratelimit-reset') ?? 0) * 1000;
  const wait = Math.min(
    after ? Number(after) * 1000 : Math.max(reset - Date.now(), 60_000),
    3_600_000,
  );
  warn`rate limited; waiting ${Math.ceil(wait / 1000)}s`;
  await new Promise((r) => setTimeout(r, wait));
}

async function paged(base, path, token) {
  const items = [];
  let url = `${base}${path}${path.includes('?') ? '&' : '?'}per_page=100`;
  while (url) {
    const res = await apiFetch(url, token);
    const body = await res.json();
    items.push(...(Array.isArray(body) ? body : [body]));
    url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '')?.[1] ?? null;
  }
  return items;
}

async function graphql(base, token, query, variables) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await apiFetch(`${base}/graphql`, token, {
      method: 'POST',
      body: JSON.stringify({ query, variables }),
    });
    const body = await res.json();
    if (body.errors?.some((e) => e.type === 'RATE_LIMITED') && attempt < 3) {
      await waitOut(null);
      continue;
    }
    return body;
  }
}

const numberFrom = (u) => Number(/\/(\d+)$/.exec(u ?? '')?.[1] ?? NaN);
const EDITS =
  'userContentEdits(first:100, after:$after){totalCount pageInfo{hasNextPage endCursor} nodes{diff editedAt}}';

/**
 * Every public text: each pull request's and issue's title, description and comments, its branch
 * names, every review and review comment with the lines it quotes, every commit comment, the labels,
 * milestones and repository description, and each comment-like text's edit history. The text is
 * fetched and matched here: no term is sent. Also returns the heads replaced by a force-push and the
 * tips of deleted branches, for the git walk. `incomplete` counts what could not be read.
 */
async function fetchPublic(base, repo, token) {
  const texts = [];
  let incomplete = 0;
  const push = (kind, item, text, extra = {}) =>
    texts.push({
      kind,
      url: item.html_url ?? item.url,
      date: item.created_at ?? item.submitted_at,
      nodeId: item.node_id,
      text: text ?? '',
      edits: true,
      ...extra,
    });

  const issues = await paged(base, `/repos/${repo}/issues?state=all`, token);
  const isPr = new Set(issues.filter((i) => i.pull_request).map((i) => i.number));
  // A title's edits have no history: date it by the item's last update, which only errs late. The
  // body is dated by its creation; an edit to it dates it later, through its edit history.
  for (const i of issues) {
    const kind = isPr.has(i.number) ? 'pull request' : 'issue';
    const extra = { pr: isPr.has(i.number), number: i.number };
    push(`${kind} title`, i, i.title, {
      ...extra,
      date: i.updated_at ?? i.created_at,
      edits: false,
    });
    push(kind, i, i.body, { ...extra, date: i.created_at });
  }
  warn`public text: ${issues.length} pull requests and issues`;
  const pulls = await paged(base, `/repos/${repo}/pulls?state=all`, token);
  for (const p of pulls) {
    push(
      'pull request branch names',
      p,
      `${p.head?.ref ?? ''}\n${p.head?.label ?? ''}\n${p.base?.ref ?? ''}`,
      { pr: true, number: p.number, edits: false },
    );
  }
  for (const c of await paged(base, `/repos/${repo}/issues/comments`, token)) {
    const n = numberFrom(c.issue_url);
    push(isPr.has(n) ? 'pull request comment' : 'issue comment', c, c.body, {
      pr: isPr.has(n),
      number: n,
    });
  }
  for (const c of await paged(base, `/repos/${repo}/pulls/comments`, token)) {
    push('review comment', c, `${c.path ?? ''}\n${c.diff_hunk ?? ''}\n${c.body ?? ''}`, {
      pr: true,
      number: numberFrom(c.pull_request_url),
    });
  }
  for (const c of await paged(base, `/repos/${repo}/comments`, token))
    push('commit comment', c, `${c.path ?? ''}\n${c.body ?? ''}`, { pr: false });
  const prs = [...isPr];
  for (const [k, n] of prs.entries()) {
    for (const r of await paged(base, `/repos/${repo}/pulls/${n}/reviews`, token))
      push('review', r, r.body, { pr: true, number: n });
    if ((k + 1) % 100 === 0) warn`public text: reviews of ${k + 1}/${prs.length} pull requests`;
  }
  for (const l of await paged(base, `/repos/${repo}/labels`, token))
    push(
      'label',
      { url: `${base}/repos/${repo}/labels (one of them)` },
      `${l.name ?? ''}\n${l.description ?? ''}`,
      { pr: false, edits: false },
    );
  for (const m of await paged(base, `/repos/${repo}/milestones?state=all`, token))
    push('milestone', m, `${m.title ?? ''}\n${m.description ?? ''}`, { pr: false, edits: false });
  const [r] = await paged(base, `/repos/${repo}`, token);
  push(
    'repository description',
    r,
    `${r.description ?? ''}\n${r.homepage ?? ''}\n${(r.topics ?? []).join('\n')}`,
    { pr: false, edits: false },
  );

  // Edit history: every comment-like text above is a GraphQL `Comment`; 100 nodes a call, then a
  // cursor for any text with more than 100 revisions. A node that does not come back is unread.
  const withEdits = texts.filter((t) => t.edits);
  const byNode = new Map(withEdits.filter((t) => t.nodeId).map((t) => [t.nodeId, t]));
  incomplete += withEdits.length - byNode.size;
  const later = [];
  const take = (owner, edits) => {
    for (const e of edits.nodes) {
      if (e.diff)
        texts.push({
          ...owner,
          kind: `${owner.kind} (an earlier revision)`,
          date: e.editedAt ?? owner.date,
          nodeId: null,
          text: e.diff,
        });
    }
    if (edits.pageInfo?.hasNextPage) later.push([owner, edits.pageInfo.endCursor]);
  };
  const ids = [...byNode.keys()];
  const batchQuery = `query($ids:[ID!]!, $after:String){nodes(ids:$ids){... on Comment{id lastEditedAt ${EDITS}}}}`;
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    const body = await graphql(base, token, batchQuery, { ids: batch, after: null });
    const nodes = body.data?.nodes ?? [];
    const gone = new Set(
      (body.errors ?? []).filter((e) => e.type === 'NOT_FOUND').map((e) => e.path?.[1]),
    );
    batch.forEach((id, k) => {
      const node = nodes[k];
      if (!node?.userContentEdits) {
        if (!gone.has(k)) incomplete += 1; // deleted since the REST read is fine; anything else is not
        return;
      }
      const owner = byNode.get(id);
      if (node.lastEditedAt && when(node.lastEditedAt) > when(owner.date))
        owner.date = node.lastEditedAt;
      take(owner, node.userContentEdits);
    });
  }
  const pageQuery = `query($id:ID!, $after:String){node(id:$id){... on Comment{${EDITS}}}}`;
  while (later.length) {
    const [owner, after] = later.shift();
    const edits = (await graphql(base, token, pageQuery, { id: owner.nodeId, after })).data?.node
      ?.userContentEdits;
    if (edits) take(owner, edits);
    else incomplete += 1;
  }

  // Heads a force-push replaced, and tips of deleted branches: on no ref, still served by id.
  const replaced = new Map(); // oid → the earliest time it was replaced or deleted
  const replacedAt = (oid, at) => {
    const prev = replaced.get(oid);
    if (prev === undefined || when(at) < when(prev)) replaced.set(oid, at ?? null);
  };
  const prNodes = issues
    .filter((i) => i.pull_request)
    .map((i) => i.node_id)
    .filter(Boolean);
  const pushQuery =
    'query($ids:[ID!]!){nodes(ids:$ids){... on PullRequest{id timelineItems(itemTypes:[HEAD_REF_FORCE_PUSHED_EVENT], first:100){pageInfo{hasNextPage} nodes{... on HeadRefForcePushedEvent{createdAt beforeCommit{oid}}}}}}}';
  for (let i = 0; i < prNodes.length; i += 100) {
    const batch = prNodes.slice(i, i + 100);
    const nodes = (await graphql(base, token, pushQuery, { ids: batch })).data?.nodes ?? [];
    batch.forEach((_id, k) => {
      const items = nodes[k]?.timelineItems;
      if (!items) return void (incomplete += 1);
      if (items.pageInfo?.hasNextPage) incomplete += 1;
      for (const e of items.nodes)
        if (e?.beforeCommit?.oid) replacedAt(e.beforeCommit.oid, e.createdAt);
    });
  }
  // Every push, force-push and branch deletion: the replaced head, and the branch name it was on
  // (the Activity page shows deleted branches' names). One text per branch name, dated by its
  // earliest entry and recorded by entry ids, which hold no name.
  const branches = new Map(); // ref → { at, ids }
  for (const a of await paged(base, `/repos/${repo}/activity`, token)) {
    if (
      ['force_push', 'branch_deletion'].includes(a.activity_type) &&
      a.before &&
      !ZERO.test(a.before)
    )
      replacedAt(a.before, a.timestamp);
    if (!a.ref) continue;
    const b = branches.get(a.ref) ?? { at: a.timestamp, ids: [] };
    if (when(a.timestamp) < when(b.at)) b.at = a.timestamp;
    b.ids.push(a.id);
    branches.set(a.ref, b);
  }
  for (const [ref, b] of branches)
    texts.push({
      kind: 'branch name in the activity log',
      url: `${base}/repos/${repo}/activity (entries ${b.ids.slice(0, 5).join(', ')}${b.ids.length > 5 ? ', …' : ''})`,
      text: ref,
      date: b.at,
      edits: false,
      pr: false,
      activity: true,
    });
  return { texts, incomplete, replaced: [...replaced.keys()], replacedAt: replaced };
}

/** Is a commit id still served? Asked of the API, for a replaced head the mirror could not fetch. */
async function served(base, repo, token, oid) {
  const res = await apiFetch(`${base}/repos/${repo}/commits/${oid}`, token, { allow: [404, 422] });
  return res.ok;
}

// ---------------------------------------------------------------- report

const WHERE = [
  'file content',
  'path',
  'commit message',
  'tag message',
  'author',
  'ref name',
  'public text',
];
const countBy = (xs, key) =>
  Object.entries(xs.reduce((a, x) => ({ ...a, [key(x)]: (a[key(x)] ?? 0) + 1 }), {}));

function report(matches, signoff) {
  let failed = false;
  for (const cls of CLASSES) {
    const mine = matches.filter((m) => m.term.cls === cls);
    const bad = mine.filter((m) => cls === 'third-party' || !m.accepted);
    const ok = mine.filter((m) => cls === 'household' && m.accepted);
    if (bad.length) failed = true;
    say`\n${T(cls === 'third-party' ? 'Third party' : 'Household')}: ${T(bad.length ? `FAIL, ${bad.length} matches where none may be` : 'pass')}`;
    if (cls === 'household') {
      say`  ${T(signoff ? `sign-off of ${signoff.at}: ${Object.keys(signoff.refs).length} refs, ${signoff.household.length} terms` : 'no sign-off yet: only author-ok author lines are accepted')}`;
      say`  accepted: ${ok.length} (${T(
        countBy(ok, (m) => `${m.where} in ${(m.refClasses ?? []).join('+') || 'public text'}`)
          .map(([k, v]) => `${v} ${k}`)
          .join(', ') || 'none',
      )})`;
      const prs = [...new Set(ok.filter((m) => m.number).map((m) => m.number))].sort(
        (a, b) => a - b,
      );
      if (prs.length) say`  accepted public text in pull requests ${T(prs.join(', '))}`;
      const late = ok.filter((m) => m.late && m.where !== 'author');
      say`  still present after the ${T(RENAME_DATE)} rename (fix each, except the applied migration's comment): ${late.length}`;
      for (const m of late)
        say`    [#${m.term.line}] · ${T(m.where)} · ${T(m.kind)} ${m.url ?? T(m.id)}`;
    }
    for (const t of TERMS.filter((x) => x.cls === cls)) {
      const hits = bad.filter((m) => m.term === t);
      if (t.allowed) say`  [#${t.line}]: ${t.allowed} allow-listed blob matches set aside`;
      if (!hits.length) continue;
      say`  [#${t.line}]: ${T(WHERE.map((w) => `${hits.filter((m) => m.where === w).length} ${w}`).join(' · '))}`;
      const where = new Set(hits.flatMap((m) => m.refClasses ?? []));
      if (where.size) say`    reached from: ${T([...where].join(', '))}`;
      if (t.unsigned)
        say`    this term was not in the sign-off: none of its matches is accepted until it is signed`;
      for (const m of hits.filter((x) => x.containedIn)) {
        say`    ${T(m.where)} ${T(m.kind)} ${T(m.id)}: in ${m.containedIn.length} refs, e.g. ${T(m.containedIn.slice(0, 5).map(redact).join(' '))}`;
      }
      for (const m of hits.filter((x) => x.url).slice(0, 20)) say`    ${T(m.kind)} ${m.url}`;
    }
  }
  const silent = TERMS.filter(
    (t) => t.cls === 'third-party' && !t.allowed && !matches.some((m) => m.term === t),
  ).map((t) => t.line);
  if (silent.length)
    say`\nThird-party terms that matched nowhere (check spelling and form): lines ${T(silent.join(', '))}`;
  return failed;
}

// ---------------------------------------------------------------- modes

function loadTerms(path) {
  assertUntracked(path);
  if (statSync(path).mode & 0o077)
    throw new ScanError('the term list is readable by other users; run chmod 600 on it');
  TERMS = parseTerms(readFileSync(path, 'utf8'));
}

const termsPath = (main) =>
  process.env.MAT_PLAN_PII_TERMS ? resolve(process.env.MAT_PLAN_PII_TERMS) : join(main, TERMS_FILE);

/** Whoever names a list expects it to be read, so its absence is never "no list here". */
const NAMED_LIST_MISSING = 'MAT_PLAN_PII_TERMS names a file that is not there';

/** Writes a record file under `.local-secrets/`: refused if tracked, never overwritten, mode 0600. */
function writeRecord(path, value) {
  assertUntracked(path);
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
}

const lsRemote = (remote, env) =>
  git(['ls-remote', remote], { env })
    .out.split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .filter(([, name]) => name !== 'HEAD' && !name.endsWith('^{}'))
    .map(([oid, name]) => ({ oid, name }));

/** The oids of `oids` this repository holds (one `cat-file --batch-check`). */
function present(gitDir, oids, env) {
  if (!oids.length) return [];
  const out = git(['--git-dir', gitDir, 'cat-file', '--batch-check'], {
    input: oids.join('\n') + '\n',
    env,
  }).out;
  return out
    .split('\n')
    .filter((l) => l && !l.endsWith(' missing'))
    .map((l) => l.split(' ')[0]);
}

/**
 * The pre-push hook. stdin: `<local ref> <local oid> <remote ref> <remote oid>` per line. It scans the
 * objects the remote does not have: what the pushed tips reach, minus what the remote's refs reach as
 * `ls-remote` reports them now (not the possibly stale remote-tracking refs).
 */
async function pushMode(remote, url) {
  const main = mainCheckout(process.cwd(), process.env);
  const file = termsPath(main);
  if (!existsSync(file)) {
    if (process.env.MAT_PLAN_PII_TERMS) throw new ScanError(NAMED_LIST_MISSING);
    say`scan:refs: no term list here`;
    return EXIT.clean;
  }
  loadTerms(file);
  sweepStale();
  // Once there is a sign-off, an author-ok term counts only as it was signed.
  const signoffPath = join(main, SIGNOFF_FILE);
  if (existsSync(signoffPath)) {
    const signed = new Set(JSON.parse(readFileSync(signoffPath, 'utf8')).household ?? []);
    for (const t of TERMS) t.unsigned = t.cls === 'household' && !signed.has(digest(t));
  }
  // The hook's own repository: its GIT_DIR is the right one here, so ask git with the hook's env.
  const gitDir = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    env: process.env,
  }).out.trim();
  const matches = [];
  const tips = [];
  for (const l of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const [, localOid, remoteRef = ''] = l.split(' ');
    if (!localOid || ZERO.test(localOid)) continue; // a delete pushes nothing; it may be the removal
    for (const t of termsIn(remoteRef))
      matches.push({ where: 'ref name', kind: 'commit', term: t, id: localOid });
    tips.push(localOid);
  }
  if (tips.length) {
    const theirs = present(
      gitDir,
      // The address the push goes to (the hook's second argument), not the remote's fetch address.
      [...new Set(lsRemote(url || remote || 'origin', process.env).map((r) => r.oid))],
      process.env,
    );
    const walk = new Map([['push', [...tips, ...theirs.map((o) => `^${o}`)]]]);
    matches.push(...(await scanObjects(gitDir, walk, { dates: false, env: process.env })).matches);
  }
  const bad = matches.filter((m) => !isPeopleOk(m));
  if (!bad.length) {
    say`scan:refs: the push carries no listed term`;
    return EXIT.clean;
  }
  warn`scan:refs: this push carries a listed term; it is refused`;
  for (const m of bad)
    warn`  [#${m.term.line}] (${T(m.term.cls)}) · ${T(m.where)} · ${T(m.kind)} ${T(m.id)}`;
  return EXIT.found;
}

/** True only when nothing is at `path`: a locked folder throws, and a dangling link is something. */
function nothingAt(path) {
  try {
    lstatSync(path);
    return false;
  } catch (e) {
    if (e?.code === 'ENOENT') return true;
    throw e;
  }
}

/** Each line of `text` a term is on (a term that wraps counts at its first line), from 1. */
function linesOf(term, text) {
  const n = norm(text); // NFKC and lower-casing neither add nor remove a line feed
  const lines = new Set();
  let at = 0;
  let lineNo = 1;
  for (const m of n.matchAll(termRe(term, 'gu'))) {
    for (; at < m.index; at += 1) if (n[at] === '\n') lineNo += 1;
    lines.add(lineNo);
  }
  return [...lines];
}

/**
 * Text about to be posted. The caller's directory must not decide which list is read: from another
 * repository it would find none. So the main checkout is found from this file, with no GIT_* (the
 * default of `mainCheckout`). Per-blob `allow=` and `author-ok` are about git objects and do not apply.
 */
function textMode(argv) {
  if (argv.length !== 1) throw new ScanError('--text takes no other argument');
  const file = termsPath(mainCheckout(dirname(realpathSync(fileURLToPath(import.meta.url)))));
  if (nothingAt(file)) {
    if (process.env.MAT_PLAN_PII_TERMS) throw new ScanError(NAMED_LIST_MISSING);
    warn`scan:refs: no term list here`;
    return EXIT.noList;
  }
  loadTerms(file);
  const texts = JSON.parse(readFileSync(0, 'utf8'));
  const usable = (t) => TEXT_PLACES.includes(t?.where) && typeof t.text === 'string';
  if (!Array.isArray(texts) || !texts.length || !texts.every(usable))
    throw new ScanError('stdin is not a list of { where: title or body, text }');
  const hits = texts.flatMap(({ where, text }) =>
    termsIn(text).map((term) => ({ where, term, lines: linesOf(term, text) })),
  );
  if (!hits.length) {
    say`${T(TEXT_CLEAN)}`;
    return EXIT.clean;
  }
  warn`${T(TEXT_FOUND)}`;
  for (const { where, term, lines } of hits)
    warn`  [#${T(term.line)}] (${T(term.cls)}) · ${T(where)} · lines ${T(lines.join(', '))}`;
  return EXIT.found;
}

/** `--text`'s failures: a refusal's fixed text, or a code. Never a message: JSON.parse quotes its input. */
const textFailure = (e) =>
  process.stderr.write(
    `scan:refs: could not scan the text: ${e instanceof ScanError ? e.message : `unexpected error (${/^[A-Z][A-Z0-9_]*$/.test(e?.code) ? e.code : 'no code'})`}\n`,
  );

function parseArgs(argv) {
  const opts = {
    api: 'https://api.github.com',
    remote: null,
    repo: null,
    noApi: false,
    push: false,
    signOff: false,
    rest: [],
  };
  const value = (i) => {
    if (argv[i] === undefined || argv[i].startsWith('--'))
      throw new ScanError(`${argv[i - 1]} needs a value`);
    return argv[i];
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--push') opts.push = true;
    else if (a === '--sign-off') opts.signOff = true;
    else if (a === '--no-api') opts.noApi = true;
    else if (a === '--remote') opts.remote = value(++i);
    else if (a === '--repo') opts.repo = value(++i);
    else if (a === '--api') opts.api = value(++i).replace(/\/$/, '');
    else if (a === '--') continue;
    else opts.rest.push(a);
  }
  return opts;
}

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim()) {
    throw new ScanError(
      'no GitHub token: sign in with `gh auth login`, or pass --no-api (an incomplete run, exit 3)',
    );
  }
  return r.stdout.trim();
}

let TEMP = null;
const cleanup = () => {
  if (TEMP) rmSync(TEMP, { recursive: true, force: true });
  TEMP = null;
};

/** Removes mirrors a killed run left: a folder whose recorded process is gone, or has no record. */
function sweepStale() {
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith(TEMP_PREFIX)) continue;
    const dir = join(tmpdir(), name);
    let alive = false;
    try {
      const pid = Number(readFileSync(join(dir, 'pid'), 'utf8'));
      if (Number.isInteger(pid) && pid > 0) {
        process.kill(pid, 0);
        alive = true;
      }
    } catch {
      // no record, or no such process
    }
    if (!alive) rmSync(dir, { recursive: true, force: true });
  }
}

async function fullScan(opts) {
  const main = mainCheckout(process.cwd());
  const remote = opts.remote ?? git(['remote', 'get-url', 'origin']).out.trim();
  const signoffPath = join(main, SIGNOFF_FILE);
  const file = termsPath(main);
  if (!existsSync(file))
    throw new ScanError(
      `no term list at ${TERMS_FILE} in the main checkout (or MAT_PLAN_PII_TERMS)`,
    );
  loadTerms(file);

  if (opts.signOff) {
    if (existsSync(signoffPath))
      throw new ScanError(
        `${SIGNOFF_FILE} exists; a sign-off is recorded once (delete it by hand to re-sign)`,
      );
    const refs = Object.fromEntries(lsRemote(remote).map((r) => [nameKey(r.name), r.oid]));
    const household = TERMS.filter((t) => t.cls === 'household').map(digest);
    const at = new Date().toISOString();
    writeRecord(signoffPath, { at, remote: nameKey(remoteId(remote)), household, refs });
    say`sign-off recorded at ${T(at)}: ${Object.keys(refs).length} refs, ${household.length} household terms. Write the date in the data inventory.`;
    return EXIT.clean;
  }

  const repo = opts.repo ?? /github\.com[/:]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(remote)?.[1];
  if (!opts.noApi && !repo)
    throw new ScanError(
      'cannot tell the GitHub repository from the remote; pass --repo owner/name',
    );
  const tok = opts.noApi ? null : token();
  const signoff = existsSync(signoffPath) ? JSON.parse(readFileSync(signoffPath, 'utf8')) : null;
  if (signoff && signoff.remote !== nameKey(remoteId(remote)))
    throw new ScanError(`${SIGNOFF_FILE} was signed for another remote; refusing to use it`);
  const signed = new Set(signoff?.household ?? []);
  for (const t of TERMS) t.unsigned = t.cls === 'household' && signoff && !signed.has(digest(t));

  sweepStale();
  TEMP = mkdtempSync(join(tmpdir(), TEMP_PREFIX)); // mode 0700
  writeFileSync(join(TEMP, 'pid'), String(process.pid));
  if (insideWorkTree(TEMP))
    throw new ScanError('the temporary folder is inside a git work tree; set TMPDIR elsewhere');
  const gitDir = join(TEMP, 'mirror.git');
  say`mirroring ${bareRemote(remote)} into a private temporary folder…`;
  // No background gc: it could still be writing the mirror when the folder is removed.
  git([
    '-c',
    'gc.auto=0',
    '-c',
    'maintenance.auto=false',
    'clone',
    '--quiet',
    '--mirror',
    remote,
    gitDir,
  ]);
  git(['--git-dir', gitDir, 'config', 'gc.auto', '0']);
  git(['--git-dir', gitDir, 'config', 'maintenance.auto', 'false']);
  const refs = git(['--git-dir', gitDir, 'for-each-ref', '--format=%(objectname) %(refname)'])
    .out.split('\n')
    .filter(Boolean)
    .map((l) => {
      const [oid, name] = l.split(' ');
      return { oid, name, inSnapshot: signoff?.refs?.[nameKey(name)] === oid };
    });
  say`refs: ${T(
    countBy(refs, (r) => refClass(r.name))
      .map(([k, v]) => `${v} ${k}`)
      .join(', '),
  )}`;

  let incomplete = 0;
  let pub = { texts: [], replaced: [], replacedAt: new Map() };
  let got = [];
  let unfetchedServed = [];
  const walks = walksOf(refs);
  if (!opts.noApi) {
    pub = await fetchPublic(opts.api, repo, tok);
    incomplete += pub.incomplete;
    // Fetch each replaced head by id into the mirror; one still served but not fetchable is unread.
    const have = new Set(present(gitDir, pub.replaced));
    const missing = pub.replaced.filter((o) => !have.has(o));
    if (missing.length) {
      const fetch = (oids) =>
        git(['--git-dir', gitDir, 'fetch', '--quiet', 'origin', ...oids], { allowFail: true }).ok;
      if (!fetch(missing)) for (const oid of missing) fetch([oid]);
    }
    got = present(gitDir, pub.replaced);
    const unfetched = pub.replaced.filter((o) => !got.includes(o));
    for (const oid of unfetched)
      if (await served(opts.api, repo, tok, oid)) {
        incomplete += 1;
        unfetchedServed.push(oid);
      }
    if (got.length) walks.set(NO_REF, got);
    say`replaced heads and deleted branch tips: ${pub.replaced.length} (${got.length} read, ${unfetched.length} not fetchable)`;
  }

  // The household snapshot: every object reachable from the signed-off commits still in the mirror.
  const accepted = new Set();
  const there = signoff ? present(gitDir, [...new Set(Object.values(signoff.refs))]) : [];
  if (there.length) for (const oid of objectsOf(gitDir, there)) accepted.add(oid);
  // Q1 accepts what was public before the sign-off. A head replaced (or deleted) before it was
  // public then; one replaced after it was on a signed ref, or was published after the sign-off.
  if (signoff) {
    const before = got.filter((o) => when(pub.replacedAt.get(o)) < when(signoff.at));
    if (before.length) for (const oid of objectsOf(gitDir, before)) accepted.add(oid);
  }

  const { matches, unread } = await scanObjects(gitDir, walks, { accepted, tips: got });
  for (const r of refs) {
    for (const t of termsIn(r.name)) {
      matches.push({
        where: 'ref name',
        kind: 'commit',
        term: t,
        id: r.oid,
        ref: r.name,
        refClasses: [refClass(r.name)],
        accepted: r.inSnapshot,
        commits: [r.oid],
      });
    }
  }
  const signedAt = when(signoff?.at);
  for (const t of pub.texts) {
    for (const term of termsIn(t.text)) {
      matches.push({
        where: 'public text',
        term,
        kind: t.kind,
        url: t.url,
        number: t.number,
        date: t.date,
        accepted: !!((t.pr || t.activity) && when(t.date) < signedAt),
      });
    }
  }
  // Only signed household terms are accepted; and "late" = still present after the rename.
  const lateObjects = new Set(
    git(
      [
        '--git-dir',
        gitDir,
        'rev-list',
        '--objects',
        '--no-object-names',
        `--since=${AFTER_RENAME}`,
        '--all',
        '--stdin',
      ],
      { input: got.join('\n') + '\n' },
    )
      .out.split('\n')
      .filter(Boolean),
  );
  for (const m of matches) {
    if (m.term.cls !== 'household') continue;
    if (m.term.unsigned) m.accepted = false;
    else if (!signoff) m.accepted = m.accepted && isPeopleOk(m);
    m.late =
      m.kind === 'blob' || m.kind === 'tree'
        ? lateObjects.has(m.id)
        : when(m.date) > when(AFTER_RENAME);
  }

  // Where each failing commit still lives, for the Support request (the runbook's "before filing").
  const failing = matches.filter((m) => m.term.cls === 'third-party' || !m.accepted);
  const contains = new Map();
  const refsHolding = (c) => {
    if (!contains.has(c)) {
      contains.set(
        c,
        git(['--git-dir', gitDir, 'for-each-ref', `--contains=${c}`, '--format=%(refname)'], {
          allowFail: true,
        })
          .out.split('\n')
          .filter(Boolean),
      );
    }
    return contains.get(c);
  };
  for (const m of failing)
    if (m.commits?.length) m.containedIn = [...new Set(m.commits.flatMap(refsHolding))];

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const idsPath = join(main, `${IDS_PREFIX}${stamp}.json`);
  writeRecord(idsPath, {
    at: new Date().toISOString(),
    remote: redact(bareRemote(remote)),
    replacedNotFetchableButServed: unfetchedServed,
    matches: failing.map((m) => ({
      class: m.term.cls,
      termLine: m.term.line,
      where: m.where,
      ...(m.kind && !m.url ? { [m.kind]: m.id } : {}),
      commits: m.commits ?? [],
      ...(m.ref ? { ref: redact(m.ref) } : {}),
      ...(m.url ? { url: redact(m.url), kind: m.kind, number: m.number ?? null } : {}),
      date: m.date ?? null,
      refs: (m.containedIn ?? []).map(redact),
    })),
  });

  const failed = report(matches, signoff);
  say`\nNot read:`;
  say`  binary blobs: ${T(
    Object.entries(unread.byClass)
      .map(([k, v]) => `${v} in ${k}`)
      .join(', ') || 'none',
  )}`;
  const exts = Object.entries(unread.byExt).sort((a, b) => b[1] - a[1]);
  if (exts.length)
    say`    by extension: ${T(exts.map(([k, v]) => `${v} ${redact(k)}`).join(', '))}`;
  say`  numbers (ages, bodyweights), images, encoded or compressed text, a term split across path parts, joined by - _ . or nothing (list that form as its own term), or broken by a + > or comment marker at a line start, title edit history, workflow logs, check output, deployments, signature blocks`;
  if (opts.noApi)
    say`  public text and replaced heads: SKIPPED (--no-api). An incomplete run: it does not prove the criterion.`;
  if (incomplete)
    say`  texts or replaced heads that could not be read: ${incomplete}. An incomplete run.`;
  say`\nids of every failing match: ${T(idsPath.slice(main.length + 1))}`;
  if (failed) return EXIT.found;
  return opts.noApi || incomplete ? EXIT.incomplete : EXIT.clean;
}

async function main() {
  const die = (code) => {
    cleanup();
    process.exit(code);
  };
  process.on('exit', cleanup);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT'])
    process.on(sig, () => die(EXIT.error));
  process.stdout.on('error', () => {
    quietPipe = true; // a closed pipe (`| head`): keep scanning, keep the exit code honest
  });
  const argv = process.argv.slice(2);
  const isText = argv.includes('--text');
  const fatal = (e) => {
    if (isText) textFailure(e);
    else warn`scan:refs: could not scan: ${e?.message ?? e}`;
    die(EXIT.error);
  };
  process.on('uncaughtException', fatal);
  process.on('unhandledRejection', fatal);
  try {
    if (isText) return textMode(argv);
    const opts = parseArgs(argv);
    return opts.push ? await pushMode(opts.rest[0], opts.rest[1]) : await fullScan(opts);
  } catch (e) {
    if (isText) textFailure(e);
    else if (e instanceof ScanError)
      process.stderr.write(
        `scan:refs: could not scan: ${e.message}${e.detail ? `: ${redact(e.detail)}` : ''}\n`,
      );
    else warn`scan:refs: could not scan: ${e?.message ?? e}`;
    return EXIT.error;
  } finally {
    cleanup();
  }
}

// Both sides with symlinks resolved, so main() runs through a linked path (macOS /var → /private/var)
// and under --preserve-symlinks-main. Any error resolving them means "not run directly": an importer's
// argv[1] may be no path at all, and resolving it must not throw (or print it) at import.
let isMain = false;
try {
  isMain =
    !!process.argv[1] &&
    realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
} catch {
  isMain = false;
}
if (isMain) process.exitCode = await main();
