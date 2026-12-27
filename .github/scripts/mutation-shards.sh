#!/usr/bin/env bash
# How many shards the mutation proof runs on (docs/plans/dx-18-mutations-on-database-prs.md D5):
# ci.yml's `mutations-plan` calls it, and it is the one place the count is written.
#
# - At most 8 on a pull request, where someone waits for the answer; at most 4 elsewhere. A push to
#   main ran 8 until 2026-11-19, when eleven queued main runs held every pull request behind them
#   (maintainer, 2026-11-19 and 2026-12-22).
# - Every patch (`ONLY` empty): the maximum. A narrowed run: one shard per 40 patches, up to it, so no
#   shard is ever empty.
#
# Env: ONLY (the selected patch numbers, comma-separated), GITHUB_EVENT_NAME, GITHUB_OUTPUT.
# Self-test: changed-scopes.test.sh.
set -euo pipefail

: "${GITHUB_OUTPUT:?mutation-shards.sh needs GITHUB_OUTPUT}"
max=4
[ "${GITHUB_EVENT_NAME:-}" != pull_request ] || max=8

n=$max
if [ -n "${ONLY:-}" ]; then
  k="$(tr ',' '\n' <<<"$ONLY" | grep -c .)"
  n=$(((k + 39) / 40))
  [ "$n" -le "$max" ] || n=$max
fi
list="$(seq 0 $((n - 1)) | paste -sd, -)"
echo "shards=[$list]" >>"$GITHUB_OUTPUT"
echo "${k:-every} patch(es) on $n shard(s)"
