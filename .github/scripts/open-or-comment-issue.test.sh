#!/usr/bin/env bash
# Self-test for open-or-comment-issue.sh with a stub `gh` that serves a fixed issue list and records
# what would have been posted. No network.
#
#   bash .github/scripts/open-or-comment-issue.test.sh
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0

GREEN="$(printf 'e%.0s' {1..40})"
mkdir -p "$tmp/bin" "$tmp/compare"
cat >"$tmp/bin/gh" <<EOF
#!/usr/bin/env bash
# gh issue list … --json …     → print the fixture list
# gh issue comment <n> …       → record "comment <n>" and keep the body
# gh issue create …            → record "create" and keep the body
# gh issue close <n> …         → record "close <n>"
# gh api …/issues/<n>          → the fixture issue; …/comments → each fixture comment (as --jq '.[]')
# gh api …/compare/<a>...<b>   → the status in compare/<a>; no such file is an API error
if [ "\$1" = api ]; then
  for a in "\$@"; do
    case "\$a" in
      */comments) [[ " \$* " == *" --paginate "* ]] || exit 9; exec jq -c '.[]' "$tmp/comments.json" ;;
      */compare/*) a="\${a##*/compare/}"; [ "\${a##*...}" = "$GREEN" ] || exit 9; exec cat "$tmp/compare/\${a%%...*}" ;;
      repos/*/issues/*) exec cat "$tmp/issue.json" ;;
    esac
  done
  exit 9
fi
case "\$2" in
  close) echo "close \$3" >>"$tmp/calls" ;;
  list) cat "$tmp/issues.json" ;;
  comment) echo "comment \$3" >>"$tmp/calls"; while [ \$# -gt 0 ]; do [ "\$1" = --body-file ] && cp "\$2" "$tmp/body"; shift; done ;;
  create) echo "create" >>"$tmp/calls"; while [ \$# -gt 0 ]; do [ "\$1" = --body-file ] && cp "\$2" "$tmp/body"; shift; done ;;
esac
EOF
chmod +x "$tmp/bin/gh"

TITLE='sign-in drift check red'
BOT='{"login":"app/github-actions","is_bot":true}'
HUMAN='{"login":"someone","is_bot":false}'

# expect <name> <title> <want-calls> ; issue list JSON on stdin
expect() {
  rm -f "$tmp/calls" "$tmp/body"
  cat >"$tmp/issues.json"
  printf 'run https://run @someone\nsecond line\n' >"$tmp/in.md"
  (PATH="$tmp/bin:$PATH" REPO=o/r bash "$here/open-or-comment-issue.sh" "$2" "$tmp/in.md" >/dev/null 2>&1)
  code=$?
  calls="$(tr '\n' ';' <"$tmp/calls" 2>/dev/null)"
  if [ "$code" -eq 0 ] && [ "$calls" = "$3" ] && cmp -s "$tmp/in.md" "$tmp/body"; then
    printf '✓ %s\n' "$1"
  else
    printf '✗ %s: exit %s, calls %s (want %s)\n' "$1" "$code" "${calls:-none}" "$3"
    fails=$((fails + 1))
  fi
}

expect "no open issue → one is created" "$TITLE" 'create;' <<<'[]'
expect "the bot's open issue → commented on" "$TITLE" 'comment 41;' <<EOF
[{"number":41,"title":"$TITLE","author":$BOT}]
EOF
expect "a same-titled issue by someone else is ignored → a new one is created" "$TITLE" 'create;' <<EOF
[{"number":7,"title":"$TITLE","author":$HUMAN}]
EOF
expect "the bot's issue is found behind a squatted one" "$TITLE" 'comment 41;' <<EOF
[{"number":7,"title":"$TITLE","author":$HUMAN},{"number":41,"title":"$TITLE","author":$BOT}]
EOF
expect "a title with a quote is data, not filter" 'red" or true or "' 'create;' <<EOF
[{"number":41,"title":"$TITLE","author":$BOT}]
EOF
expect "a different title of the bot's is not this one" "$TITLE" 'create;' <<EOF
[{"number":41,"title":"mutation gate red on main","author":$BOT}]
EOF

# A missing body file refuses before any call.
rm -f "$tmp/calls"
echo '[]' >"$tmp/issues.json"
if ! (PATH="$tmp/bin:$PATH" REPO=o/r bash "$here/open-or-comment-issue.sh" "$TITLE" "$tmp/none.md" >/dev/null 2>&1) &&
  [ ! -f "$tmp/calls" ]; then
  echo '✓ a missing body file refuses, posting nothing'
else
  echo '✗ a missing body file was not refused'
  fails=$((fails + 1))
fi

# --close: the full mutation proof passed on GREEN. sha <c> is a commit id made of one character.
sha() { printf "$1%.0s" {1..40}; }
MT='mutation gate red on main'
red() { printf 'The mutation proof failed on %s: https://run' "$(sha "$1")"; }
rest() { jq -nc --arg l "$1" --arg b "$2" '{user:{login:$l},body:$b}'; }
BOTR='github-actions[bot]'
for c in a:ahead b:identical c:behind d:diverged; do echo "${c#*:}" >"$tmp/compare/$(sha "${c%%:*}")"; done
# close_case <name> <want-calls> <issue JSON> [comment JSON…]; the bot's issue 41 is open.
close_case() {
  local name="$1" want="$2" code calls
  printf '%s\n' "$3" >"$tmp/issue.json"
  shift 3
  printf '%s\n' "$@" | jq -s . >"$tmp/comments.json"
  rm -f "$tmp/calls"
  (PATH="$tmp/bin:$PATH" REPO=o/r SHA="$GREEN" bash "$here/open-or-comment-issue.sh" --close "$MT" "$tmp/in.md" >"$tmp/log" 2>&1)
  code=$?
  calls="$(tr '\n' ';' 2>/dev/null <"$tmp/calls")"
  if [ "$code" -eq 0 ] && [ "$calls" = "$want" ]; then
    printf '✓ close: %s\n' "$name"
  else
    printf '✗ close: %s: exit %s, calls %s (want %s): %s\n' "$name" "$code" "${calls:-none}" "${want:-none}" "$(cat "$tmp/log")"
    fails=$((fails + 1))
  fi
}
DONE='comment 41;close 41;'
printf '[{"number":41,"title":"%s","author":%s}]' "$MT" "$BOT" >"$tmp/issues.json"
close_case "the red commit is an ancestor → comment, then close" "$DONE" "$(rest "$BOTR" "$(red a)")"
close_case "the red commit is this one → closed" "$DONE" "$(rest "$BOTR" "$(red b)")"
close_case "this run is older than the red commit → left open" '' "$(rest "$BOTR" "$(red c)")"
close_case "the histories diverged → left open" '' "$(rest "$BOTR" "$(red d)")"
close_case "GitHub cannot compare them → left open" '' "$(rest "$BOTR" "$(red f)")"
close_case "a later comment names a newer red commit → left open" '' "$(rest "$BOTR" "$(red a)")" "$(rest "$BOTR" "$(red c)")"
close_case "a newer red commit, then an older one in the last comment → left open" '' \
  "$(rest "$BOTR" "$(red a)")" "$(rest "$BOTR" "$(red c)")" "$(rest "$BOTR" "$(red b)")"
close_case "someone else's comment naming a commit is not read" "$DONE" "$(rest "$BOTR" "$(red a)")" "$(rest someone "$(red c)")"
close_case "someone else's older commit cannot stand in for the bot's" '' "$(rest someone "$(red a)")"
close_case "no commit named → left open" '' "$(rest "$BOTR" 'a red run')"
close_case "a commit named elsewhere in the bot's text is not read" '' "$(rest "$BOTR" "see: $(red a)")"
printf '[{"number":7,"title":"%s","author":%s}]' "$MT" "$HUMAN" >"$tmp/issues.json"
close_case "someone else's issue with the title is never closed" '' "$(rest "$BOTR" "$(red a)")"
echo '[]' >"$tmp/issues.json"
close_case "no open issue → nothing to do" '' "$(rest "$BOTR" "$(red a)")"
rm -f "$tmp/calls"
if (PATH="$tmp/bin:$PATH" REPO=o/r SHA='main' bash "$here/open-or-comment-issue.sh" --close "$MT" "$tmp/in.md" >/dev/null 2>&1) || [ -f "$tmp/calls" ]; then
  echo '✗ close: a SHA that is not a commit id was not refused'
  fails=$((fails + 1))
else
  echo '✓ close: a SHA that is not a commit id is refused'
fi

[ "$fails" -eq 0 ] && echo 'open-or-comment-issue: all cases pass' || exit 1
