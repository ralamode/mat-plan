# shellcheck shell=bash
# Shared by verifier-detect.sh, verifier-reread.sh and run-base-verifiers.sh (verifiers.yml).
# Sourced, never executed. Plan: docs/plans/dx-verifier-integrity.md. Self-test: run-base-verifiers.test.sh.
#
# The pull request's tree is DATA here: it is fetched into its own repository, `pr/`, and only read
# with git and with main's copy of each checker. These functions harden git for a hostile tree, find
# the PR's base without trusting the event, read its head and labels live, and open the stop-commands
# window that every printed line from the PR goes inside.
#
# Inputs (env, set by verifiers.yml from main's copy; never interpolated into a `run:` line):
#   GITHUB_REPOSITORY, PR_NUMBER, PR_HEAD_SHA, GH_TOKEN, RUNNER_TEMP, GITHUB_OUTPUT
# Test seams (the self-test only; the workflow sets none of them):
#   VERIFIER_REMOTE       the remote to fetch from (default: the repository on github.com)
#   VERIFIER_GH           the gh binary (default: gh)
#   VERIFIER_RETRY_SLEEP  seconds between merge-ref fetches (default: 5)

# The skip labels. The literals mirror SKIP_LABEL in check-feature-guides.mjs and
# check-status-touched.mjs; run-base-verifiers.test.sh pins all three.
VERIFIER_SKIP_FEATURE_MAP_LABEL='docs-skip-feature-map'
VERIFIER_SKIP_CHANGELOG_LABEL='docs-skip-changelog'

verifier_fail() {
  echo "verifiers: $*" >&2
  exit 1
}

# Git for a hostile tree. Called before `pr/` exists, and never on the actions/checkout step (that
# step checks out main's own copy, and its global-config writes need a writable global file).
#  - no system or user config: a runner's `filter.lfs` (or anything else) is never applied;
#  - core.symlinks=false: a PR symlink is checked out as a file holding its target's path, so a
#    checker that reads it reads that text, never a runner file it points at;
#  - core.quotePath=false: paths print as they are (the diff itself uses -z);
#  - core.hooksPath=/dev/null: `pr/` is our own fresh repository, but no hook runs regardless;
#  - core.attributesFile and core.excludesFile=/dev/null: no $XDG_CONFIG_HOME/git file either;
#  - safe.bareRepository=explicit: a bare repository inside the PR's tree is never used.
# attr.tree is NOT set here: it needs the base, so verifier_checkout_pr sets it, before the checkout.
verifier_git_env() {
  local v version
  for v in $(env | sed -n 's/^\(GIT_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done
  GIT_CONFIG_GLOBAL="$(mktemp "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/verifier-gitconfig.XXXXXX")" ||
    verifier_fail "cannot create an empty global git config"
  export GIT_CONFIG_GLOBAL GIT_CONFIG_NOSYSTEM=1 GIT_LFS_SKIP_SMUDGE=1 GIT_TERMINAL_PROMPT=0
  export GIT_CONFIG_COUNT=6 \
    GIT_CONFIG_KEY_0=core.symlinks GIT_CONFIG_VALUE_0=false \
    GIT_CONFIG_KEY_1=core.quotePath GIT_CONFIG_VALUE_1=false \
    GIT_CONFIG_KEY_2=core.hooksPath GIT_CONFIG_VALUE_2=/dev/null \
    GIT_CONFIG_KEY_3=core.attributesFile GIT_CONFIG_VALUE_3=/dev/null \
    GIT_CONFIG_KEY_4=core.excludesFile GIT_CONFIG_VALUE_4=/dev/null \
    GIT_CONFIG_KEY_5=safe.bareRepository GIT_CONFIG_VALUE_5=explicit
  # attr.tree (read the attributes from the base, not the PR's .gitattributes) needs git 2.43 (RelNotes 2.43.0).
  version="$(git version | sed -n 's/^git version \([0-9][0-9]*\)\.\([0-9][0-9]*\).*/\1 \2/p')"
  [ -n "$version" ] || verifier_fail "cannot read the git version"
  set -- $version
  { [ "$1" -gt 2 ] || { [ "$1" -eq 2 ] && [ "$2" -ge 43 ]; }; } ||
    verifier_fail "git $1.$2 is older than 2.43, which attr.tree needs"
  # `git` and `node` are found on PATH while the cwd is pr/: no relative or empty entry may reach it.
  case ":$PATH:" in *::* | *:[!/]*) verifier_fail "PATH has an empty or relative entry" ;; esac
}

# Validate the inputs every script needs. Values only ever reach git or gh as arguments.
verifier_inputs() {
  [[ "${GITHUB_REPOSITORY:-}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || verifier_fail "GITHUB_REPOSITORY is not owner/name"
  [[ "${PR_NUMBER:-}" =~ ^[1-9][0-9]*$ ]] || verifier_fail "PR_NUMBER is not a number"
  [[ "${PR_HEAD_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || verifier_fail "PR_HEAD_SHA is not 40 hex"
}

# A random stop-commands window: nothing printed between open and close can issue a workflow command
# (a file name or a line from the PR that reads `::error::` or `::add-mask::`). The scripts open it
# first, with stderr joined to stdout, so git's own messages about the PR's paths are inside it too;
# close is idempotent, so an EXIT trap can call it after an explicit close.
VERIFIER_TOKEN=''
verifier_window_open() {
  local token
  token="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
  [[ "$token" =~ ^[0-9a-f]{32}$ ]] || { echo "verifiers: cannot draw a window token" >&2; exit 1; }
  VERIFIER_TOKEN="$token"
  echo "::stop-commands::$VERIFIER_TOKEN"
}
verifier_window_close() {
  [ -n "$VERIFIER_TOKEN" ] || return 0
  echo "::$VERIFIER_TOKEN::"
  VERIFIER_TOKEN=''
}

# The PR as it is NOW, through the API (never the event payload, which a re-run replays):
# prints `<head sha> <skip feature map> <skip changelog> <mergeable>`, each skip the literal true or
# false, mergeable true, false or null (GitHub still computing).
# Label names never print: jq compares them with the two literals and emits booleans only.
verifier_pr_state() {
  local json state
  json="$("${VERIFIER_GH:-gh}" api "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER")" ||
    verifier_fail "could not read pulls/$PR_NUMBER"
  state="$(printf '%s' "$json" | jq -r \
    --arg fm "$VERIFIER_SKIP_FEATURE_MAP_LABEL" --arg cl "$VERIFIER_SKIP_CHANGELOG_LABEL" \
    '[.head.sha, any(.labels[]?; .name == $fm), any(.labels[]?; .name == $cl), .mergeable] | map(tostring) | join(" ")')" ||
    verifier_fail "could not parse pulls/$PR_NUMBER"
  [[ "$state" =~ ^[0-9a-f]{40}\ (true|false)\ (true|false)\ (true|false|null)$ ]] ||
    verifier_fail "unexpected PR state from the API"
  printf '%s' "$state"
}

# Build `pr/` (the directory in $1): a fresh repository holding the PR's merge ref and main, with
# full history, checked out at the merge ref. Sets VERIFIER_BASE to the merge ref's first parent,
# the main it was built from. Never falls back to the head ref: GitHub builds the merge ref
# asynchronously, so up to six fetches over ~30 s wait for one whose second parent is the event's
# head, then return 3: the caller decides (detect asks the API why; the runner fails). Any other
# failure exits.
VERIFIER_BASE=''
verifier_checkout_pr() {
  local dir="$1" remote attempt merge2='' base
  remote="${VERIFIER_REMOTE:-https://github.com/$GITHUB_REPOSITORY.git}"
  [ ! -e "$dir" ] || verifier_fail "$dir already exists"
  git init -q "$dir" || verifier_fail "git init failed"
  git -C "$dir" remote add origin "$remote" || verifier_fail "git remote add failed"
  for attempt in 1 2 3 4 5 6; do
    if git -C "$dir" fetch -q --no-tags origin \
      "+refs/pull/$PR_NUMBER/merge:refs/remotes/pr/merge" "+refs/heads/main:refs/remotes/origin/main"; then
      merge2="$(git -C "$dir" rev-parse -q --verify 'refs/remotes/pr/merge^2' || true)"
      [ "$merge2" = "$PR_HEAD_SHA" ] && break
    fi
    [ "$attempt" -lt 6 ] && sleep "${VERIFIER_RETRY_SLEEP:-5}"
  done
  if [ "$merge2" != "$PR_HEAD_SHA" ]; then
    echo "verifiers: refs/pull/$PR_NUMBER/merge is not built on head $PR_HEAD_SHA (second parent: ${merge2:-none})"
    return 3
  fi
  [ "$(git -C "$dir" rev-parse --is-shallow-repository)" = false ] || verifier_fail "$dir is shallow"
  base="$(git -C "$dir" rev-parse 'refs/remotes/pr/merge^1')"
  [[ "$base" =~ ^[0-9a-f]{40}$ ]] || verifier_fail "the merge ref's first parent is not 40 hex"
  git -C "$dir" merge-base --is-ancestor "$base" refs/remotes/origin/main ||
    verifier_fail "the merge ref's base $base is not on main"
  # Attributes from the base, never the PR's .gitattributes, and set BEFORE the checkout: the PR's
  # `eol`/`text`/`working-tree-encoding` would otherwise shape the files the checkers read, and a
  # `-diff` would hide lines from hold-the-bar. An empty or wrong value silently falls back to the
  # work tree, so it is read back first.
  git -C "$dir" config attr.tree "$base"
  [ "$(git -C "$dir" config --get attr.tree)" = "$base" ] || verifier_fail "attr.tree is not the base"
  git -C "$dir" checkout -q --detach refs/remotes/pr/merge || verifier_fail "checkout of the merge ref failed"
  [ "$(git -C "$dir" rev-parse 'HEAD^1')" = "$base" ] || verifier_fail "HEAD^1 is not the base after checkout"
  VERIFIER_BASE="$base"
}
