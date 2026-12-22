#!/usr/bin/env bash
# Open one issue for a red scheduled check, or comment on it if the bot's copy is already open.
#
#   open-or-comment-issue.sh <title> <body-file>              (env: GH_TOKEN, REPO)
#   open-or-comment-issue.sh --close <title> <body-file>      (env: GH_TOKEN, REPO, SHA)
#
# `--close` is the mutation proof's (ci.yml, `mutations-main-issue`): SHA passed every patch, so the
# bot's open issue is commented on and closed, but only when every commit it names as red is SHA or an
# ancestor of it. Otherwise (a re-run of an old commit, a commit GitHub cannot compare, no commit
# named) it stays open for a later full run. No open issue is a quiet success.
#
# - Only an OPEN issue AUTHORED BY the Actions bot counts: this repo is public, so anyone can open an
#   issue with the same title, and a title-only match would post under their body. The author is
#   filtered ON THE SERVER (`--author`, GraphQL `createdBy`, not search, so no indexing lag), so junk
#   issues cannot push the bot's past the listing; jq checks it again.
# - The title reaches jq as data (`--arg`), never inside the filter, so a quote in it cannot rewrite
#   the program.
# - The body is posted from a file (`--body-file`), never as an argument. Callers write fixed text:
#   nothing a checked page rendered belongs in it.
# - The plain listing, not `--search`: search indexing lags, so two quick red runs would each miss
#   the other's issue and open two.
set -euo pipefail

mode=open
if [ "${1:-}" = --close ]; then
  mode=close
  shift
  : "${SHA:?SHA is required with --close}"
  [[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "SHA is not a commit id" >&2; exit 2; }
fi
title="${1:?usage: open-or-comment-issue.sh <title> <body-file>}"
body_file="${2:?usage: open-or-comment-issue.sh <title> <body-file>}"
: "${REPO:?REPO is required}"
[ -f "$body_file" ] || { echo "body file not found: $body_file" >&2; exit 2; }

BOT='app/github-actions'
number="$(gh issue list --repo "$REPO" --state open --author 'github-actions[bot]' --limit 200 \
  --json number,title,author \
  | jq -r --arg t "$title" --arg bot "$BOT" \
    'map(select(.title == $t and .author.login == $bot)) | .[0].number // empty')"

if [ "$mode" = close ]; then
  [ -n "$number" ] || { echo "no open issue to close"; exit 0; }
  # Every red commit named, in the issue's body and all its comments. REST, because it gives one login
  # for the bot; `--paginate`, because the first page is the oldest comments. A body is data: only 40
  # hex characters after the workflow's own opening words come out of it.
  red="$(
    { gh api "repos/$REPO/issues/$number" && gh api --paginate "repos/$REPO/issues/$number/comments" --jq '.[]'; } |
      jq -r 'select(.user.login == "github-actions[bot]") | .body
        | capture("^The mutation proof failed on (?<sha>[0-9a-f]{40})\\b") | .sha' | sort -u
  )"
  [ -n "$red" ] || { echo "#$number names no red commit; left open"; exit 0; }
  for commit in $red; do
    status="$(gh api "repos/$REPO/compare/$commit...$SHA" --jq .status)" || status='unknown'
    case "$status" in
      ahead | identical) ;; # SHA contains the red commit
      *) echo "#$number: red on $commit, which $SHA does not contain ($status); left open"; exit 0 ;;
    esac
  done
  gh issue comment "$number" --repo "$REPO" --body-file "$body_file"
  gh issue close "$number" --repo "$REPO"
elif [ -n "$number" ]; then
  gh issue comment "$number" --repo "$REPO" --body-file "$body_file"
else
  gh issue create --repo "$REPO" --title "$title" --body-file "$body_file"
fi
