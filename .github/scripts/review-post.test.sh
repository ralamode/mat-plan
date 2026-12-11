#!/usr/bin/env bash
# Self-test for review-post.sh with a stub `gh` that records the posted body. No network.
#
#   bash .github/scripts/review-post.test.sh
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0

mkdir -p "$tmp/bin"
cat >"$tmp/bin/gh" <<EOF
#!/usr/bin/env bash
# gh pr comment <n> --body-file <f>  → count the post and keep its body
echo x >>"$tmp/posts"; cp "\$5" "$tmp/body"
EOF
chmod +x "$tmp/bin/gh"

T_SECRET='sk-ant-oat01-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
GH_SECRET='ghs_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'

# expect <name> <want-exit> <body-grep> ; review text on stdin ("-" for no file)
expect() {
  rm -f "$tmp/posts" "$tmp/body" "$tmp/review.md"
  content="$(cat)"
  [ "$content" = "-" ] || printf '%s\n' "$content" >"$tmp/review.md"
  (if [ -n "${ACT+set}" ]; then export ACTIVE="$ACT"; else unset ACTIVE; fi # ACT unset → ACTIVE unset
    if [ -n "${GR+set}" ]; then export GATE_RESULT="$GR"; else unset GATE_RESULT; fi
    PATH="$tmp/bin:$PATH" GH_TOKEN="$GH_SECRET" T="$T_SECRET" PR=7 SHA=abc123 RUN=https://run MAX_COMMENT_BYTES="${CAP:-60000}" REVIEW_RESULT="${RR:-}" \
    bash "$here/review-post.sh" "$tmp/review.md" >/dev/null 2>&1)
  code=$?
  posts="$(wc -l <"$tmp/posts" 2>/dev/null | tr -d ' ')"
  if [ "$code" -eq "$2" ] && [ "${posts:-0}" = 1 ] && grep -qF -- "$3" "$tmp/body"; then printf '✓ %s\n' "$1"
  else printf '✗ %s: exit %s (want %s), posts %s, body:\n%s\n' "$1" "$code" "$2" "${posts:-0}" "$(cat "$tmp/body" 2>/dev/null)"; fails=$((fails + 1)); fi
}

expect "a clean review is posted, stamped with the SHA" 0 'Reviewed at `abc123`' <<<'## Review — x (#7)'
if ! grep -q 'Incomplete' "$tmp/body"; then echo "✓ a successful job gets no Incomplete banner"; else echo "✗ Incomplete banner on a successful job"; fails=$((fails + 1)); fi
RR=failure expect "a job that failed after writing findings → posted WITH an Incomplete banner" 0 'Incomplete: the review job ended `failure`' <<<'**Verdict:** READY · P0 0'
RR=cancelled expect "a timed-out (cancelled) job → Incomplete banner" 0 'ended `cancelled`' <<<'**Verdict:** IN PROGRESS'
RR='x$(id)' expect "a malformed result value is not echoed" 0 'ended `unknown`' <<<'findings'
expect "no review file → one failure notice, never silence" 0 'failed or ran out of budget' <<<'-'
ACT=false expect "dormant (the secret is unset) → one dormant notice, never silence" 0 'claude-review is dormant' <<<'-'
ACT=false expect "dormant wins even over a review file" 0 'claude-review is dormant' <<<'## Review — x (#7)'
ACT=true expect "ACTIVE=true and no review → the failure notice, not the dormant one" 0 'failed or ran out of budget' <<<'-'
ACT='' expect "ACTIVE set but empty (no gate output) → could not check, never a review" 0 'gate job: no_answer' <<<'## Review — x (#7)'
GR=failure expect "the gate failed → one 'could not check' notice, never silence" 0 'could not check whether it is turned on** (gate job: failure)' <<<'-'
GR=failure ACT='' expect "a failed gate (no output, as on a real run) → could not check, not dormant" 0 'gate job: failure' <<<'## Review — x (#7)'
GR='' expect "an empty gate result → could not check" 0 'gate job: unknown' <<<'-'
GR=cancelled ACT=true expect "a cancelled gate wins over ACTIVE and a review file" 0 'gate job: cancelled' <<<'## Review — x (#7)'
GR='x$(id)' expect "a malformed gate result is not echoed" 0 'gate job: unknown' <<<'-'
GR=success ACT=true expect "gate success + active → the review is posted as before" 0 'Reviewed at `abc123`' <<<'## Review — x (#7)'
expect "the untouched skeleton → failure notice" 0 'failed or ran out of budget' <<'EOF'
# Review in progress for abc123

<!-- claude-review:skeleton -->
_(The review did not finish; see the run log.)_
EOF
expect "heading kept, findings added → posted, not called a failure" 0 'Reviewed at `abc123`' <<'EOF'
# Review in progress for abc123

**Verdict:** fix P0s first · P0 1
<!-- claude-review:skeleton -->
EOF
expect "the literal OAuth token → withheld, exit 1" 1 'withheld' <<<"leak: $T_SECRET"
expect "a token-SHAPED GitHub token (the review job's) → withheld" 1 'withheld' <<<"leak: $GH_SECRET"
T_SECRET='plainsecretvalue123456' expect "an unshaped OAuth value, literally → withheld (the literal scan)" 1 'withheld' <<<"leak: plainsecretvalue123456"
T_SECRET='plainsecretvalue123456' expect "an unshaped OAuth value, as base64 → withheld" 1 'withheld' <<<"leak: $(printf '%s' plainsecretvalue123456 | base64)"
expect "base64 of the OAuth token → withheld" 1 'withheld' <<<"leak: $(printf '%s' "$T_SECRET" | base64)"
expect "a token-shaped string that isn't ours → withheld" 1 'withheld' <<<'leak: ghp_CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'
expect "a token shape hidden behind a decimal entity (GitHub renders it) → withheld" 1 'withheld' <<<'leak: &#103;hp_CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'
T_SECRET='plainsecretvalue123456' expect "the OAuth value hidden behind hex entities → withheld" 1 'withheld' <<<'leak: &#x70;&#X6c;ainsecretvalue123456'
expect "@mentions are broken (injected text can't ping people)" 0 "@$(printf '\342\200\213')some-user" <<<'please cc @some-user and @org/team'
if ! grep -qE '(^|[^[:alnum:]])@some-user' "$tmp/body"; then echo "✓ no live @mention survives"; else echo "✗ a live @mention survived"; fails=$((fails + 1)); fi
expect "an email address survives, readable (the @ gets a ZWSP like every other)" 0 "ray@$(printf '\342\200\213')example.com" <<<'contact ray@example.com'
expect "mention spellings that dodged a context-sensitive filter are broken too" 0 'victim' <<'EOF'
x`@victim1
see /@victim2
&#64;victim3 &#X40;victim4 &CommAt;victim5 &#0064;victim6
EOF
if ! grep -qE '@[[:alnum:]]|&#0*64;|&#[xX]0*40;|&[cC][oO][mM][mM][aA][tT];' "$tmp/body"; then echo "✓ no @ is followed by a name, and no entity spelling survives"; else echo "✗ a mention form survived: $(grep -E '@[[:alnum:]]|&#|&[cC]omm' "$tmp/body")"; fails=$((fails + 1)); fi
long="$(for i in $(seq 1 400); do echo "line $i of a long review"; done)"
CAP=2000 expect "an over-cap review is cut on a line boundary with a note" 0 'truncated' <<<"$long"
if tail -3 "$tmp/body" | head -1 | grep -qE '^line [0-9]+ of a long review$|^$'; then echo "✓ the cut leaves no partial line"; else echo "✗ partial line after the cut"; fails=$((fails + 1)); fi
# ~100KB, the DEFAULT cap: a big real review must never read as the untouched skeleton (a `grep -q`
# pipe under pipefail SIGPIPEs its writer above ~20KB and did exactly that).
big="$(for i in $(seq 1 6000); do echo "- finding $i: some text"; done)"
for i in 1 2 3; do
  expect "a ~100KB review is posted and truncated, not called a failure (run $i)" 0 'truncated' <<<"$big"
done
fence="$(printf 'intro\n```ts\n'; for i in $(seq 1 200); do echo "const x$i = $i"; done; printf '```\n')"
CAP=500 expect "a cut inside a code fence closes the fence before the note" 0 'truncated' <<<"$fence"
if [ $(($(grep -c '^```' "$tmp/body") % 2)) -eq 0 ]; then echo "✓ fences balanced after the cut"; else echo "✗ an open fence swallows the note"; fails=$((fails + 1)); fi
oneline="$(for i in $(seq 1 300); do printf 'é'; done)"
CAP=101 expect "a cap cut with no newline → a hard cut, not an empty body" 0 'éé' <<<"$oneline"
if iconv -f UTF-8 -t UTF-8 "$tmp/body" >/dev/null 2>&1; then echo "✓ the hard cut splits no UTF-8 character"; else echo "✗ invalid UTF-8 after the hard cut"; fails=$((fails + 1)); fi

[ "$fails" -eq 0 ] && echo "all review-post self-tests passed" || exit 1
