#!/usr/bin/env node
/**
 * PreToolUse(Bash | Edit | Write | MultiEdit | NotebookEdit) guard: an agent never merges or
 * approves a pull request that changes a verifier, and never dismantles what gates one.
 *
 * Since #1119, verifiers.yml runs the PR diff checks from main's copy, and a pull request that
 * touches a path in `.github/verifier-paths` waits on the maintainer's approval; verifier-label.yml
 * labels it `verifier-change`. Every agent acts through the maintainer's GitHub account, so GitHub
 * cannot tell an agent's merge or approval from theirs. This hook refuses the agent's side.
 * Both workflows need an Actions policy before GitHub runs them (SECURITY.md → Supply chain); this hook
 * needs neither: it reads the pull request's files itself.
 * Plan: docs/plans/dx-verifier-label-and-hook.md (ii). Self-test: guard-verifiers.test.sh.
 *
 * BEST-EFFORT, NOT A SECURITY BOUNDARY. A script run by name, `curl` with `gh auth token`,
 * `node -e`, an existing `gh` alias, a session started outside this project, an agent that edits
 * this file, `board.py` or its local `origin/main`, or a branch whose `.claude/settings.json` drops
 * the hook all get past it. The boundary is the agents' own GitHub identity (part (d), the
 * maintainer's call); .github/SECURITY.md → Supply chain names the residuals.
 *
 * Denied, for a pull request in THIS repository (a `-R`, a URL or a `GH_REPO=` directly on the call
 * that names another repository, or a command run in another repository's directory, is left alone):
 *   - `gh pr merge` without a number or URL, or without `--match-head-commit` equal to the head read
 *     here; `--auto` and `--admin` always; a verifier pull request (labelled, a changed file on
 *     origin/main's list, or a file list GitHub returned short) unless `board.py pr <n> approved`
 *     exits 0 (an in-force approval record sourced from the maintainer; board decision
 *     pr/ops-checks-4/answers). Until the board has that command, every such merge is denied;
 *   - `gh pr review --approve` on a verifier pull request;
 *   - `gh api` writes to the merge, review, deployment, environment, ruleset, branch-protection,
 *     workflow-disable, Actions-permission and refs/heads/main endpoints; to a `verifiers` or
 *     `verifier-label` run or job; that remove or delete the label; GraphQL mutations of the same,
 *     and any GraphQL query this hook cannot read (from a file, stdin or a shell expansion);
 *   - removing the label (`gh pr|issue edit --remove-label`, `gh label delete|edit`), disabling the
 *     two workflows, cancelling, re-running or deleting their runs, `gh alias set|import`;
 *   - `git push` from this repository to `main` (a refspec on the command line, globs and `:`
 *     included, `--all`, `--mirror`, a bare push from `main`; not a push target set in git config).
 * An Edit/Write to a verifier path in this repository gets a notice (a system message, no
 * decision), in every session (maintainer, 2026-12-18).
 *
 * Failure: malformed input, or an error before anything guarded is recognized, allows (as the
 * sibling guards do). Once a command is recognized as guarded, every failure denies: a lookup that
 * errors, times out (one 12 s deadline, inside the 30 s registration) or answers anything else, and
 * an exception here. No escape hatch: an agent could type one; a person runs these from a terminal.
 *
 * Integrity: before a lookup this hook compares its own file and each module it imports with
 * origin/main's blobs, and denies on a difference: the copy that runs is main's (the registration
 * starts the main checkout's copy, never a worktree's).
 *
 * Under CI (`CI`/`GITHUB_ACTIONS`) it exits before importing anything: every import is dynamic.
 */
const live = !process.env.CI && !process.env.GITHUB_ACTIONS;
if (!live) process.exit(0);

const DEADLINE_MS = 12_000;
const CALL_CAP_MS = 6_000;
const VERIFIER_WORKFLOWS = ['verifiers', 'verifier-label'];
const INTEGRITY_FILES = [
  '.claude/hooks/guard-verifiers.mjs',
  '.claude/hooks/guard-main-checkout.mjs',
  '.github/scripts/verifier-paths.mjs',
];
const GRAPHQL_DENIED = [
  'mergePullRequest',
  'enablePullRequestAutoMerge',
  'addPullRequestReview',
  'submitPullRequestReview',
  'approveDeployments',
  'reviewDeployments',
  'RepositoryRuleset',
  'BranchProtectionRule',
  'removeLabelsFromLabelable',
  'clearLabelsFromLabelable',
  'deleteLabel',
  'updateLabel',
  'mergeBranch',
  'updateRef',
  'deleteRef',
  'createCommitOnBranch',
  'enqueuePullRequest',
];
// gh flags that take a value (skipped when finding positionals). Ambiguous one-letter booleans
// (`pr review -a/-c/-r`) are left out on purpose.
const GH_VALUE_FLAGS = new Set([
  '-R', '--repo', '-t', '--title', '-b', '--body', '-F', '--body-file', '-A', '--author-email',
  '--subject', '--match-head-commit', '--remove-label', '--add-label', '-l', '--label', '-X',
  '--method', '-f', '--raw-field', '--field', '-H', '--header', '--input', '-q', '--jq',
  '--template', '--job', '--json', '-m', '--milestone', '-B', '--base', '--hostname', '--cache',
  '-p', '--preview', '--name', '--color', '--description',
]); // prettier-ignore

const t0 = Date.now();
const deadline = Math.min(
  DEADLINE_MS,
  Number(process.env.GUARD_VERIFIERS_TEST_DEADLINE_MS) || DEADLINE_MS,
);
let committed = false; // a guarded action was recognized: from here every failure denies

class Deny extends Error {}
const deny = (why) => {
  throw new Deny(why);
};

let mods; // dynamic imports, loaded after the CI exit
async function load() {
  const [cp, fs, path, url, util] = await Promise.all([
    import('node:child_process'),
    import('node:fs'),
    import('node:path'),
    import('node:url'),
    import('node:util'),
  ]);
  const self = fs.realpathSync(url.fileURLToPath(import.meta.url));
  const root = path.resolve(path.dirname(self), '..', '..');
  const guard = await import(
    url.pathToFileURL(path.join(root, '.claude/hooks/guard-main-checkout.mjs')).href
  );
  mods = { cp, fs, path, url, root, guard, execFile: util.promisify(cp.execFile) };
}

/** Run a program within what is left of the deadline; its stdout, or a Deny. */
async function run(file, args, opts = {}) {
  const left = deadline - (Date.now() - t0);
  if (left <= 0) deny('the lookups ran out of time');
  try {
    const { stdout } = await mods.execFile(file, args, {
      timeout: Math.min(CALL_CAP_MS, left),
      maxBuffer: 8 << 20,
      ...opts,
    });
    return stdout;
  } catch (e) {
    if (opts.allowFail) return null;
    deny(`\`${[file, ...args.slice(0, 3)].join(' ')}\` failed or timed out`);
  }
}

const gitSync = (dir, ...args) => {
  try {
    return mods.cp
      .execFileSync('git', ['-C', dir, ...args], {
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000,
      })
      .toString()
      .trim();
  } catch {
    return null;
  }
};

/** This repository: its common dir, main checkout root, owner/name, board folder. */
function us() {
  if (us.v) return us.v;
  const common = gitSync(mods.root, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  if (!common) return (us.v = null);
  const main = mods.path.dirname(common);
  const origin = gitSync(mods.root, 'remote', 'get-url', 'origin') ?? '';
  const slug = normalizeRepo(origin);
  const board = mods.path.join(mods.path.dirname(main), `${mods.path.basename(main)}-board`);
  return (us.v = { common: mods.fs.realpathSync(common), main, slug, board });
}

/** `https://github.com/O/N.git`, `git@github.com:O/N`, `O/N` → `o/n`; anything else → null. */
function normalizeRepo(s) {
  const m =
    /^(?:(?:https?:\/\/|ssh:\/\/)?(?:[^@/]+@)?(?:www\.)?github\.com[/:])?([^/\s:]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(
      s.trim(),
    );
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
}

/** Is `dir` in this repository? An unknown directory counts as ours. */
function dirIsOurs(dir, unsure) {
  if (unsure || !dir) return true;
  let d = dir;
  while (!mods.fs.existsSync(d) && mods.path.dirname(d) !== d) d = mods.path.dirname(d);
  const common = gitSync(d, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  if (!common) return false;
  try {
    return mods.fs.realpathSync(common) === us().common;
  } catch {
    return true;
  }
}

/** A repository named by the user: ours (true), another (false), or not named (null). */
function namedRepoIsOurs(value) {
  if (value.includes('$')) return true; // not a literal: counts as ours
  const n = normalizeRepo(value);
  if (!n) return true;
  return n === us().slug;
}

// ─── gh argument reading ──────────────────────────────────────────────────────────────────────────

function readGh(args) {
  const pos = [];
  const flags = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') {
      pos.push(...args.slice(k + 1));
      break;
    }
    if (a.startsWith('--') && a.includes('='))
      flags.push([a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]);
    else if (GH_VALUE_FLAGS.has(a)) flags.push([a, args[++k] ?? '']);
    else if (/^-[A-Za-z]./.test(a)) {
      // Combined short flags, as gh's parser reads them: `-ab x` is `-a -b x`, `-iX PUT` is
      // `-i -X PUT`, `-Xpost` is `-X post`; a value flag takes the rest of the word or the next one.
      for (let i = 1; i < a.length; i++) {
        const f = `-${a[i]}`;
        if (GH_VALUE_FLAGS.has(f)) {
          const rest = a.slice(i + 1).replace(/^=/, '');
          flags.push([f, rest !== '' ? rest : (args[++k] ?? '')]);
          break;
        }
        flags.push([f, null]);
      }
    } else if (a.startsWith('-')) flags.push([a, null]);
    else pos.push(a);
  }
  const has = (...names) => flags.some(([f]) => names.includes(f));
  const values = (...names) => flags.filter(([f]) => names.includes(f)).map(([, v]) => v ?? '');
  return { pos, flags, has, values };
}

/**
 * Which repository a gh call acts on: ours (true) or another (false). Only a `GH_REPO=` assignment
 * directly on the call can name another one. An export, or the hook's own environment, may not reach
 * the call, and text (a heredoc, a --body) never does: those can only make the answer "ours".
 */
function ghRepoIsOurs(inv, g, command) {
  const r = g.values('-R', '--repo');
  if (r.length) return r.some(namedRepoIsOurs);
  const url = g.pos.find((p) => /github\.com\//i.test(p));
  if (url) {
    const m = /github\.com\/([^/]+)\/([^/]+)/i.exec(url);
    return m ? namedRepoIsOurs(`${m[1]}/${m[2]}`) : true;
  }
  if (inv.ghRepo) return namedRepoIsOurs(inv.ghRepo);
  const env = [...command.matchAll(/\bGH_REPO=(["']?)([^\s;&|)"']*)\1/g)].map((m) => m[2]);
  if (process.env.GH_REPO) env.push(process.env.GH_REPO);
  return env.some(namedRepoIsOurs) || dirIsOurs(inv.dir, inv.unsure);
}

/** The pull request number from a positional (digits or a /pull/<n> URL), or deny. */
function prNumber(g, from) {
  const p = g.pos[from];
  if (p && /^[1-9][0-9]*$/.test(p)) return p;
  const m = p && /\/pull\/([1-9][0-9]*)(?:[/?#]|$)/.exec(p);
  if (m) return m[1];
  deny('name the pull request by number or URL');
}

// ─── lookups ──────────────────────────────────────────────────────────────────────────────────────

let integrityDone = false;
async function integrity() {
  if (integrityDone) return;
  const { main } = us();
  const local = (
    await run('git', [
      '-C',
      main,
      'hash-object',
      ...INTEGRITY_FILES.map((f) => mods.path.join(main, f)),
    ])
  )
    .trim()
    .split('\n');
  const remote = (
    await run('git', ['-C', main, 'rev-parse', ...INTEGRITY_FILES.map((f) => `origin/main:${f}`)])
  )
    .trim()
    .split('\n');
  INTEGRITY_FILES.forEach((f, i) => {
    if (!/^[0-9a-f]{40}$/.test(local[i] ?? '') || local[i] !== remote[i])
      deny(
        `${f} in the main checkout differs from origin/main: pull main there (git pull --ff-only origin main)`,
      );
  });
  integrityDone = true;
}

function slugOrDeny() {
  const s = us().slug;
  if (!s) deny("cannot read this repository's owner/name from origin");
  return s;
}

/** { head, verifier } for pull request n. */
async function prState(n) {
  await integrity();
  const slug = slugOrDeny();
  const info = await run('gh', [
    'api',
    `repos/${slug}/pulls/${n}`,
    '--jq',
    '[.head.sha, .changed_files, ([.labels[].name] | tojson)] | @tsv',
  ]);
  const [head, changed, labelsJson] = info.trim().split('\t');
  if (!/^[0-9a-f]{40}$/.test(head ?? '') || !/^[0-9]+$/.test(changed ?? ''))
    deny('unexpected answer for the pull request');
  let labels;
  try {
    labels = JSON.parse(labelsJson);
  } catch {
    deny('unexpected labels for the pull request');
  }
  if (!Array.isArray(labels)) deny('unexpected labels for the pull request');
  const vp = await verifierPaths();
  if (labels.some((l) => String(l).toLowerCase() === vp.VERIFIER_LABEL))
    return { head, verifier: true };
  const rows = await run('gh', [
    'api',
    '--paginate',
    `repos/${slug}/pulls/${n}/files?per_page=100`,
    '--jq',
    '.[] | [.filename, .previous_filename] | tojson',
  ]);
  const lines = rows.split('\n').filter(Boolean);
  // A list that is short, or at the API's maximum, may have lost the verifier path.
  if (lines.length < Number(changed) || lines.length >= vp.FILES_API_MAX)
    return { head, verifier: true };
  const names = [];
  for (const l of lines) {
    let row;
    try {
      row = JSON.parse(l);
    } catch {
      deny('unexpected file list for the pull request');
    }
    if (!Array.isArray(row)) deny('unexpected file list for the pull request');
    for (const x of row) if (typeof x === 'string') names.push(x);
  }
  const list = await run('git', ['-C', us().main, 'show', 'origin/main:.github/verifier-paths']);
  const globs = vp.parseList(list);
  if (!globs.length) deny("origin/main's verifier list is empty");
  return { head, verifier: vp.matches(globs, names).length > 0 };
}

const verifierPaths = () =>
  import(
    mods.url.pathToFileURL(mods.path.join(us().main, '.github/scripts/verifier-paths.mjs')).href
  );

/** Exit 0 from `board.py pr <n> approved` is the approval; any other exit, a timeout or no board
 * denies. The record is not bound to a head: --match-head-commit binds the merge to the head read here. */
async function boardApproves(n) {
  const tool = mods.path.join(us().board, 'tools', 'board.py');
  if (!mods.fs.existsSync(tool)) return false;
  return (await run('python3', ['-I', tool, 'pr', n, 'approved'], { allowFail: true })) !== null;
}

async function runIsVerifiers(runId) {
  await integrity();
  const slug = slugOrDeny();
  const name = (
    await run('gh', [
      'run',
      'view',
      runId,
      '-R',
      slug,
      '--json',
      'workflowName',
      '--jq',
      '.workflowName',
    ])
  ).trim();
  if (!name) deny('unexpected answer for the run');
  return VERIFIER_WORKFLOWS.includes(name.toLowerCase());
}
async function jobRun(jobId) {
  await integrity();
  const slug = slugOrDeny();
  const id = (
    await run('gh', ['api', `repos/${slug}/actions/jobs/${jobId}`, '--jq', '.run_id'])
  ).trim();
  if (!/^[0-9]+$/.test(id)) deny('unexpected answer for the job');
  return id;
}

// ─── the checks ───────────────────────────────────────────────────────────────────────────────────

const isLabel = (v) => v.split(',').some((x) => x.trim().toLowerCase() === 'verifier-change');
const isVerifierWorkflow = (v) => {
  const w = v
    .toLowerCase()
    .replace(/^\.github\/workflows\//, '')
    .replace(/\.ya?ml$/, '');
  return VERIFIER_WORKFLOWS.includes(w) || /^[0-9]+$/.test(w) || w.includes('$');
};

async function checkGh(inv, command) {
  const g = readGh(inv.args);
  const [a, b] = g.pos;
  const guarded =
    (a === 'pr' && ['merge', 'review', 'edit'].includes(b)) ||
    (a === 'issue' && b === 'edit') ||
    (a === 'label' && ['delete', 'edit'].includes(b)) ||
    (a === 'workflow' && b === 'disable') ||
    (a === 'run' && ['cancel', 'rerun', 'delete'].includes(b)) ||
    (a === 'alias' && ['set', 'import'].includes(b)) ||
    a === 'api';
  if (!guarded) return;
  if (a === 'alias') {
    committed = true;
    deny('`gh alias set|import` can hide a guarded command');
  }
  if (a === 'api') return checkApi(inv, g, command);
  if (!ghRepoIsOurs(inv, g, command)) return;
  if (a === 'pr' && b === 'merge') {
    committed = true;
    if (g.has('--auto', '--admin')) deny("`gh pr merge --auto/--admin` is the maintainer's");
    const n = prNumber(g, 2);
    const want = g.values('--match-head-commit')[0];
    if (!want) deny('add --match-head-commit <the head sha> to gh pr merge');
    const { head, verifier } = await prState(n);
    if (want !== head) deny(`--match-head-commit is not #${n}'s head (${head})`);
    if (verifier && !(await boardApproves(n)))
      deny(
        `#${n} changes a verifier: only the maintainer merges it (no approval in force for ${head})`,
      );
    return;
  }
  if (a === 'pr' && b === 'review') {
    if (!g.flags.some(([f, v]) => (f === '--approve' && v !== 'false') || f === '-a')) return;
    committed = true;
    const n = prNumber(g, 2);
    const { verifier } = await prState(n);
    if (verifier) deny(`#${n} changes a verifier: only the maintainer approves it`);
    return;
  }
  if ((a === 'pr' || a === 'issue') && b === 'edit') {
    if (g.values('--remove-label').some(isLabel)) {
      committed = true;
      deny('the verifier-change label is removed only by the maintainer');
    }
    return;
  }
  if (a === 'label') {
    if (!g.pos[2] || isLabel(g.pos[2]) || g.pos[2].includes('$')) {
      committed = true;
      deny('the verifier-change label is changed only by the maintainer');
    }
    return;
  }
  if (a === 'workflow') {
    if (!g.pos[2] || isVerifierWorkflow(g.pos[2])) {
      committed = true;
      deny('the verifiers and verifier-label workflows are disabled only by the maintainer');
    }
    return;
  }
  if (a === 'run') {
    committed = true;
    const job = g.values('--job')[0];
    let id = job ? await jobRun(/^[0-9]+$/.test(job) ? job : deny('name the job by id')) : g.pos[2];
    if (!id || !/^[0-9]+$/.test(id)) deny('name the run by id');
    if (await runIsVerifiers(id))
      deny(
        'a verifiers or verifier-label run is cancelled, re-run or deleted only by the maintainer',
      );
  }
}

/** A `gh api` endpoint as a path: URL-decoded, a full `https://<host>[/api/v3]/` URL reduced to its
 * path, leading slashes and the query dropped. */
function apiPath(raw) {
  let ep = raw;
  try {
    ep = decodeURIComponent(ep);
  } catch {
    // not valid percent-encoding: matched as written
  }
  return ep
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*(\/api\/v3)?/i, '')
    .replace(/^\/+/, '')
    .replace(/\?.*$/, '');
}

async function checkApi(inv, g, command) {
  const endpoint = apiPath(g.pos[1] ?? '');
  const fields = [...g.values('-f', '--raw-field'), ...g.values('-F', '--field')];
  const method = (
    g.values('-X', '--method').at(-1) ?? (fields.length || g.has('--input') ? 'POST' : 'GET')
  ).toUpperCase();
  if (endpoint.toLowerCase() === 'graphql') {
    const queries = [...g.values('-f', '--raw-field'), ...g.values('-F', '--field')]
      .filter((v) => v.startsWith('query='))
      .map((v) => v.slice(6));
    const fromFile =
      g.has('--input') || g.values('-F', '--field').some((v) => v.startsWith('query=@'));
    const unreadable =
      fromFile ||
      queries.length === 0 ||
      queries.some((q) => !q.includes('{') || q.includes('$(…)'));
    const named = queries.some((q) => GRAPHQL_DENIED.some((d) => q.includes(d)));
    if (unreadable || named) {
      committed = true;
      deny(
        unreadable
          ? 'a GraphQL query this hook cannot read (a file, stdin or a shell expansion)'
          : 'a GraphQL mutation that merges, approves or removes a gate',
      );
    }
    return;
  }
  if (method === 'GET') return;
  let ep = endpoint;
  const repoPart = /^repos\/([^/]+)\/([^/]+)\/(.*)$/.exec(ep);
  if (repoPart) {
    const named = repoPart[1].startsWith('{') ? null : `${repoPart[1]}/${repoPart[2]}`;
    if (named !== null && !namedRepoIsOurs(named)) return;
    if (named === null && !dirIsOurs(inv.dir, inv.unsure)) return;
    ep = repoPart[3];
  } else if (!dirIsOurs(inv.dir, inv.unsure) && !ep.includes('$')) return;
  const lower = ep.toLowerCase();
  const fieldsText = fields.join('\n');
  const reasons = [
    [/^pulls\/[^/]+\/merge$/, 'merging through the API'],
    [/^pulls\/[^/]+\/reviews(\/[^/]+\/events)?$/, null], // below: an approval unless a visible other event
    [/pending_deployments$/, 'approving a deployment'],
    [/(^|\/)environments(\/|$)/, 'changing an environment'],
    [/(^|\/)rulesets(\/|$)/, 'changing a ruleset'],
    [/^branches\/.+\/protection(\/|$)/, 'changing branch protection'],
    [/^actions\/workflows\/[^/]+\/disable$/, 'disabling a workflow'],
    [/^actions\/permissions(\/|$)/, 'changing Actions permissions'],
    [/^git\/refs\/heads\/main$/, 'moving main'],
    [/^merges$/, 'merging a branch through the API'],
    [/^contents\//, 'committing through the contents API'],
    [/^issues\/[^/]+\/labels$/, method === 'POST' ? null : 'replacing or clearing labels'],
    [/^issues\/[^/]+\/labels\/verifier-change$/, 'removing the verifier-change label'],
    [/^labels\/verifier-change$/, 'changing the verifier-change label'],
  ];
  if (lower.includes('$')) {
    committed = true;
    deny('a write to an endpoint this hook cannot read (a shell expansion)');
  }
  if (/^git\/refs$/.test(lower) && /refs\/heads\/main\b/i.test(fieldsText)) {
    committed = true;
    deny('creating refs/heads/main through the API');
  }
  for (const [re, why] of reasons) {
    if (!re.test(lower)) continue;
    if (re.source.startsWith('^pulls\\/[^/]+\\/reviews')) {
      const events = fields.filter((f) => /^event=/i.test(f)).map((f) => f.slice(6).toUpperCase());
      const visible =
        !g.has('--input') &&
        events.length > 0 &&
        events.every((e) => e === 'COMMENT' || e === 'REQUEST_CHANGES');
      if (visible) return;
      committed = true;
      deny('a review whose event is APPROVE or not visible on the command line');
    }
    if (why === null) return;
    committed = true;
    deny(`${why} is the maintainer's`);
  }
  const runM = /^actions\/runs\/([0-9]+)(\/|$)/.exec(lower);
  const jobM = /^actions\/jobs\/([0-9]+)\/rerun$/.exec(lower);
  if (runM || jobM) {
    committed = true;
    const id = runM ? runM[1] : await jobRun(jobM[1]);
    if (await runIsVerifiers(id))
      deny('a verifiers or verifier-label run is changed only by the maintainer');
  }
}

async function checkPush(inv) {
  if (!dirIsOurs(inv.dir, inv.unsure)) return;
  const { unsafeRefDestination, namesMainInAnotherCase } = mods.guard;
  const pos = [];
  let del = false;
  const VALUE = new Set(['--repo', '-o', '--push-option', '--receive-pack', '--exec']);
  for (let k = 0; k < inv.args.length; k++) {
    const a = inv.args[k];
    if (['--all', '--mirror', '--branches'].includes(a)) {
      committed = true;
      deny(`git push ${a} can move main`);
    }
    if (a === '--delete' || a === '-d') del = true;
    else if (VALUE.has(a)) k++;
    else if (!a.startsWith('-')) pos.push(a);
  }
  const refspecs = pos.slice(1);
  const isMain = (r) => unsafeRefDestination(r) || namesMainInAnotherCase(r);
  let current = null;
  const branch = () =>
    (current ??= inv.unsure ? null : gitSync(inv.dir, 'branch', '--show-current'));
  if (refspecs.length === 0) {
    if (del) return;
    const b = branch();
    if (b === null || b.toLowerCase() === 'main') {
      committed = true;
      deny('a bare git push from main (or an unknown directory): name the branch');
    }
    return;
  }
  for (const r of refspecs) {
    const colon = r.lastIndexOf(':');
    let dst = colon >= 0 ? r.slice(colon + 1) : r.replace(/^\+/, '');
    if (colon < 0 && (dst === 'HEAD' || dst === '@')) dst = branch() ?? 'main';
    // A glob (`refs/heads/*`) or the matching refspec (`:`) can update main too.
    if (dst.includes('$') || dst.includes('*') || r.replace(/^\+/, '') === ':' || isMain(dst)) {
      committed = true;
      deny("git push to main is the maintainer's (through a pull request)");
    }
  }
}

async function checkBash(command, cwd) {
  if (!/\bgh\b|git/.test(command.replace(/['"\\]/g, ''))) return;
  for (const inv of mods.guard.invocations(command, cwd)) {
    if (inv.kind === 'gh' && inv.args) await checkGh(inv, command);
    else if (inv.kind === 'git' && inv.sub === 'push') await checkPush(inv);
  }
}

/** Edit tools: a verifier path in this repository gets the notice. No network. */
function checkEdit(file, cwd) {
  if (typeof file !== 'string' || !file) return null;
  const abs = mods.path.resolve(cwd, file);
  let d = abs;
  while (!mods.fs.existsSync(d) && mods.path.dirname(d) !== d) d = mods.path.dirname(d);
  const top = gitSync(d, 'rev-parse', '--show-toplevel');
  if (!top || !dirIsOurs(d, false)) return null;
  let rel;
  try {
    rel = mods.path.relative(
      mods.fs.realpathSync(top),
      mods.path.join(mods.fs.realpathSync(d), mods.path.relative(d, abs)),
    );
  } catch {
    return null;
  }
  return { rel };
}

async function main() {
  const raw = await new Promise((ok) => {
    let s = '';
    process.stdin.on('data', (c) => (s += c));
    process.stdin.on('end', () => ok(s));
  });
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return; // malformed: allow
  }
  await load();
  if (!us()) return;
  const cwd = typeof input?.cwd === 'string' ? input.cwd : process.cwd();
  const tool = input?.tool_name;
  const ti = input?.tool_input ?? {};
  if (tool && tool !== 'Bash') {
    const hit = checkEdit(ti.file_path ?? ti.notebook_path, cwd);
    if (!hit) return;
    const vp = await verifierPaths();
    const list = gitSync(us().main, 'show', 'origin/main:.github/verifier-paths') ?? '';
    if (!vp.matches(vp.parseList(list), [hit.rel]).length) return;
    const msg = `${hit.rel} is a verifier path: a pull request that changes it needs the ${vp.VERIFIER_LABEL} label and the maintainer's approval; only the maintainer merges it.`;
    process.stdout.write(JSON.stringify({ systemMessage: msg }));
    return;
  }
  if (typeof ti.command !== 'string') return;
  await checkBash(ti.command, cwd);
}

main().catch((e) => {
  if (!(e instanceof Deny) && !committed) return; // not guarded: allow, as the siblings do
  const why =
    e instanceof Deny ? e.message : `the verifier guard failed (${e?.message ?? e}); denied`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `guard-verifiers: ${why}. A verifier change is merged and approved only by the maintainer (docs/plans/dx-verifier-label-and-hook.md).`,
      },
    }),
  );
});
