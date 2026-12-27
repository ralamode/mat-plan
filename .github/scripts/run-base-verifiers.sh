#!/usr/bin/env bash
# verifiers.yml, job `verifiers`: run MAIN's copy of every diff checker against the PR's tree, read as
# data. This file, the checkers and the workflow come from verifiers/ (main at the event); the PR is
# fetched into pr/ and only read. Each checker runs as `node <main's script> <base> …` with cwd pr/:
# Node resolves a script's imports from the script's own path, and each checker spawns only `git`,
# so nothing under pr/ is ever loaded or executed.
#
# Every checker runs, even after one fails, with no stdin; the step fails if any did, or if one is
# missing from main's copy. Everything up to the summary (git's messages while building pr/, and
# each checker's stdout and stderr, one stream) prints inside a random stop-commands window, so a
# file name or line from the PR cannot issue a workflow command; the summary after it is ours. So
# hold-the-bar's annotations show in `quality`, not here.
#
# Inputs (env): those of verifier-lib.sh, plus STATUS_BRANCH (the PR's branch name, read by the
# status guard as data) and SKIP_FEATURE_MAP / SKIP_CHANGELOG, the literal outputs of
# verifier-reread.sh; anything but `true` runs the guard.
# Plan: docs/plans/dx-verifier-integrity.md (a). Self-test: run-base-verifiers.test.sh.
set -uo pipefail
exec 2>&1

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=verifier-lib.sh
source "$here/verifier-lib.sh"
set -e
verifier_window_open
trap verifier_window_close EXIT
verifier_inputs
verifier_git_env
# The checkers need no token, and none of them should ever hold one.
unset GH_TOKEN GITHUB_TOKEN
# defaultBase() refuses an empty base under GITHUB_ACTIONS (exit 2), so an empty base fails closed.
export GITHUB_ACTIONS=true

rc=0
verifier_checkout_pr pr || rc=$?
[ "$rc" -eq 0 ] || verifier_fail "building pr/ failed (exit $rc)"
base="$VERIFIER_BASE"
cd pr
set +e

# name|script|extra args. The order is the quality job's.
checkers='feature guides|check-feature-guides.mjs|
catalog records|check-catalog-append-only.mjs|
status guard|check-status-touched.mjs|
hold the bar|hold-the-bar.mjs|--committed
server actions|check-server-actions.mjs|'

results=''
failed=0
while IFS='|' read -r name script extra; do
  if [ "$name" = 'feature guides' ] && [ "${SKIP_FEATURE_MAP:-}" = true ]; then
    results="$results
– $name: skipped (docs-skip-feature-map, approved run)"
    continue
  fi
  if [ ! -f "$here/$script" ]; then
    results="$results
✗ $name: $script is missing from main's copy"
    failed=1
    continue
  fi
  echo "── $name ($script, main's copy) ──"
  status_skip=''
  [ "$name" = 'status guard' ] && [ "${SKIP_CHANGELOG:-}" = true ] && status_skip='docs-skip-changelog label'
  # $extra is one fixed word from the list above, or empty.
  # shellcheck disable=SC2086
  STATUS_SKIP="$status_skip" node "$here/$script" "$base" $extra </dev/null 2>&1
  rc=$?
  if [ "$rc" -eq 0 ]; then
    results="$results
✓ $name"
  else
    results="$results
✗ $name (exit $rc)"
    failed=1
  fi
done <<<"$checkers"
verifier_window_close

echo "verifiers (main's copy, base $base):$results"
if [ "$failed" -ne 0 ]; then
  echo "::error title=verifiers::a checker failed or is missing; its output is above, inside the window"
  exit 1
fi
