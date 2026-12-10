# shellcheck shell=bash
# Sourced (never executed) by every guard self-test that starts git, before its first `git`:
#
#   source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1   # path relative to the test
#   …
#   scratch_git_unchanged || fails=$((fails + 1))   # column 0, after its last `git`, before any
#                                                   # column-0 `exit`; the counter is read later
#
# Why (docs/lessons.md, "A test that ran `git init` in a temp directory re-initialised THIS
# repository", #531): git exports GIT_DIR and its kin to a hook, and a child `git` obeys those over the
# folder it starts in. A self-test run from a hook then initialises, stages and commits into the real
# repository. This removes every inherited GIT_* variable, ignores global and system config, and
# watches both this checkout and any inherited git directory and index: the end check compares their
# HEAD, branch, local core.*/user.* config and staged entries. It is a backstop: other refs, the stash
# and work-tree files are not watched; removing every GIT_* is what protects the repository. Plan: docs/plans/td-selftest-git-env.md. Self-test:
# scratch-git.test.sh, which also fails a guards:test entry whose own text runs git (a bare `git`, a
# path ending in /git, or a ${NAME:-git} expansion) but does not source this file first and call the
# check last, as above (a git started by a script it runs is not seen). A caller that exports its own
# GIT_INDEX_FILE after sourcing would leak it into the end check's reads; none does.
#
# Bash 3.2 (macOS's /bin/bash): no arrays, since an empty one fails under `set -u` there. Every name
# here starts with _scratch_git_, so a caller's own `repo`, `v` or `head_before` is never read or
# overwritten. SCRATCH_GIT_WATCH replaces this checkout as the watched repository; only the self-test
# sets it.

# 1. What a hook handed down, captured before it is removed (relative paths are against the cwd).
_scratch_git_abs() { case "$1" in /*) printf '%s' "$1" ;; *) printf '%s/%s' "$PWD" "$1" ;; esac; }
_scratch_git_inh_dir=""
_scratch_git_inh_index=""
_scratch_git_ci="${CI:-}" # read now: a caller may unset CI later (mutations.test.sh does)
[ -n "${GIT_DIR:-}" ] && _scratch_git_inh_dir="$(_scratch_git_abs "$GIT_DIR")"
[ -n "${GIT_INDEX_FILE:-}" ] && _scratch_git_inh_index="$(_scratch_git_abs "$GIT_INDEX_FILE")"

# 2. No inherited GIT_*, and no global, system or default user-level config.
for _scratch_git_v in $(env | sed -n 's/^\(GIT_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$_scratch_git_v"; done
unset _scratch_git_v
# GIT_CONFIG_GLOBAL=/dev/null does not stop git reading $XDG_CONFIG_HOME/git/ignore and attributes.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_COUNT=2 \
  GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null \
  GIT_CONFIG_KEY_1=core.attributesFile GIT_CONFIG_VALUE_1=/dev/null

# 3. What is watched: this checkout (resolved once, now, from this file's folder) and the inherited
# git directory, each by its absolute git directory, read back through it, never re-resolved.
# _scratch_git_print <git-dir> [index-file]: HEAD, its branch, the local core.*/user.* config and the
# staged entries' checksum. Fails when the git directory cannot be read. Every git runs from / (_scratch_git_g), so a
# caller that ends in a folder it deleted still reads.
_scratch_git_print() {
  local gd="$1" ix="${2:-}" head sym cfg idx
  _scratch_git_g() { git -C / --git-dir="$gd" "$@"; }
  _scratch_git_g rev-parse --git-dir >/dev/null 2>&1 || return 1
  head="$(_scratch_git_g rev-parse -q --verify HEAD 2>/dev/null)" || head="(no commit)"
  sym="$(_scratch_git_g symbolic-ref -q HEAD 2>/dev/null)" || sym="(detached)"
  cfg="$(_scratch_git_g config --local --get-regexp '^(core|user)\.' 2>/dev/null)"
  if [ -n "$ix" ]; then
    idx="$(GIT_INDEX_FILE="$ix" _scratch_git_g ls-files -s 2>/dev/null)" || return 1
  else
    idx="$(_scratch_git_g ls-files -s 2>/dev/null)" || return 1
  fi
  printf 'HEAD %s\nbranch %s\nindex %s\nconfig\n%s\n' "$head" "$sym" "$(printf '%s' "$idx" | cksum)" "$cfg"
}

if [ -n "${SCRATCH_GIT_WATCH:-}" ]; then
  _scratch_git_d1="$(git -C "$SCRATCH_GIT_WATCH" rev-parse --absolute-git-dir 2>/dev/null)" || _scratch_git_d1=""
else
  _scratch_git_d1="$(git -C "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" rev-parse --absolute-git-dir 2>/dev/null)" ||
    _scratch_git_d1=""
fi
_scratch_git_b1=""
[ -n "$_scratch_git_d1" ] && { _scratch_git_b1="$(_scratch_git_print "$_scratch_git_d1")" || _scratch_git_b1="(unreadable)"; }

# The inherited directory, when it is another one or comes with its own index (a pre-commit hook for
# `commit -a` hands down a temporary index, not .git/index).
_scratch_git_d2=""
_scratch_git_b2=""
if [ -n "$_scratch_git_inh_dir$_scratch_git_inh_index" ]; then
  _scratch_git_d2="${_scratch_git_inh_dir:-$_scratch_git_d1}"
  if [ -n "$_scratch_git_d2" ] && { [ "$_scratch_git_d2" != "$_scratch_git_d1" ] || [ -n "$_scratch_git_inh_index" ]; }; then
    _scratch_git_b2="$(_scratch_git_print "$_scratch_git_d2" "$_scratch_git_inh_index")" || _scratch_git_b2="(unreadable)"
  else
    _scratch_git_d2=""
  fi
fi

# 4. The end check. Prints one ✓, or each change with its before and after; returns 0 or 1.
_scratch_git_compare() { # <label> <git-dir> <index-file> <before>
  local now
  if [ "$4" = "(unreadable)" ]; then # a start that could not be read vouches for nothing
    printf '✗ %s could not be read when the run started: %s\n' "$1" "$2"
    return 1
  fi
  now="$(_scratch_git_print "$2" "$3")" || now="(unreadable)"
  [ "$now" = "$4" ] && return 0
  printf '✗ %s changed during this run (or you staged, committed or pulled in it meanwhile): %s\n--- before\n%s\n--- after\n%s\n' \
    "$1" "$2" "$4" "$now"
  return 1
}
scratch_git_unchanged() {
  local rc=0
  if [ -z "$_scratch_git_d1" ] && [ -z "$_scratch_git_d2" ]; then
    if [ "$_scratch_git_ci" = true ]; then
      echo "✗ no repository to watch, though CI always has a checkout: scratch-git.sh could not resolve it"
      return 1
    fi
    echo "– no repository to watch: this copy is not a git checkout"
    return 0
  fi
  if [ -n "$_scratch_git_d1" ]; then _scratch_git_compare "this checkout" "$_scratch_git_d1" "" "$_scratch_git_b1" || rc=1; fi
  if [ -n "$_scratch_git_d2" ]; then
    _scratch_git_compare "the inherited git directory" "$_scratch_git_d2" "$_scratch_git_inh_index" "$_scratch_git_b2" || rc=1
  fi
  [ "$rc" -eq 0 ] && echo "✓ the repositories this run could reach are unchanged"
  return "$rc"
}

# Callers source this with `|| exit 1`, so sourcing must return 0: keep this the last top-level command.
:
