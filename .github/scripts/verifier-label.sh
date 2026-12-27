#!/usr/bin/env bash
# Label a pull request that changes a verifier (verifier-label.yml, pull_request_target).
# Runs from main's copy, checked out into verifiers/; the pull request is read only through the API,
# its file names as data, and matched with main's verifier-paths.mjs against main's list. If anything
# matches, or the file list may be cut (shorter than the pull request's count, or at the API's
# maximum), one fixed POST adds the label.
# CI never removes the label. Any failure fails the job.
#
# Inputs (env, from the workflow): GITHUB_REPOSITORY, PR_NUMBER, GH_TOKEN.
# Test seam (the self-test only): VERIFIER_GH, the gh binary (default: gh).
# Plan: docs/plans/dx-verifier-label-and-hook.md (i). Self-test: verifier-label.test.sh.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=verifier-lib.sh
. "$here/verifier-lib.sh"

# The label. Pinned by verifier-label.test.sh to VERIFIER_LABEL in verifier-paths.mjs.
LABEL='verifier-change'
# The files API's maximum. Pinned the same way, to FILES_API_MAX.
FILES_API_MAX=3000

exec 2>&1
verifier_window_open
trap verifier_window_close EXIT

[[ "${GITHUB_REPOSITORY:-}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || verifier_fail "GITHUB_REPOSITORY is not owner/name"
[[ "${PR_NUMBER:-}" =~ ^[1-9][0-9]*$ ]] || verifier_fail "PR_NUMBER is not a number"
gh="${VERIFIER_GH:-gh}"
pr="repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER"

total="$("$gh" api "$pr" --jq '.changed_files')" || verifier_fail "could not read pulls/$PR_NUMBER"
[[ "$total" =~ ^[0-9]+$ ]] || verifier_fail "unexpected changed_files from the API"

# One line per file: [filename, previous_filename or null], as JSON. The pull request's text never
# reaches a shell word; jq and node read it as data.
rows="$("$gh" api --paginate "$pr/files?per_page=100" --jq '.[] | [.filename, .previous_filename] | tojson')" ||
  verifier_fail "could not list the files of pulls/$PR_NUMBER"
listed=0
[ -z "$rows" ] || listed="$(printf '%s\n' "$rows" | wc -l | tr -d ' ')"
names="$(printf '%s\n' "$rows" | jq -c 'select(type == "array") | .[] | select(. != null)')" ||
  verifier_fail "could not parse the file list of pulls/$PR_NUMBER"

if [ "$listed" -lt "$total" ]; then
  echo "verifier-label: the API listed $listed of $total files; labelling"
  match=true
elif [ "$listed" -ge "$FILES_API_MAX" ]; then
  echo "verifier-label: the API listed $listed files, its maximum, so the list may be cut; labelling"
  match=true
else
  match="$( { [ -z "$names" ] || printf '%s\n' "$names"; } | node "$here/verifier-paths.mjs" "$here/../verifier-paths" --json)" ||
    verifier_fail "verifier-paths.mjs failed"
fi

case "$match" in
  true)
    "$gh" api --silent -X POST "repos/$GITHUB_REPOSITORY/issues/$PR_NUMBER/labels" -f "labels[]=$LABEL" ||
      verifier_fail "could not add the label"
    echo "verifier-label: labelled $LABEL"
    ;;
  false) echo "verifier-label: no verifier path changed" ;;
  *) verifier_fail "unexpected answer from verifier-paths.mjs" ;;
esac
