#!/usr/bin/env bash
# Self-test for check-no-symlinks.mjs: throwaway git repos, one per case. Offline only.
# scratch-git.sh removes every inherited GIT_* variable first (a hook exports GIT_DIR: docs/lessons.md),
# ignores global and system config, and checks this repository unchanged at the end.
#
#   bash .github/scripts/check-no-symlinks.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

here="$(cd "$(dirname "$0")" && pwd)"
guard="$here/check-no-symlinks.mjs"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0

# fresh: an empty repo at $tmp/r holding one regular file, committed
fresh() {
  rm -rf "$tmp/r" && mkdir -p "$tmp/r" && git -C "$tmp/r" init -q
  printf 'x\n' >"$tmp/r/a.txt"
  git -C "$tmp/r" add a.txt
  git -C "$tmp/r" -c user.email=t@t -c user.name=t commit -qm t
}
commit() { git -C "$tmp/r" -c user.email=t@t -c user.name=t commit -qm t; }
# must <cmd…>: a fixture step that fails stops the suite, so a pass case cannot pass on a broken setup
must() { "$@" || { printf '✗ fixture setup failed: %s\n' "$*"; exit 1; }; }

# expect <name> <exit> <text-or-empty> [<absent-text>]: runs the guard in $tmp/r
expect() {
  out="$(cd "$tmp/r" && node "$guard" 2>&1)"
  code=$?
  if [ "$code" -ne "$2" ] || { [ -n "$3" ] && ! grep -qF -- "$3" <<<"$out"; } ||
    { [ -n "${4:-}" ] && grep -qF -- "$4" <<<"$out"; }; then
    printf '✗ %s: want exit %s + "%s", got %s\n%s\n' "$1" "$2" "$3" "$code" "$out"
    fails=$((fails + 1))
  else printf '✓ %s\n' "$1"; fi
}

# --- pass ---
fresh
printf '#!/bin/sh\n' >"$tmp/r/run.sh" && must chmod +x "$tmp/r/run.sh"
must git -C "$tmp/r" add run.sh && must commit
must grep -q '^100755 ' <<<"$(git -C "$tmp/r" ls-files --stage -- run.sh)"
expect "regular and executable files pass" 0 "no symbolic links"

fresh
must ln -s a.txt "$tmp/r/untracked-link" && must test -L "$tmp/r/untracked-link"
expect "an untracked link is not in the index" 0 ""

# --- fail ---
fresh
mkdir -p "$tmp/r/packages/db" "$tmp/r/docs"
printf 'code\n' >"$tmp/r/docs/x.ts"
ln -s ../../docs/x.ts "$tmp/r/packages/db/x.ts"
git -C "$tmp/r" add -A && commit
expect "a committed link fails and is named" 1 '"packages/db/x.ts"' '"docs/x.ts"'

fresh
ln -s a.txt "$tmp/r/staged-link"
git -C "$tmp/r" add staged-link
expect "a staged, uncommitted link fails" 1 '"staged-link"'

fresh
ln -s a.txt "$tmp/r/new
line"
git -C "$tmp/r" add -A && commit
expect "a link whose path holds a newline is named whole" 1 '"new\nline"'

fresh
ln -s a.txt "$tmp/r/one link" && ln -s a.txt "$tmp/r/two	link"
git -C "$tmp/r" add -A && commit
expect "two links, with a space and a tab, are both named" 1 '"one link"'
expect "  … the second" 1 '"two\tlink"'

# git stores a path as bytes. Two that differ only by a byte that is not valid UTF-8 both decode to
# "bad�", so a list read as text names one of them; read as bytes, each is named, distinctly.
# The index alone holds them (update-index): APFS refuses such a name on disk.
fresh
blob="$(printf 'a.txt' | git -C "$tmp/r" hash-object -w --stdin)"
must git -C "$tmp/r" update-index --add --cacheinfo "120000,$blob,$(printf 'bad\377')"
must git -C "$tmp/r" update-index --add --cacheinfo "120000,$blob,$(printf 'bad\376')"
must test "$(git -C "$tmp/r" ls-files --stage | wc -l | tr -d ' ')" -eq 3
expect "two links differing only by an invalid UTF-8 byte are both named" 1 '"bad\xff"'
expect "  … the second" 1 '"bad\xfe"'

# A link removed from the working tree but still in the index is still tracked.
fresh
ln -s a.txt "$tmp/r/gone" && git -C "$tmp/r" add gone && commit && must rm "$tmp/r/gone"
expect "a committed link deleted only from disk still fails" 1 '"gone"'

# The index is the source, not the disk: a link recorded with a regular file in its place on disk.
fresh
blob="$(printf 'a.txt' | git -C "$tmp/r" hash-object -w --stdin)"
git -C "$tmp/r" update-index --add --cacheinfo "120000,$blob,b-indexed"
printf 'plain\n' >"$tmp/r/b-indexed"
expect "a link in the index with a regular file on disk fails" 1 '"b-indexed"'

# From a subdirectory, git ls-files would list only that subtree without ':/'.
fresh
mkdir -p "$tmp/r/sub" && printf 'x\n' >"$tmp/r/sub/s.txt"
ln -s a.txt "$tmp/r/top-link"
git -C "$tmp/r" add -A && commit
out="$(cd "$tmp/r/sub" && node "$guard" 2>&1)"
code=$?
if [ "$code" -eq 1 ] && grep -qF '"top-link"' <<<"$out"; then
  printf '✓ run from a subdirectory, a link elsewhere fails\n'
else printf '✗ from a subdirectory: want exit 1 + "top-link", got %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi

# A link-versus-link merge conflict leaves stages 1-3, all mode 120000: one link, named once.
fresh
ln -s a.txt "$tmp/r/l" && git -C "$tmp/r" add l && commit
base="$(git -C "$tmp/r" symbolic-ref --short HEAD)"
git -C "$tmp/r" branch -q other
printf 'b\n' >"$tmp/r/b.txt" && ln -sfn b.txt "$tmp/r/l" && git -C "$tmp/r" add -A && commit
git -C "$tmp/r" checkout -q other
printf 'c\n' >"$tmp/r/c.txt" && ln -sfn c.txt "$tmp/r/l" && git -C "$tmp/r" add -A && commit
git -C "$tmp/r" -c user.email=t@t -c user.name=t merge -q "$base" >/dev/null 2>&1 # conflicts: exit 1
out="$(cd "$tmp/r" && node "$guard" 2>&1)"
code=$?
stages="$(git -C "$tmp/r" ls-files --stage -- l | wc -l | tr -d ' ')"
if [ "$stages" -eq 3 ] && [ "$code" -eq 1 ] && [ "$(grep -c '^  "l"$' <<<"$out")" -eq 1 ]; then
  printf '✓ a conflicted link (3 stages) fails and is named once\n'
else printf '✗ conflicted link: want 3 stages, exit 1, "l" once; got %s stages, exit %s\n%s\n' "$stages" "$code" "$out"; fails=$((fails + 1)); fi

# A pathspec mode from the environment cannot narrow the listing to nothing.
fresh
ln -s a.txt "$tmp/r/env-link" && git -C "$tmp/r" add env-link && commit
out="$(cd "$tmp/r" && GIT_LITERAL_PATHSPECS=1 node "$guard" 2>&1)"
code=$?
if [ "$code" -eq 1 ] && grep -qF '"env-link"' <<<"$out"; then printf '✓ GIT_LITERAL_PATHSPECS=1 still finds the link\n'
else printf '✗ GIT_LITERAL_PATHSPECS: want exit 1, got %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi

# --- fails closed ---
out="$(cd "$tmp/r" && GIT_INDEX_FILE="$tmp/no-such-index" node "$guard" 2>&1)"
code=$?
if [ "$code" -eq 2 ]; then printf '✓ an index that lists nothing (missing GIT_INDEX_FILE) exits 2, never 0\n'
else printf '✗ missing GIT_INDEX_FILE: want exit 2, got %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi

rm -rf "$tmp/r" && mkdir -p "$tmp/r" && git -C "$tmp/r" init -q
expect "a repository that tracks nothing exits 2" 2 "any tracked file"

mkdir -p "$tmp/nogit"
out="$(cd "$tmp/nogit" && GIT_CEILING_DIRECTORIES="$tmp" node "$guard" 2>&1)"
code=$?
if [ "$code" -eq 2 ]; then printf '✓ outside a repo exits 2, never 0\n'
else printf '✗ outside a repo: want exit 2, got %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi

scratch_git_unchanged || fails=$((fails + 1))

if [ "$fails" -ne 0 ]; then echo "check-no-symlinks self-test: $fails failure(s)"; exit 1; fi
echo "check-no-symlinks self-test: all passed"
