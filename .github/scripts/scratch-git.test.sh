#!/usr/bin/env bash
# Self-test for scratch-git.sh (plan: docs/plans/td-selftest-git-env.md): throwaway repositories only,
# offline. Each case runs the helper in a fresh `bash` with planted environment, the way a hook would
# run a self-test. Also the coverage rule: every guards:test entry that starts git sources the helper
# before its first `git` line and calls scratch_git_unchanged after its last.
#
#   bash .github/scripts/scratch-git.test.sh
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source "$here/scratch-git.sh" || exit 1
helper="$here/scratch-git.sh"
root="$(cd "$here/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
ok() { printf '✓ %s\n' "$1"; }
no() {
  printf '✗ %s\n' "$1"
  fails=$((fails + 1))
}
# must <cmd…>: a fixture step that fails stops the suite, so a case cannot pass on a broken setup
must() { "$@" || {
  printf '✗ fixture setup failed: %s\n' "$*"
  exit 1
}; }
id=(-c user.email=t@t -c user.name=t)
# child <script> [VAR=value…]: the helper sourced in a fresh bash whose environment holds only PATH,
# HOME, TMPDIR and the planted variables, so nothing of this run's own environment leaks in. A source
# that fails exits 97, which no case accepts: callers' `source … || exit 1` relies on it returning 0.
child() {
  local script="$1"
  shift
  env -i PATH="$PATH" HOME="${HOME:-/}" TMPDIR="${TMPDIR:-/tmp}" "$@" \
    bash -c 'set -uo pipefail; source "$0" || exit 97; '"$script" "$helper"
}

# A throwaway "real" repository with a linked worktree: #531's shape. `git init` under a linked
# worktree's git directory writes core.bare = true into the shared config; under .git it does not.
real="$tmp/real"
must git init -q "$real"
printf 'a\n' >"$real/a.txt"
must git -C "$real" add a.txt
must git "${id[@]}" -C "$real" commit -qm base
must git -C "$real" worktree add -q "$tmp/wt" -b side
wtdir="$real/.git/worktrees/wt"
snap() { printf '%s|%s|%s|%s' "$(git -C "$real" config --get core.bare)" "$(git -C "$real" rev-parse HEAD)" \
  "$(git -C "$tmp/wt" rev-parse HEAD)" "$(git -C "$tmp/wt" ls-files -s | cksum)"; }

# 1. Isolation: a hook's GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE are not obeyed.
before="$(snap)"
mkdir -p "$tmp/s1"
out="$(cd "$tmp/s1" && child 'printf x >f && git init -q && git add -A && git -c user.email=t@t -c user.name=t commit -qm s; scratch_git_unchanged' \
  GIT_DIR="$wtdir" GIT_WORK_TREE="$tmp/wt" GIT_INDEX_FILE="$wtdir/index" 2>&1)"
code=$?
if [ "$(snap)" = "$before" ] && [ "$code" -eq 0 ] && [ -d "$tmp/s1/.git" ]; then
  ok "a planted linked-worktree GIT_DIR, work tree and index are left alone; the scratch repo is its own"
else no "isolation: the throwaway repository changed, or the run failed (exit $code)"$'\n'"$out"; fi

# 2. Global config: a planted ~/.gitconfig (default branch, a hooks path) and ~/.config/git/ignore are not read.
mkdir -p "$tmp/home/.config/git" "$tmp/hooks" "$tmp/s2"
printf '[init]\n\tdefaultBranch = planted\n[core]\n\thooksPath = %s\n' "$tmp/hooks" >"$tmp/home/.gitconfig"
printf '#!/bin/sh\ntouch %s/marker\n' "$tmp" >"$tmp/hooks/post-commit" && chmod +x "$tmp/hooks/post-commit"
printf '*.planted\n' >"$tmp/home/.config/git/ignore"
out="$(cd "$tmp/s2" && child 'printf x >f.planted && git init -q && git add -A && git -c user.email=t@t -c user.name=t commit -qm s' \
  HOME="$tmp/home" XDG_CONFIG_HOME="$tmp/home/.config" 2>&1)"
code=$?
branch="$(git -C "$tmp/s2" symbolic-ref -q HEAD)"
if [ "$code" -eq 0 ] && [ "$branch" != refs/heads/planted ] && [ ! -e "$tmp/marker" ] && git -C "$tmp/s2" ls-files --error-unmatch f.planted >/dev/null 2>&1; then
  ok "a planted global default branch, hooks path and ignore file are not read"
else no "global config was read, or the run failed (exit $code): branch $branch, marker $([ -e "$tmp/marker" ] && echo present || echo absent), f.planted $(git -C "$tmp/s2" ls-files f.planted)"$'\n'"$out"; fi
# GIT_CONFIG_NOSYSTEM has no case: planting a system config needs GIT_CONFIG_SYSTEM (which the helper
# removes) or root.

# 3. The end check fails on each change to the watched repository, and passes on none.
w="$tmp/w"
fresh_w() {
  rm -rf "$w" && must git init -q "$w" && printf 'a\n' >"$w/a" && must git -C "$w" add a &&
    must git "${id[@]}" -C "$w" commit -qm w
}
expect_change() { # <name> <change script, run after the helper is sourced>
  fresh_w
  out="$(child "$2; scratch_git_unchanged" SCRATCH_GIT_WATCH="$w" 2>&1)"
  code=$?
  if [ "$code" -eq 1 ] && grep -q '^✗ this checkout changed' <<<"$out"; then ok "the end check sees $1"
  else no "the end check missed $1 (exit $code)"$'\n'"$out"; fi
}
fresh_w
out="$(child 'scratch_git_unchanged' SCRATCH_GIT_WATCH="$w" 2>&1)"
if [ $? -eq 0 ] && grep -q '^✓' <<<"$out"; then ok "the end check passes when nothing changed"; else no "the end check failed on no change"$'\n'"$out"; fi
must git -C "$w" checkout -q --detach
out="$(child 'scratch_git_unchanged' SCRATCH_GIT_WATCH="$w" 2>&1)"
if [ $? -eq 0 ] && grep -q '^✓' <<<"$out"; then ok "the end check passes on a detached HEAD (CI's pull-request checkout)"; else no "the end check failed on a detached HEAD"$'\n'"$out"; fi
expect_change "core.bare set" "git -C '$w' config core.bare true"
expect_change "a commit (HEAD)" "git -C '$w' -c user.email=t@t -c user.name=t commit -q --allow-empty -m x"
expect_change "a branch switch at the same commit" "git -C '$w' checkout -q -b other"
expect_change "a local user.email" "git -C '$w' config user.email x@x"
expect_change "a staged file (the index)" "printf b >'$w/b' && git -C '$w' add b"
expect_change "an unreadable repository" "mv '$w/.git' '$w/.gone'"

# An inherited index (a pre-commit hook for `commit -a` hands down a temporary one) is watched too.
fresh_w
must env GIT_INDEX_FILE="$w/.git/alt-index" git -C "$w" read-tree HEAD
out="$(child "printf b >'$w/b' && GIT_INDEX_FILE='$w/.git/alt-index' git -C '$w' add b; scratch_git_unchanged" \
  SCRATCH_GIT_WATCH="$w" GIT_INDEX_FILE="$w/.git/alt-index" 2>&1)"
code=$?
if [ "$code" -eq 1 ] && grep -q '^✗ the inherited git directory changed' <<<"$out"; then ok "the end check sees a change to an inherited index"
else no "the end check missed a change to an inherited index (exit $code)"$'\n'"$out"; fi

# An inherited GIT_DIR that is another repository than this checkout is watched in its own right.
fresh_w
w2="$tmp/w2"
rm -rf "$w2" && must git init -q "$w2" && printf 'a\n' >"$w2/a" && must git -C "$w2" add a && must git "${id[@]}" -C "$w2" commit -qm w2
out="$(child "git --git-dir='$w2/.git' config user.email x@x; scratch_git_unchanged" \
  SCRATCH_GIT_WATCH="$w" GIT_DIR="$w2/.git" 2>&1)"
code=$?
if [ "$code" -eq 1 ] && grep -q '^✗ the inherited git directory changed' <<<"$out" && ! grep -q '^✗ this checkout changed' <<<"$out"; then
  ok "the end check sees a change to an inherited GIT_DIR that is another repository"
else no "the end check missed a change to an inherited GIT_DIR (exit $code)"$'\n'"$out"; fi

# No repository to watch: a plain folder passes with its own line, and fails under CI.
mkdir -p "$tmp/plain"
if git -C "$tmp/plain" rev-parse --git-dir >/dev/null 2>&1; then
  no "fixture: $tmp/plain sits inside a git repository, so the no-repository cases cannot run"
else
  out="$(child 'scratch_git_unchanged' SCRATCH_GIT_WATCH="$tmp/plain" 2>&1)"
  if [ $? -eq 0 ] && grep -q '^– no repository to watch' <<<"$out"; then ok "no repository to watch: says so, not ✓"; else no "no repository, no CI"$'\n'"$out"; fi
  out="$(child 'scratch_git_unchanged' SCRATCH_GIT_WATCH="$tmp/plain" CI=true 2>&1)"
  if [ $? -eq 1 ]; then ok "no repository to watch under CI=true fails"; else no "no repository under CI passed"$'\n'"$out"; fi
  out="$(child 'unset CI; scratch_git_unchanged' SCRATCH_GIT_WATCH="$tmp/plain" CI=true 2>&1)"
  if [ $? -eq 1 ]; then ok "CI is read when the helper is sourced: unsetting it later still fails"
  else no "a test that unset CI after sourcing passed with no repository"$'\n'"$out"; fi
fi

# The end check reads from /, so a test that ends in a folder it deleted does not report a change,
# with or without an inherited index.
fresh_w
out="$(child "mkdir '$tmp/gone' && cd '$tmp/gone' && rmdir '$tmp/gone' && scratch_git_unchanged" SCRATCH_GIT_WATCH="$w" 2>&1)"
if [ $? -eq 0 ] && grep -q '^✓' <<<"$out"; then ok "the end check passes when the run ends in a folder it deleted"
else no "the end check failed in a deleted folder"$'\n'"$out"; fi
must env GIT_INDEX_FILE="$w/.git/alt-index" git -C "$w" read-tree HEAD
out="$(child "mkdir '$tmp/gone' && cd '$tmp/gone' && rmdir '$tmp/gone' && scratch_git_unchanged" \
  SCRATCH_GIT_WATCH="$w" GIT_INDEX_FILE="$w/.git/alt-index" 2>&1)"
if [ $? -eq 0 ] && grep -q '^✓' <<<"$out"; then ok "the end check passes in a deleted folder with an inherited index"
else no "the end check failed in a deleted folder with an inherited index"$'\n'"$out"; fi

# Relative inherited paths are resolved against the folder the helper was sourced in, not the one the
# check runs in.
fresh_w
must env GIT_INDEX_FILE="$w/.git/alt-index" git -C "$w" read-tree HEAD
out="$(cd "$tmp" && child "cd / && scratch_git_unchanged" SCRATCH_GIT_WATCH="$w" GIT_DIR=w/.git GIT_INDEX_FILE=w/.git/alt-index 2>&1)"
if [ $? -eq 0 ] && grep -q '^✓' <<<"$out"; then ok "relative inherited paths: no change passes after a cd"
else no "relative inherited paths: the check failed with no change"$'\n'"$out"; fi
out="$(cd "$tmp" && child "cd / && printf b >'$w/b' && GIT_INDEX_FILE='$w/.git/alt-index' git -C '$w' add b; scratch_git_unchanged" \
  SCRATCH_GIT_WATCH="$w" GIT_DIR=w/.git GIT_INDEX_FILE=w/.git/alt-index 2>&1)"
code=$?
if [ "$code" -eq 1 ] && grep -q '^✗ the inherited git directory changed' <<<"$out"; then ok "relative inherited paths: a change to the inherited index is seen after a cd"
else no "relative inherited paths: a change was missed (exit $code)"$'\n'"$out"; fi

# 4. Coverage: every guards:test entry with a non-comment line that runs git (a bare `git` word, a
# path ending in /git, or a ${NAME:-git} expansion) sources the helper, with `|| exit 1`, before the
# first such line, and calls the check after the last: at column 0, as
# `scratch_git_unchanged || <counter>=$((…`, before the first column-0 `exit`, with the counter read on
# a later line. scan-refs.test.sh is ref-scan's file and does both inline (docs/lessons.md, #531), so
# it is the one exception. Plant bodies never hold a column-0 `exit`: this file is scanned too.
coverage() { # <repo root>
  node - "$1" <<'EOF'
const fs = require('fs'), path = require('path');
const root = process.argv[2];
const EXCEPT = { '.github/scripts/scan-refs.test.sh': "ref-scan's file; clears GIT_* and checks the repository inline" };
const list = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts['guards:test'];
const files = list.match(/[^\s]+\.test\.sh/g) ?? [];
const GIT = [
  /(^|[^A-Za-z0-9_.\/-])git([^A-Za-z0-9_-]|$)/, // a bare git word
  /\/git([^A-Za-z0-9_.\/-]|$)/, // a path ending in /git: /usr/bin/git, "$SHIM/git"
  /\$\{[A-Za-z_][A-Za-z0-9_]*:?[-=]git\}/, // ${G:-git}, ${G-git}, ${G:=git}, ${G=git}
];
const SOURCE = /^\s*(source|\.)\s+.*scratch-git\.sh/;
const CALL = /^scratch_git_unchanged \|\| ([A-Za-z_][A-Za-z0-9_]*)=\$\(\(/;
const bad = [];
for (const f of files) {
  if (EXCEPT[f]) continue;
  // Logical lines: a line ending in one unescaped backslash continues on the next, as in the shell; a
  // comment or an escaped `\\` does not. `at` is its first line's number.
  const continues = (l) => !/^\s*#/.test(l) && /(^|[^\\])(\\\\)*\\$/.test(l);
  const lines = [];
  for (const [i, l] of fs.readFileSync(path.join(root, f), 'utf8').split('\n').entries()) {
    const prev = lines.at(-1);
    if (prev && prev.open) Object.assign(prev, { text: prev.text.slice(0, -1) + l, open: continues(l) });
    else lines.push({ text: l, at: i + 1, open: continues(l) });
  }
  const code = (l) => !/^\s*#/.test(l.text);
  const gits = lines.filter((l) => code(l) && !SOURCE.test(l.text) && GIT.some((r) => r.test(l.text)));
  if (gits.length === 0) continue;
  const first = gits[0].at, last = gits.at(-1).at;
  const src = lines.find((l) => SOURCE.test(l.text));
  if (!src) bad.push(`${f}:${first}: starts git without sourcing scratch-git.sh`);
  else {
    if (src.at > first) bad.push(`${f}:${src.at}: sources scratch-git.sh after its first git line (${first})`);
    if (!/\|\|\s*exit 1\s*$/.test(src.text)) bad.push(`${f}:${src.at}: sources scratch-git.sh without \`|| exit 1\``);
  }
  const calls = lines.filter((l) => CALL.test(l.text));
  const exit = lines.find((l) => /^exit\b/.test(l.text));
  const call = calls.at(-1);
  if (!call) bad.push(`${f}: never calls scratch_git_unchanged as \`scratch_git_unchanged || <counter>=$((…\` at column 0`);
  else {
    const counter = CALL.exec(call.text)[1];
    if (call.at < last) bad.push(`${f}:${call.at}: calls scratch_git_unchanged before its last git line (${last})`);
    if (exit && exit.at < call.at) bad.push(`${f}:${call.at}: calls scratch_git_unchanged after the script exits (${exit.at})`);
    const read = new RegExp(`(^|[^A-Za-z0-9_])${counter}([^A-Za-z0-9_]|$)`);
    if (!lines.some((l) => l.at > call.at && code(l) && read.test(l.text)))
      bad.push(`${f}:${call.at}: counts into ${counter}, which no later line reads`);
  }
}
for (const b of bad) console.log(b);
process.exit(bad.length ? 1 : 0);
EOF
}
cov="$tmp/cov"
plant() { # <name> <expected exit> <expected text> ; the fixture test body on stdin
  rm -rf "$cov" && mkdir -p "$cov"
  printf '{"scripts":{"guards:test":"bash x.test.sh"}}' >"$cov/package.json"
  cat >"$cov/x.test.sh"
  out="$(coverage "$cov" 2>&1)"
  code=$?
  if [ "$code" -eq "$2" ] && { [ -z "$3" ] || grep -qF "$3" <<<"$out"; }; then ok "coverage: $1"
  else no "coverage: $1 (want exit $2 and \"$3\", got $code)"$'\n'"$out"; fi
}
plant "git init without the helper is refused" 1 "starts git without sourcing" <<'EOF'
git init -q "$tmp"
EOF
plant "a g() wrapper's init is refused" 1 "starts git without sourcing" <<'EOF'
g() { git -C "$tmp" "$@"; }
g init -q
EOF
plant "/usr/bin/git without the helper is refused" 1 "starts git without sourcing" <<'EOF'
/usr/bin/git init -q "$tmp"
EOF
plant "a shim's \"\$SHIM/git\" without the helper is refused" 1 "starts git without sourcing" <<'EOF'
"$SHIM/git" init -q "$tmp"
EOF
plant "\${G:-git} without the helper is refused" 1 "starts git without sourcing" <<'EOF'
"${G:-git}" init -q "$tmp"
EOF
plant "\${G-git} without the helper is refused" 1 "starts git without sourcing" <<'EOF'
"${G-git}" init -q "$tmp"
EOF
plant "sourcing after the first git line is refused" 1 "after its first git line" <<'EOF'
git init -q "$tmp"
source "$here/scratch-git.sh" || exit 1
scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ]
EOF
plant "a source line without || exit 1 is refused" 1 "without \`|| exit 1\`" <<'EOF'
source "$here/scratch-git.sh"
git init -q "$tmp"
scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ]
EOF
plant "calling the check before the last git line is refused" 1 "before its last git line" <<'EOF'
source "$here/scratch-git.sh" || exit 1
scratch_git_unchanged || fails=$((fails + 1))
git -C "$tmp" commit -qm late
[ "$fails" -eq 0 ]
EOF
plant "sourcing without calling the check is refused" 1 "never calls scratch_git_unchanged" <<'EOF'
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
EOF
plant "a check whose result is discarded (|| true) is refused" 1 "never calls scratch_git_unchanged" <<'EOF'
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
scratch_git_unchanged || true
EOF
plant "a bare check call is refused" 1 "never calls scratch_git_unchanged" <<'EOF'
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
scratch_git_unchanged
[ "$fails" -eq 0 ]
EOF
plant "an indented check inside a function is refused" 1 "never calls scratch_git_unchanged" <<'EOF'
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
end() {
  scratch_git_unchanged || fails=$((fails + 1))
}
[ "$fails" -eq 0 ]
EOF
plant "a counter no later line reads is refused" 1 "which no later line reads" <<'EOF'
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
scratch_git_unchanged || junk=$((junk + 1))
[ "$fails" -eq 0 ]
EOF
# Process substitution, not a pipe: a piped plant runs in a subshell and its failure would not count.
plant "a check after the script exits is refused" 1 "after the script exits" < <(printf '%s\n' \
  'source "$here/scratch-git.sh" || exit 1' 'git init -q "$tmp"' 'exit 0' \
  'scratch_git_unchanged || fails=$((fails + 1))' '[ "$fails" -eq 0 ]')
plant "a source line continued onto a second line is read" 0 "" <<'EOF'
source \
  "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ]
EOF
plant "a comment ending in a backslash does not hide the next git line" 1 "starts git without sourcing" <<'EOF'
# usage: bash x.test.sh \
git init -q "$tmp"
EOF
plant "an escaped \\\\ at a line's end does not hide a column-0 exit" 1 "after the script exits" < <(printf '%s\n' \
  'source "$here/scratch-git.sh" || exit 1' 'git init -q "$tmp"' 'echo bye \\' 'exit 0' \
  'scratch_git_unchanged || fails=$((fails + 1))' '[ "$fails" -eq 0 ]')
plant "a test that sources, starts git and then checks passes" 0 "" <<'EOF'
# git in a comment is not a git line
source "$here/scratch-git.sh" || exit 1
git init -q "$tmp"
scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] && echo ok
EOF
plant "a test with no git line needs nothing" 0 "" <<'EOF'
node "$guard" .github/x
EOF
out="$(coverage "$root" 2>&1)"
if [ $? -eq 0 ]; then ok "coverage: every guards:test entry that starts git uses the helper"
else no "coverage: guards:test entries that start git without the helper"$'\n'"$out"; fi

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] && echo "scratch-git self-test: all passed" || exit 1
