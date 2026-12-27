#!/usr/bin/env node
/**
 * Which heavy CI steps a pull request needs (DX-18 D7; plan: docs/plans/dx-18-heavy-runs-to-ci.md).
 *
 * Prints five flags, `run_mutations`, `run_build`, `run_e2e`, `run_import_pins` and `run_upgrade`, as
 * `key=value` lines, and appends them to `$GITHUB_OUTPUT` when that is set. `run_import_pins` is not a
 * step: the quality job's Test step passes it to vitest as `RUN_IMPORT_PINS`, and only
 * `apps/web/test/program-imports.test.ts` reads it (docs/plans/td-program-tables-import-graph.md D7).
 * `run_upgrade` gates the `migrate-upgrade` job (docs/plans/td-neon-branch-rehearsal.md, PR 1).
 *
 * - **Polarity:** every flag says RUN, and a workflow skips a step only on a literal `'false'`
 *   (`if: steps.scopes.outputs.run_e2e != 'false'`). A missing, empty or mistyped output runs.
 *   `changed-scopes.test.sh` fails if any workflow compares a scope with `== 'true'`.
 * - **Fail-safe:** any event other than `pull_request`, an unreadable base, a script error or an
 *   empty diff sets every flag to `true`.
 * - **Inputs:** `GITHUB_EVENT_NAME`; `BASE_SHA` (from `resolve-pr-base.sh`); the changed files are
 *   `git diff --name-only --no-renames -z <base> HEAD`, so a move counts its source path too.
 * - **The base's copy decides:** CI runs this file as `git show <base>:.github/scripts/changed-scopes.mjs`,
 *   so a PR cannot reclassify itself. The PR's own copy is exercised by its test. This catches
 *   mistakes, not a hostile author (the residual SECURITY.md accepts for the pin checker).
 *
 * - **Catalog data is not a mutation trigger** (DX-18 savings (c), docs/plans/dx-18-mutation-savings.md
 *   C1–C5): a file under `CATALOG_DATA` stops counting while `catalogReachable` proves that nothing
 *   `packages/db` runs, nor any other `@mat-plan/shared` export, reaches it. **What it gives up:** a
 *   path to the data the walk cannot see: one built at run time (a name assembled from pieces, a
 *   directory listing of a parent) rather than an import or a literal path it reads as text. The
 *   data is plain constants read only by two web DAL files no patch targets, and the nightly full run
 *   (docs/plans/dx-18-affected-mutations-on-main.md D4) runs every patch on `main` within a day, so
 *   the proof is moved to after the merge, not dropped.
 *
 * - **A pull request runs the mutation proof only for the database layer**
 *   (docs/plans/dx-18-mutations-on-database-prs.md): the triggers minus `MAIN_ONLY`, plus the files
 *   that run the proof (`PROOF_FILES`) and every file a patch edits. What it leaves out, the push that
 *   merges it proves: main keeps the whole trigger list, so it runs every patch (except for catalog
 *   data that nothing in the proof reaches, which triggers nowhere). The `mutations-plan`
 *   job then says so in its run summary.
 *
 * - **On `main`** (docs/plans/dx-18-affected-mutations-on-main.md): a `push` or `schedule` run of
 *   `refs/heads/main` that is given `MUTATION_BASE_SHA` (only CI's `mutations-plan` job passes it) diffs
 *   from that base, `F`, the last commit whose mutation proof ran every patch and passed. Any
 *   trigger (`mutationTriggered`) runs every patch; otherwise only the
 *   patches whose target files changed (`mutation_only`, their numbers), or none. Every other flag
 *   stays `true`. A missing, malformed, unknown, non-ancestor or over-36-hour-old base runs all. A
 *   nightly (`schedule`) runs all unless `F` is `HEAD`. `mutation_only` is printed only there: empty
 *   or absent means every patch.
 *
 * What never skips (format, lint, typecheck, tests, db:verify, gitleaks, the guards, the audit, the
 * status check) is not decided here: those steps take no flag. The one exception inside a step is
 * `run_import_pins`, which scopes a single test file of the suite, never the Test step.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Files that cannot change what the app builds or what the smoke sees. Formerly the e2e job's
 * `INERT` list (ci-e2e-auto-skip.md); defined here, once. An image is inert only under `docs/` or
 * `.github/`: one under `apps/web/` is app content.
 *
 * ⚠️ A `.github/` entry here also exempts its files from the mutation proof (`MUTATION_TRIGGERS`
 * lists no `.github/` path), except a `package.json` or `tsconfig*.json`, which trigger at any
 * depth. Nothing the mutation runner imports or runs may match one.
 *
 * The list is sound only while a path here is not code by another route. Two conditions:
 * - no tracked symbolic links, which `check-no-symlinks.mjs` enforces (in `format:check`);
 * - nothing that `next build`, the smoke or the mutation proof runs imports or reads a path here (a
 *   relative import, a tsconfig `paths` alias, a read by path). Only review enforces this one; the
 *   privacy notice's generator reads `docs/`, but in CI only its drift test runs it, in the Test step, which
 *   never skips.
 */
export const INERT = [
  /^docs\//, // all docs (plans, lessons, ADRs)
  /^[^/]+\.md$/, // root-level markdown (README, AGENTS, …)
  /^\.claude\//, // agent tooling: skills, settings
  /^\.github\/(?:ISSUE_TEMPLATE|PULL_REQUEST_TEMPLATE)(?:\/|\.md$)/, // the folder, or the one file
  /^\.github\/SECURITY\.md$/,
  /^\.github\/mermaid-check\//, // DX-20's PR-description parser: its own package; the app never imports it
  /^LICENSE$/,
  /^\.github\/.*\.(png|jpe?g|gif|svg|webp|ico)$/i, // images in docs/ are covered by docs/ above
];

/**
 * A change here can alter what a mutation patch applies to, or what runs the gate. `.github/` is not
 * listed: a workflow or script there runs every flag (`touchesWorkflowsOrScriptsIn`), except that a
 * pull request runs the mutations only for one in `PROOF_FILES`; and an `INERT`
 * file there (a template, SECURITY.md, the Mermaid parser, an image) is neither what a patch applies
 * to nor what runs the gate. A `package.json` or `tsconfig` under `.github/` still triggers below.
 */
const MUTATION_TRIGGERS = [
  /^packages\/db\//,
  /^packages\/shared\//,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /(^|\/)package\.json$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /^\.npmrc$/, // every shard runs `pnpm install`, which reads it
];

/**
 * The triggers a pull request leaves to main (docs/plans/dx-18-mutations-on-database-prs.md D2). A
 * list of what is LEFT OUT, so a new entry in `MUTATION_TRIGGERS` runs on pull requests by default.
 * The root `package.json` (it picks the shards' pnpm) and `packages/shared/package.json` (its
 * `exports` pick the file each shared import loads) are not left out. Nor is a file a patch edits,
 * which `scopesFor` asks about separately.
 */
const MAIN_ONLY = [
  /^packages\/shared\/(?!package\.json$)/, // the shapes, constants and catalog the writers import
  /^(?!packages\/(?:db|shared)\/).+\/package\.json$/, // another package's manifest
  /^(?!packages\/db\/)(?:.*\/)?tsconfig[^/]*\.json$/,
];

/**
 * What runs the proof, outside `packages/db`. Under `.github/` this list is the only thing that runs
 * it on a pull request: every other workflow or script there is left to main.
 * `changed-scopes.test.sh` derives the list from ci.yml's mutation jobs and fails unless it is equal.
 */
export const PROOF_FILES = [
  '.github/scripts/changed-scopes.mjs',
  '.github/scripts/heavy-slot.mjs',
  '.github/scripts/mutation-shards.sh',
  '.github/scripts/pid-lock.mjs',
  '.github/scripts/resolve-pr-base.sh',
  '.github/scripts/scopes-step.sh',
  '.github/workflows/ci.yml',
];

/** The run on `main` that set the base writes it; a base this much older than `HEAD` runs all (D3). */
export const MAX_BASE_AGE_SECONDS = 36 * 60 * 60;
const MAIN_REF = 'refs/heads/main';
const SHA = /^[0-9a-f]{40}$/;

const ALL_RUN = {
  run_mutations: true,
  run_build: true,
  run_e2e: true,
  run_import_pins: true,
  run_upgrade: true,
};

/**
 * What `apps/web/test/program-imports.test.ts` reads (D7): a change to none of these cannot change
 * its answer. Each entry has a case in `changed-scopes.test.sh`.
 */
export const IMPORT_PINS_SCOPE = [
  /^apps\/web\//, // wholesale: every scanned file, the guard, import-graph.ts, configs, assets
  /^packages\/db\/src\//, // the entry, the barrels, the closure walk (D3)
  /^packages\/db\/scripts\/verify\//, // the case table's one edge into scripts/ and its closure (Beta 1 PR 6)
  /^packages\/(?:shared|engine)\/src\//, // the shared/engine row (D3)
  /(^|\/)package\.json$/, // any depth: `exports`, `imports`, workspace links
  /(^|\/)tsconfig[^/]*\.json$/, // any depth
  /^\.npmrc$/, // linking and hoisting
  /^pnpm-(?:lock|workspace)\.yaml$/, // the workspace link and the TypeScript version
  /^\.github\/scripts\/(?:changed-scopes|test-changed)\.mjs$/,
];

/**
 * Whether a changed file is one the import pins read. An empty list proves nothing, so it runs.
 */
export const importPinsInScope = (files) =>
  files.length === 0 || files.some((f) => IMPORT_PINS_SCOPE.some((re) => re.test(f)));

/** A change under `.github/` that is not inert: a workflow or a script, which runs every flag. */
const touchesWorkflowsOrScriptsIn = (files) =>
  files.some((f) => f.startsWith('.github/') && !INERT.some((re) => re.test(f)));

/**
 * Whether the import pins run: `run_import_pins` on a PR, and the pre-push hook's choice
 * (`test-changed.mjs`), so CI and the hook decide by the same predicate. In scope, or a workflow or
 * script changed.
 */
export const runImportPins = (files) =>
  touchesWorkflowsOrScriptsIn(files) || importPinsInScope(files);

/**
 * The catalog's data. Pinned to `check-catalog-append-only.mjs`'s `DIR` by `changed-scopes.test.sh`:
 * CI runs this file alone, from the base (header), so it cannot import that one.
 */
export const CATALOG_DATA = 'packages/shared/src/catalog/data';
const inCatalogData = (f) => f.startsWith(`${CATALOG_DATA}/`);
/**
 * The files the exclusion covers: the data itself, `.ts` and `.json`. A `package.json` or
 * `tsconfig*.json` placed inside the directory changes resolution, so it still triggers.
 */
const isCatalogDataFile = (f) =>
  inCatalogData(f) && /\.(?:ts|json)$/.test(f) && !/\/(?:package|tsconfig[^/]*)\.json$/.test(f);

// The specifier scan and relative resolution of packages/shared/src/test-support/source-graph.ts,
// in plain JS for the same reason.
// Line comments first, and only where `//` follows a start of line, a space or punctuation (not a
// URL's `https://`): a `/*` inside a `//` comment must not swallow the code up to the next `*/`.
// What survives an unclosed `/*` stays as code, which only makes the walk see more.
const code = (text) =>
  text.replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '');
const SPECIFIER = /\b(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g;
const specifiersOf = (text) => [...code(text).matchAll(SPECIFIER)].map(([, s]) => s);
/** The code with every import specifier blanked: what is left that names the data is a read by path. */
const withoutSpecifiers = (text) => code(text).replace(SPECIFIER, '');
const SHARED = '@mat-plan/shared';
const CODE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const TEST_FILE = /\.test\.(?:[cm]?[jt]sx?)$/;
/**
 * A code file the walk cannot follow, or that reads the data by path. Any of these answers true:
 * - a non-literal `import(…)`/`require(…)`, or `createRequire`, names a module the scan cannot read;
 * - a path to the data as text (`readFileSync(new URL('…/shipped.json', import.meta.url))`, the way
 *   the proofs read repo files). Import specifiers are blanked first (`withoutSpecifiers`): an import is the walk's to judge.
 */
const UNFOLLOWABLE =
  /\b(?:import|require)\s*\(\s*[^'"\s]|\bcreateRequire\b|\b(?:import\.meta|require)\.resolve\b/;
const READS_DATA = /catalog\/data|shipped\.json|approved\.json/;
/** Inside `catalog/`, a relative path to its `data/` directory (`'./data/batch-03.ts'`) is a read too. */
const READS_DATA_RELATIVE = /['"`](?:\.\/|(?:\.\.\/)+)data(?:[/'"`])/;
/** Either project's tsconfig remapping specifiers (`paths`, `baseUrl`) is resolution the walk lacks. */
const TSCONFIGS = ['packages/db/tsconfig.json', 'packages/shared/tsconfig.json'];

/**
 * Whether anything a mutation run executes can reach the catalog's data. The entries are every
 * `@mat-plan/shared` export except `./catalog/data`, and every non-test code file in `packages/db/`
 * (`.ts`, `.mjs`, `.js`, …; scripts included). The walk follows relative specifiers and
 * `@mat-plan/shared[/x]` through the exports map. True, so the mutations run, on: a reached data
 * file; a first-party specifier that does not resolve (`#imports` included); a reached code file the
 * walk cannot follow or that names the data by path (`UNFOLLOWABLE`, `READS_DATA`); a tsconfig with
 * `paths` or `baseUrl`; no `packages/db` files at all.
 * `io` is `{ read(path), isFile(path), listDb() }`, repo-relative; any error it throws is the
 * caller's to read as true.
 */
export function catalogReachable(io) {
  // `extends` too: a base config's `paths` would remap resolution where the walk does not look.
  if (TSCONFIGS.some((f) => /"(?:paths|baseUrl|extends)"/.test(io.read(f)))) return true;
  const exportsMap = JSON.parse(io.read('packages/shared/package.json')).exports;
  const fromExports = (target) => posix.join('packages/shared', target);
  // undefined: a third-party package, not followed. null: first-party, and it does not resolve.
  const resolve = (from, spec) => {
    if (spec.startsWith('#')) return null; // package.json `imports`: not mapped here
    if (spec.startsWith('.')) {
      const base = posix.join(posix.dirname(from), spec);
      return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(io.isFile) ?? null;
    }
    // Another workspace package (`@mat-plan/db`, …) is first-party but not mapped here: treat it as
    // unresolved, so the walk runs everything rather than skipping a path it cannot follow.
    if (spec.startsWith('@mat-plan/') && spec !== SHARED && !spec.startsWith(`${SHARED}/`))
      return null;
    if (spec !== SHARED && !spec.startsWith(`${SHARED}/`)) return undefined;
    const target = exportsMap[`.${spec.slice(SHARED.length)}`];
    return typeof target === 'string' ? fromExports(target) : null;
  };
  const dbFiles = io.listDb();
  if (dbFiles.length === 0) return true; // nothing listed proves nothing
  const entries = [
    ...Object.entries(exportsMap)
      .filter(([key]) => key !== './catalog/data')
      .map(([, target]) => fromExports(target)),
    ...dbFiles.filter((f) => CODE_FILE.test(f) && !TEST_FILE.test(f)),
  ];
  const seen = new Set();
  const stack = [...entries];
  while (stack.length > 0) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (inCatalogData(file)) return true;
    const text = io.read(file);
    if (CODE_FILE.test(file)) {
      if (UNFOLLOWABLE.test(code(text))) return true;
      const rest = withoutSpecifiers(text);
      if (READS_DATA.test(rest)) return true;
      if (file.startsWith('packages/shared/src/catalog/') && READS_DATA_RELATIVE.test(rest))
        return true;
    }
    for (const spec of specifiersOf(text)) {
      const next = resolve(file, spec);
      if (next === null) return true; // unresolved: it could be the data
      if (next !== undefined) stack.push(next);
    }
  }
  return false;
}

/**
 * Whether a change can alter a mutation patch's result without being its target: main's test. A
 * pull request asks `runsProofOnPullRequest`, which is this list minus `MAIN_ONLY`.
 * The maintainer's ruling 2 of 2026-11-19 (dx-18-mutation-savings.md, B1): all of `packages/db/`.
 */
function mutationTriggered(files, catalogReaches) {
  const trigger = (f) => MUTATION_TRIGGERS.some((re) => re.test(f));
  return (
    touchesWorkflowsOrScriptsIn(files) ||
    files.some((f) => !isCatalogDataFile(f) && trigger(f)) ||
    (files.some(isCatalogDataFile) && catalogReaches())
  );
}

/** Whether one changed file runs the proof on a pull request, a patch's own targets aside. */
const runsProofOnPullRequest = (f) =>
  PROOF_FILES.includes(f) ||
  (MUTATION_TRIGGERS.some((re) => re.test(f)) && !MAIN_ONLY.some((re) => re.test(f)));

/**
 * Main's selection: `{ all: true }`, or `{ patches }`, the numbers of the verify-runner patches whose
 * target files changed (possibly none). `targets` are `mutations.mjs --list-targets` lines
 * (`<patch>\t<runner>\t<path>`); `committed` is every committed `.patch` file name. A listing that is
 * malformed or misses a committed patch proves nothing, so it runs all (H2). The race patches are
 * never listed: the e2e job runs them on every main run.
 */
export function mutationSelection(files, targets, committed, catalogReaches = () => true) {
  if (files.length === 0 || mutationTriggered(files, catalogReaches)) return { all: true };
  const rows = targets.map((line) => line.split('\t'));
  if (rows.length === 0 || rows.some((r) => r.length !== 3 || !/^\d+-/.test(r[0]) || !r[2])) {
    return { all: true };
  }
  const listed = new Set(rows.map(([patch]) => patch));
  if (committed.length === 0 || committed.some((p) => !listed.has(p))) return { all: true };
  const changed = new Set(files);
  const numbers = new Set(
    rows
      .filter(([, runner, path]) => runner === 'verify' && changed.has(path))
      .map(([patch]) => Number(/^(\d+)-/.exec(patch)[1])),
  );
  return { patches: [...numbers].sort((a, b) => a - b) };
}

/**
 * The flags for one list of changed files. `patchPaths()` returns every path a mutation patch
 * touches (`mutations.mjs --list-paths`): a change to one of those runs the proof wherever the file
 * is. It is called only when no other file already decided.
 */
export function scopesFor(files, patchPaths) {
  if (files.length === 0) return { ...ALL_RUN };
  const inert = files.every((f) => INERT.some((re) => re.test(f)));
  const touchesWorkflowsOrScripts = touchesWorkflowsOrScriptsIn(files);
  const trigger = (f) => MUTATION_TRIGGERS.some((re) => re.test(f));
  // `run_upgrade` (the migrate-upgrade job) is the mutation trigger without its patch-paths arm: a
  // change that can alter a migration, the seed or what installs them. It keeps the whole trigger
  // list, catalog data included, because the seed writes it.
  const upgrade = touchesWorkflowsOrScripts || files.some(trigger);
  const mutations =
    files.some(runsProofOnPullRequest) ||
    (() => {
      const paths = patchPaths();
      return files.some((f) => paths.has(f));
    })();
  return {
    run_mutations: mutations,
    run_build: touchesWorkflowsOrScripts || !inert,
    run_e2e: touchesWorkflowsOrScripts || !inert,
    run_import_pins: runImportPins(files),
    run_upgrade: upgrade,
  };
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

// HEAD's tree, as the shards would see it. Any error keeps the catalog data a trigger.
const catalogReachesHere = () => {
  try {
    return catalogReachable({
      read: (path) => readFileSync(path, 'utf8'),
      isFile: (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false,
      listDb: () => git(['ls-files', '-z', '--', 'packages/db']).split('\0').filter(Boolean),
    });
  } catch {
    return true; // an error proves nothing: the catalog data still triggers
  }
};

const changedSince = (base) =>
  git(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD']).split('\0').filter(Boolean);

/**
 * A `push` or `schedule` run of main, given `MUTATION_BASE_SHA` (D3's checks, in order: the shape
 * before git sees the value, then the commit, its ancestry and its age).
 */
function decideMain(event) {
  const all = (why) => ({ flags: { ...ALL_RUN }, why: `main: ${why}; every patch runs` });
  const base = process.env.MUTATION_BASE_SHA ?? '';
  if (!SHA.test(base)) return all('no full-proof base');
  try {
    git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${base}^{commit}`]);
    git(['merge-base', '--is-ancestor', base, 'HEAD']);
  } catch {
    return all(`base ${base} is not an ancestor of HEAD in this checkout`);
  }
  const time = (rev) => Number(git(['show', '-s', '--format=%ct', rev, '--']).trim());
  const age = time('HEAD') - time(base);
  if (!(age >= 0 && age <= MAX_BASE_AGE_SECONDS)) return all(`base ${base} is ${age}s older`);
  const head = git(['rev-parse', 'HEAD']).trim();
  if (event === 'schedule') {
    if (base !== head) return all(`nightly, base ${base}`);
    return {
      flags: { ...ALL_RUN, run_mutations: false, mutation_only: '' },
      why: `main: nightly, HEAD ${head} already passed every patch`,
    };
  }
  const files = changedSince(base);
  const targets = execFileSync('node', ['packages/db/scripts/mutations.mjs', '--list-targets'], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_OUTPUT: '' },
    timeout: 60_000,
  })
    .split('\n')
    .filter(Boolean);
  const committed = git(['ls-files', '-z', '--', 'packages/db/scripts/mutations/'])
    .split('\0')
    .filter((f) => f.endsWith('.patch'))
    .map((f) => posix.basename(f));
  const selection = mutationSelection(files, targets, committed, catalogReachesHere);
  if (selection.all) return all(`${files.length} changed file(s) since ${base}`);
  return {
    flags: {
      ...ALL_RUN,
      run_mutations: selection.patches.length > 0,
      mutation_only: selection.patches.join(','),
    },
    why: `main: ${files.length} changed file(s) since ${base}; patches [${selection.patches}]`,
  };
}

function decide() {
  const event = process.env.GITHUB_EVENT_NAME;
  if (
    (event === 'push' || event === 'schedule') &&
    process.env.GITHUB_REF === MAIN_REF &&
    process.env.MUTATION_BASE_SHA !== undefined
  ) {
    return decideMain(event);
  }
  if (process.env.GITHUB_EVENT_NAME !== 'pull_request') {
    return { flags: { ...ALL_RUN }, why: `event ${process.env.GITHUB_EVENT_NAME || '(none)'}` };
  }
  const base = process.env.BASE_SHA ?? '';
  if (!/^[0-9a-f]{40}$/.test(base)) return { flags: { ...ALL_RUN }, why: 'no base SHA' };
  const files = changedSince(base);
  // HEAD's patches, listed by HEAD's runner: they are what the shards would apply. That is the PR's
  // own code, so it gets no GITHUB_OUTPUT to write to and a minute to answer. Any change to the
  // runner is under packages/db/ (or in PROOF_FILES) and already ran the shards, so this runs only on
  // a PR that left it untouched.
  const patchPaths = () =>
    new Set(
      execFileSync('node', ['packages/db/scripts/mutations.mjs', '--list-paths'], {
        encoding: 'utf8',
        env: { ...process.env, GITHUB_OUTPUT: '' },
        timeout: 60_000,
      })
        .split('\n')
        .filter(Boolean),
    );
  const flags = scopesFor(files, patchPaths);
  return {
    flags,
    why: `${files.length} changed file(s)`,
    leftToMain: !flags.run_mutations && mutationTriggered(files, catalogReachesHere),
  };
}

/**
 * On a pull request whose proof is left to main, says so where a person reading the run sees it.
 * Only `mutations-plan` passes `MUTATION_BASE_SHA` (empty on a pull request), so the other jobs that
 * ask for scopes do not repeat it. A notice that cannot be written never changes a flag.
 */
function noteLeftToMain() {
  if (process.env.MUTATION_BASE_SHA === undefined || !process.env.GITHUB_STEP_SUMMARY) return;
  try {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      '### Mutation proof: not run on this pull request\n\n' +
        'It changes files the proof depends on, but not the database layer. `main` runs every patch ' +
        'after the merge, and a red run there opens the issue "mutation gate red on main".\n',
    );
  } catch (error) {
    console.error(`changed-scopes: no run summary written: ${error?.message ?? error}`);
  }
}

function main() {
  let result;
  try {
    result = decide();
  } catch (error) {
    result = {
      flags: { ...ALL_RUN },
      why: `error: ${String(error?.message ?? error).split('\n')[0]}`,
    };
  }
  const lines = Object.entries(result.flags).map(([k, v]) => `${k}=${v}`);
  console.log(lines.join('\n'));
  console.error(`changed-scopes: ${result.why}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
  if (result.leftToMain) noteLeftToMain();
}

// Run when executed, not when imported: compared by real path, because the copy CI runs sits in
// $RUNNER_TEMP and a symlinked temp dir would otherwise never match. An argv[1] that no longer
// exists means "imported" (an importer, such as code-health.mjs, run from a deleted path).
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
if (runAsScript()) main();
