#!/usr/bin/env node
/**
 * Per-route client JavaScript budget (PERF-1 (b)). Plans: docs/plans/perf-1-bundle-size.md, and
 * docs/plans/perf-1-bundle-guard-vs-main.md for the comparison with the base's build.
 * ⚠️ THIS HEADER IS THE ONE HOME for what is measured, the tolerance and the exit codes; AGENTS.md
 * and review-pr point here rather than restating them.
 *
 * WHAT IS MEASURED. Uncompressed bytes of client JavaScript, from a production Turbopack build:
 *   - one row per app route: the JS a first visit loads, summed over the route's chunk list in
 *     `.next/diagnostics/route-bundle-stats.json` (Next 16 dropped "First Load JS" from the printed
 *     build table; that file replaced it, and it is undocumented);
 *   - one `(lazy client chunks)` row: every `.next/static/chunks/**\/*.js` that is in NO route's
 *     first-load list, except the polyfills (`build-manifest.json` → `polyfillFiles`). It catches
 *     code only `dynamic()` loads (inferred: `dynamic()` code a route renders on the server can sit
 *     in that route's first-load list, where its route row catches it instead). It was `(all client chunks)` until 2026-11-20, which also summed
 *     first-load chunks, so a Turbopack regrouping that duplicates shared code across routes (no
 *     route loading more) tripped it: #798, +121.9 KiB with the lazy chunks byte-identical. The
 *     route rows already hold first-load code.
 * The guard sums the bytes ITSELF with `stat` and ignores Next's `firstLoadUncompressedJsBytes`, whose
 * writer silently skips missing files. From the stats file it takes only the routes and their chunk
 * lists, and it refuses the writer's two quiet omissions with a count check against
 * `server/app-paths-manifest.json` (its `/page` keys, minus `/_global-error/page`, which Next always
 * filters out, must equal the number of rows). Every check runs on both builds.
 *
 * WHAT IS NOT MEASURED. Core Web Vitals timings (LCP, INP, CLS: PERF-1 (a) and PERF-2), CSS, server
 * code and route handlers, and Clerk's scripts, which load from Clerk's CDN rather than
 * `.next/static`. Since the lazy row replaced the all-chunks row (2026-11-20), nothing measures the
 * TOTAL distinct client JS: shared code the bundler copies into several route groups (each page
 * loads the same, but moving between them re-downloads it) and a PR that grows many routes by just
 * under the budget each are both unmeasured. Gzip is not measured either: uncompressed bytes track parse and compile cost, and an
 * exact comparison should not depend on a zlib version.
 * Since the comparison is with the base's build (2026-12-11), growth that no single PR shows is
 * not budgeted either: many PRs each under the budget, two PRs green against the same base that land
 * together (no run measures their sum, and main's push run does not gate), and a new or renamed
 * route (a rename is one route gone and one new; its size is in a warning and the status line). The
 * push run's summary on main keeps every route's absolute size, so drift can be read afterwards.
 *
 * THE BUDGET. On a pull request, CI builds the PR's base (the merge ref's first parent,
 * `resolve-pr-base.sh`) in the same run, and each row of the PR's build is compared with the same row
 * of the base's. Growth of more than TOLERANCE_BYTES (8 KiB uncompressed) fails. A shrink passes. A
 * route new in the PR is a warning, a route gone a notice; neither fails. A different Next version
 * between the two builds is printed, never gated on: a framework bump's growth counts against the
 * budget like any other. Two builds of one source differ by a few bytes (2–4 B on three rows, PERF-1's
 * U1, 2026-11-19), far inside the budget.
 *
 * THE MODE comes from GITHUB_EVENT_NAME, which the runner sets and no step can drop:
 *   - `pull_request`: compare with the base. It FAILS CLOSED (exit 2) when the base was not
 *     measured: an empty BASE_SHA, no `--base-next-dir`, the base's `.next` and the PR's being one
 *     folder, a base folder whose HEAD is not BASE_SHA, or BASE_BUILD_OUTCOME other than `success`.
 *     The one way out is for when main itself does not build: the `ci-skip-bundle-base` label
 *     (SKIP_BUNDLE_BASE=true; add it, then push, since labels are read from the event) turns a base
 *     build whose outcome is `failure` into a `::warning::` and "not compared", exit 0. When the base
 *     did build, the label changes nothing.
 *     ACCEPTED GROWTH (docs/plans/perf-1-bundle-growth-label.md). A row past the budget passes,
 *     as a `::warning::`, only when BOTH hold: the PR has the `bundle-growth-accepted` label
 *     (BUNDLE_GROWTH_ACCEPTED=true, from the job's event context like SKIP_BUNDLE_BASE, so no
 *     earlier step can forge it) AND the PR body has a line for that row,
 *     `Bundle growth \`<row>\`: <what grew and why>`: the route as Next names it (or
 *     `(lazy client chunks)`), in backticks, after optional spaces and a `-`/`*`/`+` marker, with a
 *     reason holding at least 20 letters or digits. Lines inside HTML comments do not count; the first line
 *     that qualifies for a row wins. The body is read from GITHUB_EVENT_PATH (never an `env:` value
 *     or a `${{ }}` expression), and only when a row is past the budget. The reason is printed in
 *     ONE place, the accepted row's `::warning::` line: every character a person cannot see or
 *     that reorders text (controls, format and bidi characters, zero-width, tags, separators,
 *     default-ignorables such as the Hangul fillers) as `?`, cut to 300 code points, `##[` broken, then escaped; the table and status line mark
 *     the row accepted and never print it, and an unlabelled PR's body is never printed. A
 *     reviewer reads those warnings at the head being shipped, not the rendered body (review-pr,
 *     dimension 11). The label and the body are read from the event: add or edit, then push. A
 *     line covers its row's whole delta on every later push. Never put this label in
 *     `.github/dependabot.yml`: it would accept every bump's growth on lines upstream wrote.
 *   - `push`: measure main's build and write the sizes to the step summary; never gates (each PR was
 *     compared with its own base).
 *   - anything else: exit 2.
 * The guard is PR-controlled, like every CI script (.github/SECURITY.md → Supply chain).
 *
 * Usage (CI only; there is no local script, and a local build's bytes differ from CI's):
 *   node .github/scripts/check-bundle-size.mjs [--next-dir apps/web/.next] [--base-next-dir <dir>]
 *        [--summary <path>]
 *   env: GITHUB_EVENT_NAME, BUILD_OUTCOME (steps.build.outcome), BASE_SHA (steps.base.outputs.sha),
 *        BASE_BUILD_OUTCOME (steps.base_build.outcome), SKIP_BUNDLE_BASE, BUNDLE_GROWTH_ACCEPTED,
 *        GITHUB_EVENT_PATH (the runner's), GITHUB_ACTIONS
 *   `--summary` defaults to $GITHUB_STEP_SUMMARY; the summary is also printed to stdout.
 *   `--base-next-dir` has no default, so a step that drops it cannot compare a build with itself.
 * Exit: 0 pass, growth accepted (every row past the budget accepted), reported (push), not measured
 * (`BUILD_OUTCOME=skipped`: a docs/tooling-only change), or not compared under the skip label · 1 a
 * row grew past the budget and is not accepted · 2 cannot measure (a missing or misshapen input on
 * either build, a chunk outside .next/static, a base that was not built or is not BASE_SHA, a
 * failed Build, an unknown event, a row past the budget with an unreadable or misshapen event file,
 * or any unexpected throw — never a pass).
 *
 * It READS JSON FROM `.next` ONLY and never imports or requires from it. Every value that came from
 * a file or the environment is escaped before it reaches an annotation or a table cell.
 */
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOLERANCE_BYTES = 8 * 1024;
const LAZY_CHUNKS_ROW = '(lazy client chunks)';
const SKIP_BASE_LABEL = 'ci-skip-bundle-base';
const ACCEPT_LABEL = 'bundle-growth-accepted';
const ATTRIBUTION_PREFIX = 'Bundle growth';
const MIN_REASON_CHARS = 20;
const MAX_REASON_CHARS = 300;
/** What a person cannot see or that can reorder text: controls, format characters (bidi marks and
 * overrides, zero-width characters, the BOM, tag characters), private use, unassigned, surrogates,
 * the line and paragraph separators, and every default-ignorable code point (the Hangul fillers,
 * which are letters that render blank; variation selectors; the combining grapheme joiner). Each
 * becomes `?` when a line is read. */
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Cn}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;
const STATS_KEYS = ['firstLoadChunkPaths', 'firstLoadUncompressedJsBytes', 'route'];
const GLOBAL_ERROR_PAGE = '/_global-error/page';
const SKIP_NOTICE =
  '::notice::bundle size not measured (docs/tooling-only change (changed-scopes.mjs)); job still reports success.';

class CannotMeasure extends Error {}
const fail = (msg) => {
  throw new CannotMeasure(msg);
};

/** For any value that came from a file: `%`, CR and LF, so it cannot start or end a workflow command.
 * The runner shows an annotation's text as it is, so nothing here escapes for markdown. */
const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
/** The same, for a markdown table cell: `|` would end it. The backslash goes first, or a value's own
 * `\|` would become `\\|`, an escaped backslash and a live `|`. */
const cell = (s) => esc(s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
/** A signed delta: `0`, bytes under 1 KiB (`+312 B`), else KiB to one place (`+8.0 KiB`). */
const kib = (bytes) => {
  if (bytes === 0) return '0';
  const sign = bytes > 0 ? '+' : '-';
  const abs = Math.abs(bytes);
  return abs < 1024 ? `${sign}${abs} B` : `${sign}${(abs / 1024).toFixed(1)} KiB`;
};
const commas = (n) => n.toLocaleString('en-US');

function readJson(file, label) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    fail(`cannot read ${label} (${esc(file)})`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(`${label} is not valid JSON`);
  }
}

const exactKeys = (obj, want, at) => {
  const keys = Object.keys(obj).sort().join(',');
  if (keys !== [...want].sort().join(',')) {
    fail(`${at} must have exactly [${want.join(', ')}]; has [${esc(keys)}]`);
  }
};

/** Steps 2–3: the routes and their chunk lists, after the shape and count checks. */
function readRoutes(nextDir) {
  const stats = readJson(
    join(nextDir, 'diagnostics/route-bundle-stats.json'),
    'route-bundle-stats.json',
  );
  if (!Array.isArray(stats) || stats.length === 0) {
    fail('route-bundle-stats.json has no routes (expected a non-empty array)');
  }
  const seen = new Set();
  stats.forEach((row, i) => {
    const at = `route-bundle-stats.json[${i}]`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) fail(`${at} is not an object`);
    exactKeys(row, STATS_KEYS, at);
    // A route starts with `/`: that keeps inherited names (`constructor`) out, and keeps a row from
    // overwriting the synthetic `(lazy client chunks)` one.
    if (typeof row.route !== 'string' || !row.route.startsWith('/')) {
      fail(`${at}.route must be a string that starts with /`);
    }
    const paths = row.firstLoadChunkPaths;
    if (!Array.isArray(paths) || !paths.length || !paths.every((p) => typeof p === 'string')) {
      fail(`${at}.firstLoadChunkPaths must be a non-empty string[]`);
    }
    if (seen.has(row.route)) fail(`${at} repeats the route ${esc(row.route)}`);
    seen.add(row.route);
  });
  const manifest = readJson(
    join(nextDir, 'server/app-paths-manifest.json'),
    'app-paths-manifest.json',
  );
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    fail('app-paths-manifest.json is not an object');
  }
  const pages = Object.keys(manifest).filter((k) => k.endsWith('/page') && k !== GLOBAL_ERROR_PAGE);
  if (pages.length !== stats.length) {
    fail(
      `page count mismatch: app-paths-manifest.json lists ${pages.length} page(s) (not counting ${GLOBAL_ERROR_PAGE}) but route-bundle-stats.json has ${stats.length} row(s); Next skipped a route`,
    );
  }
  return stats;
}

/** Step 4: a file's size, after proving its real path stays under .next/static. */
function sizeOf(file, staticRoot, label) {
  let real;
  try {
    real = realpathSync(file);
  } catch {
    fail(`chunk file missing: ${esc(label)}`);
  }
  if (!real.startsWith(staticRoot + sep)) fail(`chunk path ${esc(label)} is outside .next/static`);
  return statSync(real).size;
}

function measure(nextDir) {
  const projectDir = dirname(nextDir);
  const staticDir = join(nextDir, 'static');
  let staticRoot;
  try {
    staticRoot = realpathSync(staticDir);
  } catch {
    fail(`no ${esc(staticDir)}`);
  }
  const routes = readRoutes(nextDir);
  const framework = readJson(join(nextDir, 'diagnostics/framework.json'), 'framework.json');
  if (typeof framework?.version !== 'string') fail('framework.json has no string version');
  const buildManifest = readJson(join(nextDir, 'build-manifest.json'), 'build-manifest.json');
  const polyfills = buildManifest?.polyfillFiles;
  if (!Array.isArray(polyfills) || !polyfills.every((p) => typeof p === 'string')) {
    fail('build-manifest.json has no polyfillFiles string[]');
  }

  const measured = {};
  const firstLoad = new Set(); // real paths, so a symlinked or `..` spelling cannot dodge it
  for (const { route, firstLoadChunkPaths } of routes) {
    for (const p of firstLoadChunkPaths) {
      sizeOf(resolve(projectDir, p), staticRoot, p); // proves it exists and stays under .next/static
      firstLoad.add(realpathSync(resolve(projectDir, p)));
    }
    measured[route] = [...new Set(firstLoadChunkPaths)].reduce(
      (sum, p) => sum + sizeOf(resolve(projectDir, p), staticRoot, p),
      0,
    );
  }
  const skip = new Set(polyfills.map((p) => resolve(nextDir, p)));
  let lazy = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js') && !skip.has(p)) {
        const size = sizeOf(p, staticRoot, relative(projectDir, p));
        if (!firstLoad.has(realpathSync(p))) lazy += size;
      }
    }
  };
  walk(join(staticDir, 'chunks'));
  measured[LAZY_CHUNKS_ROW] = lazy;
  return { next: framework.version, routes: measured };
}

/** `measure`, with the build's name on any refusal, so a message says which of the two it is about. */
function measureBuild(nextDir, which) {
  try {
    return measure(nextDir);
  } catch (e) {
    if (e instanceof CannotMeasure) fail(`${which}: ${e.message}`);
    throw e;
  }
}

/** The PR's base, proven: a folder of its own, checked out at BASE_SHA. */
function checkBase({ nextDir, baseNextDir, baseSha }) {
  if (!baseSha)
    fail('BASE_SHA is empty on a pull_request; the step must pass steps.base.outputs.sha');
  if (!baseNextDir) fail("--base-next-dir is required on a pull_request (the base's .next)");
  const real = (dir, which) => {
    try {
      return realpathSync(dir);
    } catch {
      return fail(`${which}: no ${esc(dir)}`);
    }
  };
  if (real(nextDir, "this PR's build") === real(baseNextDir, "the base's build")) {
    fail("--base-next-dir is this PR's own .next; the base must be built in a folder of its own");
  }
  const git = (args) =>
    execFileSync('git', ['-C', dirname(resolve(baseNextDir)), ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  let head;
  let want;
  try {
    head = git(['rev-parse', 'HEAD']);
    want = git(['rev-parse', '--verify', `${baseSha}^{commit}`]);
  } catch {
    fail(`cannot read the base folder's commit, or BASE_SHA ${esc(baseSha)}`);
  }
  if (head !== want) {
    fail(`the base folder is at ${esc(head)}, not BASE_SHA ${esc(want)}`);
  }
}

const sortRoutes = (routes) =>
  Object.entries(routes).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
const budget = `+${(TOLERANCE_BYTES / 1024).toFixed(1)} KiB`;

/** The sizes alone: a push, or a PR whose base did not build under the label. */
function sizesTable(after) {
  return [
    '| route | bytes |',
    '| --- | --: |',
    ...sortRoutes(after.routes).map(([route, bytes]) => `| ${cell(route)} | ${bytes} |`),
  ];
}

/** `text` with every HTML comment removed: `<!--` to the next `-->`, or to the end when unclosed. */
function stripComments(text) {
  let out = '';
  let i = 0;
  for (;;) {
    const open = text.indexOf('<!--', i);
    if (open === -1) return out + text.slice(i);
    out += text.slice(i, open);
    const close = text.indexOf('-->', open + 2); // `<!-->` and `<!--->` are empty comments
    if (close === -1) return out;
    i = close + 3;
  }
}

/**
 * The body's attribution lines, from the pull_request event file the runner writes. Read only when
 * a row is past the budget. A line is `Bundle growth \`<row>\`: <reason>`, after optional spaces or
 * tabs and a `-`/`*`/`+` list marker; its reason has INVISIBLE characters as `?` and holds at least
 * MIN_REASON_CHARS letters or digits; HTML comments are
 * removed first, and the first line that qualifies for a row wins. A line split and `indexOf`
 * only: no regex that can backtrack over a 65,536-character body. Returns Map<row, reason>.
 */
function readAttributions(eventPath) {
  // No event file (a local run; the runner always sets one): no lines, so the row fails.
  if (!eventPath) return new Map();
  const event = readJson(eventPath, 'the pull_request event (GITHUB_EVENT_PATH)');
  const pr = event?.pull_request;
  if (!pr || typeof pr !== 'object' || Array.isArray(pr)) {
    fail('the event has no pull_request object');
  }
  const { body } = pr;
  if (body !== null && body !== undefined && typeof body !== 'string') {
    fail("the event's pull_request.body is neither a string nor null");
  }
  const lines = new Map();
  const prefix = `${ATTRIBUTION_PREFIX} \``;
  for (const raw of stripComments(body ?? '').split(/\r\n|\r|\n/)) {
    let at = 0;
    while (raw[at] === ' ' || raw[at] === '\t') at++;
    if ('-*+'.includes(raw[at] ?? 'x') && (raw[at + 1] === ' ' || raw[at + 1] === '\t')) {
      at += 2;
      while (raw[at] === ' ' || raw[at] === '\t') at++;
    }
    if (!raw.startsWith(prefix, at)) continue;
    const end = raw.indexOf('`:', at + prefix.length);
    if (end === -1) continue;
    const row = raw.slice(at + prefix.length, end);
    const reason = raw
      .slice(end + 2)
      .trim()
      .replace(INVISIBLE, '?')
      .trim();
    const visible = reason.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    if (!row || row.includes('`') || visible < MIN_REASON_CHARS) continue;
    if (!lines.has(row)) lines.set(row, reason);
  }
  return lines;
}

/**
 * A reason for the accepted row's `::warning::` line, the one place it is printed. INVISIBLE
 * characters are already `?` (readAttributions). Cut to MAX_REASON_CHARS code points, so a
 * surrogate pair is never split; `##[` is broken (the runner's older command syntax matches it
 * anywhere in a line); then `esc`.
 */
const reasonText = (r) => {
  const points = [...r];
  const cut =
    points.length > MAX_REASON_CHARS ? `${points.slice(0, MAX_REASON_CHARS).join('')}…` : r;
  return esc(cut.replace(/##\[/g, '## ['));
};

function compare(before, after, baseSha, { labelled, eventPath }) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const out = [];
  const rows = [];
  const added = [];
  const past = [];
  for (const [route, bytes] of Object.entries(after.routes)) {
    if (!Object.hasOwn(before.routes, route)) {
      added.push([route, bytes]);
      notes.push(
        `::warning::bundle: ${esc(route)} is new in this PR (${commas(bytes)} B); nothing to compare it with`,
      );
      continue;
    }
    const delta = bytes - before.routes[route];
    const row = { route, before: before.routes[route], after: bytes, delta, accepted: false };
    rows.push(row);
    if (delta > TOLERANCE_BYTES) past.push(row);
  }
  if (past.length) {
    const lines = readAttributions(eventPath);
    for (const r of past) {
      const measured = `${esc(r.route)} ${kib(r.delta)} (+${commas(r.delta)} B; ${commas(r.before)} → ${commas(r.after)})`;
      const reason = lines.get(r.route);
      if (labelled && reason !== undefined) {
        r.accepted = true;
        warnings.push(
          `::warning::bundle: ${measured}; past the budget ${budget}, accepted under the ${ACCEPT_LABEL} label: ${reasonText(reason)}`,
        );
        continue;
      }
      const line = `${ATTRIBUTION_PREFIX} \`${esc(r.route)}\`: <what grew and why>`;
      const hint = labelled
        ? `the PR has the ${ACCEPT_LABEL} label, but its body has no line "${line}" (a reason with at least ${MIN_REASON_CHARS} letters or digits); add it, then push`
        : reason !== undefined
          ? `the PR body attributes it; add the ${ACCEPT_LABEL} label, then push`
          : `if this growth is intended, add the ${ACCEPT_LABEL} label and the line "${line}" to the PR body, then push`;
      errors.push(
        `::error::bundle: ${measured}; budget ${budget} against the base's build. ${hint}`,
      );
    }
  }
  const gone = sortRoutes(before.routes).filter(([route]) => !Object.hasOwn(after.routes, route));
  for (const [route, bytes] of gone) {
    notes.push(`::notice::bundle: ${esc(route)} is gone in this PR (was ${commas(bytes)} B)`);
  }

  if (before.next !== after.next) {
    out.push(
      `Next ${esc(before.next)} → ${esc(after.next)} (framework growth counts against the same budget).`,
      '',
    );
  }
  out.push('| route | base | this PR | delta |', '| --- | --: | --: | --: |');
  rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || (a.route < b.route ? -1 : 1));
  for (const r of rows)
    out.push(
      `| ${cell(r.route)} | ${r.before} | ${r.after} | ${kib(r.delta)}${r.accepted ? ', accepted' : ''} |`,
    );
  for (const [route, bytes] of added.sort(([a], [b]) => (a < b ? -1 : 1))) {
    out.push(`| ${cell(route)} | — | ${bytes} | new |`);
  }
  for (const [route, bytes] of gone) out.push(`| ${cell(route)} | ${bytes} | — | gone |`);

  const base = `the base's build (${esc(baseSha.slice(0, 12))}, Next ${esc(before.next)})`;
  const unbudgeted = added.length
    ? ` New, not budgeted: ${added.map(([r, b]) => `${esc(r)} (${commas(b)} B)`).join(', ')}.`
    : '';
  const accepted = past.filter((r) => r.accepted);
  const status = errors.length
    ? `Bundle size: **FAIL**, ${errors.length} row(s) grew past ${budget} against ${base} and are not accepted${accepted.length ? ` (${accepted.length} more accepted under the \`${ACCEPT_LABEL}\` label)` : ''}; see the errors (\`next analyze\` shows why a number moved).${unbudgeted}`
    : accepted.length
      ? `Bundle size: **growth accepted**, ${accepted.length} row(s) past ${budget} of ${base}, each attributed in the PR body under the \`${ACCEPT_LABEL}\` label: ${accepted.map((r) => `${esc(r.route)} (${kib(r.delta)})`).join(', ')}. ${rows.length - accepted.length} row(s) within the budget.${unbudgeted}`
      : `Bundle size: **pass**, ${rows.length} row(s) within ${budget} of ${base}.${unbudgeted}`;
  return {
    code: errors.length ? 1 : 0,
    status,
    out,
    lines: [...notes, ...warnings, ...errors],
  };
}

function run({
  nextDir,
  baseNextDir,
  buildOutcome,
  baseBuildOutcome,
  baseSha,
  event,
  skipBase,
  onCi,
  labelled,
  eventPath,
}) {
  if (event !== 'pull_request' && event !== 'push') {
    fail(`GITHUB_EVENT_NAME is ${esc(event || '(empty)')}; the guard runs on pull_request or push`);
  }
  if (buildOutcome === 'skipped') {
    console.log(SKIP_NOTICE);
    return {
      code: 0,
      status: 'Bundle size: **not measured** (docs/tooling-only change; Build skipped).',
      out: [],
    };
  }
  if (buildOutcome === 'failure' || buildOutcome === 'cancelled') {
    fail(`the Build step's outcome is ${esc(buildOutcome)}; there is nothing to measure`);
  }
  if (onCi && !buildOutcome) {
    fail('BUILD_OUTCOME is empty on CI; the step must pass steps.build.outcome');
  }

  if (event === 'push') {
    const after = measureBuild(nextDir, "main's build");
    return {
      code: 0,
      status: `Bundle size: **reported**, ${Object.keys(after.routes).length} row(s) measured on main (Next ${esc(after.next)}); a push is not compared: each PR was compared with its own base.`,
      out: sizesTable(after),
    };
  }

  if (baseBuildOutcome !== 'success') {
    if (skipBase && baseBuildOutcome === 'failure') {
      const after = measureBuild(nextDir, "this PR's build");
      console.log(
        `::warning::bundle: not compared: the base's build failed and the PR has the ${SKIP_BASE_LABEL} label`,
      );
      return {
        code: 0,
        status: `Bundle size: **not compared**: the base's build failed, and the PR has the \`${SKIP_BASE_LABEL}\` label. This PR's sizes are below.`,
        out: sizesTable(after),
      };
    }
    fail(
      `the base's build outcome is ${esc(baseBuildOutcome || '(empty)')}; there is nothing to compare with. When main itself does not build, add the ${SKIP_BASE_LABEL} label and push.`,
    );
  }
  checkBase({ nextDir, baseNextDir, baseSha });
  const before = measureBuild(baseNextDir, "the base's build");
  const after = measureBuild(nextDir, "this PR's build");
  const result = compare(before, after, baseSha, { labelled, eventPath });
  for (const l of result.lines) console.log(l);
  return result;
}

function main(argv) {
  const flag = (name, dflt) => {
    const i = argv.indexOf(name);
    if (i === -1) return dflt;
    return argv[i + 1] ?? fail(`${name} needs a value`);
  };
  let summaryFile = process.env.GITHUB_STEP_SUMMARY;
  let result;
  try {
    summaryFile = flag('--summary', summaryFile);
    const baseNextDir = flag('--base-next-dir', '');
    result = run({
      nextDir: resolve(flag('--next-dir', 'apps/web/.next')),
      baseNextDir: baseNextDir && resolve(baseNextDir),
      buildOutcome: process.env.BUILD_OUTCOME ?? '',
      baseBuildOutcome: process.env.BASE_BUILD_OUTCOME ?? '',
      baseSha: process.env.BASE_SHA ?? '',
      event: process.env.GITHUB_EVENT_NAME ?? '',
      skipBase: process.env.SKIP_BUNDLE_BASE === 'true',
      onCi: Boolean(process.env.GITHUB_ACTIONS),
      labelled: process.env.BUNDLE_GROWTH_ACCEPTED === 'true',
      eventPath: process.env.GITHUB_EVENT_PATH ?? '',
    });
  } catch (e) {
    const why = e instanceof CannotMeasure ? e.message : `unexpected error: ${esc(e?.stack ?? e)}`;
    console.log(`::error::bundle: cannot measure: ${why}`);
    result = { code: 2, status: `Bundle size: **could not measure**: ${why}`, out: [] };
  }
  const summary =
    ['## Bundle size (PERF-1)', '', result.status, '', ...result.out].join('\n') + '\n';
  console.log(summary);
  try {
    if (summaryFile) appendFileSync(summaryFile, summary);
  } catch (e) {
    console.log(`::error::bundle: cannot write the step summary: ${esc(e?.message ?? e)}`);
    return 2;
  }
  return result.code;
}

// Run when executed, not when imported (changed-scopes.mjs's realpath comparison).
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  process.exit(main(process.argv.slice(2)));
}
