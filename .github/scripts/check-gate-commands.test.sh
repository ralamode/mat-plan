#!/usr/bin/env bash
# Self-test for check-gate-commands.mjs, in two halves.
#
# 1. One small tree, broken one way per case. Every red case names its reason AND the number of
#    findings, so a case cannot pass because some other rule went red. Deleting a rule turns its
#    cases red.
# 2. The real pin holds every script that a workflow, a hook, a guard or a pinned script runs through
#    pnpm, and CI runs the guard directly after the checkout with nothing that could skip it.
#
#   bash .github/scripts/check-gate-commands.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

here="$(cd "$(dirname "$0")" && pwd)"
check="$here/check-gate-commands.mjs"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
cases=0
PIN=.github/scripts/gate-commands.json
WS=pnpm-workspace.yaml
MW=.github/mermaid-check/pnpm-workspace.yaml

# ── The green tree ───────────────────────────────────────────────────────────────────────────────
good="$tmp/good"
mkdir -p "$good/.github/scripts" "$good/.github/mermaid-check" "$good/apps/web"
cat >"$good/package.json" <<'JSON'
{
  "name": "root",
  "packageManager": "pnpm@11.13.1",
  "scripts": { "test": "pnpm --filter web test && true", "prepare": "husky", "dev": "x" },
  "devDependencies": { "husky": "^9.0.0" }
}
JSON
echo '{ "name": "web", "scripts": { "test": "vitest run" } }' >"$good/apps/web/package.json"
echo '{ "name": "mermaid-check", "scripts": { "check": "node c.mjs" } }' >"$good/.github/mermaid-check/package.json"
printf '# a comment\npackages: []\nminimumReleaseAge: 10080\n' >"$good/$MW"
cat >"$good/$WS" <<'YAML'
packages:
  - 'apps/*'

# A comment with a key in it: scriptShell: /usr/bin/true
catalog:
  '@types/pg': ^8.23.1
  pg: ~0.5.17 # why
allowBuilds: # who may build
  '@embedded-postgres/linux-x64': true
  sharp: false
overrides:
  # an indented comment
  vite: '>=8.3.7 <8.4.0'
  'ws@>=8.0.0 <8.23.0': ">=8.23.0 <9"
  alias: npm:other@1.2.3
YAML
cat >"$good/$PIN" <<'JSON'
{
  "manifests": {
    "package.json": { "packageManager": "pnpm@11.13.1", "keys": {}, "scripts": { "test": "", "prepare": "" } },
    "apps/web/package.json": { "keys": {}, "scripts": { "test": "" } },
    ".github/mermaid-check/package.json": { "keys": {}, "scripts": { "check": "" } }
  },
  "workspaceFiles": {
    "pnpm-workspace.yaml": { "packages": [], "allowBuilds": {} },
    ".github/mermaid-check/pnpm-workspace.yaml": { "lines": [] }
  }
}
JSON
(cd "$good" && git init -q . && node "$check" --write >/dev/null && git add -A) || { echo '✗ the green tree: --write failed'; exit 1; }

ok() { printf '✓ %s\n' "$1"; }
bad() { printf '✗ %s\n%s\n' "$1" "${2:-}"; fails=$((fails + 1)); }

# Cases run eight at a time, each in its own copy; `report` prints them in order and counts.
# expect <name> <exit> <findings> <text the output must hold> <edit, run in a copy of the tree>
expect() {
  cases=$((cases + 1))
  run_case "$tmp/c$cases" "$@" >"$tmp/r$cases" &
  [ $((cases % 8)) -ne 0 ] || wait
}
run_case() { # <dir> then expect's arguments; prints one verdict, starting with ✓ or ✗
  local dir="$1" out code
  shift
  cp -R "$good" "$dir"
  if ! (cd "$dir" && eval "$5") >/dev/null; then bad "$1: the edit failed"; return; fi
  out="$(cd "$dir" && node "$check" 2>&1)"
  code=$?
  if [ "$code" -ne "$2" ] || ! grep -qF -- "$4" <<<"$out" ||
    { [ "$2" -eq 1 ] && ! grep -qF "Gate commands: $3 finding(s)." <<<"$out"; }; then
    bad "$1 (wanted exit $2, $3 finding(s), \"$4\"; got $code)" "$out"
  else ok "$1"; fi
}
report() {
  wait
  local i
  for i in $(seq 1 "$cases"); do
    cat "$tmp/r$i"
    grep -q '^✓' "$tmp/r$i" || fails=$((fails + 1))
  done
}
green() { expect "$1" 0 0 'Gate commands OK' "$2"; }
# set <file> <javascript on j>: edits a JSON file.
set_json() { node -e 'const fs=require("fs"),[f,js]=process.argv.slice(1),j=JSON.parse(fs.readFileSync(f));eval(js);fs.writeFileSync(f,JSON.stringify(j,null,2))' "$1" "$2"; }
# ws <text>: appends to the workspace file. ws_sed <expr>: edits it.
ws() { printf "$1" >>"$WS"; }
ws_sed() { sed -e "$1" "$WS" >"$WS.n" && ! cmp -s "$WS" "$WS.n" && mv "$WS.n" "$WS"; }
export -f set_json ws ws_sed
export WS MW PIN

# ── What a bump does stays green (Acceptance 4) ──────────────────────────────────────────────────
green 'the tree as pinned' ':'
green 'a version bump' 'set_json package.json "j.devDependencies.husky=\"^10.0.0\""'
green 'a new dependency' 'set_json apps/web/package.json "j.dependencies={a:\"1\"}"'
green 'a catalog edit' 'ws_sed "s/~0.5.17/~0.6.0/"'
green 'an overrides edit' 'ws_sed "s/>=8.3.7/>=8.3.8/"'
green 'a new script' 'set_json package.json "j.scripts.newer=\"true\""'
green 'an unpinned script changed' 'set_json package.json "j.scripts.dev=\"y\""'
green 'a newer pnpm of the same major' 'set_json package.json "j.packageManager=\"pnpm@11.14.0\""'
green 'exports, main and types' 'set_json apps/web/package.json "j.exports={};j.main=\"a\";j.types=\"b\""'

# ── Rule 1: pinned scripts ───────────────────────────────────────────────────────────────────────
expect 'a pinned script changed' 1 1 'script "test" differs' 'set_json package.json "j.scripts.test=\"true\""'
expect 'a workspace script changed' 1 1 '"apps/web/package.json"  script "test" differs' 'set_json apps/web/package.json "j.scripts.test=\"true\""'
expect 'the diagram check changed' 1 1 '".github/mermaid-check/package.json"  script "check" differs' 'set_json .github/mermaid-check/package.json "j.scripts.check=\"true\""'
expect 'a pinned script removed' 1 1 'script "test" is pinned and missing' 'set_json package.json "delete j.scripts.test"'
expect 'every script removed' 1 2 'is pinned and missing' 'set_json package.json "delete j.scripts"'
expect 'an allowed install script changed' 1 1 'script "prepare" differs' 'set_json package.json "j.scripts.prepare=\"x\""'

# ── Rule 2: scripts that run beside, instead of or before a pinned one ───────────────────────────
expect 'pre<name>' 1 1 'script "pretest" would run beside' 'set_json apps/web/package.json "j.scripts.pretest=\"x\""'
expect 'post<name>' 1 1 'script "posttest" would run beside' 'set_json package.json "j.scripts.posttest=\"x\""'
for s in preinstall install postinstall preprepare prepare postprepare pnpm:devPreinstall; do
  expect "$s" 1 1 "script \"$s\" runs at install" "set_json .github/mermaid-check/package.json 'j.scripts[\"$s\"]=\"x\"'"
done
for s in commitlint lint-staged exec audit; do
  expect "a script named $s" 1 1 "script \"$s\" would run in place" "set_json package.json 'j.scripts[\"$s\"]=\"x\"'"
done
for s in vercel-build now-build; do
  expect "a script named $s" 1 1 "script \"$s\" would replace" "set_json apps/web/package.json 'j.scripts[\"$s\"]=\"x\"'"
done

# ── Rule 3: the manifests ────────────────────────────────────────────────────────────────────────
expect 'a new workspace' 1 1 '"apps/new/package.json"  is a manifest the pin does not name' 'mkdir -p apps/new && echo "{}" >apps/new/package.json'
expect 'a renamed workspace' 1 1 '"name" differs' 'set_json apps/web/package.json "j.name=\"other\""'
expect 'a manifest removed' 1 1 'cannot be read: ENOENT' 'rm apps/web/package.json'
expect 'a manifest that is a symlink' 1 1 'not a regular file' 'mv apps/web/package.json real.txt && ln -s ../../real.txt apps/web/package.json'
expect 'a manifest that is not JSON' 1 1 'is not a JSON object' 'echo "{,}" >apps/web/package.json'
expect 'a manifest that is an array' 1 1 'is not a JSON object' 'echo "[]" >apps/web/package.json'
expect 'scripts as an array' 1 1 '"scripts" is not an object' 'set_json apps/web/package.json "j.scripts=[]"'
expect 'devEngines' 1 1 'the pin does not hold: "devEngines"' 'set_json package.json "j.devEngines={packageManager:{name:\"pnpm\",version:\"10.20.0\"}}"'
expect 'a tool config in a manifest' 1 1 'the pin does not hold: "prettier"' 'set_json package.json "j.prettier={requirePragma:true}"'

# ── Rule 4: the package manager ──────────────────────────────────────────────────────────────────
expect 'an older major' 1 1 'another major' 'set_json package.json "j.packageManager=\"pnpm@10.20.0\""'
expect 'a newer major' 1 1 'another major' 'set_json package.json "j.packageManager=\"pnpm@12.0.0\""'
expect 'an older patch' 1 1 'older than the pinned' 'set_json package.json "j.packageManager=\"pnpm@11.13.0\""'
expect 'an older minor with a higher patch' 1 1 'older than the pinned' 'set_json package.json "j.packageManager=\"pnpm@11.12.9\""'
expect 'another package manager' 1 1 'not `pnpm@`' 'set_json package.json "j.packageManager=\"npm@11.13.1\""'
expect 'a version that is a URL' 1 1 'not `pnpm@`' 'set_json package.json "j.packageManager=\"pnpm@https://x.test/p.tgz\""'
expect 'no package manager' 1 1 'not `pnpm@`' 'set_json package.json "delete j.packageManager"'
expect 'a package manager in a workspace' 1 1 'the pin does not hold: "packageManager"' 'set_json apps/web/package.json "j.packageManager=\"pnpm@11.13.1\""'

# ── Rules 5 and 6: pnpm-workspace.yaml. Each form set scriptShell on pnpm 11.13.1 ────────────────
form='is not a form this check reads'
expect 'scriptShell' 1 1 "line 16 $form" 'ws "scriptShell: /usr/bin/true\n"'
expect 'a quoted key' 1 1 "line 16 $form" 'ws "\"scriptShell\": /usr/bin/true\n"'
expect 'a complex key' 1 2 "line 17 $form" 'ws "? scriptShell\n: /usr/bin/true\n"'
expect 'a tagged key' 1 1 "line 16 $form" 'ws "!!str scriptShell: /usr/bin/true\n"'
expect 'a merge key' 1 1 "line 15 $form" 'ws_sed "/^catalog/d;/types.pg/d;/pg: ~/d" && ws "catalog:\n  a: 1\n<<: *a\n"'
expect 'the whole file indented' 1 12 "line 1 $form" 'ws_sed "s/^/ /"'
expect 'a flow map at the root' 1 1 "line 1 $form" 'echo "{packages: [\"apps/*\"], scriptShell: /usr/bin/true}" >"$WS"'
expect 'a decoy key inside a quoted scalar' 1 2 "$form" 'ws "  a: \"x\npackages2: y\"\n"'
expect 'a block scalar' 1 2 "$form" 'ws "  a: |\n    x\n"'
expect 'a document marker' 1 1 "line 16 $form" 'echo "---" >>"$WS"'
expect 'an anchor on a known key' 1 1 "line 5 $form" 'ws_sed "s/^catalog:/catalog: \&a/;/types.pg/d;/pg: ~/d"'
expect 'a known key twice' 1 1 'line 16 repeats "catalog"' 'ws "catalog:\n"'
expect 'an entry twice' 1 1 'repeats "sharp"' 'ws_sed "s/^  sharp: false/  sharp: false\\
  sharp: true/"'
expect 'a lone CR in a comment' 1 1 'holds a carriage return' 'ws "# a\rscriptShell: /usr/bin/true\n"'
expect 'a byte-order mark' 1 1 'holds a carriage return' 'printf "\xef\xbb\xbf" | cat - "$WS" >n && mv n "$WS"'
expect 'a tab' 1 1 'holds a carriage return' 'ws "# a\tb\n"'
expect 'a build newly allowed' 1 1 '"allowBuilds" differs' 'ws_sed "s/sharp: false/sharp: true/"'
expect 'a build entry added' 1 1 '"allowBuilds" differs' 'ws_sed "s/^  sharp: false/  sharp: false\\
  evil: true/"'
expect 'a workspace folder added' 1 1 '"packages" differs' 'ws_sed "s/^  - .apps.*/&\\
  - more/"'
expect 'the workspace file removed' 1 1 'cannot be read: ENOENT' 'rm "$WS"'
expect 'a setting in the diagram check root' 1 1 '"lines" differs' 'echo "scriptShell: /usr/bin/true" >>"$MW"'
expect 'its release-age soak removed' 1 1 '"lines" differs' 'echo "packages: []" >"$MW"'

# ── Rule 7: files pnpm or npm would obey ─────────────────────────────────────────────────────────
for f in .npmrc apps/web/.npmrc .NPMRC .pnp.cjs .github/mermaid-check/.pnp.cjs .pnp.loader.mjs .pnpmfile.cjs .pnpmfile.mjs pnpmfile.js binding.gyp apps/web/binding.gyp \
  apps/web/package.yaml apps/web/package.yml apps/web/package.json5 pnpm-workspace.yml; do
  expect "a new $f" 1 1 'is a file pnpm or npm would obey' "echo x >$f"
done
expect 'a nested workspace file' 1 1 'is a workspace file the pin does not name' 'echo x >apps/web/pnpm-workspace.yaml'

for f in .pnp.cjs/index.js .github/mermaid-check/.pnp.cjs/index.js .pnpmfile.cjs/index.js; do
  expect "a folder in its place: $f" 1 1 'is a file pnpm or npm would obey' "mkdir -p $(dirname $f) && echo x >$f"
done
expect 'a config file named with a look-alike letter' 1 1 'is a file pnpm or npm would obey' 'echo x >".pnpm$(printf "\357\254\201")le.cjs"'
for f in node_modules/.bin/node .github/mermaid-check/node_modules/.hooks/prepare apps/web/Node_Modules/x; do
  expect "a force-added $f" 1 1 'is inside node_modules' "echo node_modules >.gitignore && mkdir -p \"\$(dirname $f)\" && echo x >$f && git add -f $f"
done
expect 'a node_modules that is a symlink' 1 1 'is inside node_modules' 'ln -s apps node_modules'

# ── Rule 8: the pin, git and --write ─────────────────────────────────────────────────────────────
expect 'no pin' 2 0 'cannot read' 'rm "$PIN"'
expect 'a pin that is not JSON' 2 0 'cannot read' 'echo x >"$PIN"'
expect 'a pin with no root workspace file' 2 0 'no root workspace file' 'set_json "$PIN" "delete j.workspaceFiles[\"pnpm-workspace.yaml\"]"'
expect 'a pin entry with no keys' 2 0 'without "keys" or "scripts"' 'set_json "$PIN" "delete j.manifests[\"apps/web/package.json\"].keys"'
expect 'a pin with no package manager' 2 0 'no plain root "packageManager"' 'set_json "$PIN" "delete j.manifests[\"package.json\"].packageManager"'
expect 'not a git repository' 2 0 'git ls-files failed' 'rm -rf .git && export GIT_CEILING_DIRECTORIES="$PWD/.." && : >.git'
expect '--write accepts a change that is meant' 0 0 'Gate commands OK' 'set_json package.json "j.scripts.test=\"other\"" && node "$check" --write'
expect '--write does not accept a refused script' 1 1 'runs at install' 'set_json package.json "j.scripts.postinstall=\"x\""; ! node "$check" --write 2>/dev/null'
expect '--write keeps the pin when a file cannot be read' 1 2 "$form" 'set_json package.json "j.scripts.test=\"other\""; ws "scriptShell: x\n"; cp "$PIN" p; ! node "$check" --write 2>/dev/null && cmp p "$PIN"'

# ── The real tree ────────────────────────────────────────────────────────────────────────────────
# Every `pnpm <word>` in a file CI or a hook runs, outside whole-line comments, is one of: a pinned
# script, a program pnpm starts, or text listed below. Anything else it finds is red. It does not find
# pnpm started through a variable or split from its script by a line break, nor `npm run` and
# `node --run`; none is in use (Acceptance 2).
callers() { # <root>
  node --input-type=module - "$1" <<'JS'
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
const text = (f) => readFileSync(join(root, f), 'utf8');
const pin = JSON.parse(text('.github/scripts/gate-commands.json'));
const byName = Object.fromEntries(Object.entries(pin.manifests).map(([p, m]) => [m.keys.name, p]));
const PROGRAMS = new Set(['install', 'exec', 'audit', 'commitlint', 'lint-staged']);
// Text about a command, or a command no CI job starts: <file>|<the call as matched>.
const TEXT = new Set([
  '.github/scripts/check-gate-commands.mjs|pnpm or',
  '.claude/hooks/shell-commands.mjs|pnpm command',
  '.github/scripts/check-skills.mjs|pnpm script',
  '.github/scripts/check-skills.mjs|pnpm ${dir !==',
  '.github/scripts/purge-vercel-previews.mjs|pnpm preview:check',
]);
// Called through a variable or a helper outside those folders; read by hand.
const BY_HAND = { 'packages/db/package.json': ['db:verify', 'db:concurrency', 'db:migrate', 'db:seed'], 'apps/web/package.json': ['build'] };
const files = execFileSync('git', ['-C', root, 'ls-files', '-z', '-c', '-o', '--exclude-standard', '.github/workflows', '.github/scripts', '.claude/hooks', '.husky'], { encoding: 'utf8' })
  .split('\0').filter((f) => f && !/\.test\.sh$|\.json$/.test(f) && existsSync(join(root, f)));
const sources = files.map((f) => [f, text(f)]);
for (const [p, m] of Object.entries(pin.manifests))
  for (const [s, c] of Object.entries(m.scripts)) sources.push([`${p}#${s}`, [c].flat().join(' && ')]);
const START = /(?<![\w./@-])pnpm(?=[ \t]+[^\s|&;)]|['"]\s*,\s*\[)/g;
const SHELL = /^pnpm((?:[ \t]+(?:--filter|--dir|-F|-C)[ =][^\s]+)*)[ \t]+([A-Za-z][\w:-]*)/;
const ARGV = /^pnpm['"]\s*,\s*\[((?:\s*['"][^'"]*['"]\s*,?)+)/;
const problems = [];
let seen = 0;
const judge = (f, words, raw) => {
  let manifest = 'package.json';
  while (/^-/.test(words[0] ?? '')) {
    const [flag, inline] = words.shift().split('=');
    const value = inline ?? words.shift();
    manifest = /^(--dir|-C)$/.test(flag) ? `${value}/package.json` : byName[value];
  }
  const name = words[0];
  if (PROGRAMS.has(name)) return;
  if (pin.manifests[manifest]?.scripts[name] !== undefined) return;
  if (!TEXT.has(`${f}|${raw}`)) problems.push(`${f}: \`${raw}\` runs a script the pin does not hold`);
};
for (const [f, t] of sources) {
  const code = t.split('\n').map((l) => (/^\s*(?:#|\/\/|\*(?:[\s/]|$)|\/\*)/.test(l) ? '' : l)).join('\n');
  for (const { index } of code.matchAll(START)) {
    seen += 1;
    const rest = code.slice(index);
    const m = SHELL.exec(rest);
    const a = m ? null : ARGV.exec(rest);
    if (m) judge(f, `${m[1]} ${m[2]}`.trim().split(/\s+/), m[0]);
    else if (a) judge(f, [...a[1].matchAll(/['"]([^'"]*)['"]/g)].map((x) => x[1]), a[0].replace(/\s+/g, ' '));
    else if (!TEXT.has(`${f}|${rest.slice(0, 14)}`)) problems.push(`${f}: cannot read the call \`${rest.split('\n')[0].slice(0, 60)}\``);
  }
}
for (const [p, names] of Object.entries(BY_HAND))
  for (const n of names) if (pin.manifests[p].scripts[n] === undefined) problems.push(`${p}: ${n} is not pinned`);
if (seen < 40) problems.push(`only ${seen} calls found: the scan is broken`);
for (const p of problems) console.log(p);
process.exit(problems.length ? 1 : 0);
JS
}
real="$(cd "$here/../.." && pwd)"
report
if out="$(callers "$real")"; then ok 'every script CI, a hook or a guard runs is pinned'
else bad 'a script is run and not pinned: add its name to the pin, then --write' "$out"; fi

# The scan sees each way a command is written. One planted caller per case, in a copy.
copy="$tmp/copy"
mkdir -p "$copy/.github" "$copy/.claude"
cp -R "$real/.github/workflows" "$real/.github/scripts" "$copy/.github/"
cp -R "$real/.claude/hooks" "$copy/.claude/"
cp -R "$real/.husky" "$copy/"
(cd "$copy" && git init -q .)
planted() { # <name> <file> <text>
  cp "$copy/$2" "$tmp/kept"
  printf '%s\n' "$3" >>"$copy/$2"
  if out="$(callers "$copy")"; then bad "a planted caller was missed: $1"
  elif [ "$(wc -l <<<"$out")" -ne 1 ] || ! grep -qF "$2" <<<"$out"; then bad "a planted caller, wrong finding: $1" "$out"
  else ok "a planted caller is found: $1"; fi
  cp "$tmp/kept" "$copy/$2"
}
CI=.github/workflows/ci.yml
planted 'a run line' $CI '        run: pnpm newgate'
planted 'after a semicolon' $CI '          set +e; pnpm newgate; code=$?'
planted 'filtered, after &&' $CI '          cd x && pnpm --filter web newgate'
planted 'a script pinned in another workspace only' $CI '          pnpm --filter web db:verify'
planted 'an unknown workspace' $CI '          pnpm --filter nope test'
planted 'a name in a variable' $CI '          pnpm "$SCRIPT"'
planted 'a case arm' $CI '            *) pnpm newgate ;;'
planted 'pnpm run' $CI '          pnpm run newgate'
planted 'a hook' .husky/pre-push 'pnpm newgate'
planted 'an argument list over two lines' .github/scripts/test-changed.mjs "spawnSync('pnpm', [
  'newgate']);"
planted 'an argument list with no literal name' .github/scripts/test-changed.mjs "spawnSync('pnpm', [name]);"

# CI's step: the second step of `quality`, directly after the checkout, so before every step that can run
# a package (Squawk's `npx` obeys a pull request's .npmrc). Exactly as written here, so no `if:` or
# `continue-on-error:` can be added to it (or to the job) without editing this file too.
step_ok() { # <ci.yml>
  node -e '
    const t = require("fs").readFileSync(process.argv[1], "utf8");
    const step = "\n      - name: Gate commands\n        run: node .github/scripts/check-gate-commands.mjs\n\n";
    const job = t.slice(t.indexOf("\n  quality:\n") + 1).split(/\n  (?=[\w-]+:\n)/)[0];
    const starts = [...job.matchAll(/\n      -(?=\s)/g)].map((m) => m.index);
    const checkout = job.startsWith("\n      - uses: actions/checkout@", starts[0]);
    const head = job.slice(0, job.indexOf("\n    steps:\n"));
    const gates = head.match(/^    (?:if|continue-on-error):.*$/gm) ?? [];
    const nightly = "    if: github.event_name != \x27schedule\x27"; // the one condition the job has
    process.exit(checkout && job.startsWith(step, starts[1]) && gates.length === 1 && gates[0] === nightly ? 0 : 1);
  ' "$1"
}
if step_ok "$real/$CI"; then ok 'CI runs the guard directly after the checkout, unconditionally'
else bad 'CI does not run the guard as this test expects'; fi
ci_red() { # <name> <sed expression>
  sed -E -e "$2" "$real/$CI" >"$tmp/ci.yml"
  if cmp -s "$real/$CI" "$tmp/ci.yml"; then bad "$1: the edit changed nothing"
  elif step_ok "$tmp/ci.yml"; then bad "$1: still accepted"
  else ok "$1 is refused"; fi
}
ci_red 'an if: on the step' '/^      - name: Gate commands$/a\
        if: false
'
ci_red 'continue-on-error on the step' '/run: node .github.scripts.check-gate-commands.mjs$/a\
        continue-on-error: true
'
ci_red 'an if: on the job' '/^  quality:$/a\
    if: false
'
ci_red 'a step between the checkout and the guard' '/^      - name: Gate commands$/i\
      - run: npx --yes x\

'
ci_red 'the same, with its dash on a line of its own' '/^      - name: Gate commands$/i\
      -\
        run: npx --yes x\

'
ci_red 'the step removed' '/- name: Gate commands$/d'

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] || { printf '%s failure(s)\n' "$fails"; exit 1; }
printf 'All passed (%s guard cases, then the real tree).\n' "$cases"
