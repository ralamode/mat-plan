#!/usr/bin/env bash
# Self-test for last-deploy-run.sh, with a stand-in `pnpm` for the three suites: what the script swaps,
# passes on, and refuses. That the suites themselves catch a real break is proved in CI, by its `selftest`.
#
#   bash .github/scripts/last-deploy-run.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

script="$(cd "$(dirname "$0")" && pwd)/last-deploy-run.sh"
tmp="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$tmp"' EXIT
fails=0
ok() { printf '✓ %s\n' "$1"; }
bad() { printf '✗ %s\n%s\n' "$1" "${2:-}"; fails=$((fails + 1)); }

# ── The stand-in: records what it was called with, and fails or misreports on request ───────────
mkdir -p "$tmp/bin"
cat >"$tmp/bin/pnpm" <<'STUB'
#!/usr/bin/env bash
echo "$PWD :: $* :: ${DATABASE_URL:-none}" >>"$STUB_LOG"
case "$*" in
  *probe-table.ts*) echo 'CREATE TABLE "last_deploy_probe" ();' ;;
  *db:verify*)
    ls packages/db/migrations/*.sql >>"$STUB_LOG"
    [ "${STUB:-}" != draft ] || echo mine >packages/db/migrations/9000_mine.local.sql
    [ "${STUB:-}" != keep-file ] || echo "file: $(cat "${*: -1}")" >>"$STUB_LOG"
    if [ -e packages/db/migrations/9999_last_deploy_selftest.sql ]; then
      case "${STUB:-}" in
        selftest-green) exit 0 ;;
        selftest-other) echo 'some other error'; exit 1 ;;
      esac
      echo 'Failed query: insert into "profiles"'; exit 1
    fi
    if [ -e packages/db/migrations/9999_last_deploy_probe_table.sql ] && [ "${STUB:-}" != probe-unmet ]; then
      echo 'last-deploy: table last_deploy_probe is new to this code, so the lists leave it out'
    fi
    echo 'last-deploy: a line for the checks page'
    [ "${STUB:-}" != verify ] ;;
  *db:concurrency*) [ "${STUB:-}" != races ] ;;
  *vitest*)
    report=''; files=()
    for arg in "$@"; do
      case "$arg" in --outputFile.json=*) report="${arg#*=}" ;; *.test.ts) files+=("$arg") ;; esac
    done
    [ "${STUB:-}" != dropped ] || unset 'files[0]'
    status=passed
    [ "${STUB:-}" != skipped ] || status=skipped
    { printf '{"testResults":['; sep=''
      for f in ${files[@]+"${files[@]}"}; do printf '%s{"name":"%s","assertionResults":[{"status":"skipped"},{"status":"%s"}]}' "$sep" "$f" "$status"; sep=,; status=passed; done
      printf ']}'; } >"$report"
    [ "${STUB:-}" != vitest ] ;;
esac
STUB
chmod +x "$tmp/bin/pnpm"

M=packages/db/migrations
X=packages/db/scripts/last-deploy
journal() { # journal <dir> <tag…>
  local dir="$1" i=0 sep='' tag
  shift
  { printf '{"entries":['
    for tag in "$@"; do
      printf '%s{"idx":%d,"when":%d,"tag":"%s"}' "$sep" "$i" "$((i + 1))" "$tag"; sep=,; i=$((i + 1))
      echo "-- $tag" >"$dir/$M/$tag.sql"
    done
    printf ']}\n'; } >"$dir/$M/meta/_journal.json"
}
# setup: a base with 0001 and a head that adds 0002, as two checkouts of one repository.
setup() {
  rm -rf "$tmp/head" "$tmp/base"
  mkdir -p "$tmp/head/$M/meta" "$tmp/head/$X" "$tmp/head/.github/scripts" "$tmp/head/packages/db/src"
  cp "$script" "$tmp/head/.github/scripts/"
  echo 'await migratePglite(db);' >"$tmp/head/packages/db/src/a.test.ts"
  echo 'createPglite();' >"$tmp/head/packages/db/src/b.test.ts"
  echo 'no database' >"$tmp/head/packages/db/src/c.test.ts"
  journal "$tmp/head" 0001_a
  git -C "$tmp/head" init -q -b main
  git -C "$tmp/head" config user.email t@t && git -C "$tmp/head" config user.name t
  git -C "$tmp/head" add -A && git -C "$tmp/head" commit -qm base
  git clone -q "$tmp/head" "$tmp/base"
  [ "${1:-}" = same ] || journal "$tmp/head" 0001_a 0002_b
  commit
}
commit() { git -C "$tmp/head" add -A && git -C "$tmp/head" commit -qm head --allow-empty; }
# go <stub mode> <args…> → out, code; $tmp/log is what the stand-in saw.
go() {
  local mode="$1"
  shift
  : >"$tmp/log"
  out="$(cd "$tmp/head" && PATH="$tmp/bin:$PATH" STUB="$mode" STUB_LOG="$tmp/log" GITHUB_ACTIONS="${CI_FLAG-true}" \
    DATABASE_URL=postgres://scratch bash .github/scripts/last-deploy-run.sh "$@" 2>&1)"
  code=$?
}
clean() { [ -z "$(git -C "$tmp/$1" status --porcelain)" ]; }
# red <name> <text>: the last run failed and said so.
red() { [ "$code" -ne 0 ] && grep -qF -- "$2" <<<"$out" && ok "$1" || bad "$1: exit $code" "$out"; }

# ── run ─────────────────────────────────────────────────────────────────────────────────────────
setup
go '' run "$tmp/base"
[ "$code" -eq 0 ] && grep -qF "$M/0002_b.sql" "$tmp/log" && grep -qF "$tmp/base :: --filter @mat-plan/db db:verify --last-deploy :: none" "$tmp/log" &&
  ok "the base's proofs run on the new migration, with no exceptions and no DATABASE_URL" || bad "run: exit $code" "$out$(cat "$tmp/log")"
grep -qF "$tmp/base :: --filter @mat-plan/db db:concurrency :: postgres://scratch" "$tmp/log" &&
  ok "the race cases run in the base, on the job's Postgres" || bad "races" "$(cat "$tmp/log")"
grep -F vitest "$tmp/log" | grep -F "$tmp/base/packages/db/src/a.test.ts $tmp/base/packages/db/src/b.test.ts" | grep -vqF c.test.ts &&
  ok "the test files that build a PGlite are found, and only those" || bad "vitest files" "$(cat "$tmp/log")"
grep -qF '::warning::last-deploy: a line for the checks page' <<<"$out" &&
  ok "what was left out is a warning on the checks page" || bad "warnings" "$out"
clean base && ok "the base's migrations are restored" || bad "restore" "$(git -C "$tmp/base" status --short)"

for suite in verify races vitest; do
  go "$suite" run "$tmp/base"
  red "$suite failing alone fails the job by name" "breaks on this migration ($([ "$suite" = vitest ] && echo vitest_run || echo "$suite"))"
  grep -qF db:concurrency "$tmp/log" && grep -qF vitest "$tmp/log" || bad "$suite: the later suites still run" "$(cat "$tmp/log")"
done
go dropped run "$tmp/base"
red "a test file that is not in the report fails" "did not run: $tmp/base/packages/db/src/a.test.ts"
go skipped run "$tmp/base"
red "a test file whose tests are all skipped fails" "did not run: $tmp/base/packages/db/src/a.test.ts"

git -C "$tmp/base" rm -q packages/db/src/a.test.ts packages/db/src/b.test.ts && git -C "$tmp/base" -c user.email=t@t -c user.name=t commit -qm none
go '' run "$tmp/base"
red "finding no test file fails" 'found no test file'

setup
echo x >"$tmp/base/$M/stray.sql"
go '' run "$tmp/base"
red "a base with changes is refused" 'refusing to replace them'
[ -e "$tmp/base/$M/stray.sql" ] && ok "and its file is left alone" || bad "the stray file is gone"

# Folders whose migrations git could not bring back: each is refused, by hand and in CI, with every file
# still there. `untouched <name> <folder> <text>` compares the folder with a copy taken before the run.
untouched() {
  local name="$1" dir="$2" text="$3" mode ci
  for mode in run selftest; do
    for ci in true ''; do
      rm -rf "$tmp/before" && cp -R "$dir/$M" "$tmp/before"
      CI_FLAG="$ci" go '' "$mode" "$dir" --local
      red "$name is refused ($mode, $([ -n "$ci" ] && echo in CI || echo by hand))" "$text"
      diff -r "$tmp/before" "$dir/$M" >/dev/null 2>&1 || bad "$name: its migrations changed ($mode)" "$(ls "$dir/$M" 2>&1)"
      [ ! -s "$tmp/log" ] || bad "$name: a suite ran" "$(cat "$tmp/log")"
    done
  done
}
setup
rm -rf "$tmp/copy" && cp -R "$tmp/base" "$tmp/copy" && rm -rf "$tmp/copy/.git"
echo mine >"$tmp/copy/$M/9000_mine.sql"
untouched "a folder that is not a git checkout" "$tmp/copy" 'is not the root of a git checkout'
# The outer checkout ignores the copy, so its `git status` answers, and says nothing.
echo 'copies/' >>"$tmp/base/.git/info/exclude" && mkdir "$tmp/base/copies" && mv "$tmp/copy" "$tmp/base/copies/inner"
[ -z "$(git -C "$tmp/base/copies/inner" status --porcelain)" ] || bad "the inner copy should look clean to git"
untouched "a copy inside another checkout" "$tmp/base/copies/inner" 'is not the root of a git checkout'
setup
echo '*.local.sql' >>"$tmp/base/.git/info/exclude" && echo mine >"$tmp/base/$M/9000_mine.local.sql"
untouched "a checkout with an ignored migration" "$tmp/base" 'has changes or ignored files'
setup
echo broken >"$tmp/base/.git/index"
untouched "a checkout whose git status fails" "$tmp/base" 'git status failed'
for flag in assume-unchanged skip-worktree; do
  setup
  git -C "$tmp/base" update-index "--$flag" "$M/0001_a.sql" && echo mine >>"$tmp/base/$M/0001_a.sql"
  clean base || bad "$flag should hide the edit from git status"
  untouched "a checkout with an edit hidden by $flag" "$tmp/base" 'told not to report changes'
done
setup
: >"$tmp/base/.git/index.lock"
untouched "a checkout that git can't restore" "$tmp/base" "git can't restore"

setup
echo '-- draft' >"$tmp/head/$M/0003_draft.sql"
go '' probe-table
red "probe-table refuses a checkout with changes" 'refusing to replace them'
[ -e "$tmp/head/$M/0003_draft.sql" ] && ok "and the draft migration is left alone" || bad "the draft migration is gone"

# An ignored file in the new checkout is copied in with its migrations, and leaves with them.
setup
echo '.DS_Store' >>"$tmp/head/.git/info/exclude" && echo '.DS_Store' >>"$tmp/base/.git/info/exclude"
echo x >"$tmp/head/$M/.DS_Store"
go '' run "$tmp/base" && first=$code
go '' run "$tmp/base"
[ "$first$code" = 00 ] && [ ! -e "$tmp/base/$M/.DS_Store" ] && ok "a second run on the same base works" || bad "second run: $first, $code" "$out"

setup
echo '0002_*' >>"$tmp/base/.git/info/exclude"
go '' run "$tmp/base"
red "a new migration that the base ignores is refused" "git ignores 0002_b.sql in the base"
[ ! -s "$tmp/log" ] && clean base || bad "a suite ran without it, or the base was left changed" "$(cat "$tmp/log")"

# An ignored file somebody saves there while a run is going stays, whichever command is running.
for mode in run selftest probe-table; do
  setup
  dir="$tmp/base"
  [ "$mode" != probe-table ] || dir="$tmp/head"
  echo '*.local.sql' >>"$dir/.git/info/exclude"
  if [ "$mode" = probe-table ]; then go draft "$mode"; else go draft "$mode" "$dir"; fi
  [ "$code" -eq 0 ] && [ -e "$dir/$M/9000_mine.local.sql" ] && ok "an ignored file saved during $mode is left alone" ||
    bad "an ignored file saved during $mode: exit $code" "$out"
done

setup
CI_FLAG='' go '' run "$tmp/base"
red "outside CI it needs --local" 'pass --local'
CI_FLAG='' go '' run "$tmp/base" --local
[ "$code" -eq 0 ] && ok "with --local it runs" || bad "--local: exit $code" "$out"
setup same
go '' run "$tmp/base"
red "a run with no new migration fails" 'no migration that the base lacks'
# 0001 re-tagged: new by name, but the newest entry is one the base has.
setup
journal "$tmp/head" 0000_z 0001_a && rm "$tmp/head/$M/0002_b.sql" && commit
go '' run "$tmp/base"
red "a newest migration that the base already has fails" 'nothing new to test'

# ── the exceptions file ─────────────────────────────────────────────────────────────────────────
setup
echo '[]' >"$tmp/head/$X/0002_b.json" && commit
go '' run "$tmp/base"
grep -qF "db:verify --last-deploy $tmp/head/$X/0002_b.json" "$tmp/log" && ok "a new migration's file is passed on" || bad "exceptions" "$(cat "$tmp/log")"
mv "$tmp/head/$X/0002_b.json" "$tmp/head/$X/0001_a.json" && commit
go '' run "$tmp/base"
[ "$code" -eq 0 ] && ! grep -F db:verify "$tmp/log" | grep -qF .json && ok "an older migration's file is not" || bad "spent file: exit $code" "$(cat "$tmp/log")"
mv "$tmp/head/$X/0001_a.json" "$tmp/head/$X/0002_typo.json" && commit
go '' run "$tmp/base"
red "a file for no migration fails" 'names no migration in the journal'

setup
journal "$tmp/head" 0001_a 0002_b 0003_c
echo '[{"key":"b"}]' >"$tmp/head/$X/0002_b.json" && echo '[{"key":"c"}]' >"$tmp/head/$X/0003_c.json" && commit
go keep-file run "$tmp/base"
[ "$code" -eq 0 ] && grep -qF 'file: [{"key":"b"},{"key":"c"}]' "$tmp/log" && ok "two new migrations' files are passed as one" || bad "two files: exit $code" "$out$(cat "$tmp/log")"

# ── ci: which of the parts runs ─────────────────────────────────────────────────────────────────
setup
go '' ci "$tmp/base"
[ "$code" -eq 0 ] && grep -qF 9999_last_deploy_selftest "$tmp/log" && grep -qF 0002_b "$tmp/log" && grep -qF 9999_last_deploy_probe_table "$tmp/log" && clean base && clean head &&
  ok "ci with a new migration: self-test, the run, then the planted table" || bad "ci: exit $code" "$out$(cat "$tmp/log")"
go selftest-green ci "$tmp/base"
red "ci fails when the planted break passes" 'the old proofs passed'
go selftest-other ci "$tmp/base"
red "ci fails when the planted break is not what failed" 'not on an insert into profiles'
clean base && ok "and the base is restored" || bad "restore after a red self-test"
setup same
go '' ci "$tmp/base"
[ "$code" -eq 0 ] && grep -qF 'nothing in packages/db changed' <<<"$out" && ! grep -qF probe-table "$tmp/log" &&
  ok "ci with nothing changed: the self-test only" || bad "ci unchanged: exit $code" "$out"
echo y >>"$tmp/head/packages/db/src/c.test.ts" && commit
go '' ci "$tmp/base"
[ "$code" -eq 0 ] && grep -qF 9999_last_deploy_probe_table "$tmp/log" && clean head &&
  ok "ci with a packages/db change: the planted table, and this checkout is restored" || bad "ci probe: exit $code" "$out$(git -C "$tmp/head" status --short)"
go verify probe-table
red "a proof that counts the planted table fails" 'knownRows'
go probe-unmet probe-table
red "a planted table that no proof met fails" 'proved nothing'

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] || { echo "$fails failed"; exit 1; }
echo "last-deploy-run: all cases pass"
