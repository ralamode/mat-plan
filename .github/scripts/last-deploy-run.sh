#!/usr/bin/env bash
# CD5: the code in production is tested against each new migration, before it merges
# (docs/plans/beta1-g2-cd5-last-deploy-run.md). A migration reaches production before the code written
# with it, so for some minutes, or for as long as a rollback lasts, the last deploy runs on the new schema.
#
#   bash .github/scripts/last-deploy-run.sh ci <base-worktree>
#       What ci.yml's `migrate-upgrade` runs. First `selftest`. Then `run` when this checkout adds a
#       migration, and `probe-table` when it touches packages/db or this script.
#   … run <base-worktree>
#       Swap this checkout's migrations into the base, then the BASE's own db:verify, race cases and
#       PGlite test files. By hand: the runbook, "Before a migration merges".
#   … selftest <base-worktree>
#       A migration that breaks every old insert into `profiles` must turn the base's db:verify red.
#   … probe-table
#       An unknown table with a key into every known one must leave THIS checkout's db:verify green.
#
# <base-worktree>: a checkout of the older commit with its packages installed. Its migrations are
# replaced in place and restored on exit, so a tree with changes there is refused, and so are a folder
# that isn't a git checkout and a run outside CI without --local. The race cases need DATABASE_URL, a throwaway Postgres.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/../.." && pwd -P)"
MIGRATIONS=packages/db/migrations
EXCEPTIONS="$HERE/packages/db/scripts/last-deploy"
WORK="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/last-deploy.XXXXXX")"
EDITED=()

say() { echo "▸ last-deploy: $1"; }
fail() {
  echo "::error::last-deploy: $1"
  exit 1
}
restore() {
  local dir
  for dir in ${EDITED[@]+"${EDITED[@]}"}; do
    git -C "$dir" checkout -q -- "$MIGRATIONS"
    git -C "$dir" clean -fdq -- "$MIGRATIONS"
  done
  rm -rf "$WORK"
}
trap restore EXIT

# Before a checkout's migrations are edited in place: CI or --local, and nothing there to lose. `restore`
# brings back only what this checkout has committed, so anything else there refuses, and so does a folder
# git can't answer for: no checkout, a copy inside another one, an edit git was told not to report, or a
# restore that doesn't work now.
edit_in_place() {
  local dir="$1" top changes files
  [ "${GITHUB_ACTIONS:-}" = true ] || [ "$LOCAL" = true ] ||
    fail "edits $dir in place; run it in CI, or pass --local"
  [ -d "$dir/$MIGRATIONS" ] || fail "$dir is not a checkout with $MIGRATIONS"
  top="$(git -C "$dir" rev-parse --show-toplevel)" && [ "$top" -ef "$dir" ] ||
    fail "$dir is not the root of a git checkout, so its migrations could not be restored; refusing to replace them"
  changes="$(git -C "$dir" status --porcelain --untracked-files=normal --ignored -- "$MIGRATIONS")" ||
    fail "git status failed in $dir; refusing to replace its migrations"
  [ -z "$changes" ] ||
    fail "$dir has changes or ignored files under $MIGRATIONS; refusing to replace them"
  # assume-unchanged (a lower-case letter) and skip-worktree (S).
  files="$(git -C "$dir" ls-files -v -- "$MIGRATIONS")" ||
    fail "git ls-files failed in $dir; refusing to replace its migrations"
  ! LC_ALL=C grep '^[a-zS]' <<<"$files" >&2 ||
    fail "git was told not to report changes to these files in $dir; refusing to replace them"
  git -C "$dir" checkout -q -- "$MIGRATIONS" ||
    fail "git can't restore $MIGRATIONS in $dir; refusing to replace them"
  EDITED+=("$dir")
}

# tags <migrations dir>: the journal's tags, one a line, in order.
tags() { node -p 'require(process.argv[1]).entries.map((e) => e.tag).join("\n")' "$1/meta/_journal.json"; }

# swap <base> <migrations dir>: the base's migrations become that directory's, proved, not assumed. A
# swap that did nothing would test the old code on its own schema, and be green.
swap() {
  local base="$1" from="$2" last tag
  last="$(tags "$from" | tail -n 1)"
  if tags "$base/$MIGRATIONS" | grep -qxF -- "$last"; then
    fail "the newest migration, $last, is already in the base: nothing new to test"
  fi
  rm -rf "${base:?}/$MIGRATIONS"
  cp -R "$from" "$base/$MIGRATIONS"
  diff -r "$from" "$base/$MIGRATIONS" >/dev/null || fail "the base's migrations are not the new ones after the swap"
  # Ignored files copied in with them go now, while every file there is a copy: `restore` leaves ignored
  # files alone, because by then one could be somebody's own.
  git -C "$base" clean -fdXq -- "$MIGRATIONS"
  for tag in $(tags "$from"); do
    [ -e "$base/$MIGRATIONS/$tag.sql" ] || fail "git ignores $tag.sql in the base, so it can't be tested there"
  done
}

# add_migration <migrations dir> <tag> <sql>: a file and its journal entry, newer than every other.
add_migration() {
  printf '%s\n' "$3" >"$1/$2.sql"
  node -e '
    const fs = require("node:fs");
    const [file, tag] = process.argv.slice(1);
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    const when = Math.max(...j.entries.map((e) => e.when)) + 1;
    j.entries.push({ idx: j.entries.length, version: "7", when, tag, breakpoints: true });
    fs.writeFileSync(file, JSON.stringify(j, null, 2) + "\n");
  ' "$1/meta/_journal.json" "$2"
}

# verify <checkout> <log> [exceptions file]: that checkout's proofs, on whatever migrations it holds.
# The database is in this process, so the job's DATABASE_URL is kept from it, as in `quality`.
verify() {
  (cd "$1" && env -u DATABASE_URL -u DATABASE_URL_UNPOOLED \
    pnpm --filter @mat-plan/db db:verify --last-deploy ${3:+"$3"}) >"$2" 2>&1
}

# The migrations this checkout has and the base does not.
new_tags() {
  comm -13 <(tags "$1/$MIGRATIONS" | sort) <(tags "$HERE/$MIGRATIONS" | sort)
}

# exceptions_file <new tags>: the new migrations' file, or nothing. An older migration's file is spent and
# is not read; a file for no migration at all is a mistake. A PR has one new migration; a run by hand on
# an older production can have more, and their files become one.
exceptions_file() {
  local file tag found=()
  for file in "$EXCEPTIONS"/*.json; do
    [ -e "$file" ] || continue
    tag="$(basename "$file" .json)"
    tags "$HERE/$MIGRATIONS" | grep -qxF -- "$tag" || { echo "$file names no migration in the journal" >&2; return 1; }
    grep -qxF -- "$tag" <<<"$1" || continue
    found+=("$file")
  done
  case "${#found[@]}" in
    0) ;;
    1) printf '%s' "${found[0]}" ;;
    *)
      node -p 'JSON.stringify(process.argv.slice(1).flatMap((f) => JSON.parse(require("node:fs").readFileSync(f, "utf8"))))' \
        "${found[@]}" >"$WORK/exceptions.json" || return 1
      printf '%s' "$WORK/exceptions.json"
      ;;
  esac
}

# pglite_tests <base>: the test files that migrate a PGlite, found in the base and not listed here.
pglite_tests() {
  git -C "$1" grep -lE 'migratePglite|createPglite|pglite/migrator' -- '*.test.ts' || true
}

# vitest_run <base> <log>: those files. Vitest ignores a name that matches no file and exits 0, so its
# report has to name every one of them, each with a test that passed: a skipped test is in it too.
vitest_run() {
  local base="$1" log="$2" files=() file report="$WORK/vitest.json"
  while IFS= read -r file; do files+=("$base/$file"); done < <(pglite_tests "$base")
  [ "${#files[@]}" -gt 0 ] || { echo "found no test file that migrates a PGlite" >"$log"; return 1; }
  (cd "$base" && env -u DATABASE_URL -u DATABASE_URL_UNPOOLED pnpm --filter web exec vitest run "${files[@]}" \
    --reporter=default --reporter=json --outputFile.json="$report") >"$log" 2>&1 || return 1
  node -e '
    const [report, ...files] = process.argv.slice(1);
    const { testResults } = JSON.parse(require("node:fs").readFileSync(report, "utf8"));
    const ran = new Set(testResults.filter((r) => r.assertionResults.some((a) => a.status === "passed")).map((r) => r.name));
    const missing = files.filter((f) => !ran.has(f));
    if (missing.length > 0) { console.log("did not run: " + missing.join(", ")); process.exit(1); }
  ' "$report" "${files[@]}" >>"$log" 2>&1
}

races() { (cd "$1" && pnpm --filter @mat-plan/db db:concurrency) >"$2" 2>&1; }

run() {
  local base="$1" new file failed=() suite log
  new="$(new_tags "$base")"
  [ -n "$new" ] || fail "this checkout has no migration that the base lacks"
  file="$(exceptions_file "$new" 2>"$WORK/why")" || fail "$(cat "$WORK/why")"
  say "code of $(git -C "$base" rev-parse --short HEAD) on $(paste -sd' ' - <<<"$new")${file:+, with the exceptions in $(basename "$file")}"
  edit_in_place "$base"
  swap "$base" "$HERE/$MIGRATIONS"

  for suite in verify races vitest_run; do
    log="$WORK/$suite.log"
    if "$suite" "$base" "$log" "$([ "$suite" = verify ] && printf '%s' "$file")"; then
      echo "✓ last-deploy: $suite passes"
    else
      failed+=("$suite")
      echo "✗ last-deploy: $suite fails:"
      tail -n 60 "$log"
    fi
    # What was left out or accepted, on the checks page as well as here.
    sed -n 's/^last-deploy: /::warning::last-deploy: /p' "$log"
  done
  [ "${#failed[@]}" -eq 0 ] || fail "the code in production breaks on this migration (${failed[*]}). \
Fix the migration, or see packages/db/scripts/last-deploy/README.md"
}

selftest() {
  local base="$1" log="$WORK/selftest.log"
  cp -R "$base/$MIGRATIONS" "$WORK/broken"
  add_migration "$WORK/broken" 9999_last_deploy_selftest \
    'ALTER TABLE "profiles" ADD COLUMN "last_deploy_probe" text NOT NULL;'
  edit_in_place "$base"
  swap "$base" "$WORK/broken"
  if verify "$base" "$log"; then
    tail -n 5 "$log"
    fail "self-test: the old proofs passed on a migration that refuses every old insert"
  fi
  # The first thing the proofs do is seed, and their message names the refused insert, not the column.
  grep -q 'Failed query: insert into "profiles"' "$log" ||
    { tail -n 40 "$log"; fail "self-test: the old proofs failed, but not on an insert into profiles"; }
  # Back to the base's own migrations, for the real run.
  git -C "$base" checkout -q -- "$MIGRATIONS"
  git -C "$base" clean -fdq -- "$MIGRATIONS"
  EDITED=()
  echo "✓ last-deploy: a migration that breaks the old code turns this red"
}

probe_table() {
  local log="$WORK/probe.log" ddl
  edit_in_place "$HERE"
  ddl="$(cd "$HERE" && pnpm --filter @mat-plan/db exec tsx scripts/last-deploy/probe-table.ts)"
  add_migration "$HERE/$MIGRATIONS" 9999_last_deploy_probe_table "$ddl"
  verify "$HERE" "$log" || {
    tail -n 40 "$log"
    fail "a proof that lists tables or keys counts one this code does not know. Pass its rows through \
knownRows (packages/db/scripts/verify/last-deploy.ts)"
  }
  grep -q '^last-deploy: table last_deploy_probe is new to this code' "$log" ||
    fail "the planted table was never met: the probe proved nothing"
  echo "✓ last-deploy: every proof that lists tables leaves out one it cannot know"
}

LOCAL=false
ARGS=()
for arg in "$@"; do
  if [ "$arg" = --local ]; then LOCAL=true; else ARGS+=("$arg"); fi
done
set -- ${ARGS[@]+"${ARGS[@]}"}
MODE="${1:-}"
if [ "$MODE" != probe-table ]; then
  BASE="$(cd "${2:?usage: last-deploy-run.sh ci|run|selftest <base-worktree> | probe-table [--local]}" && pwd -P)"
fi

case "$MODE" in
  run) run "$BASE" ;;
  selftest) selftest "$BASE" ;;
  probe-table) probe_table ;;
  ci)
    selftest "$BASE"
    if [ -n "$(new_tags "$BASE")" ]; then
      run "$BASE"
    fi
    if ! git -C "$HERE" diff --quiet "$(git -C "$BASE" rev-parse HEAD)" HEAD -- \
      packages/db .github/scripts/last-deploy-run.sh; then
      probe_table
    else
      echo "::notice::last-deploy: no new migration, and nothing in packages/db changed"
    fi
    ;;
  *) fail "unknown mode '$MODE'" ;;
esac
