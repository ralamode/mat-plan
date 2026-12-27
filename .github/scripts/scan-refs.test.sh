#!/usr/bin/env bash
# Self-test for scan-refs.mjs (OSS-1 follow-up; plan: docs/plans/oss-1-scan-every-ref.md).
#
# A scratch "remote" (reached over file://, so only what a real clone would get) with a made-up term
# planted: on a branch, in a commit reachable only from a pull-request ref, in a file since removed, in
# a commit message, in a directory name, in a file name whose content also sits under a clean name, in
# an annotated tag, in a ref name, in a head a force-push replaced (on no ref at all), and in public
# text served by a fake API (a review comment's quoted lines, an earlier revision on the second page of
# its history, a pull request's branch name), plus a two-word term wrapped across lines or
# double-spaced. Each must be found and no output or record may hold the term. It also proves the refusals (tracked, force-added, world-readable or malformed term lists),
# the private temporary folder's removal (success, failure, SIGHUP, a stale one), the household
# class's acceptance rules around a sign-off, and real `git push`es from a worktree through the hook.
# Last, `--text` (docs/plans/dx-outbound-text-check.md): text about to be posted, read from stdin.
#
# docs/lessons.md (pre-push hook exports GIT_DIR): every git here runs with no inherited GIT_*, writes
# name their scratch GIT_DIR/GIT_WORK_TREE, and this repository is checked unchanged at the end.
# SCAN_DEBUG=1 prints each scan's output (it holds no term) while you debug this file.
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

# Made-up terms; nothing real. THIRD is the third-party term, HOME_TERM the household one.
THIRD="Zebulonquix"
HOME_TERM="Quaffleton"
W="$T/work"       # the clone that holds the term list (its "main checkout")
R="$T/remote.git" # the scratch remote
RURL="file://$R"
wg() { GIT_DIR="$W/.git" GIT_WORK_TREE="$W" git "$@"; }
rg() { GIT_DIR="$R" git "$@"; }
commit() { mkdir -p "$(dirname "$W/$1")" && printf '%s\n' "$2" >"$W/$1" && wg add -A && wg commit -qm "$3"; }
terms() { printf "$@" >"$W/.local-secrets/pii-terms.txt" && chmod 600 "$W/.local-secrets/pii-terms.txt"; }
pushq() { wg push -q "$@" 2>/dev/null; }

git init -q --bare "$R"
rg config uploadpack.allowAnySHA1InWant true # GitHub serves a replaced head by id; so does this remote
git init -q "$W"
printf '/.local-secrets/*\n' >"$W/.gitignore"
mkdir -p "$W/.local-secrets"
commit base.txt "nothing here" "base"
commit old.txt "once named $THIRD" "add a roster" # an old commit…
OLD_BLOB="$(wg rev-parse HEAD:old.txt)"
wg rm -q old.txt && wg commit -qm "remove the roster" # …removed since
commit notes.txt "plain" "a message naming $THIRD"   # a commit message
commit "dir-$THIRD/a.txt" "plain path content" "a directory name"
wg rm -rq "dir-$THIRD" && wg commit -qm "drop the dir"
commit same.txt "the same content" "clean name"
commit "$THIRD.txt" "the same content" "the same content under a term-named file" # one blob, two names
wg rm -q "$THIRD.txt" && wg commit -qm "drop it"
commit household.txt "written by $HOME_TERM" "household note"
wg tag -a v1 -m "a tag for $THIRD" # an annotated tag
wg remote add origin "$R"
pushq origin main v1
wg checkout -qb feature && commit branch.txt "branch says $THIRD" "branch work" && pushq origin feature
BRANCH_BLOB="$(wg rev-parse feature:branch.txt)"
pushq origin "feature:refs/heads/topic-$THIRD" # a term in a ref name
wg checkout -q main
wg checkout -q --detach && commit pr-only.txt "pull request says $THIRD" "pr work"
PR_ONLY_BLOB="$(wg rev-parse HEAD:pr-only.txt)"
pushq origin HEAD:refs/pull/7/head
# A head a force-push replaced: on no ref of the remote afterwards, still served by id.
wg checkout -q --detach main && commit fp.txt "replaced head says $THIRD" "first head"
FP_OLD="$(wg rev-parse HEAD)" && FP_BLOB="$(wg rev-parse HEAD:fp.txt)"
pushq origin HEAD:refs/pull/9/head
wg reset -q --hard main && commit fp.txt "clean again" "second head" && pushq -f origin HEAD:refs/pull/9/head
wg checkout -q main
# A commit whose signature block holds the term (base64 matches short names at random): not message text.
SIGNED="$(printf 'tree %s\nparent %s\nauthor A <a@example.com> 1700000000 +0000\ncommitter A <a@example.com> 1700000000 +0000\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x%sy\n -----END PGP SIGNATURE-----\n\na clean message\n' \
  "$(wg rev-parse 'main^{tree}')" "$(wg rev-parse main)" "$THIRD" | wg hash-object -t commit -w --stdin)"
pushq origin "$SIGNED:refs/heads/signed"
# A merge tag's text is text (only its signature is not); a wrong encoding label hides nothing; a
# signed tag's signature, at the end of its message, is not text.
hdr="tree $(wg rev-parse 'main^{tree}')\nparent $(wg rev-parse main)\nauthor A <a@example.com> 1700000000 +0000\ncommitter A <a@example.com> 1700000000 +0000"
MERGETAG="$(printf "$hdr"'\nmergetag object %s\n type commit\n tag v0\n tagger T <t@example.com> 1700000000 +0000\n \n a merged tag for %s\n\nclean\n' "$(wg rev-parse main)" "$THIRD" | wg hash-object -t commit -w --stdin)"
MISLABELLED="$(printf "$hdr"'\nencoding UTF-16LE\n\nsays %s\n' "$THIRD" | wg hash-object -t commit -w --stdin)"
UNKNOWN_HDR="$(printf "$hdr"'\nx-reviewed-by %s\n\nclean\n' "$THIRD" | wg hash-object -t commit -w --stdin)"
SIGNED_TAG="$(printf 'object %s\ntype commit\ntag v9\ntagger T <t@example.com> 1700000000 +0000\n\nclean\n-----BEGIN PGP SIGNATURE-----\n\nx%sy\n-----END PGP SIGNATURE-----\n' "$(wg rev-parse main)" "$THIRD" | wg hash-object -t tag -w --stdin)"
ARM="$(printf "$hdr"'\n\nthe cut starts at -----BEGIN PGP SIGNATURE----- here\n\nthanks %s\n-----BEGIN PGP SIGNATURE-----\nnot base64: %s\n-----END PGP SIGNATURE-----\n' "$THIRD" "$THIRD" | wg hash-object -t commit -w --stdin)"
pushq origin "$ARM:refs/heads/armour"
pushq origin "$UNKNOWN_HDR:refs/heads/unknown-header" "$MERGETAG:refs/heads/mergetag" "$MISLABELLED:refs/heads/mislabelled" "$SIGNED_TAG:refs/tags/v9"
# A two-word term wrapped across lines, or with two spaces, in a file and in a message: still the term.
wg checkout -q --detach main
printf 'the roster lists Gorp\n   Wazzle today\n' >"$W/wrapped.txt" && printf 'Gorp  Wazzle\n' >"$W/spaced.txt"
wg add wrapped.txt spaced.txt && wg commit -qm "$(printf 'thanks to Gorp\nWazzle')"
WRAP_BLOB="$(wg rev-parse HEAD:wrapped.txt)" && SPACE_BLOB="$(wg rev-parse HEAD:spaced.txt)" && WRAP_MSG="$(wg rev-parse HEAD)"
pushq origin HEAD:refs/heads/wrapped
wg checkout -q main
check "setup: the replaced head is on no ref of the remote" '[ -z "$(rg for-each-ref --contains "$FP_OLD" 2>/dev/null)" ]'

# The fake GitHub API. Its content is a JSON file the test rewrites between phases.
FX="$T/fixture.json"
cat >"$T/api.mjs" <<'EOF'
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
const [fxFile, portFile] = process.argv.slice(2);
let base = '';
const json = (res, body, headers = {}) => res.writeHead(200, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
const server = createServer((req, res) => {
  if (req.url.startsWith('/hang')) return; // never answers
  if (req.headers.authorization !== 'Bearer fake') return res.writeHead(401).end();
  const fx = JSON.parse(readFileSync(fxFile, 'utf8'));
  const url = new URL(req.url, base);
  const p = url.pathname;
  if (p === '/graphql') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const { query, variables } = JSON.parse(body);
      if (query.includes('timelineItems')) {
        if (!query.includes('HEAD_REF_FORCE_PUSHED_EVENT')) return res.writeHead(400).end();
        const nodes = variables.ids.map((id) => ({ id, timelineItems: { pageInfo: { hasNextPage: false }, nodes: (fx.forcePushed[id] ?? []).map((e) => (typeof e === 'string' ? { createdAt: '2026-11-01T00:00:00Z', beforeCommit: { oid: e } } : { createdAt: e.at, beforeCommit: { oid: e.oid } })) } }));
        return json(res, { data: { nodes } });
      }
      if (!query.includes('userContentEdits') || !query.includes('after:$after')) return res.writeHead(400).end();
      const edits = (id, after) => {
        const pages = fx.edits[id] ?? [[]];
        const k = after ? Number(after.slice(1)) : 0;
        return { totalCount: pages.flat().length, pageInfo: { hasNextPage: k < pages.length - 1, endCursor: `c${k + 1}` }, nodes: pages[k] };
      };
      if (variables.ids) {
        const nodes = variables.ids.map((id) => ((fx.nullNodes ?? []).includes(id) ? null : { id, lastEditedAt: null, userContentEdits: edits(id, null) }));
        return json(res, { data: { nodes } });
      }
      return json(res, { data: { node: { userContentEdits: edits(variables.id, variables.after) } } });
    });
    return;
  }
  const lists = {
    '/repos/o/r/issues/comments': fx.comments,
    '/repos/o/r/pulls/comments': fx.reviewComments,
    '/repos/o/r/comments': [],
    '/repos/o/r/pulls': fx.pulls,
    '/repos/o/r/labels': fx.labels ?? [{ name: 'OSS-1', description: 'Feature' }],
    '/repos/o/r/milestones': [{ title: 'Beta 1', description: '' }],
    '/repos/o/r': { description: 'a test repo', topics: [] },
    '/repos/o/r/activity': fx.activity ?? [],
  };
  if (p === '/repos/o/r/issues') {
    const page = Number(url.searchParams.get('page') ?? 1);
    return page === 1
      ? json(res, fx.issues.slice(0, 1), { link: `<${base}/repos/o/r/issues?state=all&per_page=100&page=2>; rel="next"` })
      : json(res, fx.issues.slice(1));
  }
  const review = /^\/repos\/o\/r\/pulls\/(\d+)\/reviews$/.exec(p);
  if (review) return json(res, fx.reviews[review[1]] ?? []);
  const commit = /^\/repos\/o\/r\/commits\/([0-9a-f]+)$/.exec(p);
  if (commit) return (fx.served ?? []).includes(commit[1]) ? json(res, {}) : res.writeHead(404).end();
  if (p in lists) return json(res, lists[p]);
  res.writeHead(404).end();
});
server.listen(0, '127.0.0.1', () => {
  base = `http://127.0.0.1:${server.address().port}`;
  writeFileSync(portFile, base);
});
EOF
# fixture [extra issue comments as JSON] [fields to override, as JSON]; @THIRD@ and @HOME@ are filled in.
fixture() {
  node -e '
    const [term, home, extraComments, extra, out] = process.argv.slice(1);
    const at = "2026-11-01T00:00:00Z";
    const fx = {
      issues: [
        { number: 7, pull_request: {}, title: "Seven", body: "clean", created_at: at, updated_at: at, node_id: "N7", html_url: "https://x/pull/7" },
        { number: 9, pull_request: {}, title: "Nine", body: "clean", created_at: at, updated_at: at, node_id: "N9", html_url: "https://x/pull/9" },
        { number: 8, title: "An issue", body: "clean", created_at: at, updated_at: at, node_id: "N8", html_url: "https://x/issues/8" },
      ],
      comments: [{ body: "clean", issue_url: "https://x/issues/7", created_at: at, node_id: "C1", html_url: "https://x/pull/7#c1" }, ...JSON.parse(extraComments)],
      reviewComments: [],
      reviews: { 7: [{ body: "", submitted_at: at, node_id: "RV1", html_url: "https://x/pull/7#rv1" }] },
      pulls: [{ number: 7, head: { ref: "work", label: "o:work" }, base: { ref: "main" }, created_at: at, html_url: "https://x/pull/7" }],
      edits: {},
      forcePushed: {},
      ...JSON.parse(extra),
    };
    require("fs").writeFileSync(out, JSON.stringify(fx).replaceAll("@THIRD@", term).replaceAll("@HOME@", home));
  ' "$THIRD" "$HOME_TERM" "${1:-[]}" "${2:-"{}"}" "$FX"
}
fixture
node "$T/api.mjs" "$FX" "$T/api-base" &
SERVER_PID=$!
for _ in $(seq 1 100); do [ -s "$T/api-base" ] && break; sleep 0.05; done
API="$(cat "$T/api-base")"
export GITHUB_TOKEN=fake

scan() {
  (cd "$W" && node "$SCAN" --remote "$RURL" --repo o/r --api "$API" "$@") >"$T/out" 2>&1
  local c=$?
  [ -n "${SCAN_DEBUG:-}" ] && cat "$T/out" >&2
  return $c
}
# leaks: 0 if a term is in the output or any record file, 1 if not; a read error fails the test.
leaks() {
  grep -rqi -e "$THIRD" -e "$HOME_TERM" -e Gorp -e Wazzle "$T/out" "$W/.local-secrets/" --exclude=pii-terms.txt
  local c=$?
  [ "$c" -le 1 ] || { no "the leak check could read its files"; return 0; }
  return $c
}
latest_ids() { ls -t "$W"/.local-secrets/pii-scan-ids-*.json | head -1; }
# q <js predicate over x (one recorded match), with a = the extra args>: some match in the newest ids file satisfies it.
q() {
  node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).matches; const a=process.argv.slice(3);
    process.exit(m.some((x)=>eval(process.argv[2]))?0:1)' "$(latest_ids)" "$@"
}

# 1. Every surface is found; nothing printed or recorded holds a term; a stale mirror is swept.
FIX_P1_COMMENTS='[{"body":"Gorp Wazzle","issue_url":"https://x/issues/8","created_at":"2026-11-01T00:00:00Z","node_id":"C9","html_url":"https://x/issues/8#Gorp%20Wazzle%ZZ%C3"},{"body":"Gorp Wazzle","issue_url":"https://x/issues/8","created_at":"2026-11-01T00:00:00Z","node_id":"C10","html_url":"https://x/issues/8#Gorp%0A%20Wazzle"}]'
FIX_P1='{"reviewComments":[{"body":"fine","diff_hunk":"+ @THIRD@","path":"a.txt","pull_request_url":"https://x/pulls/7","created_at":"2026-11-01T00:00:00Z","node_id":"RC1","html_url":"https://x/pull/7#rc1"}],
  "pulls":[{"number":7,"head":{"ref":"topic-@THIRD@","label":"o:topic"},"base":{"ref":"main"},"created_at":"2026-11-01T00:00:00Z","html_url":"https://x/pull/7"}],
  "edits":{"N7":[[{"diff":"clean","editedAt":"2026-11-02T00:00:00Z"}],[{"diff":"old text with @THIRD@","editedAt":"2026-11-01T00:00:00Z"}]]},
  "forcePushed":{"N9":["'"$FP_OLD"'"]},
  "activity":[{"id":101,"activity_type":"branch_deletion","ref":"refs/heads/gone-@THIRD@","before":"'"$FP_OLD"'","timestamp":"2026-11-01T00:00:00Z"}],
  "labels":[{"name":"@THIRD@ label","description":"","url":"https://x/labels/@THIRD@%20label"}]}'
fixture "$FIX_P1_COMMENTS" "$FIX_P1"
mkdir -p "$TMPDIR/scan-refs-stale"
# Line 6 is a household term that is a run of hex digits from an id the report prints: ids stay whole.
# Line 7 is a two-word term, which an address carries percent-encoded.
terms '# made up\n[third-party]\n%s\n[household]\n%s\n%s\n[third-party]\nGorp Wazzle\n' "$THIRD" "$HOME_TERM" "$(printf '%s' "$BRANCH_BLOB" | cut -c5-12)"
scan; code=$?
check "the scan exits 1 on a third-party match" '[ "$code" -eq 1 ]'
check "found in a branch's file, reached only from the branch" 'q "x.blob===a[0] && x.refs.includes(\"refs/heads/feature\") && !x.refs.includes(\"refs/heads/main\")" "$BRANCH_BLOB"'
check "found in a commit reachable only from a pull-request ref" 'q "x.blob===a[0] && x.refs.length===1 && x.refs[0]===\"refs/pull/7/head\"" "$PR_ONLY_BLOB"'
check "found in an old commit since removed" 'q "x.blob===a[0]" "$OLD_BLOB"'
check "found in a commit message" 'q "x.where===\"commit message\" && x.class===\"third-party\""'
check "found in a directory name" 'q "x.where===\"path\" && x.tree"'
check "found in a file name whose content also sits under a clean name" \
  '[ "$(node -e "const m=JSON.parse(require(\"fs\").readFileSync(process.argv[1],\"utf8\")).matches;console.log(m.filter(x=>x.where===\"path\"&&x.class===\"third-party\").length)" "$(latest_ids)")" -ge 2 ]'
check "found in an annotated tag" 'q "x.where===\"tag message\" && x.tag"'
check "found in a ref name, recorded without the term" 'q "x.where===\"ref name\" && x.ref.includes(\"[#3]\")"'
check "found in a head a force-push replaced (on no ref)" 'q "x.blob===a[0] && x.refs.length===0" "$FP_BLOB" && grep -q "commits on no ref" "$T/out"'
check "the replaced head's commit id is recorded, for the Support request" 'q "x.blob===a[0] && x.commits.includes(a[1])" "$FP_BLOB" "$FP_OLD" && grep -q "$FP_OLD" "$(latest_ids)"'
check "found in a deleted branch's name in the activity log" 'q "x.kind===\"branch name in the activity log\""'
check "found in a label, recorded at an address without its name" 'q "x.kind===\"label\" && x.url.endsWith(\"(one of them)\")"'
check "a percent-encoded term in an address is not printed or recorded" '! grep -rqi "gorp%20wazzle" "$T/out" "$W/.local-secrets/" --exclude=pii-terms.txt && q "x.url===\"(withheld)\""'
check "a two-word term wrapped across lines in a file is found" 'q "x.blob===a[0]" "$WRAP_BLOB"'
check "a two-word term with two spaces between its words is found" 'q "x.blob===a[0]" "$SPACE_BLOB"'
check "a two-word term wrapped across lines in a commit message is found" 'q "x.commit===a[0] && x.where===\"commit message\"" "$WRAP_MSG"'
check "a signature block holding the term is not message text" '! q "x.commit===a[0]" "$SIGNED"'
check "a merge tag's message inside a commit is read" 'q "x.commit===a[0] && x.where===\"commit message\"" "$MERGETAG"'
check "a header git does not know is read as text" 'q "x.commit===a[0]" "$UNKNOWN_HDR"'
check "a commit labelled with a wrong encoding is still read" 'q "x.commit===a[0]" "$MISLABELLED"'
check "a signed tag's signature is not message text" '! q "x.tag===a[0]" "$SIGNED_TAG"'
check "text after a quoted signature opening line is still read" 'q "x.commit===a[0]" "$ARM"'
check "found in a review comment's quoted lines" 'q "x.kind===\"review comment\""'
check "found in an earlier revision on the second page of edit history" 'q "x.kind===\"pull request (an earlier revision)\""'
check "found in a pull request's branch name" 'q "x.kind===\"pull request branch names\""'
check "the second page of issues was read" 'grep -q "3 pull requests and issues" "$T/out"'
check "no output and no record holds a term" '! leaks'
check "the output names terms by line number" 'grep -q "\[#3\]" "$T/out"'
check "an id in the report is printed whole, even when a term is a run of its digits" 'grep -q "$BRANCH_BLOB" "$T/out"'
check "the private temporary folder is gone after a scan, and a stale one was swept" '[ -z "$(ls -A "$TMPDIR")" ]'

# 2. Failures: never a pass, and the folder never stays.
(cd "$W" && node "$SCAN" --remote "$RURL" --repo o/r --api "http://127.0.0.1:9" >"$T/out" 2>&1); code=$?
check "an unreachable API is 'could not scan' (exit 2)" '[ "$code" -eq 2 ]'
check "the temporary folder is gone after the failure" '[ -z "$(ls -A "$TMPDIR")" ]'
# Run through a symlinked directory, a bad argument must reach main() and exit 2: a run that does not
# reach main() exits 0 silently, and the pre-push hook would pass unscanned.
ln -s "$HERE" "$T/link"
node "$T/link/scan-refs.mjs" --remote >"$T/out" 2>&1
code=$?
check "run through a symlinked path, the scan still runs (exit 2 on a bad argument, not a silent 0)" '[ "$code" -eq 2 ]'
NODE_OPTIONS=--preserve-symlinks-main node "$T/link/scan-refs.mjs" --remote >"$T/out" 2>&1
code=$?
check "under --preserve-symlinks-main too" '[ "$code" -eq 2 ]'
(cd "$W" && exec node "$SCAN" --remote "$RURL" --repo o/r --api "$API/hang" >"$T/out" 2>&1) &
HUNG=$!
for _ in $(seq 1 200); do [ -n "$(ls -d "$TMPDIR"/scan-refs-*/mirror.git 2>/dev/null)" ] && break; sleep 0.05; done
sleep 0.5
kill -HUP "$HUNG" 2>/dev/null
wait "$HUNG"
code=$?
check "SIGHUP (a closed terminal) exits 2 and removes the mirror" '[ "$code" -eq 2 ] && [ -z "$(ls -A "$TMPDIR")" ]'
(cd "$W" && node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "--no-api is never a pass: exit 1 on a match" '[ "$code" -eq 1 ]'
terms '[third-party]\nNobodyAtAllHere\n'
(cd "$W" && node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "--no-api with nothing found is incomplete (exit 3), not a pass" '[ "$code" -eq 3 ]'
fixture '[]' '{"nullNodes":["C1"]}'
scan; code=$?
check "edit history that does not come back is incomplete (exit 3)" '[ "$code" -eq 3 ]'
DEAD="dddddddddddddddddddddddddddddddddddddddd"
fixture '[]' '{"forcePushed":{"N9":["'"$DEAD"'"]},"served":["'"$DEAD"'"]}'
scan; code=$?
check "a replaced head still served but not fetchable is incomplete (exit 3)" '[ "$code" -eq 3 ]'
fixture '[]' '{"forcePushed":{"N9":["'"$DEAD"'"]}}'
scan; code=$?
check "a replaced head no longer served is fine (exit 0); unmatched terms are listed" '[ "$code" -eq 0 ] && grep -q "matched nowhere" "$T/out"'

# 3. The term list's refusals; errors show line numbers only.
mkdir -p "$T/tracked" && git init -q "$T/tracked"
printf '[household]\n%s\n' "$HOME_TERM" >"$T/tracked/terms.txt" && chmod 600 "$T/tracked/terms.txt"
(cd "$W" && MAT_PLAN_PII_TERMS="$T/tracked/terms.txt" node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "a term file in a work tree that does not ignore it is refused (exit 2)" '[ "$code" -eq 2 ] && grep -q "refusing" "$T/out"'
printf '*.txt\n' >"$T/tracked/.gitignore"
GIT_DIR="$T/tracked/.git" GIT_WORK_TREE="$T/tracked" git add -f terms.txt
(cd "$W" && MAT_PLAN_PII_TERMS="$T/tracked/terms.txt" node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "a force-added (tracked, though ignored) term file is refused" '[ "$code" -eq 2 ] && grep -q "refusing" "$T/out"'
printf '[third-party]\n%s\n' "$THIRD" >"$T/open-terms.txt" && chmod 644 "$T/open-terms.txt"
(cd "$W" && MAT_PLAN_PII_TERMS="$T/open-terms.txt" node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "a term list other users can read is refused" '[ "$code" -eq 2 ] && grep -q "chmod 600" "$T/out"'
printf '[nope]\n%s\n' "$THIRD" >"$T/bad-terms.txt" && chmod 600 "$T/bad-terms.txt"
(cd "$W" && MAT_PLAN_PII_TERMS="$T/bad-terms.txt" node "$SCAN" --remote "$RURL" --no-api >"$T/out" 2>&1); code=$?
check "a malformed term list fails by line number, without the term" '[ "$code" -eq 2 ] && grep -q "line 1" "$T/out" && ! leaks'

# 4. Short terms: word boundaries only, in the matcher AND the redactor; allow-lists are counted.
fixture
commit short.txt "Jo went home" "short" && commit long.txt "Jones did not" "long" && pushq origin main
SHORT_BLOB="$(wg rev-parse HEAD~1:short.txt)"
LONG_BLOB="$(wg rev-parse HEAD:long.txt)"
terms '[third-party]\nJo\n[household]\nLi | author-ok\n'
scan; code=$?
check "a short term matches as a word, not inside one" 'q "x.blob===a[0]" "$SHORT_BLOB" && ! q "x.blob===a[0]" "$LONG_BLOB"'
check "a short term inside a fixed word is not redacted (no gap spells it)" 'grep -q "split across path parts" "$T/out" && grep -q "public text" "$T/out"'
terms '[third-party]\nJo | allow=%s\n' "$SHORT_BLOB"
scan; code=$?
check "an allow-listed blob is not a match, and is counted" '[ "$code" -eq 0 ] && grep -q "allow-listed blob matches set aside" "$T/out"'

# 5. The household class: accepted only inside the signed snapshot, for signed terms. The term-named
# ref goes first: a sign-off can only keep out of its record the terms the list holds when it runs.
rg update-ref -d "refs/heads/topic-$THIRD"
FIX_PRTEXT='[{"body":"thanks @HOME@","issue_url":"https://x/issues/7","created_at":"2026-11-01T00:00:00Z","node_id":"C2","html_url":"https://x/pull/7#c2"}]'
FIX_ISSUETEXT='[{"body":"thanks @HOME@","issue_url":"https://x/issues/8","created_at":"2026-11-01T00:00:00Z","node_id":"C3","html_url":"https://x/issues/8#c3"}]'
wg checkout -q --detach main && commit hp.txt "replaced, says $HOME_TERM" "a head replaced before the sign-off"
HP_OLD="$(wg rev-parse HEAD)" && HP_BLOB="$(wg rev-parse HEAD:hp.txt)" && pushq origin HEAD:refs/pull/11/head
wg reset -q --hard main && pushq -f origin HEAD:refs/pull/11/head && wg checkout -q main
pushq origin "main:refs/heads/topic-$HOME_TERM" # a household term in a ref name, signed with the rest
# Replaced, and the branch pushed, before the sign-off (the events' times, not the commit's).
FIX_HP='{"forcePushed":{"N7":[{"oid":"'"$HP_OLD"'","at":"2026-11-01T00:00:00Z"}]},
  "activity":[{"id":201,"activity_type":"push","ref":"refs/heads/topic-@HOME@","timestamp":"2026-11-01T00:00:00Z"}]}'
fixture "$FIX_PRTEXT" "$FIX_HP"
terms '[third-party]\nNobodyAtAllHere\n[household]\n%s\nScratch | author-ok\n' "$HOME_TERM"
scan; code=$?
check "before a sign-off, a household match fails" '[ "$code" -eq 1 ] && grep -q "Household: FAIL" "$T/out"'
(cd "$W" && node "$SCAN" --remote "$RURL" --sign-off >"$T/out" 2>&1); code=$?
check "--sign-off records the refs and terms once, with no term in it" '[ "$code" -eq 0 ] && [ -f "$W/.local-secrets/pii-signoff.json" ] && ! leaks'
(cd "$W" && node "$SCAN" --remote "$RURL" --sign-off >"$T/out" 2>&1); code=$?
check "a second --sign-off is refused" '[ "$code" -eq 2 ]'
scan; code=$?
check "inside the snapshot, the household class passes (pull-request text before it too)" '[ "$code" -eq 0 ] && grep -q "Household: pass" "$T/out" && grep -q "pull requests 7" "$T/out"'
check "a match still present after the rename date is listed" 'grep -Eq "still present after the 2026-10-08 rename .*: [1-9]" "$T/out"'
check "an accepted match in a replaced head is listed too" 'grep -q "$HP_BLOB" "$T/out"'
commit later.txt "plain" "after the sign-off, by an author-ok author" && pushq origin main
scan; code=$?
check "a commit after the sign-off by an author-ok author passes" '[ "$code" -eq 0 ]'
terms '[third-party]\nNobodyAtAllHere\nAnotherNobodyHere\n[household]\n%s\nScratch | author-ok\n' "$HOME_TERM"
scan; code=$?
check "a term inserted above the others leaves the signed ref names signed" '[ "$code" -eq 0 ]'
terms '[third-party]\nNobodyAtAllHere\n[household]\n%s\nScratch | author-ok\n' "$HOME_TERM"
fixture '[{"body":"thanks @HOME@","issue_url":"https://x/issues/7","created_at":"2099-01-01T00:00:00Z","node_id":"C4","html_url":"https://x/pull/7#c4"}]' "$FIX_HP"
scan; code=$?
check "household text on a pull request after the sign-off is not accepted" '[ "$code" -eq 1 ] && q "x.kind===\"pull request comment\""'
fixture "$FIX_PRTEXT" '{"forcePushed":{"N7":[{"oid":"'"$HP_OLD"'","at":"2099-01-01T00:00:00Z"}]}}'
scan; code=$?
check "a head replaced after the sign-off is not accepted, whatever its commit date" '[ "$code" -eq 1 ] && q "x.blob===a[0]" "$HP_BLOB"'
fixture "$FIX_PRTEXT" '{"forcePushed":{"N7":[{"oid":"'"$HP_OLD"'","at":"2026-11-01T00:00:00Z"}]},
  "activity":[{"id":202,"activity_type":"push","ref":"refs/heads/new-@HOME@","timestamp":"2099-01-01T00:00:00Z"}]}'
scan; code=$?
check "a branch name first in the activity log after the sign-off is not accepted" '[ "$code" -eq 1 ] && q "x.kind===\"branch name in the activity log\" && x.url.includes(\"202\")"'
fixture "$FIX_PRTEXT" '{"forcePushed":{"N7":[{"oid":"'"$HP_OLD"'","at":"2026-11-01T00:00:00Z"}]},
  "issues":[{"number":7,"pull_request":{},"title":"for @HOME@","body":"clean","created_at":"2026-11-01T00:00:00Z","updated_at":"2099-01-01T00:00:00Z","node_id":"N7","html_url":"https://x/pull/7"}]}'
scan; code=$?
check "a pull request retitled after the sign-off is not accepted" '[ "$code" -eq 1 ] && q "x.kind===\"pull request title\""'
fixture "$FIX_ISSUETEXT" "$FIX_HP"
scan; code=$?
check "household text on an issue (not a pull request) is never accepted" '[ "$code" -eq 1 ] && q "x.kind===\"issue comment\""'
fixture "$FIX_PRTEXT" "$FIX_HP"
wg -c user.name="$HOME_TERM" commit -q --allow-empty -m "authored under a child's name" && pushq origin main
scan; code=$?
check "a household term in an author line without author-ok fails" '[ "$code" -eq 1 ] && q "x.where===\"author\" && x.commits.length===1"'
wg reset -q --hard HEAD~1 && pushq -f origin main
wg mv later.txt "notes-$HOME_TERM.txt" && wg commit -qm "a rename after the sign-off" && pushq origin main
scan; code=$?
check "a rename to a household-term path after the sign-off fails (same blob, new tree)" '[ "$code" -eq 1 ] && q "x.where===\"path\" && x.class===\"household\""'
wg reset -q --hard HEAD~1 && pushq -f origin main
terms '[third-party]\nNobodyAtAllHere\n[household]\n%s\nScratch | author-ok\nwritten by\n' "$HOME_TERM"
scan; code=$?
check "a household term added after the sign-off is not accepted until signed" '[ "$code" -eq 1 ] && grep -q "not in the sign-off" "$T/out"'
terms '[third-party]\nNobodyAtAllHere\n[household]\n%s\nScratch | author-ok\nNewauthorx | author-ok\n' "$HOME_TERM"
wg -c user.name="Newauthorx" commit -q --allow-empty -m "an author-ok term added after the sign-off" && pushq origin main
scan; code=$?
check "an author-ok term added after the sign-off is not accepted until signed" '[ "$code" -eq 1 ] && q "x.where===\"author\""'
wg reset -q --hard HEAD~1 && pushq -f origin main
check "still no term in any output or record" '! leaks'

# 6. The pre-push hook, on real pushes from a worktree.
terms '[third-party]\n%s\n' "$THIRD"
printf '#!/bin/sh\nexec node "%s" --push "$@"\n' "$SCAN" >"$W/.git/hooks/pre-push"
chmod +x "$W/.git/hooks/pre-push"
wg worktree add -q "$T/wt" -b from-worktree 2>/dev/null
wtg() { GIT_DIR="$W/.git/worktrees/wt" GIT_WORK_TREE="$T/wt" git "$@"; }
refused() { wtg push origin "$@" >"$T/out" 2>&1 && return 1; grep -q "refused" "$T/out"; }
printf 'mentions %s\n' "$THIRD" >"$T/wt/push.txt" && wtg add -A && wtg commit -qm "push it"
check "a push from a worktree carrying a term is refused" 'refused from-worktree'
check "the remote did not receive it" '! rg rev-parse -q --verify refs/heads/from-worktree >/dev/null'
check "the refusal prints no term" '! leaks'
wtg reset -q --hard HEAD~1
wtg mv same.txt "renamed-$THIRD.txt" && wtg commit -qm "rename only"
check "a rename-only push to a term-named file is refused" 'refused from-worktree'
wtg reset -q --hard HEAD~1
wtg -c user.name="Coach $THIRD" commit -q --allow-empty -m "third-party author"
check "a push whose author line holds a third-party term is refused" 'refused from-worktree'
wtg reset -q --hard HEAD~1
wtg tag -a v2 -m "for $THIRD"
check "a tag push whose annotation holds a term is refused" 'refused v2'
wtg tag -d v2 >/dev/null
rg update-ref "refs/heads/old-$THIRD" "$(rg rev-parse main)"
wtg push -q origin --delete "old-$THIRD" >"$T/out" 2>&1; code=$?
check "deleting a branch whose name holds a term is not refused (it is the removal)" '[ "$code" -eq 0 ] && ! rg rev-parse -q --verify "refs/heads/old-$THIRD" >/dev/null'
terms '[third-party]\n%s\n[household]\n%s | author-ok\n' "$THIRD" "$HOME_TERM"
wtg -c user.name="$HOME_TERM" commit -q --allow-empty -m "the maintainer's own author line"
check "the hook refuses an author-ok term the sign-off did not sign" 'refused from-worktree'
mv "$W/.local-secrets/pii-signoff.json" "$T/signoff-away.json"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "a push by an author-ok household author passes (no sign-off yet)" '[ "$code" -eq 0 ]'
terms '[third-party]\n%s\n' "$THIRD"
printf 'plain\n' >"$T/wt/push.txt" && wtg add -A && wtg commit -qm "clean push"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "a clean push from a worktree passes, printing no term count" '[ "$code" -eq 0 ] && grep -q "carries no listed term$" "$T/out"'
mv "$W/.local-secrets/pii-terms.txt" "$T/away.txt"
printf 'more\n' >>"$T/wt/push.txt" && wtg commit -qam "no list"
wtg push origin from-worktree >"$T/out" 2>&1; code=$?
check "with no term list, the push passes with one line" '[ "$code" -eq 0 ] && grep -q "no term list here" "$T/out"'

# --text: text about to be posted, as JSON on stdin. It finds the list from the script's own place, so
# every case runs a copy inside the scratch clone, never this repository's script.
mkdir -p "$W/.github/scripts" "$T/wt/.github/scripts" "$T/plain"
cp "$SCAN" "$W/.github/scripts/scan-refs.mjs"
cp "$SCAN" "$T/wt/.github/scripts/scan-refs.mjs"
TEXT_SCAN="$W/.github/scripts/scan-refs.mjs"
text() { node "$TEXT_SCAN" --text >"$T/out" 2>&1 <<<"$1"; code=$?; } # <stdin>
silent() { ! grep -qiE "$THIRD|$HOME_TERM|Bexley|Marlow|SENTINEL" "$T/out"; } # neither a term nor the text
text '[{"where":"body","text":"clean"}]'
check "--text with no list exits 4, not a pass" '[ "$code" -eq 4 ] && grep -q "no term list here" "$T/out"'
(cd "$W" && MAT_PLAN_PII_TERMS="$T/not-there.txt" node "$TEXT_SCAN" --text >"$T/out" 2>&1 <<<'[{"where":"body","text":"clean"}]'); code=$?
check "--text: MAT_PLAN_PII_TERMS naming a missing file exits 2" '[ "$code" -eq 2 ] && grep -q "names a file that is not there" "$T/out"'
(cd "$W" && MAT_PLAN_PII_TERMS="$T/not-there.txt" node "$SCAN" --push origin "$RURL" >"$T/out" 2>&1 </dev/null); code=$?
check "--push: MAT_PLAN_PII_TERMS naming a missing file exits 2" '[ "$code" -eq 2 ] && grep -q "names a file that is not there" "$T/out"'
terms '[third-party]\n%s\nBexley Marlow\nQzx\n[household]\n%s | author-ok\n' "$THIRD" "$HOME_TERM"
text '[{"where":"title","text":"SENTINEL"},{"where":"body","text":"a clean SENTINEL\nwith Qzxy inside a word"}]'
check "--text passes clean text with its one line, a short term inside a word included" '[ "$code" -eq 0 ] && [ "$(cat "$T/out")" = "scan:refs: the text carries no listed term" ]'
text "[{\"where\":\"title\",\"text\":\"SENTINEL $THIRD\"},{\"where\":\"body\",\"text\":\"SENTINEL\nby $HOME_TERM\"}]"
check "--text finds both classes, an author-ok term too, and names the line and the place" '[ "$code" -eq 1 ] && grep -qF "[#2] (third-party) · title · lines 1" "$T/out" && grep -qF "[#6] (household) · body · lines 2" "$T/out"'
check "--text prints neither the term nor the text" silent
text "$(node -e 'const l=Array(40).fill("SENTINEL");l[2]="the bexley";l[3]="marlow house";l[39]="BEXLEY  Marlow";console.log(JSON.stringify([{where:"body",text:l.join("\r\n")}]))')"
check "--text names every line, a wrapped term at its first" '[ "$code" -eq 1 ] && grep -qF "[#3] (third-party) · body · lines 3, 40" "$T/out" && silent'
text "$(node -e 'const w=process.argv[1].replace(/[A-Za-z]/g,(c)=>String.fromCharCode(c.charCodeAt(0)+0xfee0));console.log(JSON.stringify([{where:"body",text:"SENTINEL\n"+w}]))' "$THIRD")"
check "--text gives the line of a full-width term" '[ "$code" -eq 1 ] && grep -qF "[#2] (third-party) · body · lines 2" "$T/out" && silent'
text "$THIRD SENTINEL is not JSON"
check "--text never quotes stdin that is not JSON" '[ "$code" -eq 2 ] && grep -q "unexpected error" "$T/out" && silent'
text "[{\"where\":\"$THIRD\",\"text\":\"SENTINEL\"}]"
check "--text refuses an unknown where, without printing it" '[ "$code" -eq 2 ] && grep -q "stdin is not a list" "$T/out" && silent'
text '[]'
check "--text refuses an empty list: nothing scanned is not a pass" '[ "$code" -eq 2 ] && grep -q "stdin is not a list" "$T/out"'
node "$TEXT_SCAN" --text --no-api >"$T/out" 2>&1 <<<'[{"where":"body","text":"clean"}]'; code=$?
check "--text with another option exits 2" '[ "$code" -eq 2 ] && grep -q "takes no other argument" "$T/out"'
# The caller's directory and git variables do not choose the list.
HIT="[{\"where\":\"body\",\"text\":\"$THIRD\"}]"
git init -q "$T/other"
for from in "$T/plain" "$T/other" "$T/wt"; do
  (cd "$from" && node "$TEXT_SCAN" --text >"$T/out" 2>&1 <<<"$HIT"); code=$?
  check "--text finds the same list from ${from##*/}" '[ "$code" -eq 1 ]'
done
(cd "$T/plain" && GIT_DIR="$T/other/.git" node "$TEXT_SCAN" --text >"$T/out" 2>&1 <<<"$HIT"); code=$?
check "--text ignores an inherited GIT_DIR" '[ "$code" -eq 1 ]'
(cd "$T/plain" && node "$T/wt/.github/scripts/scan-refs.mjs" --text >"$T/out" 2>&1 <<<"$HIT"); code=$?
check "a worktree's copy finds the main checkout's list" '[ "$code" -eq 1 ]'
# Only a file that does not exist is "no list".
chmod 644 "$W/.local-secrets/pii-terms.txt" && text "$HIT"
check "--text refuses a world-readable list" '[ "$code" -eq 2 ] && grep -q "chmod 600" "$T/out"'
chmod 600 "$W/.local-secrets/pii-terms.txt" && chmod 000 "$W/.local-secrets" && text "$HIT"
check "--text: a list in a locked folder exits 2, not 4" '[ "$code" -eq 2 ] && grep -q "EACCES" "$T/out"'
chmod 700 "$W/.local-secrets" && rm "$W/.local-secrets/pii-terms.txt" && ln -s "$T/nowhere" "$W/.local-secrets/pii-terms.txt" && text "$HIT"
check "--text: a dangling link exits 2, not 4" '[ "$code" -eq 2 ] && grep -q "ENOENT" "$T/out"'
rm "$W/.local-secrets/pii-terms.txt"

# This repository was never touched.
check "this repository's core.bare and HEAD are unchanged" \
  '[ "$(git -C "$REPO" config --get core.bare)" = "$BARE_BEFORE" ] && [ "$(git -C "$REPO" rev-parse HEAD)" = "$HEAD_BEFORE" ]'

echo "scan-refs: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
