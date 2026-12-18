#!/usr/bin/env bash
# Self-test for gh-post.mjs (plan: docs/plans/dx-outbound-text-check.md). No network, no real term.
#
# gh-post.mjs has no setting that replaces a check, so each case runs a COPY of it, beside a copy of the
# real term scan and a stub Mermaid checker, at their real relative paths in a scratch repository with a
# made-up term list. A case that needs a broken check breaks the copy. A stub `gh` on PATH records its
# arguments and stdin. Every "refused" case asserts the exit code and the reason, not only that gh was
# never called: a script that fails for any reason also never calls it. The two cases at the end delete
# each check's call and assert that the bad text is then posted, which keeps the others honest.
# The real, confined Mermaid checker is joined to this script in .github/mermaid-check/check-mermaid.test.sh.
set -uo pipefail
# shellcheck source=.github/scripts/scratch-git.sh
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1
unset MAT_PLAN_PII_TERMS GH_REPO
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$T"' EXIT

pass=0
fail=0
ok() { pass=$((pass + 1)); echo "✓ $1"; }
no() { fail=$((fail + 1)); echo "✗ $1 (exit ${code:-?}): $(printf '%s' "${OUT:-}" | head -c 400)"; }

TERM_A="Zebulonquix" # made up, like every term here
R="$T/repo"
S="$R/.github/scripts"
LIST="$R/.local-secrets/pii-terms.txt"
GH="$T/gh" # what the stub saw: $GH.args, $GH.stdin
F='```'

# --- the scratch tree -----------------------------------------------------------------------------
mkdir -p "$S" "$R/.github/mermaid-check/node_modules/.pnpm" "$R/.local-secrets" "$T/bin" "$T/plain"
cp "$HERE/gh-post.mjs" "$HERE/scan-refs.mjs" "$S/"
printf 'lock 1\n' | tee "$R/.github/mermaid-check/pnpm-lock.yaml" >"$R/.github/mermaid-check/node_modules/.pnpm/lock.yaml"
cat >"$R/.github/mermaid-check/check-mermaid.mjs" <<'EOF'
import { readFileSync } from 'node:fs';
const bad = readFileSync(0, 'utf8').includes('BAD-DIAGRAM');
console.log('STUB-CHECKER ran');
console.log(`1 mermaid block(s), ${bad ? 1 : 0} failing`);
process.exitCode = bad ? 1 : 0;
EOF
printf '/.local-secrets/*\nnode_modules\n' >"$R/.gitignore"
cat >"$T/bin/gh" <<EOF
#!/bin/sh
printf '[%s]' "\$@" >"$GH.args"
cat >"$GH.stdin"; [ -z "\${GH_STUB_KILL:-}" ] || kill -9 \$\$; exit "\${GH_STUB_EXIT:-0}"
EOF
chmod +x "$T/bin/gh"
list() { printf '[third-party]\n%s\n' "$TERM_A" >"$LIST" && chmod 600 "$LIST"; }
list
git init -q "$R"
git -C "$R" remote add origin git@github.com:scratch/app.git
git -C "$R" add -A
git -C "$R" -c user.name=S -c user.email=s@example.invalid commit -qm tree
git -C "$R" worktree add -q "$T/wt" -b wt
git init -q "$T/other"
git -C "$T/other" remote add origin git@github.com:scratch/elsewhere.git

# --- helpers --------------------------------------------------------------------------------------
FROM="$T/plain"
SCRIPT="$S/gh-post.mjs"
run() { # <args…>, stdin passed on; sets OUT and code
  rm -f "$GH.args" "$GH.stdin"
  OUT="$(cd "$FROM" && PATH="$T/bin:$PATH" node "$SCRIPT" "$@" 2>&1)"
  code=$?
}
# SENTINEL stands for "a word of what was typed": no refusal may print it, or the term.
quiet() { ! printf '%s' "$OUT" | grep -qiE "$TERM_A|SENTINEL"; }
refused() { # <name> <exit> <reason, fixed string>
  if [ "$code" = "$2" ] && printf '%s' "$OUT" | grep -qF -- "$3" && [ ! -e "$GH.args" ] && quiet; then ok "$1"; else no "$1"; fi
}
posted() { # <name> <gh's arguments> [file its stdin must equal, byte for byte]
  if [ "$code" = 0 ] && [ "$(cat "$GH.args" 2>/dev/null)" = "$2" ] && cmp -s "$GH.stdin" "${3:-/dev/null}"; then ok "$1"; else no "$1 [gh got: $(head -c 300 "$GH.args" 2>/dev/null)]"; fi
}
broken() { # <file> <text that is there once> <replacement>: edits the copy; `mended` puts it back
  node -e '
    const fs = require("fs"), [, file, from, to] = process.argv, s = fs.readFileSync(file, "utf8");
    if (s.split(from).length !== 2) { console.error("the text to break is not there exactly once"); process.exit(1); }
    fs.writeFileSync(file, s.replace(from, () => to));' "$1" "$2" "$3" || { code='-'; OUT="$2"; no "a broken copy could not be made"; }
}
mended() { cp "$HERE/gh-post.mjs" "$HERE/scan-refs.mjs" "$S/"; }

printf 'a clean body\n' >"$T/clean.md"
printf 'SENTINEL one\nby %s\n' "$TERM_A" >"$T/hit.md"
printf 'text\n\n%smermaid\nflowchart TD\n  A --> B\n%s\n' "$F" "$F" >"$T/diagram.md"
printf 'text\n\n%smermaid\nBAD-DIAGRAM\n%s\n' "$F" "$F" >"$T/bad-diagram.md"

# --- the bytes gh gets ----------------------------------------------------------------------------
node -e 'process.stdout.write("first\r\nsecond — é 日本\n" + "x".repeat(60000) + "\n\n")' >"$T/bytes.md"
B="$T/bytes.md"
run pr create --title 'A title' --body-file "$B" --base main --head topic --draft --label A --label B -m 'Beta 1' -a me -a us -r you -r them
posted 'pr create: every option, and the exact bytes' '[pr][create][--title=A title][--label=A][--label=B][--milestone=Beta 1][--assignee=me][--assignee=us][--base=main][--head=topic][--draft][--reviewer=you][--reviewer=them][--body-file][-]' "$B"
run pr edit 5 --body-file "$B"; posted 'pr edit' '[pr][edit][5][--body-file][-]' "$B"
run pr comment 5 -F "$B"; posted 'pr comment' '[pr][comment][5][--body-file][-]' "$B"
run pr comment 5 --edit-last --create-if-none --body-file="$B"; posted 'pr comment --edit-last' '[pr][comment][5][--edit-last][--create-if-none][--body-file][-]' "$B"
run pr review 5 -c --body-file "$B"; posted 'pr review -c' '[pr][review][5][--comment][--body-file][-]' "$B"
run pr review 5 -r -F "$B"; posted 'pr review -r is --request-changes' '[pr][review][5][--request-changes][--body-file][-]' "$B"
run issue create -t T -F "$B" -l x; posted 'issue create' '[issue][create][--title=T][--label=x][--body-file][-]' "$B"
run issue edit 5 -F "$B"; posted 'issue edit' '[issue][edit][5][--body-file][-]' "$B"
run issue comment 5 -F "$B"; posted 'issue comment' '[issue][comment][5][--body-file][-]' "$B"
run comment-edit 77 -F "$B"; posted 'comment-edit names this repository' '[api][--hostname][github.com][-X][PATCH][repos/scratch/app/issues/comments/77][-F][body=@-][--jq][.html_url]' "$B"
run pr comment 5 --body-file - <"$B"; posted 'a body piped in' '[pr][comment][5][--body-file][-]' "$B"
printf '%s' '- item' >"$T/item.md"
run pr comment 5 --body '- item'; posted '--body that starts with a dash' '[pr][comment][5][--body-file][-]' "$T/item.md"
run pr comment 5 -b '---'; printf '%s' '---' >"$T/rule.md"; posted '-b that is only dashes' '[pr][comment][5][--body-file][-]' "$T/rule.md"
run pr comment 5 '-b- item'; posted '-b joined to its value' '[pr][comment][5][--body-file][-]' "$T/item.md"
run pr edit 5 -t=x; posted '-t=x is the title x, as gh reads it' '[pr][edit][5][--title=x]'
run pr edit 5 -t '--x=y'; posted 'a title that looks like an option stays one argument' '[pr][edit][5][--title=--x=y]'
# Without a body no body option is passed: it would blank the description.
run pr edit 5 --title 'New title' <"$B"; posted 'a title-only edit has no body option' '[pr][edit][5][--title=New title]'
run pr edit 5 --add-label A --add-label B; posted 'a label-only edit has no body option' '[pr][edit][5][--add-label=A][--add-label=B]'
run pr edit 5 --add-assignee me --add-assignee us --add-reviewer you --add-reviewer them; posted 'every other repeatable option' '[pr][edit][5][--add-assignee=me][--add-assignee=us][--add-reviewer=you][--add-reviewer=them]'
run pr edit 5 --base main; posted 'a base-only edit has no body option' '[pr][edit][5][--base=main]'
printf 'bad \377 byte\n' >"$T/latin.md"; run pr comment 5 -F "$T/latin.md"; refused 'a body that is not UTF-8' 2 'not valid UTF-8'
printf 'a\0b\n' >"$T/nul.md"; run pr comment 5 -F "$T/nul.md"; refused 'a body with a NUL' 2 'holds a NUL'
run pr comment 5 -F "$T/SENTINEL.md"; refused 'a body file that is not there, its name not printed' 2 'cannot be read (ENOENT)'
run pr edit 5 --body ''; refused 'an empty body' 2 'the body is empty'
run pr edit 5 --title ' '; refused 'an empty title' 2 'the title is empty'
# The file is read once: the copied scan rewrites it, and gh must still get the first bytes.
cp "$T/clean.md" "$T/swapped.md"
broken "$S/scan-refs.mjs" "  const texts = JSON.parse(readFileSync(0, 'utf8'));" "  const texts = JSON.parse(readFileSync(0, 'utf8')); writeFileSync('$T/swapped.md', 'swapped');"
run pr comment 5 -F "$T/swapped.md"
if [ "$(cat "$T/swapped.md")" = swapped ]; then posted 'a file replaced after it is read changes nothing' '[pr][comment][5][--body-file][-]' "$T/clean.md"; else no 'the body file was not replaced, so the case proves nothing'; fi
mended

# --- arguments ------------------------------------------------------------------------------------
C=(--body-file "$T/clean.md")
run pr comment 5 "${C[@]}" -- --approve; refused 'a word after -- is not passed on' 2 'exactly one number'
run pr edit "${C[@]}" -- --remove-label=verifier-change; refused 'an option after -- is not a target' 2 'not a number'
run pr comment 5 6 "${C[@]}"; refused 'two positionals' 2 'exactly one number'
run pr comment "${C[@]}"; refused 'no number' 2 'exactly one number'
run pr create --title T "${C[@]}" SENTINEL; refused 'a stray word on create' 2 'a word is not part of an option'
run pr comment 05 "${C[@]}"; refused 'a number with a leading zero' 2 'not a number'
run comment-edit 7/../8 "${C[@]}"; refused 'a comment id with a path in it' 2 'the comment id is not a number'
run comment-edit .. "${C[@]}"; refused 'a comment id of ..' 2 'the comment id is not a number'
run comment-edit 7 "${C[@]}" -R scratch/elsewhere; refused 'comment-edit in another repository' 2 'this repository only'
run pr edit 5 --title SENTINEL --title b; refused 'a repeated --title' 2 'given twice'
run pr comment 5 "${C[@]}" --body SENTINEL; refused '--body beside --body-file' 2 'not both'
run pr comment 5; refused 'a comment with no body' 2 'a body is needed'
run pr create "${C[@]}"; refused 'create with no title' 2 'a title is needed'
run pr edit 5 -R scratch/app; refused 'an edit with nothing in it' 2 'nothing to do'
run check; refused 'a check of nothing' 2 'nothing to do'
run pr edit 5 --title; refused 'an option with no value' 2 'has no value'
run pr review 5 "${C[@]}"; refused 'a review with no kind' 2 'exactly one of'
run pr review 5 -c -r "${C[@]}"; refused 'a review with both kinds' 2 'exactly one of'
for off in --approve -a --fill --web --editor --template=SENTINEL --SENTINEL -Z; do
  run pr review 5 -c "${C[@]}" "$off"; refused "pr review $off" 2 'not one this verb takes'
done
for off in --fill -f --fill-first --template=x -T --web -w --editor -e --recover=x; do
  run pr create --title T "${C[@]}" "$off"; refused "pr create $off" 2 'not one this verb takes'
done
run pr edit 5 --remove-label verifier-change; refused 'pr edit --remove-label' 2 'not one this verb takes'
run pr comment 5 --delete-last "${C[@]}"; refused 'pr comment --delete-last' 2 'not one this verb takes'
run pr merge 5 --squash; refused 'pr merge is not a verb' 2 'not a verb'
# zsh does not split an unquoted variable, so a two-word verb can arrive as one word.
run 'pr create' --draft --title T --body b; refused 'a two-word verb as one word does not lose --draft' 2 'not a verb'
run 'pr edit' 4 5 --title x; refused 'a two-word verb as one word does not lose a positional' 2 'not a verb'
run 'pr comment' -Rscratch/elsewhere 5 --body b; refused 'a two-word verb as one word does not lose --repo' 2 'not a verb'
run 'pr create'; refused 'a two-word verb as one word, alone' 2 'not a verb'
run api graphql; refused 'api is not a verb' 2 'not a verb'
run constructor; refused 'a name every object has is not a verb' 2 'not a verb'
run; refused 'no arguments' 2 'not a verb'

# --- which repository, whatever the caller's directory --------------------------------------------
FROM="$T/other"
run pr comment https://github.com/scratch/app/pull/5 "${C[@]}"; posted 'a URL carries its repository' '[pr][comment][5][--repo=github.com/scratch/app][--body-file][-]' "$T/clean.md"
run pr comment https://github.com/scratch/app/pull/5 -R github.com/Scratch/App "${C[@]}"; posted 'a URL with the same --repo' '[pr][comment][5][--repo=github.com/scratch/app][--body-file][-]' "$T/clean.md"
run issue comment https://github.com/scratch/app/issues/5 "${C[@]}"; posted 'an issue URL carries its repository' '[issue][comment][5][--repo=github.com/scratch/app][--body-file][-]' "$T/clean.md"
run pr comment https://github.com/scratch/app/pull/5 -R scratch/elsewhere "${C[@]}"; refused 'a URL with another --repo' 2 'name two repositories'
run pr comment https://github.com/scratch/elsewhere/pull/5 "${C[@]}"; refused "another repository's URL" 2 "this repository's pull request"
run pr comment 5 -R scratch/elsewhere "${C[@]}"; posted '--repo is passed on' '[pr][comment][5][--repo=scratch/elsewhere][--body-file][-]' "$T/clean.md"
for FROM in "$T/other" "$T/wt" "$T/plain"; do
  run pr comment 5 -F "$T/hit.md"; refused "a term is refused from ${FROM##*/}" 1 '[#2] (third-party) · body · lines 2'
done
export GIT_DIR="$T/other/.git"
run pr comment 5 -F "$T/hit.md"; refused 'a term is refused with GIT_DIR set' 1 '[#2] (third-party) · body · lines 2'
unset GIT_DIR
SCRIPT="$T/wt/.github/scripts/gh-post.mjs"
run pr comment 5 -F "$T/hit.md"; refused "a worktree's copy finds the main checkout's list" 1 '[#2] (third-party) · body · lines 2'
run pr comment 5 -F "$T/diagram.md"; refused "a worktree's copy has no Mermaid packages, and names the main checkout" 2 "pnpm --dir $R/.github/mermaid-check install --frozen-lockfile"
SCRIPT="$S/gh-post.mjs"

# --- the term scan --------------------------------------------------------------------------------
run pr edit 5 --title "SENTINEL $TERM_A"; refused 'a term in a title' 1 '[#2] (third-party) · title · lines 1'
run pr comment 5 --body "SENTINEL $TERM_A"; refused 'a term in --body' 1 '[#2] (third-party) · body · lines 1'
run pr comment 5 -F - <"$T/hit.md"; refused 'a term piped in' 1 '[#2] (third-party) · body · lines 2'
run check -F "$T/hit.md"; refused 'a term under check' 1 'do not quote the term'
printf '%smermaid\nBAD-DIAGRAM %s SENTINEL\n%s\n' "$F" "$TERM_A" "$F" >"$T/both.md"
run pr comment 5 -F "$T/both.md"; refused 'a term in a diagram that does not parse' 1 '[#2] (third-party) · body · lines 2'
case "$OUT" in *STUB-CHECKER*) no 'the Mermaid checker saw text the scan refused' ;; *) ok 'the Mermaid checker never saw that text' ;; esac
READ="  const texts = JSON.parse(readFileSync(0, 'utf8'));"
broken "$S/scan-refs.mjs" "$READ" "$READ throw new Error(JSON.stringify(texts));"
run pr comment 5 -F "$T/hit.md"; refused 'a scan that throws the text' 2 'the term scan could not run'; mended
broken "$S/scan-refs.mjs" 'if (isMain) process.exitCode = await main();' "if (isMain) throw new Error(readFileSync(0, 'utf8'));"
run pr comment 5 -F "$T/hit.md"; refused 'a scan that crashes with the text in its stack, exit 1' 2 'the term scan could not run'; mended
broken "$S/scan-refs.mjs" "$READ" "process.kill(process.pid, 'SIGKILL'); $READ"
run pr comment 5 "${C[@]}"; refused 'a scan killed by a signal' 2 'could not run (SIGKILL'; mended
broken "$S/scan-refs.mjs" 'if (isMain) process.exitCode = await main();' ''
run pr comment 5 "${C[@]}"; refused 'a scan that exits 0 in silence' 2 'the term scan could not run'; mended
broken "$S/scan-refs.mjs" 'if (isMain) process.exitCode = await main();' 'if (isMain) { await main(); process.exitCode = 2; }'
run pr comment 5 "${C[@]}"; refused 'a scan that prints its clean line and fails' 2 'the term scan could not run'; mended
chmod 644 "$LIST"; run pr comment 5 "${C[@]}"; refused 'a world-readable list' 2 'chmod 600'; chmod 600 "$LIST"
export MAT_PLAN_PII_TERMS="$T/SENTINEL.txt"
run pr comment 5 "${C[@]}"; refused 'MAT_PLAN_PII_TERMS naming a missing file' 2 'names a file that is not there'
unset MAT_PLAN_PII_TERMS
# No list at all stops every verb, and the list alone is what decides.
rm "$LIST"
STEP='docs/runbooks.md → "Scan every ref for personal data", step 1'
run pr comment 5 "${C[@]}"; refused 'no list: a comment' 2 "$STEP"
run pr edit 5 --title New; refused 'no list: a title-only edit' 2 "$STEP"
run check "${C[@]}"; refused 'no list: check' 2 "$STEP"
list
run pr comment 5 "${C[@]}"; posted 'the same comment with the list in place' '[pr][comment][5][--body-file][-]' "$T/clean.md"

# --- the Mermaid check ----------------------------------------------------------------------------
M="$R/.github/mermaid-check"
run pr comment 5 -F "$T/diagram.md"; posted 'a good diagram' '[pr][comment][5][--body-file][-]' "$T/diagram.md"
run pr comment 5 -F "$T/bad-diagram.md"; refused 'a bad diagram' 1 '1 mermaid block(s), 1 failing'
printf '~~~mermaid\nBAD-DIAGRAM\n~~~\n' >"$T/tilde.md"
run pr comment 5 -F "$T/tilde.md"; refused 'a bad diagram in a ~~~ fence' 1 '1 mermaid block(s), 1 failing'
printf 'lock 2\n' >"$M/pnpm-lock.yaml"
run pr comment 5 -F "$T/diagram.md"; refused 'a lockfile the packages do not match' 2 'missing or out of date'
run pr comment 5 "${C[@]}"; posted 'text with no fence needs no Mermaid packages' '[pr][comment][5][--body-file][-]' "$T/clean.md"
printf 'lock 1\n' >"$M/pnpm-lock.yaml"
mv "$M/node_modules" "$M/away"
run pr comment 5 -F "$T/diagram.md"; refused 'packages not installed' 2 "pnpm --dir $M install --frozen-lockfile"
mv "$M/away" "$M/node_modules"
cp "$M/check-mermaid.mjs" "$T/stub.mjs"
printf "console.log('fine');\n" >"$M/check-mermaid.mjs"
run pr comment 5 -F "$T/diagram.md"; refused 'a checker that exits 0 without its summary line' 2 'the Mermaid check could not run'
printf "console.log('1 mermaid block(s), 0 failing');\nprocess.exitCode = 3;\n" >"$M/check-mermaid.mjs"
run pr comment 5 -F "$T/diagram.md"; refused 'a checker that prints 0 failing and fails' 2 'the Mermaid check could not run'
# With a limit of 3 s. If SIGTERM were sent, this checker would run to 8 s and be reported as ETIMEDOUT.
printf "process.on('SIGTERM', () => {});\nsetTimeout(() => console.log('1 mermaid block(s), 0 failing'), 8000);\n" >"$M/check-mermaid.mjs"
broken "$S/gh-post.mjs" 'const CHECK_TIMEOUT_MS = 30_000;' 'const CHECK_TIMEOUT_MS = 3_000;'
run pr comment 5 -F "$T/diagram.md"; refused 'a checker that ignores SIGTERM is stopped at the limit' 2 'the Mermaid check could not run (SIGKILL'; mended
printf "throw new Error('broken install');\n" >"$M/check-mermaid.mjs"
run pr comment 5 -F "$T/diagram.md"; refused 'a checker that crashes with exit 1' 2 'the Mermaid check could not run'
printf "import { readFileSync } from 'node:fs';\nreadFileSync('%s');\nconsole.log('1 mermaid block(s), 0 failing');\n" "$LIST" >"$M/check-mermaid.mjs"
run pr comment 5 -F "$T/diagram.md"; refused 'a checker that reads the term list is denied' 2 'ERR_ACCESS_DENIED'
printf "console.log(Object.keys(process.env).filter((k) => !k.startsWith('__CF')).join());\nconsole.log('1 mermaid block(s), 1 failing');\nprocess.exitCode = 1;\n" >"$M/check-mermaid.mjs"
run pr comment 5 -F "$T/diagram.md"
if [ "$code" = 1 ] && printf '%s\n' "$OUT" | grep -qE '^(gh-post: )?PATH$'; then ok "the checker's environment is PATH alone"; else no "the checker's environment is PATH alone"; fi
cp "$T/stub.mjs" "$M/check-mermaid.mjs"

# --- after the checks -----------------------------------------------------------------------------
export GH_STUB_EXIT=7
run pr comment 5 "${C[@]}"
if [ "$code" = 7 ] && [ -e "$GH.args" ]; then ok "gh's own exit code comes back"; else no "gh's own exit code comes back"; fi
unset GH_STUB_EXIT
export GH_STUB_KILL=1
run pr comment 5 "${C[@]}"
if [ "$code" = 2 ] && [ -e "$GH.args" ] && printf '%s' "$OUT" | grep -qF 'gh did not finish (SIGKILL); check whether it posted'; then ok 'a gh that is killed says the text may be posted'; else no 'a gh that is killed says the text may be posted'; fi
unset GH_STUB_KILL
# A PATH with node and git only: the scan needs git, and CI's gh sits in /usr/bin beside it.
mkdir "$T/no-gh"
for tool in node git; do printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v "$tool")" >"$T/no-gh/$tool"; chmod +x "$T/no-gh/$tool"; done
rm -f "$GH.args"
OUT="$(cd "$FROM" && PATH="$T/no-gh" node "$SCRIPT" pr comment 5 "${C[@]}" 2>&1)"; code=$?
refused 'no gh on PATH' 2 'gh is not on PATH; nothing was posted'
run check --title T -F "$T/diagram.md"
if [ "$code" = 0 ] && [ ! -e "$GH.args" ] && [ "$OUT" = 'gh-post: the checks pass; nothing was posted' ]; then ok 'check passes and posts nothing'; else no 'check passes and posts nothing'; fi

# --- the checks can fail --------------------------------------------------------------------------
broken "$S/gh-post.mjs" '  if (texts.length) scanTerms(texts);' ''
run pr comment 5 -F "$T/hit.md"; posted 'without the scan, the term is posted: the scan is what refuses it' '[pr][comment][5][--body-file][-]' "$T/hit.md"; mended
broken "$S/gh-post.mjs" 'if (text !== null && /```|~~~/.test(text)) checkMermaid(text);' ''
run pr comment 5 -F "$T/bad-diagram.md"; posted 'without the checker, the bad diagram is posted' '[pr][comment][5][--body-file][-]' "$T/bad-diagram.md"; mended

scratch_git_unchanged || fail=$((fail + 1))
echo "gh-post: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
