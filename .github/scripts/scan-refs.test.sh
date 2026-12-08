#!/usr/bin/env bash
# Self-test for scan-refs.mjs (OSS-1 follow-up; plan: docs/plans/oss-1-scan-every-ref.md).
#
# A scratch "remote" with a made-up term planted on a branch, in a pull-request-style ref only, in an
# old commit since removed, in a commit message, in a path, and in public text served by a fake API
# (a review comment's quoted lines and an earlier revision of a description). Each must be found, and
# no output may contain the term. It also proves: a term file git would track is refused; the private
# temporary folder is gone after success and after a forced failure; the household class passes only
# inside a sign-off snapshot; and a real `git push` from a worktree is refused by the pre-push scan.
#
# docs/lessons.md (pre-push hook exports GIT_DIR): every git here runs with no inherited GIT_*, writes
# name their scratch GIT_DIR/GIT_WORK_TREE, and this repository is checked unchanged at the end.
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SCAN="$HERE/scan-refs.mjs"
REPO="$(cd "$HERE/../.." && pwd)"
for v in $(env | sed -n 's/^\(GIT_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done
unset MAT_PLAN_PII_TERMS GITHUB_TOKEN
BARE_BEFORE="$(git -C "$REPO" config --get core.bare)"
HEAD_BEFORE="$(git -C "$REPO" rev-parse HEAD)"

T="$(mktemp -d)"
SERVER_PID=""
cleanup() {
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null && wait "$SERVER_PID" 2>/dev/null
  rm -rf "$T"
}
trap cleanup EXIT
export GIT_CONFIG_GLOBAL="$T/gitconfig" GIT_CONFIG_NOSYSTEM=1
printf '[user]\n\tname = Scratch\n\temail = scratch@example.invalid\n[init]\n\tdefaultBranch = main\n' >"$GIT_CONFIG_GLOBAL"
export TMPDIR="$T/tmp"
mkdir -p "$TMPDIR"

pass=0
fail=0
ok() { pass=$((pass + 1)); echo "✓ $1"; }
no() { fail=$((fail + 1)); echo "✗ $1"; }
check() { if eval "$2"; then ok "$1"; else no "$1"; fi; }

# Made-up terms; nothing real. THIRD is the third-party term, HOME the household one.
THIRD="Zebulonquix"
HOME_TERM="Quaffleton"
W="$T/work"          # the clone that holds the term list (its "main checkout")
R="$T/remote.git"    # the scratch remote
wg() { GIT_DIR="$W/.git" GIT_WORK_TREE="$W" git "$@"; }
rg() { GIT_DIR="$R" git "$@"; }
commit() { printf '%s\n' "$2" >"$W/$1" && wg add -A && wg commit -qm "$3"; }

git init -q --bare "$R"
git init -q "$W"
printf '/.local-secrets/*\n' >"$W/.gitignore"
mkdir -p "$W/.local-secrets"
commit base.txt "nothing here" "base"
commit old.txt "once named $THIRD" "add a roster"           # an old commit…
OLD_BLOB="$(wg rev-parse HEAD:old.txt)"
wg rm -q old.txt && wg commit -qm "remove the roster"      # …removed since
commit notes.txt "plain" "a message naming $THIRD"         # a commit message
mkdir -p "$W/dir-$THIRD" && commit "dir-$THIRD/a.txt" "plain path content" "a path"  # a path
wg rm -rq "dir-$THIRD" && wg commit -qm "drop the dir"
commit household.txt "written by $HOME_TERM" "household note"
wg remote add origin "$R"
wg push -q origin main 2>/dev/null
# A branch, and a commit reachable ONLY from a pull-request-style ref.
wg checkout -qb feature && commit branch.txt "branch says $THIRD" "branch work" && wg push -q origin feature 2>/dev/null
wg checkout -q main
wg checkout -q --detach && commit pr-only.txt "pull request says $THIRD" "pr work"
PR_ONLY_BLOB="$(wg rev-parse HEAD:pr-only.txt)"
wg push -q origin HEAD:refs/pull/7/head 2>/dev/null
wg checkout -q main

# The fake GitHub API: paginated issues, a review comment quoting the term, an earlier revision.
cat >"$T/api.mjs" <<'EOF'
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
const term = process.argv[2];
const portFile = process.argv[3];
const at = '2026-11-01T00:00:00Z';
let base = '';
const routes = {
  '/repos/o/r/issues?state=all&per_page=100': [[{ number: 7, pull_request: {}, title: 'Seven', body: 'clean', created_at: at, node_id: 'N7', html_url: 'https://x/pull/7' }], '/page2'],
  '/page2': [[{ number: 8, title: 'An issue', body: 'clean', created_at: at, node_id: 'N8', html_url: 'https://x/issues/8' }]],
  '/repos/o/r/issues/comments?per_page=100': [[{ body: 'clean', issue_url: 'https://x/issues/7', created_at: at, node_id: 'C1', html_url: 'https://x/pull/7#c1' }]],
  '/repos/o/r/pulls/comments?per_page=100': [[{ body: 'fine', diff_hunk: `+ ${term}`, path: 'a.txt', pull_request_url: 'https://x/pulls/7', created_at: at, node_id: 'RC1', html_url: 'https://x/pull/7#rc1' }]],
  '/repos/o/r/comments?per_page=100': [[]],
  '/repos/o/r/pulls/7/reviews?per_page=100': [[{ body: 'looks fine', submitted_at: at, node_id: 'RV1', html_url: 'https://x/pull/7#rv1' }]],
};
const server = createServer((req, res) => {
  if (req.headers.authorization !== 'Bearer fake') { res.writeHead(401).end(); return; }
  if (req.url === '/graphql') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const { variables } = JSON.parse(body);
      const nodes = variables.ids.map((id) => ({
        id,
        lastEditedAt: null,
        userContentEdits: id === 'N7' ? { totalCount: 1, nodes: [{ diff: `old text with ${term}`, editedAt: at }] } : { totalCount: 0, nodes: [] },
      }));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: { nodes } }));
    });
    return;
  }
  const r = routes[req.url];
  if (!r) { res.writeHead(404).end(); return; }
  const headers = { 'content-type': 'application/json' };
  if (r[1]) headers.link = `<${base}${r[1]}>; rel="next"`;
  res.writeHead(200, headers).end(JSON.stringify(r[0]));
});
server.listen(0, '127.0.0.1', () => {
  base = `http://127.0.0.1:${server.address().port}`;
  writeFileSync(portFile, base);
});
EOF
node "$T/api.mjs" "$THIRD" "$T/api-base" &
SERVER_PID=$!
for _ in $(seq 1 100); do [ -s "$T/api-base" ] && break; sleep 0.05; done
API="$(cat "$T/api-base")"
export GITHUB_TOKEN=fake

# SCAN_DEBUG=1 prints each scan's output (it holds no term) while you debug this file.
scan() { (cd "$W" && node "$SCAN" --remote "$R" --repo o/r --api "$API" "$@") >"$T/out" 2>&1; local c=$?; [ -n "${SCAN_DEBUG:-}" ] && cat "$T/out" >&2; return $c; }
leaks() { grep -qi -e "$THIRD" -e "$HOME_TERM" "$T/out" "$W"/.local-secrets/pii-scan-ids-*.json 2>/dev/null; }
latest_ids() { ls -t "$W"/.local-secrets/pii-scan-ids-*.json | head -1; }
# blob_found <blob> [only-ref]: the newest ids file records that blob (reached only from <only-ref>).
blob_found() {
  node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).matches;
    process.exit(m.some(x=>x.blob===process.argv[2]&&(!process.argv[3]||(x.refs.length===1&&x.refs[0]===process.argv[3])))?0:1)' "$(latest_ids)" "$@"
}
# where_has <where> [kind]: the newest ids file has a third-party match there.
where_has() {
  node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).matches;
    process.exit(m.some(x=>x.class==="third-party"&&x.where===process.argv[2]&&(!process.argv[3]||x.kind===process.argv[3]))?0:1)' "$(latest_ids)" "$@"
}

# 1. Every surface is found; nothing printed or recorded holds a term.
printf '# made up\n[third-party]\n%s\n[household]\n%s\n' "$THIRD" "$HOME_TERM" >"$W/.local-secrets/pii-terms.txt"
scan; code=$?
check "the scan exits 1 on a third-party match" '[ "$code" -eq 1 ]'
check "found in a branch's file" 'where_has "file content" && grep -q "branches" "$T/out"'
check "found in a commit reachable only from a pull-request ref" 'blob_found "$PR_ONLY_BLOB" refs/pull/7/head && grep -q "pull requests" "$T/out"'
check "found in an old commit since removed" 'blob_found "$OLD_BLOB"'
check "found in a commit message" 'where_has "commit message"'
check "found in a path" 'where_has "path"'
check "found in a review comment's quoted lines" 'where_has "public text" "review comment"'
check "found in an earlier revision of a description" 'where_has "public text" "pull request (an earlier revision)"'
check "the second page of issues was read" 'grep -q "2 pull requests and issues" "$T/out"'
check "no output and no ids file holds a term" '! leaks'
check "the output names terms by line number" 'grep -q "term #3" "$T/out"'
check "the private temporary folder is gone after a scan" '[ -z "$(ls -A "$TMPDIR")" ]'

# 2. A forced failure (the API is unreachable after the clone) still removes the folder, exits 2.
(cd "$W" && node "$SCAN" --remote "$R" --repo o/r --api "http://127.0.0.1:9" >"$T/out" 2>&1); code=$?
check "an unreachable API is 'could not scan' (exit 2), never a pass" '[ "$code" -eq 2 ]'
check "the temporary folder is gone after the failure" '[ -z "$(ls -A "$TMPDIR")" ]'
check "the failure prints no term" '! leaks'

# 3. A term file that git would track is refused, and its line numbers are all an error shows.
mkdir -p "$T/tracked" && git init -q "$T/tracked"
printf '[household]\n%s\n' "$HOME_TERM" >"$T/tracked/terms.txt"
(cd "$W" && MAT_PLAN_PII_TERMS="$T/tracked/terms.txt" node "$SCAN" --remote "$R" --no-api >"$T/out" 2>&1); code=$?
check "a term file in a work tree that does not ignore it is refused (exit 2)" '[ "$code" -eq 2 ] && grep -q "refusing" "$T/out"'
printf '[nope]\n%s\n' "$THIRD" >"$T/bad-terms.txt"
(cd "$W" && MAT_PLAN_PII_TERMS="$T/bad-terms.txt" node "$SCAN" --remote "$R" --no-api >"$T/out" 2>&1); code=$?
check "a malformed term list fails by line number, without the term" '[ "$code" -eq 2 ] && grep -q "line 1" "$T/out" && ! leaks'

# 4. Short terms match on word boundaries only; an allow-listed blob is not a match.
commit short.txt "Jo went home; Jones did not" "short" && wg push -q origin main 2>/dev/null
SHORT_BLOB="$(wg rev-parse HEAD:short.txt)"
printf '[third-party]\nJo\n' >"$W/.local-secrets/pii-terms.txt"
scan; code=$?
check "a short term matches as a word" '[ "$code" -eq 1 ] && where_has "file content"'
printf '[third-party]\nJo | allow=%s\n' "$SHORT_BLOB" >"$W/.local-secrets/pii-terms.txt"
scan; code=$?
check "an allow-listed blob is not a match" '[ "$code" -eq 0 ]'

# 5. The household class: accepted only inside the sign-off snapshot (and in author fields).
printf '[third-party]\nNobodyAtAllHere\n[household]\n%s\nScratch\n' "$HOME_TERM" >"$W/.local-secrets/pii-terms.txt"
scan; code=$?
check "before a sign-off, a household match fails" '[ "$code" -eq 1 ] && grep -q "Household: FAIL" "$T/out"'
(cd "$W" && node "$SCAN" --remote "$R" --sign-off >"$T/out" 2>&1); code=$?
check "--sign-off records the refs once" '[ "$code" -eq 0 ] && [ -f "$W/.local-secrets/pii-signoff.json" ]'
(cd "$W" && node "$SCAN" --remote "$R" --sign-off >"$T/out" 2>&1); code=$?
check "a second --sign-off is refused" '[ "$code" -eq 2 ]'
scan; code=$?
check "inside the snapshot, the household class passes (author fields too)" '[ "$code" -eq 0 ] && grep -q "Household: pass" "$T/out"'
commit later.txt "again $HOME_TERM" "after the sign-off"
wg push -q origin main 2>/dev/null
scan; code=$?
check "a household match after the sign-off fails" '[ "$code" -eq 1 ] && grep -q "Household: FAIL" "$T/out"'
check "still no term in any output" '! leaks'

# 6. The pre-push hook, on a real push from a worktree: refused with a term, passes without.
printf '[third-party]\n%s\n' "$THIRD" >"$W/.local-secrets/pii-terms.txt"
printf '#!/bin/sh\nexec node "%s" --push "$@"\n' "$SCAN" >"$W/.git/hooks/pre-push"
chmod +x "$W/.git/hooks/pre-push"
wg worktree add -q "$T/wt" -b from-worktree 2>/dev/null
wtg() { GIT_DIR="$W/.git/worktrees/wt" GIT_WORK_TREE="$T/wt" git "$@"; }
printf 'mentions %s\n' "$THIRD" >"$T/wt/push.txt" && wtg add -A && wtg commit -qm "push it"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "a push from a worktree carrying a term is refused" '[ "$code" -ne 0 ] && grep -q "refused" "$T/out"'
check "the remote did not receive it" '! rg rev-parse -q --verify refs/heads/from-worktree >/dev/null'
check "the refusal prints no term" '! leaks'
wtg reset -q --hard HEAD~1 && printf 'plain\n' >"$T/wt/push.txt" && wtg add -A && wtg commit -qm "clean push"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "a clean push from a worktree passes" '[ "$code" -eq 0 ] && grep -q "carries no listed term" "$T/out"'
mv "$W/.local-secrets/pii-terms.txt" "$T/away.txt"
printf 'more\n' >>"$T/wt/push.txt" && wtg commit -qam "no list"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "with no term list, the push passes with one line" '[ "$code" -eq 0 ] && grep -q "no term list here" "$T/out"'

# This repository was never touched.
check "this repository's core.bare and HEAD are unchanged" \
  '[ "$(git -C "$REPO" config --get core.bare)" = "$BARE_BEFORE" ] && [ "$(git -C "$REPO" rev-parse HEAD)" = "$HEAD_BEFORE" ]'

echo "scan-refs: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
