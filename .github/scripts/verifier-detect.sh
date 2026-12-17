#!/usr/bin/env bash
# verifiers.yml, job `detect`: does this pull request touch a verifier path, or carry a skip label?
# Run from main's copy (verifiers/), cwd the workspace. Writes three outputs, each the literal
# `true` or `false`: skip_feature_map, skip_changelog, then `changed` LAST, after every assertion
# passed. `changed=false` is the only answer that lets `verifiers` run without the maintainer's
# approval, so any failure before that line (a fetch, an API read, the path match) leaves it unset
# and the job failed, and `verifiers` waits on the `verifier-change` environment.
#
# A skip label forces changed=true: a skip is honoured only in a run the maintainer approved.
# Plan: docs/plans/dx-verifier-integrity.md (b). Self-test: run-base-verifiers.test.sh.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=verifier-lib.sh
source "$here/verifier-lib.sh"
[ -n "${GITHUB_OUTPUT:-}" ] || verifier_fail "GITHUB_OUTPUT is not set"
verifier_inputs
verifier_git_env

verifier_checkout_pr pr

# Both sides of a rename (--no-renames), unquoted and NUL-split (-z), matched by main's list.
# The whole diff, paths and matches, prints inside the window (one stream).
tmpdir="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/verifier-detect.XXXXXX")"
git -C pr diff -z --name-only --no-renames "$VERIFIER_BASE" HEAD >"$tmpdir/paths"
verifier_window_open
# stderr (the matched paths) to the log, inside the window; stdout (the answer) to a file.
rc=0
node "$here/verifier-paths.mjs" "$here/../verifier-paths" <"$tmpdir/paths" 2>&1 >"$tmpdir/answer" || rc=$?
verifier_window_close
[ "$rc" -eq 0 ] || verifier_fail "verifier-paths.mjs exited $rc"
touched="$(cat "$tmpdir/answer")"

state="$(verifier_pr_state)"
read -r _head skip_fm skip_cl <<<"$state"

changed="$touched"
[ "$skip_fm" = true ] && changed=true
[ "$skip_cl" = true ] && changed=true
case "$changed" in true | false) ;; *) verifier_fail "the path match answered neither true nor false" ;; esac

echo "verifier path touched: $touched; skip labels: feature map $skip_fm, changelog $skip_cl"
{
  echo "skip_feature_map=$skip_fm"
  echo "skip_changelog=$skip_cl"
} >>"$GITHUB_OUTPUT"
echo "changed=$changed" >>"$GITHUB_OUTPUT"
