#!/usr/bin/env bash
# verifiers.yml, job `detect`: does this pull request touch a verifier path, or carry a skip label?
# Run from main's copy (verifiers/), cwd the workspace. Writes four outputs, each the literal `true`
# or `false`: skip_feature_map, skip_changelog, unbuildable, then `changed` LAST, after every
# assertion passed. `changed=false` is the only answer that lets `verifiers` run the checkers
# without the maintainer's approval, so any failure before that line (a fetch, an API read, the path
# match) leaves it unset and the job failed, and `verifiers` waits on the `verifier-change`
# environment.
#
# A skip label forces changed=true: a skip is honoured only in a run the maintainer approved.
#
# unbuildable=true: the merge ref is not built on this run's head, and the API says why: the head
# has moved (a newer run owns it) or the PR conflicts with main (GitHub builds no merge ref). The run
# then goes to `verifier-none`, where verifier-reread.sh fails it before anything reads the PR: a
# fast red, never a pass, and no approval left waiting. GitHub still computing (`mergeable: null`)
# with the head unchanged is a plain failure, which waits.
#
# Everything prints inside one stop-commands window, opened first, stderr joined to stdout, so git's
# messages about the PR's paths cannot issue a workflow command.
# Plan: docs/plans/dx-verifier-integrity.md (b). Self-test: run-base-verifiers.test.sh.
set -euo pipefail
exec 2>&1

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=verifier-lib.sh
source "$here/verifier-lib.sh"
verifier_window_open
trap verifier_window_close EXIT
[ -n "${GITHUB_OUTPUT:-}" ] || verifier_fail "GITHUB_OUTPUT is not set"
verifier_inputs
verifier_git_env

rc=0
verifier_checkout_pr pr || rc=$?
if [ "$rc" -eq 3 ]; then
  # Assigned first, so a failed API read aborts here under set -e (a here-string would swallow it).
  state="$(verifier_pr_state)"
  read -r head _fm _cl mergeable <<<"$state"
  if [ "$head" != "$PR_HEAD_SHA" ] || [ "$mergeable" = false ]; then
    echo "verifiers: no merge ref for this head (head now $head, mergeable $mergeable): this run fails fast"
    {
      echo "skip_feature_map=false"
      echo "skip_changelog=false"
      echo "unbuildable=true"
    } >>"$GITHUB_OUTPUT"
    echo "changed=true" >>"$GITHUB_OUTPUT"
    exit 0
  fi
  verifier_fail "no merge ref for this head yet (mergeable $mergeable); waiting for approval instead"
fi
[ "$rc" -eq 0 ] || verifier_fail "building pr/ failed"

# Both sides of a rename (--no-renames), unquoted and NUL-split (-z), matched by main's list. The
# matched paths print (inside the window); the answer goes to a file.
tmpdir="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/verifier-detect.XXXXXX")"
git -C pr diff -z --name-only --no-renames "$VERIFIER_BASE" HEAD >"$tmpdir/paths"
node "$here/verifier-paths.mjs" "$here/../verifier-paths" <"$tmpdir/paths" >"$tmpdir/answer" ||
  verifier_fail "verifier-paths.mjs failed"
touched="$(cat "$tmpdir/answer")"

state="$(verifier_pr_state)"
read -r _head skip_fm skip_cl _mergeable <<<"$state"

changed="$touched"
[ "$skip_fm" = true ] && changed=true
[ "$skip_cl" = true ] && changed=true
case "$changed" in true | false) ;; *) verifier_fail "the path match answered neither true nor false" ;; esac

echo "verifier path touched: $touched; skip labels: feature map $skip_fm, changelog $skip_cl"
{
  echo "skip_feature_map=$skip_fm"
  echo "skip_changelog=$skip_cl"
  echo "unbuildable=false"
} >>"$GITHUB_OUTPUT"
echo "changed=$changed" >>"$GITHUB_OUTPUT"
