#!/usr/bin/env node
// The commands CI runs from the package manifests are the pinned ones
// (docs/plans/dx-narrow-verifier-list.md).
//
//   node .github/scripts/check-gate-commands.mjs           # `pnpm gates:check`, CI's quality job
//   node .github/scripts/check-gate-commands.mjs --write   # refresh the pin after a change you mean
//
// The manifests are not verifier paths, so a dependency bump waits for nobody. This is what holds the
// parts of them that could switch a check off: they must match gate-commands.json, which IS a
// verifier path. CI calls it with `node` directly after the checkout, before any step that could run a
// package's code or the pull request's npm settings, so nothing can rewrite the check first.
//
// 🔴 Manifest paths, manifest keys and workspace-file lines are allowlists: what this script does not
// know is red, never skipped. Script names and config file names are refused by name instead, so a
// new one that pnpm obeys has to be added here. pnpm reads YAML; this reads a small subset of
// it by line and refuses the rest, because each YAML form it does not know (a quoted key, a `<<`
// merge, an indented root) can carry `scriptShell`, which makes every `pnpm run` pass.
//
// `--write` refreshes the values of what the pin already names. To pin another script, add its name
// to the pin with an empty value first; to drop one, delete its line. A new manifest
// goes in the pin first as `{ "keys": {}, "scripts": {} }`; a removed one's entry is deleted by hand.
// The self-test fails when a
// workflow, hook or guard starts running a script the pin does not hold.
//
// Not covered: a swapped dependency (an alias, an override, a lockfile edit) and the tools' own
// config files. Node built-ins only; it starts only git.
//
// Exit 0: clean. 1: a finding. 2: git could not answer, or the pin could not be read or written.
// Self-test: check-gate-commands.test.sh.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const PIN = '.github/scripts/gate-commands.json';
const FIX = `If you mean this change, run \`node .github/scripts/check-gate-commands.mjs --write\` and commit ${PIN}; the pull request then waits for the maintainer. A new or removed manifest or script is first added to or deleted from the pin by hand (see this script's header).`;

/** What a bump or ordinary package work edits. Every other top-level key is compared with the pin. */
const FREE_KEYS = new Set([
  'version',
  'description',
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
  'peerDependenciesMeta',
  'main',
  'types',
  'exports',
]);
/** Run by pnpm at install. */
const INSTALL_SCRIPTS = [
  'preinstall',
  'install',
  'postinstall',
  'preprepare',
  'prepare',
  'postprepare',
  'pnpm:devPreinstall',
];
/** `pnpm <name>` runs a script of that name in place of the program a hook or a script means. */
const SHADOWING_SCRIPTS = ['commitlint', 'lint-staged', 'exec', 'audit'];
/** Vercel's Next.js builder runs either one instead of `build`. */
const DEPLOY_SCRIPTS = ['vercel-build', 'now-build'];
/**
 * Files pnpm or npm would obey, wherever they sit. None is needed today. pnpm loads `.pnp.cjs` into
 * every Node process it starts; as a folder too, so every part of a path is tested.
 */
const REFUSED_FILE =
  /^(?:\.npmrc|\.pnp\..*|\.?pnpmfile\..*|binding\.gyp|package\.ya?ml|package\.json5|pnpm-workspace\.yml)$/i;
/** A committed one can put its own `node` ahead of the real one, or run a hook at install. */
const INSTALLED = /(?:^|\/)node_modules(?:\/|$)/i;
const MANIFEST = /^package\.json$/i;
const WORKSPACE_FILE = /^pnpm-workspace\.yaml$/i;

const findings = [];
const red = (path, reason) => findings.push(`${JSON.stringify(path)}  ${reason}`);
const die = (message) => {
  console.error(`check-gate-commands: ${message}`);
  process.exit(2);
};
const quote = (value) => JSON.stringify(value);
/** A long `a && b` chain is pinned one command per line, so two additions rarely conflict. */
const split = (command) => (command.includes(' && ') ? command.split(' && ') : command);
const join = (pinned) => (Array.isArray(pinned) ? pinned.join(' && ') : pinned);

function readText(path) {
  try {
    if (!lstatSync(path).isFile()) throw new Error('not a regular file');
    return readFileSync(path, 'utf8');
  } catch (e) {
    red(path, `cannot be read: ${e.code ?? e.message}`);
    return null;
  }
}

// ── package.json ─────────────────────────────────────────────────────────────────────────────────

function readManifest(path) {
  const text = readText(path);
  if (text === null) return null;
  try {
    const json = JSON.parse(text);
    if (json === null || typeof json !== 'object' || Array.isArray(json)) throw new Error();
    return json;
  } catch {
    red(path, 'is not a JSON object');
    return null;
  }
}

const VERSION = /^pnpm@(\d+)\.(\d+)\.(\d+)$/;
/** The pinned major, at or above the pinned version: pnpm 10 obeys settings pnpm 11 ignores. */
function packageManagerFinding(value, floor) {
  const have = VERSION.exec(value ?? '');
  const want = VERSION.exec(floor);
  if (!have) return `"packageManager" is ${quote(value)}, not \`pnpm@\` and a plain version`;
  const [h, w] = [have, want].map((m) => m.slice(1).map(Number));
  if (h[0] !== w[0]) return `"packageManager" ${value} is another major than the pinned ${floor}`;
  return h[1] < w[1] || (h[1] === w[1] && h[2] < w[2])
    ? `"packageManager" ${value} is older than the pinned ${floor}`
    : null;
}

function checkManifest(path, pin) {
  const json = readManifest(path);
  if (json === null) return;
  const keys = new Set([...Object.keys(json), ...Object.keys(pin.keys)]);
  for (const key of keys) {
    if (key === 'scripts' || key === 'packageManager' || FREE_KEYS.has(key)) continue;
    if (!Object.hasOwn(pin.keys, key)) red(path, `has a key the pin does not hold: ${quote(key)}`);
    else if (!isDeepStrictEqual(json[key], pin.keys[key]))
      red(path, `${quote(key)} differs from the pin`);
  }
  if (pin.packageManager !== undefined || json.packageManager !== undefined) {
    const reason =
      pin.packageManager === undefined
        ? 'has a key the pin does not hold: "packageManager"'
        : packageManagerFinding(json.packageManager, pin.packageManager);
    if (reason) red(path, reason);
  }

  const scripts = json.scripts ?? {};
  if (typeof scripts !== 'object' || Array.isArray(scripts)) {
    red(path, '"scripts" is not an object');
    return;
  }
  for (const [name, pinned] of Object.entries(pin.scripts)) {
    if (!Object.hasOwn(scripts, name)) red(path, `script ${quote(name)} is pinned and missing`);
    else if (scripts[name] !== join(pinned))
      red(path, `script ${quote(name)} differs from the pinned command`);
  }
  const beside = new Set(Object.keys(pin.scripts).flatMap((name) => [`pre${name}`, `post${name}`]));
  for (const name of Object.keys(scripts)) {
    if (Object.hasOwn(pin.scripts, name)) continue;
    if (beside.has(name)) red(path, `script ${quote(name)} would run beside a pinned script`);
    else if (INSTALL_SCRIPTS.includes(name)) red(path, `script ${quote(name)} runs at install`);
    else if (SHADOWING_SCRIPTS.includes(name))
      red(path, `script ${quote(name)} would run in place of the program of that name`);
    else if (DEPLOY_SCRIPTS.includes(name))
      red(path, `script ${quote(name)} would replace "build" on deploy`);
  }
}

// ── pnpm-workspace.yaml ──────────────────────────────────────────────────────────────────────────

const SCALAR = String.raw`(?:'([^'\\]*)'|"([^"\\]*)"|([A-Za-z0-9^~][\w.^~<>=@/:*-]*))`;
const COMMENT = String.raw`(?: +#.*)?`;
const BLOCK_KEY = new RegExp(`^(packages|catalog|allowBuilds|overrides):${COMMENT}$`);
const LIST_ITEM = new RegExp(`^  - ${SCALAR}${COMMENT}$`);
const MAP_ENTRY = new RegExp(`^  ${SCALAR}: ${SCALAR}${COMMENT}$`);
const isNoise = (line) => /^ *(?:#.*)?$/.test(line);
const scalar = (m, from) => m[from] ?? m[from + 1] ?? m[from + 2];

/** The two blocks the pin holds, or null after a finding. `catalog` and `overrides` stay free. */
function readWorkspace(path, text) {
  const blocks = {};
  let current = null;
  let ok = true;
  const refuse = (index, reason) => {
    red(path, `line ${index + 1} ${reason}`);
    ok = false;
  };
  text.split('\n').forEach((line, index) => {
    if (isNoise(line)) return;
    const key = BLOCK_KEY.exec(line);
    if (key) {
      current = key[1];
      if (Object.hasOwn(blocks, current)) return refuse(index, `repeats "${current}"`);
      blocks[current] = current === 'packages' ? [] : new Map();
      return;
    }
    if (current === 'packages') {
      const item = LIST_ITEM.exec(line);
      if (item) return void blocks.packages.push(scalar(item, 1));
    } else if (current !== null) {
      const entry = MAP_ENTRY.exec(line);
      if (entry) {
        const name = scalar(entry, 1);
        if (blocks[current].has(name)) return refuse(index, `repeats "${name}"`);
        return void blocks[current].set(name, scalar(entry, 4));
      }
    }
    refuse(index, 'is not a form this check reads (only the four known blocks, one entry a line)');
  });
  if (!ok) return null;
  return {
    packages: blocks.packages ?? [],
    allowBuilds: Object.fromEntries(blocks.allowBuilds ?? []),
  };
}

/** A nested pnpm root is small enough to pin whole: its lines, without comments. */
const settingLines = (text) => text.split('\n').filter((line) => !isNoise(line));

function readWorkspaceFile(path, exact) {
  const text = readText(path);
  if (text === null) return null;
  // YAML breaks a line at a lone CR too, so a setting could hide inside what looks like a comment.
  if (/\r|\uFEFF|\t/.test(text)) {
    red(path, 'holds a carriage return, a tab or a byte-order mark');
    return null;
  }
  return exact ? { lines: settingLines(text) } : readWorkspace(path, text);
}

function checkWorkspaceFile(path, pin) {
  const have = readWorkspaceFile(path, 'lines' in pin);
  if (have === null) return;
  for (const key of Object.keys(pin))
    if (!isDeepStrictEqual(have[key], pin[key])) red(path, `"${key}" differs from the pin`);
}

// ── The run ──────────────────────────────────────────────────────────────────────────────────────

function listFiles() {
  try {
    // Untracked files too, so a local run sees what a commit is about to add.
    return execFileSync('git', ['ls-files', '-z', '-c', '-o', '--exclude-standard'], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    })
      .split('\0')
      .filter(Boolean);
  } catch (e) {
    return die(`git ls-files failed: ${e.message}`);
  }
}

function readPin() {
  try {
    const pin = JSON.parse(readFileSync(PIN, 'utf8'));
    for (const m of Object.values(pin.manifests))
      if (!m.keys || !m.scripts) throw new Error('a manifest without "keys" or "scripts"');
    if (!VERSION.test(pin.manifests['package.json'].packageManager))
      throw new Error('no plain root "packageManager"');
    if (!pin.workspaceFiles['pnpm-workspace.yaml']) throw new Error('no root workspace file');
    return pin;
  } catch (e) {
    return die(`cannot read ${PIN}: ${e.message}`);
  }
}

function check(pin) {
  for (const path of new Set(listFiles())) {
    // A Mac opens `.pnpm\uFB01le.cjs` (one letter, a ligature) as `.pnpmfile.cjs`; NFKC folds it to `fi`.
    const plain = path.normalize('NFKC');
    const name = basename(plain);
    if (INSTALLED.test(plain)) red(path, 'is inside node_modules, which only an install may write');
    else if (plain.split('/').some((part) => REFUSED_FILE.test(part)))
      red(path, 'is a file pnpm or npm would obey');
    else if (MANIFEST.test(name) && !Object.hasOwn(pin.manifests, path))
      red(path, 'is a manifest the pin does not name');
    else if (WORKSPACE_FILE.test(name) && !Object.hasOwn(pin.workspaceFiles, path))
      red(path, 'is a workspace file the pin does not name');
  }
  for (const [path, entry] of Object.entries(pin.manifests)) checkManifest(path, entry);
  for (const [path, entry] of Object.entries(pin.workspaceFiles)) checkWorkspaceFile(path, entry);
}

function write(pin) {
  for (const [path, entry] of Object.entries(pin.manifests)) {
    const json = readManifest(path);
    if (json === null) continue;
    entry.keys = Object.fromEntries(
      Object.entries(json).filter(
        ([key]) => key !== 'scripts' && key !== 'packageManager' && !FREE_KEYS.has(key),
      ),
    );
    if (json.packageManager !== undefined) entry.packageManager = json.packageManager;
    for (const name of Object.keys(entry.scripts))
      if (typeof json.scripts?.[name] === 'string') entry.scripts[name] = split(json.scripts[name]);
      else red(path, `script ${quote(name)} is pinned and missing: delete its line from the pin`);
  }
  for (const [path, entry] of Object.entries(pin.workspaceFiles))
    Object.assign(entry, readWorkspaceFile(path, 'lines' in entry) ?? {});
  if (findings.length === 0) writeFileSync(PIN, `${JSON.stringify(pin, null, 2)}\n`);
}

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--write'))
  die('usage: check-gate-commands.mjs [--write]');
const pin = readPin();
if (args[0] === '--write') write(pin);
// After a write too: it refreshes values, and a refused file or script is still refused.
if (findings.length === 0) check(pin);
if (findings.length > 0) {
  console.error(`Gate commands: ${findings.length} finding(s).\n`);
  for (const f of findings) console.error(`  ${f}`);
  console.error(`\n${FIX}`);
  process.exit(1);
}
console.log('Gate commands OK — the manifests run what the pin says.');
