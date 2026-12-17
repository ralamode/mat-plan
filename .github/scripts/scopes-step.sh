#!/usr/bin/env bash
# The scopes step every heavy CI job runs (DX-18 D7): one definition, called from ci.yml as
# `bash .github/scripts/scopes-step.sh` with BASE_SHA (resolve-pr-base.sh) in the env.
#
# It runs the BASE's copy of changed-scopes.mjs, so a PR cannot reclassify itself by editing that
# script. This catches mistakes, not a hostile author: the PR's own tree supplies this file and
# ci.yml. A push (no base), a base without the script, or a script that fails runs every heavy step.
#
# On main (docs/plans/dx-18-affected-mutations-on-main.md D6): a push or schedule run of
# refs/heads/main given MUTATION_BASE_SHA (only `mutations-plan` passes it) runs THAT commit's copy,
# F's, after every one of D3's checks: the 40-hex shape before git sees it, the commit, an ancestor of
# HEAD, and no more than 36 hours older. F's tree passed every patch, so its script is merged code.
# Any check failing runs every heavy step.
# Self-test: changed-scopes.test.sh.
set -uo pipefail

: "${GITHUB_OUTPUT:?scopes-step.sh needs GITHUB_OUTPUT}"
all() { printf 'run_mutations=true\nrun_build=true\nrun_e2e=true\nrun_import_pins=true\nrun_upgrade=true\n' >>"$GITHUB_OUTPUT"; }

script="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/changed-scopes.mjs"
# The base F on main: every check before its script runs (D3, D6). Prints nothing when one fails.
main_base() {
  local f="${MUTATION_BASE_SHA:-}" head_t f_t
  [ "${GITHUB_EVENT_NAME:-}" = push ] || [ "${GITHUB_EVENT_NAME:-}" = schedule ] || return 0
  [ "${GITHUB_REF:-}" = refs/heads/main ] || return 0
  [[ "$f" =~ ^[0-9a-f]{40}$ ]] || return 0
  git rev-parse -q --verify --end-of-options "$f^{commit}" >/dev/null 2>&1 || return 0
  git merge-base --is-ancestor "$f" HEAD 2>/dev/null || return 0
  head_t="$(git show -s --format=%ct HEAD --)" && f_t="$(git show -s --format=%ct "$f" --)" || return 0
  [ $((head_t - f_t)) -ge 0 ] && [ $((head_t - f_t)) -le 129600 ] || return 0 # 36 hours
  echo "$f"
}

if [ -n "${BASE_SHA:-}" ] && git show "$BASE_SHA:.github/scripts/changed-scopes.mjs" >"$script" 2>/dev/null; then
  if ! node "$script"; then
    echo "changed-scopes: the script failed; every heavy step runs"
    all
  fi
elif f="$(main_base)" && [ -n "$f" ] && git show "$f:.github/scripts/changed-scopes.mjs" >"$script" 2>/dev/null; then
  echo "changed-scopes: main, the full-proof base $f's copy decides"
  if ! node "$script"; then
    echo "changed-scopes: the script failed; every heavy step runs"
    all
  fi
else
  echo "changed-scopes: a push with no usable full-proof base, or no base copy of the script; every heavy step runs"
  all
fi
