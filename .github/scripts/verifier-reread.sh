#!/usr/bin/env bash
# verifiers.yml, job `verifiers`, the step right after main's copy is checked out and before
# anything reads the PR's tree: read the PR again, now, after any approval.
#  - The head must still be the event's head. A run approved late, after a newer push, fails here on
#    its old commit: a newer run owns the head (and, if it is still waiting, the maintainer rejects it).
#  - A skip is kept only if detect passed it on (DETECT_SKIP_*, which verifiers.yml sets to `false`
#    unless detect answered changed=true, so it only arrives in an approved run) AND its label is
#    still on the PR. A label removed while the run waited is not honoured.
#  - A run detect marked unbuildable (no merge ref for its head: it moved, or the PR conflicts) fails
#    here, first, whatever the API says now: a fast red, never the re-read. A force-push back to the
#    old head must not turn an unapproved run green.
# Writes skip_feature_map and skip_changelog, each the literal `true` or `false`.
# Plan: docs/plans/dx-verifier-integrity.md (b), step 3. Self-test: run-base-verifiers.test.sh.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=verifier-lib.sh
source "$here/verifier-lib.sh"
[ "${DETECT_UNBUILDABLE:-}" != true ] ||
  verifier_fail "detect found no merge ref for this head (it moved, or the PR conflicts with main): merge main in or push, and a new run decides"
[ -n "${GITHUB_OUTPUT:-}" ] || verifier_fail "GITHUB_OUTPUT is not set"
verifier_inputs

state="$(verifier_pr_state)"
read -r head skip_fm skip_cl _mergeable <<<"$state"
[ "$head" = "$PR_HEAD_SHA" ] ||
  verifier_fail "the PR's head is now $head, not this run's $PR_HEAD_SHA: a newer run decides"

keep_fm=false
keep_cl=false
[ "${DETECT_SKIP_FEATURE_MAP:-}" = true ] && [ "$skip_fm" = true ] && keep_fm=true
[ "${DETECT_SKIP_CHANGELOG:-}" = true ] && [ "$skip_cl" = true ] && keep_cl=true

echo "head unchanged ($head); skips kept: feature map $keep_fm, changelog $keep_cl"
{
  echo "skip_feature_map=$keep_fm"
  echo "skip_changelog=$keep_cl"
} >>"$GITHUB_OUTPUT"
