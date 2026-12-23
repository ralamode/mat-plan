#!/usr/bin/env bash
# Self-test for guard-verifiers.mjs (docs/plans/dx-verifier-label-and-hook.md, Acceptance 3-6).
# Run from hooks.test.sh, or alone:
#
#   bash .claude/hooks/guard-verifiers.test.sh
#
# A throwaway "main checkout" holds a copy of the hook and the modules it imports, committed, with
# origin/main at that commit and origin's URL naming github.com/o/r. A stub `gh` answers from files
# and records its argv; a stub board sits at the sibling `repo-board/tools/board.py`.
set -uo pipefail
source "$(cd "$(dirname "$0")/../../.github/scripts" && pwd)/scratch-git.sh" || exit 1

here="$(cd "$(dirname "$0")" && pwd)"
src="$(cd "$here/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
pass=0
ok() { printf '✓ %s\n' "$1"; pass=$((pass + 1)); }
bad() { printf '✗ %s\n' "$1"; [ -n "${2:-}" ] && printf '%s\n' "$2"; fails=$((fails + 1)); }

repo="$tmp/repo"
git init -q -b main "$repo"
git -C "$repo" config user.email t@t && git -C "$repo" config user.name t
mkdir -p "$repo/.claude/hooks" "$repo/.github/scripts"
cp "$here/guard-verifiers.mjs" "$here/guard-main-checkout.mjs" "$repo/.claude/hooks/"
cp "$src/.github/scripts/verifier-paths.mjs" "$repo/.github/scripts/"
cp "$src/.github/verifier-paths" "$repo/.github/"
echo .claude/worktrees/ >"$repo/.gitignore"
git -C "$repo" add -A && git -C "$repo" commit -qm base
git -C "$repo" remote add origin https://github.com/O/R.git
git -C "$repo" update-ref refs/remotes/origin/main HEAD
git -C "$repo" worktree add -q "$repo/.claude/worktrees/wt" -b feat/x
wt="$repo/.claude/worktrees/wt"
other="$tmp/other"
git init -q -b main "$other"
git -C "$other" config user.email t@t && git -C "$other" config user.name t
git -C "$other" commit -q --allow-empty -m base
hook="$repo/.claude/hooks/guard-verifiers.mjs"
H=0123456789abcdef0123456789abcdef01234567 # the pull request's head

# ── stubs ───────────────────────────────────────────────────────────────────────────────────────
mkdir -p "$tmp/bin" "$tmp/gh" "$tmp/repo-board/tools"
cat >"$tmp/bin/gh" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB/log"
[ -f "$STUB/sleep" ] && sleep "$(cat "$STUB/sleep")"
[ -f "$STUB/junk" ] && { echo 'junk'; exit 0; }
[ -f "$STUB/fail" ] && exit 1
case "$*" in
  "api --paginate repos/o/r/pulls/"*) cat "$STUB/files" ;;
  "api repos/o/r/pulls/"*) cat "$STUB/pr" ;;
  "api repos/o/r/actions/jobs/"*) cat "$STUB/job" ;;
  "run view "*) cat "$STUB/run" ;;
  *) exit 9 ;;
esac
EOF
chmod +x "$tmp/bin/gh"
board="$tmp/repo-board/tools/board.py"
cat >"$board" <<'EOF'
import os, sys
stub = os.environ["STUB"]
open(os.path.join(stub, "board.argv"), "w").write(" ".join(sys.argv[1:]))
# Exit 1 (no approval) unless board.rc says otherwise.
sys.exit(int(open(os.path.join(stub, "board.rc")).read()) if os.path.exists(os.path.join(stub, "board.rc")) else 1)
EOF

# A pull request: <labels json> <changed_files> [file rows…]
pr() {
  rm -f "$tmp/gh/"*
  printf '%s\t%s\t%s\n' "$H" "$2" "$1" >"$tmp/gh/pr"
  shift 2
  : >"$tmp/gh/files"
  for r in "$@"; do printf '%s\n' "$r" >>"$tmp/gh/files"; done
  echo 'CI' >"$tmp/gh/run"
}
plain() { pr '[]' 1 '["docs/x.md",null]'; }

input() { # <tool> <cwd> <command or path>
  node -e '
    const [tool, cwd, v] = process.argv.slice(1);
    const ti = tool === "Bash" ? { command: v } : tool === "NotebookEdit" ? { notebook_path: v } : { file_path: v };
    process.stdout.write(JSON.stringify({ tool_name: tool, cwd, tool_input: ti }));' "$1" "$2" "$3"
}
# vg <name> <cwd> <command> <want: deny|allow|notice|ask> [tool]
vg() {
  local tool="${5:-Bash}"
  out="$(input "$tool" "$2" "$3" | env -u CI -u GITHUB_ACTIONS -u GH_REPO STUB="$tmp/gh" PATH="$tmp/bin:$PATH" \
    ${EXTRA_ENV:-} node "$hook")"
  got=none
  if grep -q '"permissionDecision":"deny"' <<<"$out"; then got=deny
  elif grep -q '"permissionDecision":"ask"' <<<"$out"; then got=ask
  elif grep -q '"permissionDecision"' <<<"$out"; then got=other
  elif grep -q '"systemMessage"' <<<"$out"; then got=notice
  fi
  [ "$4" = allow ] && [ "$got" = none ] && got=allow
  if [ "$got" = "$4" ]; then ok "$1"; else bad "$1: want $4, got $got" "$out"; fi
}

echo "── merge"
plain
vg "merge, an ordinary PR, the right head" "$wt" "gh pr merge 5 --squash --match-head-commit $H" allow
grep -q '^api repos/o/r/pulls/5 ' "$tmp/gh/log" && ok "the lookup names the repository (repos/o/r)" || bad "lookup without the repository" "$(cat "$tmp/gh/log")"
vg "merge without --match-head-commit" "$wt" "gh pr merge 5 --squash" deny
vg "merge with a stale head" "$wt" "gh pr merge 5 --squash --match-head-commit 1111111111111111111111111111111111111111" deny
vg "merge with no number" "$wt" "gh pr merge --squash --match-head-commit $H" deny
vg "merge by branch name" "$wt" "gh pr merge feat/x --match-head-commit $H" deny
vg "merge --auto" "$wt" "gh pr merge 5 --auto --squash --match-head-commit $H" deny
vg "merge --admin" "$wt" "gh pr merge 5 --admin --match-head-commit $H" deny
vg "merge by URL" "$wt" "gh pr merge https://github.com/o/r/pull/5 --match-head-commit $H" allow
vg "a value flag is not the number" "$wt" "gh pr merge -t 5 --match-head-commit $H" deny
pr '["verifier-change"]' 1 '["docs/x.md",null]'
vg "merge a labelled verifier PR the board does not approve" "$wt" "gh pr merge 5 --match-head-commit $H" deny
pr '[]' 1 '[".github/scripts/x.sh",null]'
vg "merge an unlabelled PR that changes a verifier" "$wt" "gh pr merge 5 --match-head-commit $H" deny
pr '[]' 1 '["tmp/x.mjs",".claude/hooks/x.mjs"]'
vg "merge a PR that renames a file out of a verifier path" "$wt" "gh pr merge 5 --match-head-commit $H" deny
pr '[]' 3001 '["docs/x.md",null]'
vg "merge a PR whose file list came back short" "$wt" "gh pr merge 5 --match-head-commit $H" deny
docs_rows() { jq -nr --argjson n "$1" 'range($n) | ["docs/\(.).md", null] | tojson'; }
pr '[]' 3000 && docs_rows 3000 >"$tmp/gh/files"
vg "merge a PR whose file list is at the API's maximum" "$wt" "gh pr merge 5 --match-head-commit $H" deny
pr '[]' 2999 && docs_rows 2999 >"$tmp/gh/files"
vg "merge an ordinary PR one file under the maximum" "$wt" "gh pr merge 5 --match-head-commit $H" allow
pr '["verifier-change"]' 1 '["docs/x.md",null]'
rm -f "$tmp/gh/board.argv" && echo 0 >"$tmp/gh/board.rc"
vg "merge a verifier PR the board approves (exit 0)" "$wt" "gh pr merge 5 --match-head-commit $H" allow
grep -qx "pr 5 approved" "$tmp/gh/board.argv" && ok "the board is asked \`pr 5 approved\`" || bad "board argv" "$(cat "$tmp/gh/board.argv")"
echo 2 >"$tmp/gh/board.rc"
vg "the board refuses the command (exit 2, not yet shipped)" "$wt" "gh pr merge 5 --match-head-commit $H" deny
mv "$board" "$board.off"
rm -f "$tmp/gh/board.rc"
vg "no board" "$wt" "gh pr merge 5 --match-head-commit $H" deny
mv "$board.off" "$board"

echo "── which repository"
plain
vg "-R another repository" "$wt" "gh pr merge 5 -R someone/else" allow
vg "-R this repository, another case" "$wt" "gh pr merge 5 -R O/R" deny
vg "a URL of another repository" "$wt" "gh pr merge https://github.com/someone/else/pull/5" allow
vg "GH_REPO naming another repository" "$wt" "GH_REPO=someone/else gh pr merge 5" allow
vg "GH_REPO naming this one" "$wt" "GH_REPO=o/r gh pr merge 5" deny
vg "an exported GH_REPO naming this one, from another repository" "$other" "export GH_REPO=O/R; gh pr merge 5" deny
# Only an assignment that sets GH_REPO for that gh call can name another repository; text that
# mentions one, or an assignment that does not reach the call, leaves the merge guarded.
vg "a heredoc naming another repository" "$wt" "gh pr merge 5 --squash --body-file - <<'X'
GH_REPO=someone/else
X" deny
vg "a --body naming another repository" "$wt" "gh pr merge 5 --body 'GH_REPO=someone/else'" deny
vg "an echo naming another repository" "$wt" "echo GH_REPO=someone/else; gh pr merge 5" deny
vg "a comment naming another repository" "$wt" "gh pr merge 5 # GH_REPO=someone/else" deny
vg "GH_REPO on another command" "$wt" "GH_REPO=someone/else gh pr view 5; gh pr merge 5" deny
vg "GH_REPO exported in a subshell" "$wt" "(export GH_REPO=someone/else); gh pr merge 5" deny
vg "GH_REPO exported, then unset" "$wt" "export GH_REPO=someone/else; unset GH_REPO; gh pr merge 5" deny
vg "GH_REPO dropped by env -u" "$wt" "GH_REPO=someone/else env -u GH_REPO gh pr merge 5" deny
vg "GH_REPO dropped by env -i, another variable set" "$wt" "GH_REPO=someone/else env -i FOO=1 gh pr merge 5" deny
vg "GH_REPO dropped by sudo, another variable set" "$wt" "GH_REPO=someone/else sudo FOO=1 gh pr merge 5" deny
vg "GH_REPO dropped by exec -c" "$wt" "GH_REPO=someone/else exec -c gh pr merge 5" deny
vg "GH_REPO as exec's name for the process" "$wt" "exec -a GH_REPO=someone/else gh pr merge 5" deny
vg "the last GH_REPO wins" "$wt" "GH_REPO=someone/else GH_REPO=o/r gh pr merge 5" deny
vg "GH_REPO beside another assignment" "$wt" "GH_REPO=someone/else FOO=1 gh pr merge 5" allow
vg "GH_REPO set through env" "$wt" "env GH_REPO=someone/else gh pr merge 5" allow
vg "GH_REPO for a shell naming this one, from another repository" "$other" "GH_REPO=o/r bash -c 'gh pr merge 5'" deny
vg "from another repository's directory" "$other" "gh pr merge 5" allow
vg "cd into this repository first, from another" "$other" "cd $wt && gh pr merge 5" deny
vg "git -C another repository push origin main" "$wt" "git -C $other push origin main" allow
out="$(input Bash "$other" "gh pr merge 5" | env -u CI -u GITHUB_ACTIONS GH_REPO=o/r STUB="$tmp/gh" PATH="$tmp/bin:$PATH" node "$hook")"
grep -q '"deny"' <<<"$out" && ok "GH_REPO in the hook's own environment counts" || bad "GH_REPO in the environment ignored" "$out"
out="$(input Bash "$wt" "env -u GH_REPO gh pr merge 5" | env -u CI -u GITHUB_ACTIONS GH_REPO=someone/else STUB="$tmp/gh" PATH="$tmp/bin:$PATH" node "$hook")"
grep -q '"deny"' <<<"$out" && ok "GH_REPO in the hook's own environment never exempts" || bad "GH_REPO in the environment exempted a merge" "$out"

echo "── review, labels, workflows, runs, aliases"
pr '["verifier-change"]' 1 '["docs/x.md",null]'
vg "approve a verifier PR" "$wt" "gh pr review 5 --approve" deny
vg "approve a verifier PR, -a" "$wt" "gh pr review 5 -a -b ok" deny
vg "approve a verifier PR, combined -ab" "$wt" "gh pr review 5 -ab ok" deny
vg "comment on a verifier PR, combined -cb" "$wt" "gh pr review 5 -cb ok" allow
vg "comment on a verifier PR" "$wt" "gh pr review 5 --comment -b ok" allow
plain
vg "approve an ordinary PR" "$wt" "gh pr review 5 --approve" allow
vg "remove the label" "$wt" "gh pr edit 5 --remove-label verifier-change" deny
vg "remove the label in a comma list, another case" "$wt" "gh pr edit 5 --remove-label=x,Verifier-Change" deny
vg "issue edit removes the label" "$wt" "gh issue edit 5 --remove-label verifier-change" deny
vg "remove another label" "$wt" "gh pr edit 5 --remove-label docs-skip-changelog" allow
vg "add a label" "$wt" "gh pr edit 5 --add-label verifier-change" allow
vg "delete the label" "$wt" "gh label delete verifier-change --yes" deny
vg "edit the label" "$wt" "gh label edit verifier-change --name x" deny
vg "edit another label" "$wt" "gh label edit tech-debt --color 000000" allow
vg "disable verifiers" "$wt" "gh workflow disable verifiers.yml" deny
vg "disable verifier-label" "$wt" "gh workflow disable verifier-label" deny
vg "disable a workflow by id" "$wt" "gh workflow disable 12345" deny
vg "disable another workflow" "$wt" "gh workflow disable metrics" allow
echo verifiers >"$tmp/gh/run"
vg "cancel a verifiers run" "$wt" "gh run cancel 99" deny
echo 99 >"$tmp/gh/job"
vg "rerun a verifiers job" "$wt" "gh run rerun --job 7" deny
echo CI >"$tmp/gh/run"
vg "rerun a CI job" "$wt" "gh run rerun --job 7" allow
vg "rerun a CI run" "$wt" "gh run rerun 99 --failed" allow
vg "rerun with no run id" "$wt" "gh run rerun" deny
vg "alias set" "$wt" "gh alias set m 'pr merge'" deny
vg "alias import" "$wt" "gh alias import x.yml" deny
vg "an ordinary gh call" "$wt" "gh pr view 5 --json title" allow

echo "── gh api"
vg "PUT pulls/N/merge" "$wt" "gh api -X PUT repos/o/r/pulls/5/merge" deny
vg "PUT pulls/N/merge, placeholders" "$wt" "gh api --method=put repos/{owner}/{repo}/pulls/5/merge" deny
vg "GET pulls/N/merge" "$wt" "gh api repos/o/r/pulls/5/merge" allow
vg "PUT pulls/N/merge, combined -iX" "$wt" "gh api -iX PUT repos/o/r/pulls/5/merge" deny
vg "PUT pulls/N/merge, -XPUT" "$wt" "gh api -XPUT repos/o/r/pulls/5/merge" deny
vg "PUT pulls/N/merge, a full URL" "$wt" "gh api -X PUT https://api.github.com/repos/o/r/pulls/5/merge" deny
vg "PUT pulls/N/merge, URL-encoded" "$wt" "gh api -X PUT repos/o/r/pulls/5%2Fmerge" deny
vg "GET pulls/N/merge, a full URL" "$wt" "gh api https://api.github.com/repos/o/r/pulls/5/merge" allow
vg "merge a branch through the API" "$wt" "gh api repos/o/r/merges -f base=main -f head=feat/x" deny
vg "commit through the contents API" "$wt" "gh api -X PUT repos/o/r/contents/.github/verifier-paths -f message=x -f content=eA==" deny
vg "read through the contents API" "$wt" "gh api repos/o/r/contents/.github/verifier-paths" allow
vg "a review POST with APPROVE" "$wt" "gh api repos/o/r/pulls/5/reviews -f event=APPROVE" deny
vg "a review POST with its event in a file" "$wt" "gh api repos/o/r/pulls/5/reviews --input r.json" deny
vg "a review POST with no visible event" "$wt" "gh api repos/o/r/pulls/5/reviews -f body=x" deny
vg "a review POST with COMMENT" "$wt" "gh api repos/o/r/pulls/5/reviews -f event=COMMENT -f body=x" allow
vg "submit a pending review" "$wt" "gh api -X POST repos/o/r/pulls/5/reviews/9/events -f event=APPROVE" deny
vg "approve a deployment" "$wt" "gh api repos/o/r/actions/runs/9/pending_deployments -F state=approved" deny
vg "change an environment" "$wt" "gh api -X PUT repos/o/r/environments/verifier-change" deny
vg "change a ruleset" "$wt" "gh api -X PUT repos/o/r/rulesets/1 --input r.json" deny
vg "GET the rulesets with -X GET and a field" "$wt" "gh api -X GET repos/o/r/rulesets -f includes_parents=true" allow
vg "change branch protection" "$wt" "gh api -X DELETE repos/o/r/branches/main/protection" deny
vg "disable a workflow" "$wt" "gh api -X PUT repos/o/r/actions/workflows/1/disable" deny
vg "Actions permissions" "$wt" "gh api -X PUT repos/o/r/actions/permissions/workflow -f default_workflow_permissions=write" deny
vg "move main" "$wt" "gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=$H" deny
vg "create refs/heads/main" "$wt" "gh api repos/o/r/git/refs -f ref=refs/heads/main -f sha=$H" deny
vg "replace the labels" "$wt" "gh api -X PUT repos/o/r/issues/5/labels -f 'labels[]=x'" deny
vg "clear the labels" "$wt" "gh api -X DELETE repos/o/r/issues/5/labels" deny
vg "delete the label from a PR" "$wt" "gh api -X DELETE repos/o/r/issues/5/labels/verifier-change" deny
vg "add a label through the API" "$wt" "gh api repos/o/r/issues/5/labels -f 'labels[]=x'" allow
vg "delete the label itself" "$wt" "gh api -X DELETE repos/o/r/labels/verifier-change" deny
echo verifiers >"$tmp/gh/run"
vg "cancel a verifiers run through the API" "$wt" "gh api -X POST repos/o/r/actions/runs/9/cancel" deny
echo CI >"$tmp/gh/run"
vg "cancel a CI run through the API" "$wt" "gh api -X POST repos/o/r/actions/runs/9/cancel" allow
vg "a write to another repository" "$wt" "gh api -X PUT repos/someone/else/pulls/5/merge" allow
vg "a write to an endpoint in a variable" "$wt" 'gh api -X PUT "$E"' deny
vg "an ordinary comment" "$wt" "gh api repos/o/r/issues/5/comments -f body=x" allow
vg "GraphQL mergePullRequest" "$wt" "gh api graphql -f query='mutation { mergePullRequest(input:{pullRequestId:\"x\"}) { clientMutationId } }'" deny
vg "GraphQL mergePullRequest, a full URL" "$wt" "gh api https://api.github.com/graphql -f query='mutation { mergePullRequest(input:{pullRequestId:\"x\"}) { clientMutationId } }'" deny
vg "GraphQL createCommitOnBranch" "$wt" "gh api graphql -f query='mutation { createCommitOnBranch(input:{}) { clientMutationId } }'" deny
vg "GraphQL enqueuePullRequest" "$wt" "gh api graphql -f query='mutation { enqueuePullRequest(input:{pullRequestId:\"x\"}) { clientMutationId } }'" deny
vg "GraphQL approveDeployments" "$wt" "gh api graphql -f query='mutation { approveDeployments(input:{}) { clientMutationId } }'" deny
vg "GraphQL updateRepositoryRuleset" "$wt" "gh api graphql -f query='mutation { updateRepositoryRuleset(input:{}) { clientMutationId } }'" deny
vg "GraphQL from a file" "$wt" "gh api graphql -F query=@q.graphql" deny
vg "GraphQL from --input" "$wt" "gh api graphql --input q.json" deny
vg "GraphQL from a variable" "$wt" 'Q=$(cat q); gh api graphql -f query="$Q"' deny
vg "GraphQL from a command substitution" "$wt" 'gh api graphql -f query="$(cat q)"' deny
vg "GraphQL read naming RepositoryRuleset" "$wt" "gh api graphql -f query='{ repository(owner:\"o\",name:\"r\") { rulesets(first:5) { nodes { name } } } }'" allow
vg "GraphQL read with variables" "$wt" "gh api graphql -f query='query(\$o:String!){ repository(owner:\$o,name:\"r\"){ id } }' -f o=o" allow
vg "GraphQL resolveReviewThread" "$wt" "gh api graphql -f query='mutation { resolveReviewThread(input:{threadId:\"x\"}) { thread { id } } }'" allow

echo "── git push"
vg "push a feature branch" "$wt" "git push origin feat/x" allow
vg "push -u HEAD from a feature branch" "$wt" "git push -u origin HEAD" allow
vg "push to main" "$wt" "git push origin main" deny
vg "push HEAD:main" "$wt" "git push origin HEAD:main" deny
vg "push HEAD:refs/heads/main" "$wt" "git push origin HEAD:refs/heads/main" deny
vg "push +x:Main" "$wt" "git push origin +x:Main" deny
vg "delete main" "$wt" "git push origin --delete main" deny
vg "delete main, :main" "$wt" "git push origin :main" deny
vg "push --all" "$wt" "git push --all origin" deny
vg "push a glob refspec" "$wt" "git push origin 'refs/heads/*:refs/heads/*'" deny
vg "push the matching refspec" "$wt" "git push origin :" deny
vg "push the matching refspec, forced" "$wt" "git push origin +:" deny
vg "push --mirror" "$wt" "git push --mirror origin" deny
vg "a bare push from main" "$repo" "git push" deny
vg "push HEAD from main" "$repo" "git push origin HEAD" deny
vg "a bare push from a feature branch" "$wt" "git push" allow

echo "── wrappers, failure, timing"
pr '["verifier-change"]' 1 '["docs/x.md",null]'
vg "env wrapper" "$wt" "env FOO=1 gh pr merge 5 --match-head-commit $H" deny
vg "bash -c" "$wt" "bash -c 'gh pr merge 5 --match-head-commit $H'" deny
vg "xargs" "$wt" "echo 5 | xargs gh pr merge --match-head-commit $H" deny
plain
touch "$tmp/gh/junk"
vg "a lookup printing junk" "$wt" "gh pr merge 5 --match-head-commit $H" deny
rm "$tmp/gh/junk" && touch "$tmp/gh/fail"
vg "a lookup that fails" "$wt" "gh pr merge 5 --match-head-commit $H" deny
rm "$tmp/gh/fail"
# Each stub answers correctly after ~5 s, under one call's 6 s cap, so only the overall deadline can
# deny. The test seam lowers it to 8 s (it may only lower it): the second lookup gets the 3 s left.
echo 5 >"$tmp/gh/sleep"
start=$(date +%s)
EXTRA_ENV=GUARD_VERIFIERS_TEST_DEADLINE_MS=8000 vg "slow but correct lookups hit the deadline" "$wt" "gh pr merge 5 --match-head-commit $H" deny
took=$(($(date +%s) - start))
[ "$took" -lt 10 ] && ok "the deadline denies in ${took}s" || bad "the deadline took ${took}s"
rm "$tmp/gh/sleep"
# A broken matcher that IS origin/main's: integrity passes, the import throws, and the
# after-recognition exception path is the one that denies.
base=$(git -C "$repo" rev-parse HEAD)
echo 'export const VERIFIER_LABEL = ;' >"$repo/.github/scripts/verifier-paths.mjs"
git -C "$repo" commit -qam broken && git -C "$repo" update-ref refs/remotes/origin/main HEAD
vg "a broken verifier-paths.mjs on origin/main denies a merge" "$wt" "gh pr merge 5 --match-head-commit $H" deny
grep -q 'the verifier guard failed' <<<"$out" && ok "denied by the exception path" || bad "not the exception path" "$out"
git -C "$repo" reset -q --hard "$base" && git -C "$repo" update-ref refs/remotes/origin/main "$base"
echo '// edited' >>"$hook"
vg "a hook that differs from origin/main denies" "$wt" "gh pr merge 5 --match-head-commit $H" deny
git -C "$repo" checkout -q -- .claude/hooks/guard-verifiers.mjs
vg "and allows again once restored" "$wt" "gh pr merge 5 --match-head-commit $H" allow
out="$(printf 'not json' | env -u CI -u GITHUB_ACTIONS node "$hook")"
[ $? -eq 0 ] && [ -z "$out" ] && ok "malformed input allows" || bad "malformed input" "$out"
# Under CI: trap binaries on PATH must never run.
mkdir -p "$tmp/trap"
for b in gh git python3; do printf '#!/bin/sh\ntouch %s/trap/ran-%s\n' "$tmp" "$b" >"$tmp/trap/$b" && chmod +x "$tmp/trap/$b"; done
for v in CI GITHUB_ACTIONS; do
  out="$(input Bash "$wt" "gh pr merge 5" | env "$v=true" PATH="$tmp/trap:$PATH" node "$hook")"
  if [ -z "$out" ] && ! ls "$tmp/trap"/ran-* >/dev/null 2>&1; then ok "$v=true: no output, nothing run"; else bad "$v=true: output or a subprocess" "$out"; fi
done

echo "── Edit tools"
vg "edit a verifier path in a worktree" "$wt" "$wt/.github/scripts/x.sh" notice Edit
vg "write a verifier path in the main checkout" "$repo" "$repo/.claude/hooks/new.mjs" notice Write
vg "edit a relative verifier path" "$wt" ".gitleaks.toml" notice Edit
vg "edit a package manifest" "$wt" "$wt/package.json" allow Edit
vg "edit an ordinary file" "$wt" "$wt/docs/x.md" allow Edit
vg "edit in the board folder" "$wt" "$tmp/repo-board/tools/board.py" allow Edit
vg "edit outside every repository" "$wt" "$tmp/x/.github/scripts/x.sh" allow Write
vg "edit another repository's workflow" "$wt" "$other/.github/workflows/x.yml" allow Edit

scratch_git_unchanged || fails=$((fails + 1))
echo "guard-verifiers: $pass passed, $fails failed"
[ "$fails" -eq 0 ] || exit 1
