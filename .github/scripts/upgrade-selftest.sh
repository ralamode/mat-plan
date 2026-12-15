#!/usr/bin/env bash
# Proves that ci.yml's `migrate-upgrade` job fails for the right reason
# (docs/plans/td-neon-branch-rehearsal.md, PR 1). Without it, the job going green says nothing: a job
# that never reached the head's migrations, or never wrote a row, would be green too.
#
# The probe: a NOT NULL column with no database default, added to `profiles`, whose schema entry
# gives the app a value (`$defaultFn`). From zero it is green (an empty table takes the column, and
# the fixture seed fills it). On the upgrade path it is red: the base's fixture seed has already
# written profiles, so Postgres refuses with SQLSTATE 23502 on `probe`. That is the class of failure
# the job exists for: valid SQL, green on an empty database, red on rows that exist.
#
#   (a) from zero:  head db:migrate, then SEED_FIXTURES=1 db:seed; both must pass.
#   (b) upgrade:    base db:migrate, then base SEED_FIXTURES=1 db:seed; both must pass first.
#                   Then head db:migrate must fail, printing SQLSTATE 23502 on table profiles, and the
#                   probe's statement alone, on the same rows, must fail with 23502 naming "probe".
#
# Usage, from the head checkout's root, after the job's own green pass:
#   bash .github/scripts/upgrade-selftest.sh <base-worktree>
# Env: PGHOSTPORT (default localhost:5432), PGUSER_PASS (default mat:mat), PG_CONTAINER (the
# service container's id: psql runs inside it, so the runner needs no Postgres client).
#
# It edits the head checkout in place (schema.ts, the journal, one new .sql) and restores them on
# exit, so it refuses to start on a tree with changes, and outside CI unless given --local. Needs a
# Postgres, so it is not in guards:test. The databases it creates are throwaway, with invented
# fixture rows only.
set -euo pipefail

BASE_DIR="${1:?usage: upgrade-selftest.sh <base-worktree> [--local]}"
[ "${GITHUB_ACTIONS:-}" = true ] || [ "${2:-}" = --local ] || {
  echo "upgrade-selftest: edits this checkout in place; run it in CI, or pass --local on a clean tree" >&2
  exit 2
}
[ -d "$BASE_DIR/packages/db/migrations" ] || {
  echo "upgrade-selftest: $BASE_DIR is not a checkout with packages/db/migrations" >&2
  exit 2
}
if [ -n "$(git status --porcelain --untracked-files=normal -- packages/db)" ]; then
  echo "upgrade-selftest: packages/db has changes; refusing to edit it in place" >&2
  exit 2
fi

HOSTPORT="${PGHOSTPORT:-localhost:5432}"
CREDS="${PGUSER_PASS:-mat:mat}"
url() { printf 'postgres://%s@%s/%s' "$CREDS" "$HOSTPORT" "$1"; }
# psql inside the service container when one is named; otherwise the runner's own.
psql_() {
  if [ -n "${PG_CONTAINER:-}" ]; then
    docker exec -i "$PG_CONTAINER" psql -U "${CREDS%%:*}" -X -v ON_ERROR_STOP=1 "$@"
  else
    psql "$(url postgres)" -X -v ON_ERROR_STOP=1 "$@"
  fi
}

SCHEMA=packages/db/src/schema.ts
JOURNAL=packages/db/migrations/meta/_journal.json
TAG=9999_upgrade_selftest_probe
PROBE_SQL="packages/db/migrations/$TAG.sql"
STATEMENT='ALTER TABLE "profiles" ADD COLUMN "probe" text NOT NULL;'
LOG="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/upgrade-selftest.log"

restore() {
  git checkout -q -- "$SCHEMA" "$JOURNAL"
  rm -f "$PROBE_SQL"
}
trap restore EXIT

fail() {
  echo "✗ upgrade-selftest: $1" >&2
  exit 1
}

# ── The probe: schema entry, migration file, journal entry ─────────────────────────────────────
# The column goes after the first `publicId` line inside `profiles`' own pgTable call: that line is
# shared by every table with a public id, so it is found from profiles' declaration, and it must sit
# before the next table's. A schema that moved either fails here, loudly, not on the wrong table.
node -e '
  const fs = require("node:fs");
  const file = process.argv[1];
  const text = fs.readFileSync(file, "utf8");
  const header = "export const profiles = pgTable(\n  \x27profiles\x27,";
  const table = text.indexOf(header);
  const anchor = "    publicId: uuid(\x27public_id\x27)";
  const at = table === -1 ? -1 : text.indexOf(anchor, table + header.length);
  const next = table === -1 ? -1 : text.indexOf("pgTable(", table + header.length);
  if (table === -1 || at === -1 || (next !== -1 && at > next)) {
    console.error("✗ upgrade-selftest: no publicId line inside the pgTable call of profiles in " + file);
    process.exit(1);
  }
  const eol = text.indexOf("\n", at);
  const probe = "\n    probe: text(\x27probe\x27).notNull().$defaultFn(() => \x27x\x27),";
  fs.writeFileSync(file, text.slice(0, eol) + probe + text.slice(eol));
' "$SCHEMA" || fail "could not place the probe column in profiles"
printf '%s\n' "$STATEMENT" >"$PROBE_SQL"
# `when` past the head journal's newest, so drizzle never skips it as older than the last applied
# (docs/lessons.md), even on a PR that adds its own migration.
node -e '
  const fs = require("node:fs");
  const [file, tag] = process.argv.slice(1);
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  const when = Math.max(...j.entries.map((e) => e.when)) + 1;
  j.entries.push({ idx: j.entries.length, version: "7", when, tag, breakpoints: true });
  fs.writeFileSync(file, JSON.stringify(j, null, 2) + "\n");
' "$JOURNAL" "$TAG"

fresh_db() {
  psql_ -d postgres -q -c "DROP DATABASE IF EXISTS $1" -c "CREATE DATABASE $1" >/dev/null
}
# run <dir> <db> <cmd…>: a db script against one database, its output kept for the asserts.
run() {
  local dir="$1" db="$2"
  shift 2
  (cd "$dir" && DATABASE_URL="$(url "$db")" DATABASE_URL_UNPOOLED="$(url "$db")" "$@") >"$LOG" 2>&1
}
HEAD_DIR="$PWD"

# ── (a) from zero: green ──────────────────────────────────────────────────────────────────────
fresh_db probe_fresh
run "$HEAD_DIR" probe_fresh pnpm --filter @mat-plan/db db:migrate || { cat "$LOG"; fail "(a) head migrate from zero failed"; }
run "$HEAD_DIR" probe_fresh env SEED_FIXTURES=1 pnpm --filter @mat-plan/db db:seed || { cat "$LOG"; fail "(a) fixture seed from zero failed"; }
echo "✓ (a) from zero: the probe migrates and seeds green"

# ── (b) upgrade path: base green, then head red with 23502 on probe ───────────────────────────
fresh_db probe_upgrade
run "$BASE_DIR" probe_upgrade pnpm --filter @mat-plan/db db:migrate || { cat "$LOG"; fail "(b) base migrate failed"; }
run "$BASE_DIR" probe_upgrade env SEED_FIXTURES=1 pnpm --filter @mat-plan/db db:seed || { cat "$LOG"; fail "(b) base fixture seed failed"; }
echo "✓ (b) base migrate and fixture seed are green"
if run "$HEAD_DIR" probe_upgrade pnpm --filter @mat-plan/db db:migrate; then
  cat "$LOG"
  fail "(b) the head migrate passed on the upgrade path: the job cannot see a migration that fails on existing rows"
fi
grep -q 'SQLSTATE 23502, constraint unknown, table profiles' "$LOG" || { cat "$LOG"; fail "(b) the head migrate failed, but not with 23502 on profiles"; }
# db:migrate never prints the column (migrate-failure.ts); the statement alone, rolled back, does.
probe_out="$(printf 'BEGIN;\n%s\nROLLBACK;\n' "$STATEMENT" | psql_ -d probe_upgrade -v VERBOSITY=verbose 2>&1 || true)"
grep -q '23502' <<<"$probe_out" && grep -q '"probe"' <<<"$probe_out" || { echo "$probe_out"; fail "(b) the probe's statement did not fail with 23502 naming probe"; }
echo "✓ (b) upgrade path: the head migrate fails with SQLSTATE 23502 on profiles.probe"

psql_ -d postgres -q -c 'DROP DATABASE probe_fresh' -c 'DROP DATABASE probe_upgrade' >/dev/null
echo "upgrade-selftest: the migrate-upgrade job goes red on a migration that fails on existing rows"
