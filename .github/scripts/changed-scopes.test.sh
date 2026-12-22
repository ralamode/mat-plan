#!/usr/bin/env bash
# Self-test for changed-scopes.mjs (DX-18 D7). Builds a throwaway repo with the real layout (the
# script, the mutation runner and one patch that touches a file outside the packages), changes files
# on top of a base commit, and reads the five flags; then main's narrowed selection (the last
# section). No network. Runs in guards:test.
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
pass=0
fail=0
ok() { pass=$((pass + 1)); echo "✓ $1"; }
no() { fail=$((fail + 1)); echo "✗ $1"; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
unset GITHUB_OUTPUT

R="$T/repo"
mkdir -p "$R/.github/scripts" "$R/packages/db/scripts/mutations" "$R/apps/web/lib" "$R/docs"
cp "$HERE/changed-scopes.mjs" "$HERE/heavy-slot.mjs" "$HERE/pid-lock.mjs" "$R/.github/scripts/"
cp "$ROOT/packages/db/scripts/mutations.mjs" "$ROOT/packages/db/scripts/mutation-patches.mjs" "$R/packages/db/scripts/"
printf 'export const scope = "household";\n' >"$R/apps/web/lib/scoped.ts"
printf 'export const x = 1;\n' >"$R/apps/web/lib/other.ts"
printf '# doc\n' >"$R/docs/a.md"
# The catalog's shape (DX-18 (c)): shared's exports map, its data behind ./catalog/data, and a db file
# that imports shared the way packages/db does today, so nothing it runs reaches the data.
CAT=packages/shared/src/catalog
mkdir -p "$R/$CAT/data" "$R/packages/db/src"
printf '{"name":"@mat-plan/shared","exports":{".":"./src/index.ts","./catalog/data":"./src/catalog/data/index.ts","./catalog/fixture":"./src/catalog/fixture.ts"}}\n' >"$R/packages/shared/package.json"
printf "export * from './catalog/fixture';\n" >"$R/packages/shared/src/index.ts"
printf 'export const fixture = 1;\n' >"$R/$CAT/fixture.ts"
printf "export * from './batch-01';\n" >"$R/$CAT/data/index.ts"
printf 'export const batch01 = [];\n' >"$R/$CAT/data/batch-01.ts"
printf "import { fixture } from '@mat-plan/shared/catalog/fixture';\nimport { y } from './y';\nimport { z } from 'drizzle-orm';\nexport { fixture, y, z };\n" >"$R/packages/db/src/seed.ts"
printf 'export const y = 1;\n' >"$R/packages/db/src/y.ts"
# Both tsconfigs the walk reads for `paths`/`baseUrl` (C-17); a missing one would run everything.
printf '{ "compilerOptions": { "strict": true } }\n' | tee "$R/packages/db/tsconfig.json" >"$R/packages/shared/tsconfig.json"
g() { git -C "$R" -c user.email=t@t -c user.name=t "$@"; }
g init -q
g add -A && g commit -qm base
# A patch that touches a file OUTSIDE packages/db and packages/shared (as 13 real patches do).
sed -i.bak 's/"household"/"any"/' "$R/apps/web/lib/scoped.ts" && rm "$R/apps/web/lib/scoped.ts.bak"
g diff >"$R/packages/db/scripts/mutations/01-scope.patch"
g checkout -q -- apps/web/lib/scoped.ts
g add -A && g commit -qm patch
BASE="$(g rev-parse HEAD)"

# scopes <event> <base>: run the script on the current HEAD, print its stdout.
scopes() {
  (cd "$R" && GITHUB_EVENT_NAME="$1" BASE_SHA="$2" node .github/scripts/changed-scopes.mjs 2>/dev/null)
}
# case <name> <expected: mutations build e2e import_pins upgrade> — commits the staged change, checks, then resets.
case_() {
  local name="$1" want="$2" event="${3:-pull_request}"
  g add -A && g commit -qm "$name" --allow-empty
  # Only the empty-diff case may commit nothing: elsewhere a fixture that failed to write would
  # fall back to running everything and pass any case that expects that.
  if [ "$name" != "an empty diff runs everything" ] && g diff --quiet "$BASE" HEAD; then
    no "$name: the fixture changed nothing"
    g reset -q --hard "$BASE"
    return
  fi
  local got
  got="$(scopes "$event" "$BASE" | sed 's/^[a-z0-9_]*=//' | tr '\n' ' ' | sed 's/ $//')"
  if [ "$got" = "$want" ]; then ok "$name → $want"; else no "$name: want '$want', got '$got'"; fi
  g reset -q --hard "$BASE"
}

printf 'more\n' >>"$R/docs/a.md"
case_ "a docs-only change skips all five" "false false false false false"

printf 'more\n' >"$R/README.md"
case_ "root markdown is inert" "false false false false false"

printf 'x\n' >"$R/pnpm-lock.yaml"
case_ "a lockfile-only change (#306) runs everything" "true true true true true"

printf 'export const x = 2;\n' >"$R/apps/web/lib/other.ts"
case_ "an app file no patch touches: build, e2e and the import pins, no mutations" "false true true true false"

printf '// edit\n' >>"$R/apps/web/lib/scoped.ts"
case_ "an app file a patch touches runs the mutations" "true true true true false"

mkdir -p "$R/packages/db/migrations" && printf 'SELECT 1;\n' >"$R/packages/db/migrations/0099_x.sql"
case_ "a migration-only change runs the mutations and the upgrade apply, not the import pins" "true true true false true"

mkdir -p "$R/packages/shared/src" && printf 'x\n' >"$R/packages/shared/src/x.ts"
case_ "a packages/shared change leaves the mutations to main" "false true true true true"

printf 'export const batch01 = [2];\n' >"$R/$CAT/data/batch-01.ts"
case_ "catalog data on a pull request skips only the mutations" "false true true true true"

mkdir -p "$R/.github/workflows" && printf 'name: x\n' >"$R/.github/workflows/x.yml"
case_ "a workflow other than ci.yml leaves only the mutations to main" "false true true true true"

mkdir -p "$R/.github/scripts" && printf '// x\n' >"$R/.github/scripts/x.mjs"
case_ "a CI script the proof does not run leaves only the mutations to main" "false true true true true"

printf 'x\n' >"$R/.github/SECURITY.md"
case_ "SECURITY.md is inert, the mutations included" "false false false false false"

printf 'png' >"$R/.github/shot.png"
case_ "an image under .github/ is inert, the mutations included" "false false false false false"

mkdir -p "$R/.github/PULL_REQUEST_TEMPLATE" && printf 'x\n' >"$R/.github/PULL_REQUEST_TEMPLATE/a.md"
case_ "a PR template is inert, the mutations included" "false false false false false"

mkdir -p "$R/.github/mermaid-check" && printf '// x\n' >"$R/.github/mermaid-check/check-mermaid.mjs"
case_ "DX-20's Mermaid parser is inert, the mutations included" "false false false false false"

mkdir -p "$R/.github/mermaid-check" && printf '{}\n' >"$R/.github/mermaid-check/package.json"
case_ "a package.json under .github/mermaid-check/ still runs the import pins (any-depth package.json), the mutations on main" "false false false true true"

mkdir -p "$R/.github/mermaid-check" && printf '{}\n' >"$R/.github/mermaid-check/tsconfig.json"
case_ "a tsconfig under .github/mermaid-check/ still runs the import pins (any-depth tsconfig), the mutations on main" "false false false true true"

printf '// x\n' >"$R/.github/PULL_REQUEST_TEMPLATE.mjs"
case_ "a code file named like a template is not inert" "false true true true true"

printf 'x\n' >"$R/.github/PULL_REQUEST_TEMPLATE.md"
case_ "the single-file PR template is inert" "false false false false false"

printf 'x\n' >"$R/.npmrc"
case_ "the root .npmrc runs the mutations and the import pins" "true true true true true"

mkdir -p "$R/.github/mermaid-check" && printf 'x\n' >"$R/.github/mermaid-check/pnpm-lock.yaml"
case_ "its own lockfile is not the root lockfile (a transitive Dependabot bump)" "false false false false false"

printf 'png' >"$R/docs/shot.png"
case_ "an image under docs/ is inert" "false false false false false"

printf 'png' >"$R/apps/web/logo.png"
case_ "an image under apps/web/ is app content" "false true true true false"

g mv apps/web/lib/scoped.ts docs/scoped.md
case_ "a move counts its source path (--no-renames)" "true true true true false"

case_ "an empty diff runs everything" "true true true true true"

printf 'more\n' >>"$R/docs/a.md"
case_ "a push runs everything" "true true true true true" push

# ── The proof on a pull request: the database layer and what runs it (dx-18-mutations-on-database-prs.md D1, D2) ──
# `path|want run_mutations`, each its own commit on BASE. Every PROOF_FILES entry is a case too.
PROOF_CASES=(
  "packages/db/tsconfig.json|true"
  "packages/db/package.json|true"
  "packages/db/new-folder/x.ts|true"
  "pnpm-lock.yaml|true"
  "pnpm-workspace.yaml|true"
  ".npmrc|true"
  "package.json|true"
  "packages/shared/package.json|true"
  "packages/shared/tsconfig.json|false"
  "packages/shared/src/index.ts|false"
  "$CAT/data/batch-01.ts|false"
  "$CAT/data/package.json|false"
  "packages/engine/package.json|false"
  "apps/web/package.json|false"
  "apps/web/tsconfig.json|false"
  "tsconfig.base.json|false"
  ".github/dependabot.yml|false"
)
proof_files="$(node --input-type=module -e "import { PROOF_FILES } from '$HERE/changed-scopes.mjs'; console.log(PROOF_FILES.join('\n'));")"
for f in $proof_files; do PROOF_CASES+=("$f|true"); done
for spec in "${PROOF_CASES[@]}"; do
  IFS='|' read -r path want <<<"$spec"
  mkdir -p "$(dirname "$R/$path")" && printf '\n' >>"$R/$path"
  g add -A && g commit -qm "proof $path"
  got="$(scopes pull_request "$BASE" | sed -n 's/^run_mutations=//p')"
  if [ "$got" = "$want" ]; then ok "proof on a pull request: $path → $want"; else no "proof on a pull request: $path: want '$want', got '$got'"; fi
  g reset -q --hard "$BASE"
done

# PROOF_FILES equals what the proof runs, derived from ci.yml: the mutation jobs' `run:` lines and the
# e2e job's base, scopes and race steps, then every .github/scripts file those name or import, and so
# on. Comments are stripped everywhere: a script's header names files it does not run. mutations.mjs is
# a seed, because the workflow reaches it through a pnpm script.
derived="$(ROOT="$ROOT" node --input-type=module -e '
  import { existsSync, readFileSync } from "node:fs";
  import { posix } from "node:path";
  const read = (p) => readFileSync(`${process.env.ROOT}/${p}`, "utf8");
  const code = (text, js) => js
    ? text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1")
    : text.replace(/(^|\s)#.*$/gm, "$1");
  const yml = read(".github/workflows/ci.yml");
  const job = (name) => {
    const m = new RegExp(`^  ${name}:\\n((?:(?:    .*|  #.*)?\\n)+)`, "m").exec(yml);
    if (!m) throw new Error(`no job ${name}`);
    return m[1];
  };
  const steps = (text, wanted) => {
    const all = text.split(/^(?=      - )/m).slice(1);
    return wanted.map((id) => {
      const hit = all.filter((s) => new RegExp(`^        id: ${id}$`, "m").test(s));
      if (hit.length !== 1) throw new Error(`step ${id}: ${hit.length}`);
      return hit[0];
    });
  };
  const seeds = [
    ...["mutations-marker", "mutations-plan", "mutations", "mutations-total"].map(job),
    ...steps(job("e2e"), ["base", "scopes", "race", "race_mutations"]),
  ].map((t) => code(t, false));
  const found = new Set([".github/workflows/ci.yml"]);
  const queue = [];
  const add = (p) => { if (!found.has(p)) { if (!existsSync(`${process.env.ROOT}/${p}`)) throw new Error(`missing ${p}`); found.add(p); queue.push(p); } };
  const scan = (text) => { for (const m of text.matchAll(/\.github\/scripts\/[\w.-]+\.(?:mjs|sh|js|ts)\b/g)) add(m[0]); };
  seeds.forEach(scan);
  queue.push("packages/db/scripts/mutations.mjs");
  while (queue.length) {
    const p = queue.pop();
    const js = !p.endsWith(".sh");
    const text = code(read(p), js);
    scan(text);
    const next = js
      ? [...text.matchAll(/(?:from\s*|import\s*\(?\s*)["\x27](\.[^"\x27]+)["\x27]/g)].map((m) => m[1])
      : [...text.matchAll(/\$(?:\{?\w+\}?|\([^\n]*?\))"?\/([\w.-]+\.(?:mjs|sh))\b/g)].map((m) => m[1]);
    for (const n of next) {
      const q = posix.join(posix.dirname(p), n);
      if (js || existsSync(`${process.env.ROOT}/${q}`)) { if (q.startsWith(".github/")) add(q); else if (!found.has(q)) { found.add(q); queue.push(q); } }
    }
  }
  console.log([...found].filter((p) => p.startsWith(".github/")).sort().join("\n"));
' 2>&1)"
[ "$derived" = "$(sort <<<"$proof_files")" ] && ok "PROOF_FILES equals what ci.yml's proof jobs run, transitively" ||
  no "PROOF_FILES differs from what the proof runs: $(diff <(echo "$derived") <(sort <<<"$proof_files") | tr '\n' ' ')"

# The notice (D4): only on a pull request left to main, only in the job that passes MUTATION_BASE_SHA.
# notice <name> <want: yes|no> <file> [no-marker]
notice() {
  local got=no
  mkdir -p "$(dirname "$R/$3")" && printf '\n' >>"$R/$3"
  g add -A && g commit -qm "notice $3"
  : >"$T/summary"
  if [ "${4:-}" = no-marker ]; then
    (cd "$R" && env -u MUTATION_BASE_SHA GITHUB_STEP_SUMMARY="$T/summary" GITHUB_EVENT_NAME=pull_request BASE_SHA="$BASE" node .github/scripts/changed-scopes.mjs >/dev/null 2>&1)
  else
    (cd "$R" && MUTATION_BASE_SHA='' GITHUB_STEP_SUMMARY="$T/summary" GITHUB_EVENT_NAME=pull_request BASE_SHA="$BASE" node .github/scripts/changed-scopes.mjs >/dev/null 2>&1)
  fi
  grep -q 'runs every patch after the merge' "$T/summary" && got=yes
  [ "$got" = "$2" ] && ok "notice: $1 → $2" || no "notice: $1: want $2, got $got"
  g reset -q --hard "$BASE"
}
notice "a shared change, left to main" yes packages/shared/src/index.ts
notice "a docs change, which main does not prove either" no docs/a.md
notice "catalog data, which main does not prove either" no "$CAT/data/batch-01.ts"
notice "a database change, proved here" no packages/db/src/y.ts
notice "another job asking for its scopes" no packages/shared/src/index.ts no-marker
printf '\n' >>"$R/packages/shared/src/index.ts" && g add -A && g commit -qm unwritable
got="$(cd "$R" && MUTATION_BASE_SHA='' GITHUB_STEP_SUMMARY="$T" GITHUB_EVENT_NAME=pull_request BASE_SHA="$BASE" node .github/scripts/changed-scopes.mjs 2>/dev/null | sed -n 's/^run_mutations=//p')"
[ "$got" = false ] && ok "notice: a summary that cannot be written changes no flag" || no "notice: an unwritable summary: got '$got'"
g reset -q --hard "$BASE"

# ── ci.yml: `mutations-total` is skipped only when a plan that SUCCEEDED said so (D4) ───────────────
# The real expressions, evaluated: the plan job's run_mutations output, then the total's `if:`.
# `total <event> <plan's scopes output> <plan's shards output>`: prints runs or skipped. A plan that
# never started, or failed at its scopes, has both empty; one that failed after them has no shards.
total() {
  EVENT="$1" SCOPES="$2" SHARDS="$3" YML="$ROOT/.github/workflows/ci.yml" node -e '
    const yml = require("node:fs").readFileSync(process.env.YML, "utf8");
    const one = (re) => { const m = [...yml.matchAll(re)]; if (m.length !== 1) throw new Error(`${re}: ${m.length} matches`); return m[0][1]; };
    const out = one(/^      run_mutations: \$\{\{ (.*?) \}\}/gm);
    const cond = one(/^  mutations-total:\n(?:    .*\n)*?    if: "(.*)"$/gm);
    const env = {
      "steps.shards.outputs.shards": process.env.SHARDS,
      "steps.scopes.outputs.run_mutations": process.env.SCOPES,
      "github.event_name": process.env.EVENT,
    };
    const ev = (text) => {
      const js = text.replace(/\x27[^\x27]*\x27|cancelled\(\)|[a-z][\w-]*(?:\.[\w-]+)+/g, (t) => {
        if (t.startsWith("\x27")) return JSON.stringify(t.slice(1, -1));
        if (t === "cancelled()") return "false";
        if (!(t in env)) throw new Error(`unknown context ${t}`);
        return JSON.stringify(env[t]);
      });
      return Function(`return (${js})`)();
    };
    env["needs.mutations-plan.outputs.run_mutations"] = ev(out);
    console.log(ev(cond) ? "runs" : "skipped");
  ' 2>&1 | tail -1
}
for c in \
  "a pull request left to main|pull_request|false|[0,1]|skipped" \
  "a pull request that runs the proof|pull_request|true|[0,1]|runs" \
  "a plan that failed after its scopes said false|pull_request|false||runs" \
  "a plan that failed before its scopes, or never started|pull_request|||runs" \
  "a missing flag|pull_request||[0,1]|runs" \
  "a push that selected no patch|push|false|[0]|runs"; do
  IFS='|' read -r name event scoped shards want <<<"$c"
  got="$(total "$event" "$scoped" "$shards")"
  [ "$got" = "$want" ] && ok "mutations-total: $name → $want" || no "mutations-total: $name: want $want, got $got"
done
# When it runs after a plan that did not succeed, its first step is red. The step's own script, run.
total_step() {
  local script
  script="$(awk '/^      - name: Every shard passed$/{s=1} s&&/^        run: \|$/{r=1;next} r&&!/^          /{exit} r{sub(/^          /,"");print}' "$ROOT/.github/workflows/ci.yml")"
  [ -n "$script" ] || { echo missing; return; }
  PLAN="$1" RESULT="$2" RUN="$3" bash -c "$script" >/dev/null 2>&1 && echo green || echo red
}
for c in "failure|skipped||red" "failure|skipped|false|red" "skipped|skipped||red" "success|failure|true|red" \
  "success|skipped||red" "success|skipped|true|red" "success|success|true|green" "success|skipped|false|green"; do
  IFS='|' read -r plan result run want <<<"$c"
  got="$(total_step "$plan" "$result" "$run")"
  [ "$got" = "$want" ] && ok "mutations-total: plan $plan, shards $result, run '$run' → $want" || no "mutations-total: plan $plan, shards $result, run '$run': want $want, got $got"
done
# The output trusts the shard count to be the plan's last step: a step after it could fail unseen.
last="$(awk '/^  mutations-plan:$/{f=1;next} f&&/^  [a-z]/{exit} f&&/^        id: /{id=$2} f&&/^      - /{id="";n++} END{print id}' "$ROOT/.github/workflows/ci.yml")"
[ "$last" = shards ] && ok "the shard count is mutations-plan's last step" || no "mutations-plan's last step has id '$last', want shards"

# ── mutation-shards.sh (D5) ─────────────────────────────────────────────────────────────────────────
for c in "pull_request|0|[0,1,2,3,4,5,6,7]" "push|0|[0,1,2,3]" "schedule|0|[0,1,2,3]" "push|1|[0]" "push|40|[0]" \
  "push|41|[0,1]" "push|200|[0,1,2,3]" "pull_request|1|[0]" "pull_request|400|[0,1,2,3,4,5,6,7]"; do
  IFS='|' read -r event k want <<<"$c"
  only=''
  [ "$k" -eq 0 ] || only="$(seq 1 "$k" | paste -sd, -)"
  : >"$T/out"
  (ONLY="$only" GITHUB_EVENT_NAME="$event" GITHUB_OUTPUT="$T/out" bash "$HERE/mutation-shards.sh" >/dev/null 2>&1)
  [ "$(cat "$T/out")" = "shards=$want" ] && ok "shards: $event, $k selected (0: every patch) → $want" || no "shards: $event, $k selected: want $want, got $(cat "$T/out")"
done

# ── run_import_pins (docs/plans/td-program-tables-import-graph.md D7): one case per scope entry ────
# One case per scope entry, plus the paths it skips: `path|want`, each its own commit on BASE, and
# only run_import_pins compared. B1: docs/privacy/data-inventory.md skips it, and the privacy-docs
# test still runs, because it stays in the unscoped program-tables-stay-dark.test.ts.
PINS_CASES=(
  "docs/privacy/data-inventory.md|false"
  "packages/db/scripts/x.ts|false"
  "packages/db/scripts/verify/x.ts|true"
  "packages/evals/src/x.ts|false"
  ".claude/skills/x.md|false"
  "apps/web/lib/x.css|true"
  "packages/db/src/x.ts|true"
  "packages/shared/src/x.ts|true"
  "packages/engine/src/x.ts|true"
  "packages/evals/package.json|true"
  "packages/evals/tsconfig.json|true"
  ".npmrc|true"
  "pnpm-lock.yaml|true"
  "pnpm-workspace.yaml|true"
  ".github/scripts/changed-scopes.mjs|true"
  ".github/workflows/x.yml|true"
)
for spec in "${PINS_CASES[@]}"; do
  IFS='|' read -r path want <<<"$spec"
  mkdir -p "$(dirname "$R/$path")" && printf '// x\n' >>"$R/$path"
  g add -A && g commit -qm "pins $path"
  got="$(scopes pull_request "$BASE" | sed -n 's/^run_import_pins=//p')"
  if [ "$got" = "$want" ]; then ok "import pins: $path → $want"; else no "import pins: $path: want '$want', got '$got'"; fi
  g reset -q --hard "$BASE"
done
got="$(cd "$R" && node --input-type=module -e "
  import { importPinsInScope, runImportPins } from './.github/scripts/changed-scopes.mjs';
  console.log(importPinsInScope([]), importPinsInScope(['docs/a.md']), runImportPins(['.github/workflows/x.yml']), runImportPins(['.github/SECURITY.md']));
")"
[ "$got" = "true false true false" ] && ok "import pins: an empty list runs them, a docs list does not; a workflow does, an inert .github/ file does not" || no "importPinsInScope / runImportPins: got '$got'"

# Fail-safes that need no commit.
got="$(scopes pull_request "" | tr '\n' ' ')"
[ "$got" = "run_mutations=true run_build=true run_e2e=true run_import_pins=true run_upgrade=true " ] && ok "no base SHA runs everything" || no "no base SHA: got '$got'"
got="$(scopes pull_request "0000000000000000000000000000000000000000" | tr '\n' ' ')"
[ "$got" = "run_mutations=true run_build=true run_e2e=true run_import_pins=true run_upgrade=true " ] && ok "an unreadable base runs everything" || no "unreadable base: got '$got'"

out="$T/gh-output"
: >"$out"
(cd "$R" && GITHUB_OUTPUT="$out" GITHUB_EVENT_NAME=push node .github/scripts/changed-scopes.mjs >/dev/null 2>&1)
[ "$(cat "$out")" = "$(printf 'run_mutations=true\nrun_build=true\nrun_e2e=true\nrun_import_pins=true\nrun_upgrade=true')" ] && ok "writes the flags to GITHUB_OUTPUT" || no "GITHUB_OUTPUT: $(cat "$out")"

# scopes-step.sh, the step every heavy job runs: its fallbacks.
cp "$HERE/scopes-step.sh" "$R/.github/scripts/"
step() { : >"$T/out"; (cd "$R" && GITHUB_OUTPUT="$T/out" RUNNER_TEMP="$T" BASE_SHA="$1" GITHUB_EVENT_NAME=pull_request bash .github/scripts/scopes-step.sh >"$T/step.log" 2>&1); tr '\n' ' ' <"$T/out"; }
ALL="run_mutations=true run_build=true run_e2e=true run_import_pins=true run_upgrade=true "
[ "$(step "")" = "$ALL" ] && ok "scopes-step: no base runs everything" || no "scopes-step no base: $(cat "$T/out")"
nobase="$(git -C "$R" rev-list --max-parents=0 HEAD)"
g rm -q --cached .github/scripts/changed-scopes.mjs && g commit -qm "no script" && g checkout -q -- .github/scripts 2>/dev/null; cp "$HERE/changed-scopes.mjs" "$R/.github/scripts/"
noscript="$(g rev-parse HEAD)"
[ "$(step "$noscript")" = "$ALL" ] && ok "scopes-step: a base without the script runs everything" || no "scopes-step no script: $(cat "$T/out")"
printf 'throw new Error("broken");\n' >"$R/.github/scripts/changed-scopes.mjs"; g add -A && g commit -qm broken
broken="$(g rev-parse HEAD)"
[ "$(step "$broken")" = "$ALL" ] && ok "scopes-step: a base script that fails runs everything" || no "scopes-step broken: $(cat "$T/out")"
g reset -q --hard "$BASE"
printf 'more\n' >>"$R/docs/a.md"; g add docs && g commit -qm docs
cp "$HERE/scopes-step.sh" "$R/.github/scripts/" # untracked: the step is the PR's own file
[ "$(step "$BASE")" = "run_mutations=false run_build=false run_e2e=false run_import_pins=false run_upgrade=false " ] && ok "scopes-step: the base's script decides a docs-only PR" || no "scopes-step docs: $(cat "$T/out") $(cat "$T/step.log")"
g reset -q --hard "$BASE"

# ── (c) catalog data is not a mutation trigger (docs/plans/dx-18-mutation-savings.md C1–C5) ────────
# Each case: an optional PRE commit on top of BASE (what main already holds), then the PR: a batch
# file plus a docs change, plus the case's own extra. A setup that belongs on main goes in PRE: a PR
# that edited packages/db or shared itself would trigger on that file and prove nothing about the
# catalog rule. On main, where the whole trigger list decides (a pull request leaves shared to main):
# the PRE commit is the full-proof base, the PR is what was merged since. The commits are built once; each copy of the script (the real one, every mutant) is
# then run on them from outside the repo, as CI runs the base's copy. Only run_mutations is
# compared, except C-1.
db() { mkdir -p "$(dirname "$R/packages/db/$1")" && printf '%b' "$2" >"$R/packages/db/$1"; }
c_pre_c2() { db src/reads-data.ts "import { batch01 } from '@mat-plan/shared/catalog/data';\nexport { batch01 };\n"; }
c_pre_c3() {
  printf 'export const batch01 = [1];\n' >"$R/$CAT/data/batch-01.ts"
  g diff >"$R/packages/db/scripts/mutations/02-catalog.patch"
  g checkout -q -- "$CAT/data/batch-01.ts"
}
c_pr_c4() { mkdir -p "$R/packages/shared/src" && printf 'export const x = 1;\n' >"$R/packages/shared/src/x.ts"; }
c_pre_c5() { printf "import './nope';\nexport const fixture = 1;\n" >"$R/$CAT/fixture.ts"; }
c_pre_c7() { printf "import './data/batch-01';\nexport const fixture = 1;\n" >"$R/$CAT/fixture.ts"; }
c_pre_c9() { db src/reads-other.ts "import { x } from '@mat-plan/other';\nexport { x };\n"; }
c_pre_c10() { db scripts/verify/x.ts "export const load = async () => await import('@mat-plan/shared/catalog/data');\n"; }
c_pre_c11() { printf "const data = require('./data/batch-01');\nexport const fixture = data;\n" >"$R/$CAT/fixture.ts"; }
c_pre_c12() { db src/subpath.ts "import '@mat-plan/shared/catalog/data/batch-01';\n"; }
c_pre_c13() { db src/reads-path.ts "import { readFileSync } from 'node:fs';\nexport const shipped = readFileSync(new URL('../../shared/src/catalog/data/shipped.json', import.meta.url), 'utf8');\n"; }
c_pre_c14() { db src/hash.ts "import { data } from '#data';\nexport { data };\n"; }
c_pre_c15() { db src/dynamic.ts "const name = './y';\nexport const load = () => import(name);\n"; }
c_pre_c16() { db src/cjs.ts "import { createRequire } from 'node:module';\nconst load = createRequire(import.meta.url);\nexport const y = load('./y');\n"; }
c_pre_c17() { printf '{ "compilerOptions": { "baseUrl": ".", "paths": { "x": ["y"] } } }\n' >"$R/packages/db/tsconfig.json"; }
c_pre_c19() { db src/comment.ts "// the cases under verify/*.ts\nimport { d } from '@mat-plan/shared/catalog/data';\n/** doc */\nexport { d };\n"; }
c_pre_c20() { db src/resolve.ts "import { readFileSync } from 'node:fs';\nexport const t = readFileSync(new URL(import.meta.resolve('@mat-plan/shared/catalog/data')), 'utf8');\n"; }
c_pre_c21() { printf "import { readFileSync } from 'node:fs';\nexport const fixture = readFileSync(new URL('./data/batch-03.ts', import.meta.url), 'utf8');\n" >"$R/$CAT/fixture.ts"; }
c_pre_c22() { printf '{ "extends": "../../tsconfig.base.json" }\n' >"$R/packages/db/tsconfig.json"; }
c_pre_c23() { db src/reads-name.ts "import { readFileSync } from 'node:fs';\nexport const s = readFileSync(new URL('./shipped.json', import.meta.url), 'utf8');\n"; }
c_pr_c18() { printf '{ "name": "planted" }\n' >"$R/$CAT/data/package.json"; }
# A git that fails on the walk's `ls-files packages/db`, and only there: the diff and main's listing of
# the committed patches still work, so the case cannot pass on their failure.
SHIM="$T/shim"
mkdir -p "$SHIM"
printf '#!/bin/sh\n[ "$1" = ls-files ] && [ "$4" = packages/db ] && { echo "shim: git failed" >&2; exit 128; }\nexec "%s" "$@"\n' "$(command -v git)" >"$SHIM/git"
chmod +x "$SHIM/git"

# id | pre-fn | pr-fn | PATH prefix | expected (C-1 compares all five flags, the rest run_mutations)
C_SPEC=(
  "C-1|-|-||false true true true true"
  "C-2|c_pre_c2|-||true"
  "C-3|c_pre_c3|-||true"
  "C-4|-|c_pr_c4||true"
  "C-5|c_pre_c5|-||true"
  "C-6|-|-|$SHIM:|true"
  "C-7|c_pre_c7|-||true"
  "C-8|-|-||equal"
  "C-9|c_pre_c9|-||true"
  "C-10|c_pre_c10|-||true"
  "C-11|c_pre_c11|-||true"
  "C-12|c_pre_c12|-||true"
  "C-13|c_pre_c13|-||true"
  "C-14|c_pre_c14|-||true"
  "C-15|c_pre_c15|-||true"
  "C-16|c_pre_c16|-||true"
  "C-17|c_pre_c17|-||true"
  "C-18|-|c_pr_c18||true"
  "C-19|c_pre_c19|-||true"
  "C-20|c_pre_c20|-||true"
  "C-21|c_pre_c21|-||true"
  "C-22|c_pre_c22|-||true"
  "C-23|c_pre_c23|-||true"
)
C_DESC=(
  "C-1 a batch file plus docs: no mutations; build, e2e and the import pins still run"
  "C-2 a db file on main imports @mat-plan/shared/catalog/data: mutations run"
  "C-3 a patch on main targets batch-01.ts: mutations run (the target branch)"
  "C-4 a batch file plus packages/shared/src/x.ts: mutations run"
  "C-5 a fixture's relative specifier does not resolve: mutations run"
  "C-6 git fails during the walk: mutations run"
  "C-7 fixture.ts on main imports ./data/batch-01: mutations run (the walk, not a grep)"
  "C-8 CATALOG_DATA equals check-catalog-append-only.mjs's DIR"
  "C-9 a db file imports another @mat-plan package the walk cannot follow: mutations run"
  "C-10 a packages/db/scripts file await-imports the data: mutations run"
  "C-11 fixture.ts requires ./data/batch-01: mutations run"
  "C-12 an import of an unmapped subpath (catalog/data/batch-01): mutations run"
  "C-13 a db file reads shipped.json by path: mutations run"
  "C-14 a #imports specifier: mutations run"
  "C-15 a non-literal import(): mutations run"
  "C-16 createRequire: mutations run"
  "C-17 a tsconfig with paths or baseUrl: mutations run"
  "C-18 a package.json placed in catalog/data still triggers"
  "C-19 a // comment holding /* does not hide the next import: mutations run"
  "C-20 import.meta.resolve of the data: mutations run"
  "C-21 a catalog/ file reads ./data/batch-03.ts by path: mutations run"
  "C-22 a tsconfig that extends a base: mutations run"
  "C-23 a db file reads a file named shipped.json, no catalog/data in the path: mutations run"
)
C_BASES=()
C_HEADS=()
for spec in "${C_SPEC[@]}"; do
  IFS='|' read -r id pre pr _path _want <<<"$spec"
  if [ "$id" = C-8 ]; then
    C_BASES+=(-) && C_HEADS+=(-)
    continue
  fi
  g reset -q --hard "$BASE"
  [ "$pre" = - ] || "$pre"
  g add -A -- packages docs && g commit -qm "pre $id" --allow-empty
  C_BASES+=("$(g rev-parse HEAD)")
  printf 'export const batch01 = [2];\n' >"$R/$CAT/data/batch-01.ts"
  printf 'more\n' >>"$R/docs/a.md"
  [ "$pr" = - ] || "$pr"
  g add -A -- packages docs && g commit -qm "pr $id"
  C_HEADS+=("$(g rev-parse HEAD)")
done
g reset -q --hard "$BASE"
BRANCH="$(g symbolic-ref --short HEAD)"

# c_cases <script>: one "<case>=<ok|RED(flags)>" line per case, against that copy of the script.
c_cases() {
  local s="$1" i=0 id pre pr path want got
  for spec in "${C_SPEC[@]}"; do
    IFS='|' read -r id pre pr path want <<<"$spec"
    if [ "$id" = C-8 ]; then
      # One home for the path. check-catalog-append-only.mjs keeps DIR private; its exported FILES
      # sit directly in it.
      got="$(node --input-type=module -e "
        import { CATALOG_DATA } from '$s';
        import { FILES } from '$HERE/check-catalog-append-only.mjs';
        import { dirname } from 'node:path';
        const dirs = [...new Set(FILES.map((f) => dirname(f)))];
        console.log(dirs.length === 1 && dirs[0] === CATALOG_DATA ? 'equal' : 'CATALOG_DATA=' + CATALOG_DATA + ' DIR=' + dirs);
      " 2>&1 | tail -1)"
    else
      g checkout -q --detach "${C_HEADS[$i]}"
      got="$(cd "$R" && PATH="${path}${PATH}" GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/main MUTATION_BASE_SHA="${C_BASES[$i]}" node "$s" 2>/dev/null |
        grep -v '^mutation_only=' | sed 's/^[a-z0-9_]*=//' | tr '\n' ' ' | sed 's/ $//')"
      [ "$want" = true ] && got="${got%% *}"
    fi
    [ "$got" = "$want" ] && echo "$id=ok" || echo "$id=RED(${got// /,})"
    i=$((i + 1))
  done
  g checkout -q "$BRANCH" && g reset -q --hard "$BASE"
}
cp "$HERE/changed-scopes.mjs" "$T/under-test.mjs"
results="$(c_cases "$T/under-test.mjs")"
i=0
for line in $results; do
  [ "${line#*=}" = ok ] && ok "${C_DESC[$i]}" || no "${C_DESC[$i]}: ${line#*=}"
  i=$((i + 1))
done
[ "$i" -eq "${#C_SPEC[@]}" ] || no "the (c) cases: expected ${#C_SPEC[@]} results, got $i"

# C-3 on a pull request: a patch's target runs the proof even inside what is left to main.
g checkout -q --detach "${C_HEADS[2]}"
got="$(cd "$R" && GITHUB_EVENT_NAME=pull_request BASE_SHA="${C_BASES[2]}" node "$T/under-test.mjs" 2>/dev/null | sed -n 's/^run_mutations=//p')"
g checkout -q "$BRANCH" && g reset -q --hard "$BASE"
[ "$got" = true ] && ok "a patch target inside packages/shared runs the proof on a pull request" || no "a patch target inside packages/shared: got '$got'"

# C-1 again, through scopes-step.sh with the BASE's copy (R3: a decider that imported a sibling would
# throw from $RUNNER_TEMP and run everything, so the saving would never save).
g reset -q --hard "$BASE"
printf 'export const batch01 = [2];\n' >"$R/$CAT/data/batch-01.ts"
printf 'more\n' >>"$R/docs/a.md"
g add -A -- packages docs && g commit -qm batch
cp "$HERE/scopes-step.sh" "$R/.github/scripts/"
(cd "$R" && : >"$T/out" && GITHUB_OUTPUT="$T/out" RUNNER_TEMP="$T" GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/main MUTATION_BASE_SHA="$BASE" bash .github/scripts/scopes-step.sh >"$T/step.log" 2>&1)
[ "$(tr '\n' ' ' <"$T/out")" = "run_mutations=false run_build=true run_e2e=true run_import_pins=true run_upgrade=true mutation_only= " ] && ok "C-1 through scopes-step.sh: the base's copy skips the mutations for a batch file" || no "C-1 scopes-step: $(cat "$T/out") $(cat "$T/step.log")"
g reset -q --hard "$BASE"

# The (c) mutants (H5): each is one from/to literal on a copy of the script. `from` must occur exactly
# once (probe.mjs's rule) and the copy must compile, or the mutant proves nothing. Then the cases in
# its red list must go RED and every other case stay green.
# Each mutant runs in the background on its own copy of the scratch repo, at most 4 at a time, and
# writes one `ok …` or `no …` line; mutants_report prints them in order after the last one.
# mutant <name> <red cases, space-separated, in case order> <from> <to>
MUTANTS=()
mutant() {
  MUTANTS+=("$1")
  mutant_run "$@" >"$T/mutant-$1.out" &
  [ $((${#MUTANTS[@]} % 4)) -ne 0 ] || wait
}
mutants_report() {
  local name verdict text
  wait
  for name in "${MUTANTS[@]}"; do
    verdict="" text=""
    read -r verdict text <"$T/mutant-$name.out"
    case "$verdict" in
      ok) ok "$text" ;;
      no) no "$text" ;;
      *) no "mutant $name: ended without a result" ;;
    esac
  done
}
mutant_run() {
  local name="$1" want="$2" from="$3" to="$4" copy="$T/mutant-$1.mjs" got red
  local R="$T/repo-$1" # c_cases and g read R, so this mutant's checkouts stay in its own copy
  if ! FROM="$from" TO="$to" SRC="$HERE/changed-scopes.mjs" OUT="$copy" node -e '
    const fs = require("node:fs");
    const s = fs.readFileSync(process.env.SRC, "utf8");
    const n = s.split(process.env.FROM).length - 1;
    if (n !== 1) { console.error(`from occurs ${n} times`); process.exit(1); }
    fs.writeFileSync(process.env.OUT, s.replace(process.env.FROM, () => process.env.TO));
  '; then
    echo "no mutant $name: its from literal must occur exactly once"
    return
  fi
  if ! node --check "$copy" 2>/dev/null; then
    echo "no mutant $name: does not compile"
    return
  fi
  if ! cp -Rp "$T/repo" "$R"; then
    echo "no mutant $name: could not copy the scratch repo"
    return
  fi
  got="$(c_cases "$copy")"
  red="$(printf '%s\n' $got | grep -v '=ok$' | sed 's/=.*//' | tr '\n' ' ' | sed 's/ $//')"
  [ "$red" = "$want" ] && echo "ok mutant $name: turns $want red, the rest stay green" || echo "no mutant $name: want red '$want', got red '$red'"
}
# Ignoring relative specifiers hides every relative path to the data: C-7's import, C-11's require,
# and C-5's unresolved RELATIVE specifier.
mutant c-walk-ignores-relative "C-5 C-7 C-11" \
  "if (spec.startsWith('.')) {" "if (spec.startsWith('.')) { return undefined;"
# Every unresolved first-party specifier passes through this line: a relative one (C-5), another
# workspace package (C-9), an unmapped shared subpath (C-12) and #imports (C-14).
mutant c-unresolved-is-fine "C-5 C-9 C-12 C-14" \
  "if (next === null) return true;" "if (next === null) continue;"
mutant c-any-throw-is-no-match "C-6" \
  "return true; // an error proves nothing" "return false; // an error proves nothing"
# The scan keeps only `from` and a bare `import '…'`: the dynamic import (C-10) and require (C-11) go.
# No scan-regex mutant: dropping the call forms leaves `import('…catalog/data')` and `require('./data…')`
# un-blanked, so the path-read checks (C-13, C-21) catch them anyway. That backstop is the design.
mutant c-unmapped-export-is-third-party "C-12" \
  "fromExports(target) : null;" "fromExports(target) : undefined;"
mutant c-scripts-not-entries "C-10" \
  "CODE_FILE.test(f) && !TEST_FILE.test(f)" "CODE_FILE.test(f) && !TEST_FILE.test(f) && !f.startsWith('packages/db/scripts/')"
mutant c-path-reads-ignored "C-13 C-23" \
  "if (READS_DATA.test(rest)) return true;" "if (false) return true;"
mutant c-hash-is-third-party "C-14" \
  "if (spec.startsWith('#')) return null;" "if (spec.startsWith('#')) return undefined;"
# One pattern covers both: a non-literal call (C-15) and createRequire (C-16).
mutant c-unfollowable-ignored "C-15 C-16" \
  "UNFOLLOWABLE.test(code(text))" "false"
mutant c-tsconfig-paths-ignored "C-17 C-22" \
  "/\"(?:paths|baseUrl|extends)\"/.test(io.read(f))" "false"
mutant c-relative-data-ignored "C-21" \
  "READS_DATA_RELATIVE.test(rest)" "false"
# No mutant for UNFOLLOWABLE's `.resolve` arm: C-20's resolved string still names catalog/data, so
# READS_DATA catches it too. The arm is the backstop for a resolve whose string does not.
mutant c-blocks-before-lines "C-19" \
  "text.replace(/(^|[\\s;{}(),])\\/\\/.*\$/gm, '\$1').replace(/\\/\\*[\\s\\S]*?\\*\\//g, '')" "text.replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').replace(/(^|[\\s;{}(),])\\/\\/.*\$/gm, '\$1')"
mutant c-data-dir-config-excluded "C-18" \
  " && !/\/(?:package|tsconfig[^/]*)\.json\$/.test(f)" ""
mutants_report

# The mutants live here, never as markers in the shipped source.
if grep -rln '@mutant' "$HERE" | grep -v '/changed-scopes\.test\.sh$'; then
  no "a @mutant marker in .github/scripts/ outside this test"
else
  ok "no @mutant marker in .github/scripts/ outside this test"
fi

# The polarity rule, on the real workflows: a step skips only on a literal false. Any comparison of
# a scope (or an env var carrying one) with true, quoted or not, is refused.
GUARD="$ROOT/apps/web/test/program-imports.test.ts"
if grep -nE "(run_(mutations|build|e2e|import_pins|upgrade)|RUN_(MUTATIONS|BUILD|E2E|IMPORT_PINS|UPGRADE))[^#]*(==|=|!=)[[:space:]]*['\"]?true\b" "$ROOT"/.github/workflows/*.yml "$GUARD"; then
  no "a workflow or the import-pins guard compares a scope with true (must compare with false)"
else
  ok "no workflow, nor the import-pins guard, compares a scope with true"
fi
# The guard skips only on a literal 'false': unset, empty or mistyped runs it. The skip is that one
# exact call, it is never a `runIf`, and it is the only line outside a comment that reads the flag.
if grep -qF "describe.skipIf(process.env.RUN_IMPORT_PINS === 'false')(" "$GUARD"; then
  ok "the import-pins guard skips only on describe.skipIf(RUN_IMPORT_PINS === 'false')"
else
  no "the import-pins guard's skip is not describe.skipIf(process.env.RUN_IMPORT_PINS === 'false')("
fi
if grep -nE '\b(describe|it|test)\.runIf\b' "$GUARD"; then
  no "the import-pins guard uses runIf (a skip that runs only on a match)"
else
  ok "the import-pins guard uses no runIf"
fi
reads="$(grep -vE '^[[:space:]]*(\*|//|/\*)' "$GUARD" | grep -c 'RUN_IMPORT_PINS')"
[ "$reads" -eq 1 ] && ok "the import-pins guard reads RUN_IMPORT_PINS once, outside comments" || no "the import-pins guard reads RUN_IMPORT_PINS $reads times outside comments (want 1)"

# ── On main: only the patches a merge can affect (docs/plans/dx-18-affected-mutations-on-main.md) ──
# Two more patches on top of BASE: 02 targets another app file, 03 is a race patch (runner
# `concurrency`), which main never lists (the e2e job runs it on every main run). F is that commit.
g reset -q --hard "$BASE"
for n in 02-other:other 03-race:race; do
  p="${n%%:*}" f="${n##*:}"
  [ -f "$R/apps/web/lib/$f.ts" ] || { printf 'export const v = 1;\n' >"$R/apps/web/lib/$f.ts"; g add -A && g commit -qm "$f"; }
  printf 'export const v = 2;\n' >"$R/apps/web/lib/$f.ts"
  g diff >"$R/packages/db/scripts/mutations/$p.patch"
  g checkout -q -- "apps/web/lib/$f.ts"
done
printf 'concurrency\n' >"$R/packages/db/scripts/mutations/03-race.runner"
g add -A && g commit -qm patches
F="$(g rev-parse HEAD)"

# main_scopes <event> [base]: the script on HEAD as `mutations-plan` runs it on main. With one
# argument, MUTATION_BASE_SHA is unset (the other jobs on main).
main_scopes() {
  if [ $# -eq 1 ]; then
    (cd "$R" && env -u MUTATION_BASE_SHA GITHUB_EVENT_NAME="$1" GITHUB_REF=refs/heads/main node .github/scripts/changed-scopes.mjs 2>/dev/null)
  else
    (cd "$R" && GITHUB_EVENT_NAME="$1" GITHUB_REF=refs/heads/main MUTATION_BASE_SHA="$2" node .github/scripts/changed-scopes.mjs 2>/dev/null)
  fi
}
# main_got <output>: "<run_mutations> <mutation_only>|all-four", where all-four says the other four
# flags stayed true. An absent mutation_only reads as empty: every patch.
main_got() {
  local m only others
  m="$(sed -n 's/^run_mutations=//p' <<<"$1")"
  only="$(sed -n 's/^mutation_only=//p' <<<"$1")"
  others="$(grep -cE '^run_(build|e2e|import_pins|upgrade)=true$' <<<"$1")"
  echo "$m ${only:-}|$others"
}
# main_case <name> <want "run_mutations mutation_only"> [event] [base]: commits the staged change,
# checks (the other four flags must be true), then resets to F.
main_case() {
  local name="$1" want="$2" event="${3:-push}" base="${4-$F}" got
  g add -A && g commit -qm "$name" --allow-empty
  if [ "$#" -ge 4 ] && [ "$4" = UNSET ]; then got="$(main_got "$(main_scopes "$event")")"
  else got="$(main_got "$(main_scopes "$event" "$base")")"; fi
  if [ "$got" = "$want|4" ]; then ok "main: $name → '$want'"; else no "main: $name: want '$want|4', got '$got'"; fi
  g reset -q --hard "$F"
}

printf 'more\n' >>"$R/docs/a.md"
main_case "a docs-only merge runs no patch" "false "
printf 'export const v = 3;\n' >"$R/apps/web/lib/other.ts"
main_case "a merge touching one patch's target runs that patch" "true 2"
printf 'export const v = 3;\n' >"$R/apps/web/lib/other.ts"
sed -i.bak 's/"household"/"x"/' "$R/apps/web/lib/scoped.ts" && rm "$R/apps/web/lib/scoped.ts.bak"
main_case "two patches' targets run both, sorted" "true 1,2"
printf 'export const v = 3;\n' >"$R/apps/web/lib/race.ts"
main_case "a race patch's target is never listed (e2e runs it)" "false "

# Every trigger class runs every patch, the ones a pull request leaves to main included.
for t in packages/db/src/y.ts packages/db/scripts/mutations/01-scope.patch packages/shared/src/index.ts \
  pnpm-lock.yaml apps/web/package.json apps/web/tsconfig.json .npmrc .github/workflows/ci.yml; do
  mkdir -p "$R/$(dirname "$t")" && printf '\n' >>"$R/$t"
  main_case "a trigger ($t) runs every patch" "true "
done

# D3's checks, on a docs-only merge (which would otherwise run no patch): each failing one runs all.
printf 'more\n' >>"$R/docs/a.md"
main_case "no MUTATION_BASE_SHA (quality, e2e) runs all" "true " push UNSET
for bad in "" "zzz" "${F}
" "-${F:1}" "${F}0" "$(tr 'a-f' 'A-F' <<<"$F")" "$F " "0123456789abcdef0123456789abcdef01234567"; do
  printf 'more\n' >>"$R/docs/a.md"
  main_case "an unusable base ($(printf '%q' "$bad")) runs all" "true " push "$bad"
done
side="$(g commit-tree "$F^{tree}" -m side)"
printf 'more\n' >>"$R/docs/a.md"
main_case "a base that is not an ancestor of HEAD runs all" "true " push "$side"
main_case "a base equal to HEAD (an empty diff) runs all" "true "
old="$(GIT_COMMITTER_DATE='2000-01-01T00:00:00Z' g commit-tree "$F^{tree}" -p "$F" -m old)"
g reset -q --hard "$old"
printf 'more\n' >>"$R/docs/a.md"
g add -A && g commit -qm newer
got="$(main_got "$(main_scopes push "$old")")"
[ "$got" = "true |4" ] && ok "main: a base more than 36 hours older than HEAD runs all" || no "main: an old base: want 'true |4', got '$got'"
g reset -q --hard "$F"

# The nightly runs all, unless F is HEAD (a quiet night: its shards skip, the total still checks).
got="$(main_got "$(main_scopes schedule "$F")")" # HEAD is F: no commit on top
[ "$got" = "false |4" ] && ok "main: the nightly with F == HEAD runs no shard" || no "main: the nightly with F == HEAD: want 'false |4', got '$got'"
printf 'more\n' >>"$R/docs/a.md"
main_case "the nightly with F behind HEAD runs every patch" "true " schedule
# A pull request never reads the base: the pull-request answer, unchanged.
printf 'more\n' >>"$R/docs/a.md"
g add -A && g commit -qm pr-docs
got="$(cd "$R" && GITHUB_EVENT_NAME=pull_request GITHUB_REF=refs/pull/1/merge MUTATION_BASE_SHA="$F" BASE_SHA="$F" node .github/scripts/changed-scopes.mjs 2>/dev/null | tr '\n' ' ')"
[ "$got" = "run_mutations=false run_build=false run_e2e=false run_import_pins=false run_upgrade=false " ] &&
  ok "a pull request ignores MUTATION_BASE_SHA" || no "a pull request with MUTATION_BASE_SHA: got '$got'"
g reset -q --hard "$F"

# C7: what a pull request leaves to main, main's push proves: every patch, except the exempt catalog data.
for t in "$CAT/data/batch-01.ts:false" "$CAT/fixture.ts:true" ".github/workflows/x.yml:true" "apps/web/tsconfig.json:true"; do
  path="${t%%:*}" want="${t##*:}"
  mkdir -p "$(dirname "$R/$path")" && printf '\n' >>"$R/$path"
  g add -A && g commit -qm "$path"
  pr="$(cd "$R" && GITHUB_EVENT_NAME=pull_request BASE_SHA="$F" node .github/scripts/changed-scopes.mjs 2>/dev/null | sed -n 's/^run_mutations=//p')"
  mn="$(main_got "$(main_scopes push "$F")")"
  [ "$pr" = false ] && [ "$mn" = "$want |4" ] && ok "C7: $path is left to main, which runs every patch: $want" ||
    no "C7: $path: want false on a pull request and '$want |4' on main, got $pr and '$mn'"
  g reset -q --hard "$F"
done

# The target listing is checked before it is trusted (C4): empty, short or malformed runs all.
sel() {
  (cd "$R" && node --input-type=module -e "
    const { mutationSelection } = await import('./.github/scripts/changed-scopes.mjs');
    const [files, targets, committed] = JSON.parse(process.argv[1]);
    console.log(JSON.stringify(mutationSelection(files, targets, committed, () => false)));" "$1")
}
T1='01-a.patch\tverify\tapps/x.ts'
T3='03-r.patch\tconcurrency\tapps/x.ts'
for c in \
  "an empty listing|[[\"apps/x.ts\"],[],[\"01-a.patch\"]]|{\"all\":true}" \
  "a listing missing a committed patch|[[\"apps/x.ts\"],[\"$T1\"],[\"01-a.patch\",\"02-b.patch\"]]|{\"all\":true}" \
  "a malformed row|[[\"apps/x.ts\"],[\"01-a.patch apps/x.ts\"],[\"01-a.patch\"]]|{\"all\":true}" \
  "no committed patch|[[\"apps/x.ts\"],[\"$T1\"],[]]|{\"all\":true}" \
  "a complete listing|[[\"apps/x.ts\"],[\"$T1\",\"$T3\"],[\"01-a.patch\",\"03-r.patch\"]]|{\"patches\":[1]}"; do
  IFS='|' read -r name json want <<<"$c"
  got="$(sel "$json")"
  [ "$got" = "$want" ] && ok "listing: $name → $want" || no "listing: $name: want $want, got $got"
done

# scopes-step.sh on main runs F's copy (S3, D6), only after every check (S6).
printf '\nconsole.error("the copy at F decided");\n' >>"$R/.github/scripts/changed-scopes.mjs"
cp "$HERE/scopes-step.sh" "$R/.github/scripts/"
g add -A && g commit -qm marked
FM="$(g rev-parse HEAD)"
printf 'more\n' >>"$R/docs/a.md"
git -C "$R" checkout -q "$F" -- .github/scripts/changed-scopes.mjs # HEAD's copy is unmarked
g add -A && g commit -qm later
step() { (cd "$R" && : >"$T/out" && GITHUB_OUTPUT="$T/out" RUNNER_TEMP="$T" GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/main MUTATION_BASE_SHA="$1" bash .github/scripts/scopes-step.sh 2>&1); }
out="$(step "$FM")"
# (HEAD's copy differs from F's, a `.github/` change, so the copy at F rightly runs every patch.)
grep -q 'the copy at F decided' <<<"$out" && grep -qx 'run_mutations=true' "$T/out" &&
  ok "scopes-step.sh runs F's copy on main" || no "scopes-step.sh did not run F's copy: $out"
side2="$(g commit-tree "$FM^{tree}" -m side)"
out="$(step "$side2")"
! grep -q 'the copy at F decided' <<<"$out" && grep -qx 'run_mutations=true' "$T/out" &&
  ok "scopes-step.sh refuses a base that is not an ancestor, and runs all" || no "scopes-step.sh ran a non-ancestor's copy: $out"
# Each of main_base's other guards, alone (round 2, D1): the base's copy never runs, every patch does.
refused() { ! grep -q 'the copy at F decided' <<<"$2" && grep -qx 'run_mutations=true' "$T/out" &&
  ok "scopes-step.sh refuses $1, and runs all" || no "scopes-step.sh ran the base's copy for $1: $2"; }
refused "an uppercase base" "$(step "$(tr 'a-f' 'A-F' <<<"$FM")")"
refused "a pull request's event" "$(cd "$R" && : >"$T/out" && GITHUB_OUTPUT="$T/out" RUNNER_TEMP="$T" GITHUB_EVENT_NAME=pull_request BASE_SHA= GITHUB_REF=refs/heads/main MUTATION_BASE_SHA="$FM" bash .github/scripts/scopes-step.sh 2>&1)"
refused "a ref other than main" "$(cd "$R" && : >"$T/out" && GITHUB_OUTPUT="$T/out" RUNNER_TEMP="$T" GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/other MUTATION_BASE_SHA="$FM" bash .github/scripts/scopes-step.sh 2>&1)"
late="$(GIT_COMMITTER_DATE="@$(( $(g show -s --format=%ct "$FM") + 37 * 3600 )) +0000" g commit-tree "HEAD^{tree}" -p HEAD -m late)"
g reset -q --hard "$late"
refused "a base more than 36 hours older than HEAD" "$(step "$FM")"
g reset -q --hard "$F"

# mutation_only: empty means every patch, so a workflow never compares it with anything but ''.
if grep -nE "mutation_only[^#]*(==|!=)[[:space:]]*'[^']" "$ROOT"/.github/workflows/*.yml; then
  no "a workflow compares mutation_only with a non-empty value"
else
  ok "no workflow compares mutation_only with a non-empty value"
fi

scratch_git_unchanged || fail=$((fail + 1))
echo
echo "changed-scopes.test.sh: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
