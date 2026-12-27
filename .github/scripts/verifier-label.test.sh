#!/usr/bin/env bash
# Self-test for verifier-label.yml and verifier-label.sh (docs/plans/dx-verifier-label-and-hook.md,
# Acceptance 1-2): a lint of the workflow as an exact allowlist, each rule probed by breaking a copy;
# the script's cases against a stub `gh` whose argv is recorded; the label literal pinned to
# VERIFIER_LABEL in verifier-paths.mjs.
#
#   bash .github/scripts/verifier-label.test.sh
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
workflow="$here/../workflows/verifier-label.yml"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
ok() { printf '✓ %s\n' "$1"; }
bad() { printf '✗ %s\n%s\n' "$1" "${2:-}"; fails=$((fails + 1)); }

# ── the label literal ───────────────────────────────────────────────────────────────────────────
const="$(node --input-type=module -e "import('$here/verifier-paths.mjs').then(m => process.stdout.write(m.VERIFIER_LABEL))")"
if [ "$const" = 'verifier-change' ] && grep -qx "LABEL='$const'" "$here/verifier-label.sh"; then
  ok "verifier-label.sh's LABEL is VERIFIER_LABEL ($const)"
else
  bad "verifier-label.sh's LABEL differs from VERIFIER_LABEL ($const)"
fi
max="$(node --input-type=module -e "import('$here/verifier-paths.mjs').then(m => process.stdout.write(String(m.FILES_API_MAX)))")"
if [ "$max" = 3000 ] && grep -qx "FILES_API_MAX=$max" "$here/verifier-label.sh"; then
  ok "verifier-label.sh's FILES_API_MAX is verifier-paths.mjs's ($max)"
else
  bad "verifier-label.sh's FILES_API_MAX differs from verifier-paths.mjs's ($max)"
fi
# Importing the matcher runs nothing (the hook imports it).
out="$(node --input-type=module -e "import('$here/verifier-paths.mjs')" </dev/null 2>&1)"
if [ -z "$out" ]; then ok "importing verifier-paths.mjs runs no main()"; else bad "importing verifier-paths.mjs printed" "$out"; fi

# ── the workflow: an exact allowlist ────────────────────────────────────────────────────────────
# Comments and blank lines out; what remains must be exactly these lines, the checkout pinned to a
# full SHA. Any added key, step, permission, trigger, `ref:`, cache or expression is a breach.
expected="$(
  cat <<'EOF'
name: verifier-label
on:
  pull_request_target:
    branches: [main]
    types: [opened, synchronize, reopened, edited, unlabeled]
permissions: {}
concurrency:
  group: verifier-label-${{ github.event.pull_request.number }}
  cancel-in-progress: true
jobs:
  label:
    name: label
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@PIN
        with:
          path: verifiers
          persist-credentials: false
      - name: Label a verifier change
        env:
          GH_TOKEN: ${{ github.token }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
        run: bash verifiers/.github/scripts/verifier-label.sh
EOF
)"
lint() { # <file>: prints the diff from the allowlist, empty when it passes
  local body
  body="$(sed -e '/^[[:space:]]*#/d' -e '/^[[:space:]]*$/d' -e 's/[[:space:]]#.*$//' "$1" |
    sed -E 's/^(      - uses: actions\/checkout@)[0-9a-f]{40}$/\1PIN/')"
  diff <(printf '%s\n' "$expected") <(printf '%s\n' "$body")
}
breaches="$(lint "$workflow")"
if [ -z "$breaches" ]; then ok "verifier-label.yml passes its lint"; else bad "verifier-label.yml fails its lint" "$breaches"; fi

n=0
probe_yml() { # <name> <sed expression> | append <text>
  n=$((n + 1))
  local copy="$tmp/lint$n.yml"
  if [ "$2" = append ]; then { cat "$workflow"; printf '%s\n' "$3"; } >"$copy"; else sed "$2" "$workflow" >"$copy"; fi
  if cmp -s "$copy" "$workflow"; then
    bad "lint probe: $1 (the edit did not apply)"
  elif [ -n "$(lint "$copy")" ]; then
    ok "lint probe: $1 is caught"
  else
    bad "lint probe: $1 passes the lint"
  fi
}
probe_yml "a pull_request trigger" 's/^  pull_request_target:/  pull_request:/'
probe_yml "no branches filter" '/branches: \[main\]/d'
probe_yml "a labeled trigger" 's/edited, unlabeled\]/edited, unlabeled, labeled]/'
probe_yml "a workflow-wide permission" 's/^permissions: {}/permissions: read-all/'
probe_yml "a write permission" 's/      contents: read/      contents: write/'
probe_yml "another permission" 's/      pull-requests: write/      pull-requests: write\
      issues: write/'
probe_yml "a checkout of the PR" 's/          path: verifiers/          ref: ${{ github.event.pull_request.head.sha }}/'
probe_yml "a checkout with credentials" 's/persist-credentials: false/persist-credentials: true/'
probe_yml "an unpinned checkout" 's/actions\/checkout@[0-9a-f]*/actions\/checkout@v7/'
probe_yml "an expression in the run line" 's/run: bash verifiers/run: bash ${{ github.head_ref }}verifiers/'
probe_yml "a secret" 's/GH_TOKEN: \${{ github.token }}/GH_TOKEN: ${{ secrets.PAT }}/'
probe_yml "a cache" append '      - uses: actions/cache@0123456789012345678901234567890123456789'
probe_yml "no time limit" '/^    timeout-minutes:/d'
probe_yml "a longer time limit" 's/timeout-minutes: 10$/timeout-minutes: 100/'
probe_yml "cache-mode: write" 's/^permissions: {}/permissions: {}\
cache-mode: write/'
probe_yml "a setup step" append '      - uses: actions/setup-node@0123456789012345678901234567890123456789'
probe_yml "an inline script" 's/run: bash verifiers\/.github\/scripts\/verifier-label.sh/run: |/'
probe_yml "a second job" append '  other:'
probe_yml "a job-level if" 's/    runs-on: ubuntu-latest/    if: true\
    runs-on: ubuntu-latest/'

# ── the script, against a stub gh ───────────────────────────────────────────────────────────────
S="$tmp/verifiers/.github/scripts"
mkdir -p "$S" "$tmp/bin"
cp "$here/verifier-label.sh" "$here/verifier-lib.sh" "$here/verifier-paths.mjs" "$S/"
cp "$here/../verifier-paths" "$tmp/verifiers/.github/verifier-paths"
# The stub: `api <pulls/N>` prints changed_files; `api --paginate <…/files…>` prints $STUB_FILES
# through the real jq filter it was given; the POST records itself. STUB_FAIL=<word> fails a call.
cat >"$tmp/bin/gh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_LOG"
case "$*" in
  *"${STUB_FAIL:-@none@}"*) exit 1 ;;
esac
if [ "$1 $2" = "api --paginate" ]; then
  jq -c "${@: -1}" <"$STUB_FILES" | jq -r .
  exit 0
fi
if [ "$1" = api ] && [ "$2" = --silent ]; then exit 0; fi
if [ "$1" = api ]; then printf '%s\n' "$STUB_TOTAL"; exit 0; fi
exit 9
EOF
chmod +x "$tmp/bin/gh"

run_case() { # <name> <files json array> <changed_files> <expect: label|none|fail|fail-after-post> [env…]
  local name="$1" files="$2" total="$3" want="$4"
  shift 4
  : >"$tmp/log"
  printf '%s' "$files" >"$tmp/files.json"
  out="$(env GITHUB_REPOSITORY=o/r PR_NUMBER=7 VERIFIER_GH="$tmp/bin/gh" STUB_LOG="$tmp/log" \
    STUB_FILES="$tmp/files.json" STUB_TOTAL="$total" "$@" bash "$S/verifier-label.sh" 2>&1)"
  code=$?
  posted=0
  grep -qxF 'api --silent -X POST repos/o/r/issues/7/labels -f labels[]=verifier-change' "$tmp/log" && posted=1
  other_post="$(grep -E -- '-X|--method|POST|DELETE|PUT|PATCH' "$tmp/log" |
    grep -vxF 'api --silent -X POST repos/o/r/issues/7/labels -f labels[]=verifier-change')"
  case "$want" in
    label) [ $code -eq 0 ] && [ $posted -eq 1 ] && [ -z "$other_post" ] ;;
    none) [ $code -eq 0 ] && [ $posted -eq 0 ] && [ -z "$other_post" ] ;;
    fail) [ $code -ne 0 ] && [ $posted -eq 0 ] && [ -z "$other_post" ] ;;
    fail-after-post) [ $code -ne 0 ] && [ $posted -eq 1 ] && [ -z "$other_post" ] ;;
  esac && ok "script: $name → $want" || bad "script: $name (wanted $want, exit $code)" "$out
$(cat "$tmp/log")"
  # Every gh call names this repository and this pull request, and nothing else.
  if grep -v 'repos/o/r/\(pulls/7\|issues/7/labels\)' "$tmp/log" | grep -q .; then
    bad "script: $name called gh outside pulls/7" "$(cat "$tmp/log")"
  fi
}
run_case "no verifier path" '[{"filename":"apps/web/a.tsx"},{"filename":"docs/x.md"}]' 2 none
run_case "a verifier path" '[{"filename":"docs/x.md"},{"filename":".github/scripts/x.sh"}]' 2 label
run_case "a rename out of a verifier path" '[{"filename":"tmp/x.sh","previous_filename":".claude/hooks/x.mjs"}]' 1 label
run_case "a manifest" '[{"filename":"package.json"},{"filename":"apps/web/package.json"},{"filename":"pnpm-workspace.yaml"}]' 3 none
run_case "a manifest and the pinned commands" '[{"filename":"package.json"},{"filename":".github/scripts/gate-commands.json"}]' 2 label
run_case "a file name that is a workflow command" '[{"filename":"::error::x\nwith newline"}]' 1 none
run_case "a short file list" '[{"filename":"docs/x.md"}]' 3001 label
docs_files() { jq -nc --argjson n "$1" '[range($n) | {filename: "docs/\(.).md"}]'; }
run_case "a file list at the API's maximum" "$(docs_files 3000)" 3000 label
run_case "one file under the maximum" "$(docs_files 2999)" 2999 none
run_case "no files" '[]' 0 none
run_case "PR_NUMBER not digits" '[]' 0 fail PR_NUMBER='7;x'
run_case "GITHUB_REPOSITORY not owner/name" '[]' 0 fail GITHUB_REPOSITORY='o/r/../x'
run_case "the PR read fails" '[]' 0 fail STUB_FAIL='api repos/o/r/pulls/7 --jq'
run_case "the file list fails" '[]' 0 fail STUB_FAIL='--paginate'
run_case "changed_files not a number" '[]' null fail
run_case "the POST fails" '[{"filename":".husky/pre-push"}]' 1 fail-after-post STUB_FAIL='--silent'

# The window: a file name that reads as a workflow command prints only inside stop-commands.
: >"$tmp/log"
printf '%s' '[{"filename":".github/scripts/::add-mask::x"}]' >"$tmp/files.json"
out="$(env GITHUB_REPOSITORY=o/r PR_NUMBER=7 VERIFIER_GH="$tmp/bin/gh" STUB_LOG="$tmp/log" \
  STUB_FILES="$tmp/files.json" STUB_TOTAL=1 bash "$S/verifier-label.sh" 2>&1)"
token="$(sed -n 's/^::stop-commands::\([0-9a-f]\{32\}\)$/\1/p' <<<"$out" | head -1)"
if [ -n "$token" ] && [ "$(head -1 <<<"$out")" = "::stop-commands::$token" ] &&
  [ "$(tail -1 <<<"$out")" = "::$token::" ] && grep -qF 'add-mask' <<<"$out"; then
  ok "script: everything it prints is inside the stop-commands window"
else
  bad "script: output outside the window" "$out"
fi

if [ "$fails" -eq 0 ]; then echo "verifier-label.test.sh: all passed"; else echo "verifier-label.test.sh: $fails failed"; exit 1; fi
