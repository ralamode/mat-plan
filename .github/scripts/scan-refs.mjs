#!/usr/bin/env node
/**
 * Scan every ref on the public remote for personal data (OSS-1 follow-up; plan:
 * docs/plans/oss-1-scan-every-ref.md; procedure: docs/runbooks.md → "Scan every ref for personal data").
 *
 *   pnpm scan:refs                 every branch, pull-request ref, message, path and public text
 *   pnpm scan:refs --sign-off      record today's refs as the accepted household snapshot (once)
 *   node scan-refs.mjs --push ...  the pre-push hook: only the commits being pushed
 *
 * It runs on the machine that holds the term list, never in CI: Actions logs on this repo are public.
 *
 * - **The term list** is `.local-secrets/pii-terms.txt` under the MAIN checkout (so a worktree finds
 *   it), or the path in `MAT_PLAN_PII_TERMS`. Two classes, one term per line:
 *       [third-party]          must match nowhere
 *       [household]            may match only where the signed acceptance allows
 *       <term> | allow=<blob id>,<blob id>   a blob this term may match (a name that is a common word)
 *   A file git would track is refused. With no file, `--push` passes with one line; a full scan fails.
 * - **Matching:** fixed strings, case-insensitive; a term under four characters only on word boundaries.
 * - **Nothing it prints contains a term.** Every line goes through `redact()`, errors included; a
 *   term is named by its line number. The output stays in the terminal: it says where the data is.
 * - **The mirror clone holds the data**, so it lives in a private temporary folder that is removed on
 *   success, failure, SIGINT and SIGTERM.
 * - **Before any removal** it writes the commit and blob ids of every match, plus the refs that still
 *   reach each commit and the public text's addresses, to `.local-secrets/pii-scan-ids-<time>.json`.
 *   A new file each run: the proof by id needs the ids from before the removal.
 * - **Household acceptance** (the plan's Q1): author and committer fields; objects reachable from the
 *   refs recorded by `--sign-off` (`.local-secrets/pii-signoff.json`); pull-request text written before
 *   the sign-off. An accepted match dated after the 2026-10-08 rename is shown on its own line.
 * - Exit: 0 both classes hold · 1 a term matched where it may not · 2 could not scan (never a pass).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TERMS_FILE = '.local-secrets/pii-terms.txt';
export const SIGNOFF_FILE = '.local-secrets/pii-signoff.json';
const IDS_PREFIX = '.local-secrets/pii-scan-ids-';
/** The working tree's names were replaced on this date (docs/plan.md, OSS-1 follow-up 2). */
export const RENAME_DATE = '2026-10-08';
const CLASSES = /** @type {const} */ (['third-party', 'household']);
const SHORT_TERM = 4;
const MAX_BLOB_BYTES = 10 * 1024 * 1024;
const ZERO = /^0+$/;
const EXIT = { clean: 0, found: 1, error: 2 };

class ScanError extends Error {}

// ---------------------------------------------------------------- terms, redaction, output

let TERMS =
  /** @type {{line:number, cls:string, text:string, lower:string, re:RegExp|null, allow:Set<string>}[]} */ ([]);
let REDACTORS = /** @type {[RegExp, string][]} */ ([]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replace every term in `s` with `[term #<line>]`. Longest first, so a term inside another goes too. */
export function redact(s) {
  let out = String(s);
  for (const [re, label] of REDACTORS) out = out.replace(re, label);
  return out;
}
const say = (s = '') => process.stdout.write(`${redact(s)}\n`);
const warn = (s) => process.stderr.write(`${redact(s)}\n`);

export function parseTerms(text) {
  const terms = [];
  let cls = null;
  text.split('\n').forEach((raw, i) => {
    const line = i + 1;
    const t = raw.trim();
    if (!t || t.startsWith('#')) return;
    const section = /^\[(.+)\]$/.exec(t);
    if (section) {
      if (!CLASSES.includes(section[1]))
        throw new ScanError(`term list line ${line}: unknown class`);
      cls = section[1];
      return;
    }
    if (!cls) throw new ScanError(`term list line ${line}: a term before any [class] line`);
    const [termPart, ...opts] = t.split('|').map((p) => p.trim());
    if (termPart.length < 2)
      throw new ScanError(`term list line ${line}: a term needs two characters or more`);
    const allow = new Set();
    for (const o of opts) {
      const m = /^allow=([0-9a-f,\s]+)$/i.exec(o);
      if (!m) throw new ScanError(`term list line ${line}: unknown option (only allow=<blob ids>)`);
      m[1]
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
        .forEach((x) => allow.add(x));
    }
    terms.push({
      line,
      cls,
      text: termPart,
      lower: termPart.toLowerCase(),
      re:
        termPart.length < SHORT_TERM
          ? new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(termPart)}(?![\\p{L}\\p{N}])`, 'iu')
          : null,
      allow,
    });
  });
  if (!terms.length) throw new ScanError('the term list holds no terms');
  return terms;
}

function useTerms(terms) {
  TERMS = terms;
  REDACTORS = [...terms]
    .sort((a, b) => b.text.length - a.text.length)
    .map((t) => [new RegExp(escapeRe(t.text), 'giu'), `[term #${t.line}]`]);
}

/** The terms found in `text`; `blob` applies the per-term allow-list. */
function termsIn(text, blob) {
  const lower = text.toLowerCase();
  const hits = [];
  for (const t of TERMS) {
    if (blob && t.allow.has(blob)) continue;
    if (t.re ? t.re.test(text) : lower.includes(t.lower)) hits.push(t);
  }
  return hits;
}

// ---------------------------------------------------------------- git

/** A child git's environment without any GIT_* variable (docs/lessons.md: a hook exports GIT_DIR). */
const cleanEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function git(args, { cwd, input, env = process.env, allowFail = false } = {}) {
  const r = spawnSync('git', args, { cwd, input, env, maxBuffer: 1 << 30 });
  if (r.status !== 0 && !allowFail) {
    throw new ScanError(
      `git ${args[0] === '--git-dir' ? args[2] : args[0]} failed: ${r.stderr.toString().trim().split('\n').pop()}`,
    );
  }
  return { ok: r.status === 0, out: r.stdout.toString('utf8') };
}

/** Throws unless `file` is outside every work tree, or inside one that ignores it. */
export function assertUntracked(file) {
  const dir = dirname(file);
  if (!existsSync(dir)) return;
  const inTree = git(['rev-parse', '--is-inside-work-tree'], {
    cwd: dir,
    env: cleanEnv(),
    allowFail: true,
  });
  if (!inTree.ok || inTree.out.trim() !== 'true') return;
  const ignored = git(['check-ignore', '-q', '--no-index', basename(file)], {
    cwd: dir,
    env: cleanEnv(),
    allowFail: true,
  });
  if (!ignored.ok)
    throw new ScanError(
      `${file} is in a work tree that does not ignore it; refusing to read or write it`,
    );
}

function mainCheckout(cwd, env) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd,
    env,
  }).out.trim();
  return dirname(common);
}

/** Streams `git cat-file --batch` over `oids`, calling `each(oid, type, buf)`. */
function readObjects(gitDir, oids, each) {
  return new Promise((ok, fail) => {
    const p = spawn('git', ['--git-dir', gitDir, 'cat-file', '--batch'], { env: cleanEnv() });
    let buf = Buffer.alloc(0);
    let want = null;
    p.stdout.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (!want) {
          const nl = buf.indexOf(10);
          if (nl < 0) return;
          const [oid, type, size] = buf.subarray(0, nl).toString().split(' ');
          buf = buf.subarray(nl + 1);
          want = { oid, type, size: Number(size) };
        }
        if (buf.length < want.size + 1) return;
        each(want.oid, want.type, buf.subarray(0, want.size));
        buf = buf.subarray(want.size + 1);
        want = null;
      }
    });
    p.on('error', fail);
    p.on('close', (code) => (code === 0 ? ok() : fail(new ScanError('git cat-file failed'))));
    p.stdin.end(oids.join('\n') + '\n');
  });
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

/**
 * Every object a walk reaches, blobs read once. `walks` maps a class name to `rev-list --stdin` lines.
 * Returns the matches (file content, paths, messages, authors) and the unread blobs per class.
 * `dates` adds, for each matched blob, the commits that introduced it and the earliest date.
 */
async function scanObjects(gitDir, walks, { accepted = new Set(), dates = true } = {}) {
  const env = cleanEnv();
  const classesOf = new Map(); // oid → Set<class>
  const paths = new Map(); // oid → Set<path>
  const commits = new Set();
  for (const [cls, lines] of walks) {
    const input = lines.join('\n') + '\n';
    for (const line of git(['--git-dir', gitDir, 'rev-list', '--objects', '--stdin'], {
      input,
      env,
    }).out.split('\n')) {
      if (!line) continue;
      const sp = line.indexOf(' ');
      const oid = sp < 0 ? line : line.slice(0, sp);
      if (!classesOf.has(oid)) classesOf.set(oid, new Set());
      classesOf.get(oid).add(cls);
      if (sp >= 0 && line.length > sp + 1) {
        if (!paths.has(oid)) paths.set(oid, new Set());
        paths.get(oid).add(line.slice(sp + 1));
      }
    }
    for (const c of git(['--git-dir', gitDir, 'rev-list', '--stdin'], { input, env }).out.split(
      '\n',
    ))
      if (c) commits.add(c);
  }

  const matches = [];
  const add = (m) => matches.push({ ...m, accepted: accepted.has(m.id) });
  const classes = (oid) => [...(classesOf.get(oid) ?? [])];

  // Sizes and types, then the blobs' contents.
  const check = classesOf.size
    ? git(['--git-dir', gitDir, 'cat-file', '--batch-check'], {
        input: [...classesOf.keys()].join('\n') + '\n',
        env,
      })
    : { out: '' };
  const blobs = [];
  const unread = { binary: {}, large: 0 };
  for (const line of classesOf.size ? check.out.split('\n') : []) {
    const [oid, type, size] = line.split(' ');
    if (type !== 'blob') continue;
    if (Number(size) > MAX_BLOB_BYTES) unread.large += 1;
    else blobs.push(oid);
  }
  if (blobs.length)
    await readObjects(gitDir, blobs, (oid, _type, content) => {
      if (content.subarray(0, 8000).includes(0)) {
        for (const c of classes(oid)) unread.binary[c] = (unread.binary[c] ?? 0) + 1;
        return;
      }
      for (const t of termsIn(content.toString('utf8'), oid))
        add({ where: 'file content', term: t, id: oid, refClasses: classes(oid) });
    });

  for (const [oid, ps] of paths) {
    for (const p of ps)
      for (const t of termsIn(p))
        add({ where: 'path', term: t, id: oid, refClasses: classes(oid) });
  }

  // Commit messages and the people fields, with each commit's date.
  const log = commits.size
    ? git(
        [
          '--git-dir',
          gitDir,
          'log',
          '--no-walk=unsorted',
          '--stdin',
          '--format=%H%x00%an <%ae>%x00%cn <%ce>%x00%cI%x00%B%x1e',
        ],
        {
          input: [...commits].join('\n') + '\n',
          env,
        },
      ).out
    : '';
  for (const rec of log.split('\x1e')) {
    const [h, author, committer, date, msg] = rec.replace(/^\n/, '').split('\0');
    if (!h || !date) continue;
    for (const t of termsIn(msg ?? ''))
      add({ where: 'commit message', term: t, id: h, date, refClasses: classes(h) });
    for (const t of termsIn(`${author}\n${committer}`))
      matches.push({
        where: 'author',
        term: t,
        id: h,
        date,
        refClasses: classes(h),
        accepted: true,
      });
  }

  // For every matched blob: the commits that introduced it and the earliest date (one --raw pass).
  const matchedBlobs = new Set(
    matches.filter((m) => m.where === 'file content' || m.where === 'path').map((m) => m.id),
  );
  const introducedBy = new Map();
  if (dates && matchedBlobs.size) {
    let current = null;
    const raw = git(
      [
        '--git-dir',
        gitDir,
        'log',
        '--all',
        '-m',
        '--no-renames',
        '--raw',
        '--no-abbrev',
        '--format=%x01%H %cI',
      ],
      { env },
    ).out;
    for (const line of raw.split('\n')) {
      if (line.startsWith('\x01')) {
        const [h, d] = line.slice(1).split(' ');
        current = { h, d };
      } else if (line.startsWith(':') && current) {
        const dst = line.split(' ')[3];
        if (matchedBlobs.has(dst)) {
          if (!introducedBy.has(dst)) introducedBy.set(dst, new Map());
          introducedBy.get(dst).set(current.h, current.d);
        }
      }
    }
  }
  for (const m of matches) {
    const intro = introducedBy.get(m.id);
    if (!intro) continue;
    m.commits = [...intro.keys()];
    m.date = [...intro.values()].sort()[0];
  }
  return { matches, unread };
}

// ---------------------------------------------------------------- public text (the GitHub API)

async function apiFetch(url, token, init = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(url, {
      ...init,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        ...init.headers,
      },
    });
    if ((res.status === 403 || res.status === 429) && attempt < 3) {
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
      const wait = Math.min(
        Math.max(reset - Date.now(), Number(res.headers.get('retry-after') ?? 60) * 1000),
        3_600_000,
      );
      warn(`rate limited; waiting ${Math.ceil(wait / 1000)}s`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new ScanError(`the API answered ${res.status} for ${new URL(url).pathname}`);
    return res;
  }
}

async function paged(base, path, token) {
  const items = [];
  let url = `${base}${path}${path.includes('?') ? '&' : '?'}per_page=100`;
  while (url) {
    const res = await apiFetch(url, token);
    items.push(...(await res.json()));
    url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '')?.[1] ?? null;
  }
  return items;
}

const numberFrom = (u) => Number(/\/(\d+)$/.exec(u ?? '')?.[1] ?? NaN);

/**
 * Every pull request's and issue's title, description and comments, every review and review comment
 * with the lines it quotes, every commit comment, and each text's edit history. The text is fetched
 * and matched here: no term is sent.
 */
async function fetchTexts(base, repo, token) {
  const texts = [];
  const push = (kind, item, text, extra = {}) => {
    if (text)
      texts.push({
        kind,
        url: item.html_url,
        date: item.created_at ?? item.submitted_at,
        nodeId: item.node_id,
        text,
        ...extra,
      });
  };
  const issues = await paged(base, `/repos/${repo}/issues?state=all`, token);
  const isPr = new Set(issues.filter((i) => i.pull_request).map((i) => i.number));
  for (const i of issues) {
    const pr = isPr.has(i.number);
    push(pr ? 'pull request' : 'issue', i, `${i.title ?? ''}\n${i.body ?? ''}`, {
      pr,
      number: i.number,
    });
  }
  warn(`public text: ${issues.length} pull requests and issues`);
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
    if ((k + 1) % 100 === 0) warn(`public text: reviews of ${k + 1}/${prs.length} pull requests`);
  }

  // Edit history: every text above is a GraphQL `Comment`; 100 nodes a call.
  const byNode = new Map(texts.filter((t) => t.nodeId).map((t) => [t.nodeId, t]));
  const ids = [...byNode.keys()];
  const query =
    'query($ids:[ID!]!){nodes(ids:$ids){... on Comment{id lastEditedAt userContentEdits(first:100){totalCount nodes{diff editedAt}}}}}';
  let truncated = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const res = await apiFetch(`${base}/graphql`, token, {
      method: 'POST',
      body: JSON.stringify({ query, variables: { ids: ids.slice(i, i + 100) } }),
    });
    const body = await res.json();
    if (body.errors?.length)
      throw new ScanError(
        `the GraphQL API refused the edit-history query (${body.errors.length} errors)`,
      );
    for (const node of body.data?.nodes ?? []) {
      const owner = node && byNode.get(node.id);
      if (!owner) continue;
      // A text edited after it was written is dated by its last edit, not its creation.
      if (node.lastEditedAt && node.lastEditedAt > owner.date) owner.date = node.lastEditedAt;
      const edits = node.userContentEdits;
      if (!edits) continue;
      if (edits.totalCount > edits.nodes.length) truncated += 1;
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
    }
  }
  return { texts, truncated };
}

// ---------------------------------------------------------------- report

function report(matches, signoff) {
  let failed = false;
  for (const cls of CLASSES) {
    const mine = matches.filter((m) => m.term.cls === cls);
    const bad = cls === 'third-party' ? mine : mine.filter((m) => !m.accepted);
    const ok = cls === 'third-party' ? [] : mine.filter((m) => m.accepted);
    if (bad.length) failed = true;
    say(
      `\n${cls === 'third-party' ? 'Third party' : 'Household'}: ${bad.length ? `FAIL, ${bad.length} matches where none may be` : 'pass'}`,
    );
    if (cls === 'household') {
      say(
        signoff
          ? `  sign-off snapshot of ${signoff.at}: ${Object.keys(signoff.refs).length} refs`
          : '  no sign-off snapshot yet: only author fields are accepted',
      );
      const late = ok.filter(
        (m) => m.where !== 'author' && m.date && m.date.slice(0, 10) > RENAME_DATE,
      );
      say(
        `  accepted: ${ok.length}; of those, dated after the ${RENAME_DATE} rename (fix each, except the applied migration's comment): ${late.length}`,
      );
      for (const m of late) say(`    term #${m.term.line} · ${m.where} · ${m.id ?? m.url}`);
    }
    for (const t of TERMS.filter((x) => x.cls === cls)) {
      const hits = bad.filter((m) => m.term === t);
      if (!hits.length) continue;
      const by = (w) => hits.filter((m) => m.where === w).length;
      say(
        `  term #${t.line}: ${['file content', 'path', 'commit message', 'ref name'].map((w) => `${by(w)} ${w}`).join(' · ')} · ${hits.filter((m) => m.url).length} public texts`,
      );
      const where = new Set(hits.flatMap((m) => m.refClasses ?? []));
      if (where.size) say(`    reached from: ${[...where].join(', ')}`);
      for (const m of hits.filter((x) => x.containedIn))
        say(
          `    ${m.where} ${m.id}: in ${m.containedIn.length} refs, e.g. ${m.containedIn.slice(0, 5).join(' ')}`,
        );
      for (const m of hits.filter((x) => x.url).slice(0, 20)) say(`    ${m.kind} ${m.url}`);
    }
  }
  return failed;
}

// ---------------------------------------------------------------- modes

function loadTerms(path) {
  assertUntracked(path);
  useTerms(parseTerms(readFileSync(path, 'utf8')));
}

function termsPath(main) {
  return process.env.MAT_PLAN_PII_TERMS
    ? resolve(process.env.MAT_PLAN_PII_TERMS)
    : join(main, TERMS_FILE);
}

/** The pre-push hook. stdin: `<local ref> <local oid> <remote ref> <remote oid>` per line. */
async function pushMode(remoteName) {
  const main = mainCheckout(process.cwd(), process.env);
  const file = termsPath(main);
  if (!existsSync(file)) {
    say('scan:refs: no term list here');
    return EXIT.clean;
  }
  loadTerms(file);
  // The hook's own repository: its GIT_DIR is the right one here, so ask git with the hook's env.
  const gitDir = git(['rev-parse', '--path-format=absolute', '--git-common-dir']).out.trim();
  const walks = new Map();
  const matches = [];
  for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const [, localOid, remoteRef = '', remoteOid = '0'] = line.split(' ');
    for (const t of termsIn(remoteRef)) matches.push({ where: 'ref name', term: t, id: localOid });
    if (!localOid || ZERO.test(localOid)) continue; // a delete pushes nothing
    // Only what the remote does not have yet: a new branch stops at every remote-tracking ref.
    walks.set(
      remoteRef,
      ZERO.test(remoteOid)
        ? [localOid, '--not', `--remotes=${remoteName || 'origin'}`]
        : [localOid, `^${remoteOid}`],
    );
  }
  matches.push(...(await scanObjects(gitDir, walks, { dates: false })).matches);
  const bad = matches.filter((m) => m.where !== 'author');
  if (!bad.length) {
    say(`scan:refs: the push carries no listed term (${TERMS.length} terms)`);
    return EXIT.clean;
  }
  warn('scan:refs: this push carries a listed term; it is refused');
  for (const m of bad) warn(`  term #${m.term.line} (${m.term.cls}) · ${m.where} · ${m.id}`);
  return EXIT.found;
}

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
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--push') opts.push = true;
    else if (a === '--sign-off') opts.signOff = true;
    else if (a === '--no-api') opts.noApi = true;
    else if (a === '--remote') opts.remote = argv[++i];
    else if (a === '--repo') opts.repo = argv[++i];
    else if (a === '--api') opts.api = argv[++i].replace(/\/$/, '');
    else if (a === '--') continue;
    else opts.rest.push(a);
  }
  return opts;
}

const lsRemote = (remote) =>
  git(['ls-remote', remote], { env: cleanEnv() })
    .out.split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .filter(([, name]) => name !== 'HEAD' && !name.endsWith('^{}'))
    .map(([oid, name]) => ({ oid, name }));

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout.trim())
    throw new ScanError(
      'no GitHub token: sign in with `gh auth login`, or pass --no-api to skip public text (that run is not a full scan)',
    );
  return r.stdout.trim();
}

let TEMP = null;
const cleanup = () => {
  if (TEMP) rmSync(TEMP, { recursive: true, force: true });
  TEMP = null;
};

async function fullScan(opts) {
  const main = mainCheckout(process.cwd(), cleanEnv());
  const remote =
    opts.remote ?? git(['remote', 'get-url', 'origin'], { env: cleanEnv() }).out.trim();
  const signoffPath = join(main, SIGNOFF_FILE);

  if (opts.signOff) {
    assertUntracked(signoffPath);
    if (existsSync(signoffPath))
      throw new ScanError(
        `${SIGNOFF_FILE} exists; a sign-off is recorded once (delete it by hand to re-sign)`,
      );
    const refs = Object.fromEntries(lsRemote(remote).map((r) => [r.name, r.oid]));
    const at = new Date().toISOString();
    writeFileSync(signoffPath, JSON.stringify({ at, refs }, null, 2) + '\n', { mode: 0o600 });
    say(
      `sign-off recorded at ${at}: ${Object.keys(refs).length} refs. Write the date in the data inventory.`,
    );
    return EXIT.clean;
  }

  const file = termsPath(main);
  if (!existsSync(file)) throw new ScanError(`no term list at ${file} (or MAT_PLAN_PII_TERMS)`);
  loadTerms(file);
  const repo = opts.repo ?? /github\.com[/:]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(remote)?.[1];
  if (!opts.noApi && !repo)
    throw new ScanError(
      'cannot tell the GitHub repository from the remote; pass --repo owner/name',
    );
  const tok = opts.noApi ? null : token();

  TEMP = mkdtempSync(join(tmpdir(), 'scan-refs-')); // mode 0700
  const gitDir = join(TEMP, 'mirror.git');
  say(`mirroring ${remote} into a private temporary folder…`);
  git(['clone', '--quiet', '--mirror', remote, gitDir], { env: cleanEnv() });
  const signoff = existsSync(signoffPath) ? JSON.parse(readFileSync(signoffPath, 'utf8')) : null;
  const refs = git(['--git-dir', gitDir, 'for-each-ref', '--format=%(objectname) %(refname)'], {
    env: cleanEnv(),
  })
    .out.split('\n')
    .filter(Boolean)
    .map((l) => {
      const [oid, name] = l.split(' ');
      return { oid, name, inSnapshot: signoff?.refs?.[name] === oid };
    });
  const counts = refs.reduce(
    (acc, r) => ({ ...acc, [refClass(r.name)]: (acc[refClass(r.name)] ?? 0) + 1 }),
    {},
  );
  say(
    `refs: ${Object.entries(counts)
      .map(([k, v]) => `${v} ${k}`)
      .join(', ')}`,
  );

  // The household snapshot: every object reachable from the signed-off commits still in the mirror.
  const accepted = new Set();
  if (signoff) {
    const there = Object.values(signoff.refs).filter(
      (oid) =>
        git(['--git-dir', gitDir, 'cat-file', '-e', `${oid}^{commit}`], {
          env: cleanEnv(),
          allowFail: true,
        }).ok,
    );
    if (there.length) {
      for (const l of git(['--git-dir', gitDir, 'rev-list', '--objects', '--stdin'], {
        input: there.join('\n') + '\n',
        env: cleanEnv(),
      }).out.split('\n')) {
        if (l) accepted.add(l.split(' ')[0]);
      }
    }
  }

  const { matches, unread } = await scanObjects(gitDir, walksOf(refs), { accepted });
  for (const r of refs) {
    for (const t of termsIn(r.name))
      matches.push({
        where: 'ref name',
        term: t,
        id: r.oid,
        ref: r.name,
        refClasses: [refClass(r.name)],
        accepted: r.inSnapshot,
      });
  }
  let truncated = 0;
  if (!opts.noApi) {
    const res = await fetchTexts(opts.api, repo, tok);
    truncated = res.truncated;
    const signedAt = signoff?.at ?? null;
    for (const t of res.texts) {
      for (const term of termsIn(t.text)) {
        matches.push({
          where: 'public text',
          term,
          kind: t.kind,
          url: t.url,
          number: t.number,
          date: t.date,
          accepted: !!(signedAt && t.pr && t.date && t.date < signedAt),
        });
      }
    }
  }

  // Where each failing commit still lives, for the Support request (the runbook's "before filing").
  const failing = matches.filter((m) => m.term.cls === 'third-party' || !m.accepted);
  for (const m of failing) {
    const commits = m.where === 'commit message' ? [m.id] : (m.commits ?? []);
    if (!commits.length) continue;
    const refsIn = new Set();
    for (const c of commits) {
      for (const r of git(
        ['--git-dir', gitDir, 'for-each-ref', `--contains=${c}`, '--format=%(refname)'],
        { env: cleanEnv() },
      ).out.split('\n'))
        if (r) refsIn.add(r);
    }
    m.containedIn = [...refsIn];
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const idsPath = join(main, `${IDS_PREFIX}${stamp}.json`);
  assertUntracked(idsPath);
  const record = matches.map((m) => ({
    class: m.term.cls,
    termLine: m.term.line,
    where: m.where,
    ...(m.where === 'file content' || m.where === 'path'
      ? { blob: m.id, commits: m.commits ?? [] }
      : {}),
    ...(m.where === 'commit message' ? { commits: [m.id] } : {}),
    ...(m.where === 'ref name' ? { ref: m.ref, commit: m.id } : {}),
    ...(m.url ? { url: m.url, kind: m.kind, number: m.number ?? null } : {}),
    accepted: m.term.cls === 'household' && m.accepted,
    refs: m.containedIn ?? [],
  }));
  writeFileSync(
    idsPath,
    JSON.stringify({ at: new Date().toISOString(), remote, matches: record }, null, 2) + '\n',
    { mode: 0o600 },
  );

  const failed = report(matches, signoff);
  say('\nNot read:');
  say(
    `  binary blobs: ${
      Object.entries(unread.binary)
        .map(([k, v]) => `${v} in ${k}`)
        .join(', ') || 'none'
    }; blobs over ${MAX_BLOB_BYTES / 1024 / 1024} MiB: ${unread.large}`,
  );
  say(
    '  numbers (ages, bodyweights), images, encoded or compressed text, a term split across lines, title edit history',
  );
  if (opts.noApi) say('  public text: SKIPPED (--no-api). This run does not prove the criterion.');
  if (truncated) say(`  edit history past 100 revisions: ${truncated} texts`);
  say(`\nids of every match: ${idsPath.slice(main.length + 1)}`);
  return failed ? EXIT.found : EXIT.clean;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      cleanup();
      process.exit(EXIT.error);
    });
  }
  try {
    return opts.push ? await pushMode(opts.rest[0]) : await fullScan(opts);
  } catch (e) {
    warn(`scan:refs: could not scan: ${e instanceof ScanError ? e.message : (e?.message ?? e)}`);
    return EXIT.error;
  } finally {
    cleanup();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  process.exitCode = await main();
