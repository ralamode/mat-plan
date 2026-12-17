#!/usr/bin/env bash
# Self-test for hold-the-bar.mjs: plants each failure and its reasoned twin in a throwaway git repo,
# and asserts the exit code and the heading (fails exit 1; warnings print and exit 0).
#
#   bash .github/scripts/hold-the-bar.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

guard="$(cd "$(dirname "$0")" && pwd)/hold-the-bar.mjs"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0

git -C "$tmp" init -q
git -C "$tmp" config user.email t@t && git -C "$tmp" config user.name t
mkdir -p "$tmp/src" "$tmp/e2e" "$tmp/migrations" "$tmp/.github/workflows"
printf 'it("a", () => {\n  expect(1).toBe(1)\n  expect(2).toBe(2)\n})\n' >"$tmp/src/a.test.ts"
printf 'it("b", () => { expect(1).toBe(1) })\n' >"$tmp/src/b.test.ts"
printf 'export const x = 1\n' >"$tmp/src/x.ts"
printf 'test("e", async () => {})\n' >"$tmp/e2e/e.spec.ts"
printf 'SELECT 1;\n' >"$tmp/migrations/0001.sql"
printf 'on: push\n' >"$tmp/.github/workflows/ci.yml"
git -C "$tmp" add -A && git -C "$tmp" commit -qm base && git -C "$tmp" branch -q base

# check <name> <exit> <text-or-empty> [args…]: runs the guard against the current working tree,
# then resets it. GITHUB_ACTIONS is unset so the base is explicit and no annotation prints, unless
# a case sets it.
check() {
  local name="$1" want="$2" text="$3"
  shift 3
  out="$(cd "$tmp" && env -u GITHUB_ACTIONS node "$guard" base "$@" 2>&1)"
  code=$?
  if [ "$code" -ne "$want" ] || { [ -n "$text" ] && ! grep -qF -- "$text" <<<"$out"; }; then
    printf '✗ %s: want exit %s + "%s", got exit %s\n%s\n' "$name" "$want" "$text" "$code" "$out"
    fails=$((fails + 1))
  else
    printf '✓ %s\n' "$name"
  fi
  git -C "$tmp" reset -q --hard base && git -C "$tmp" clean -qfd
}

FAIL_SUPPRESSION="A checker was silenced with no reason"
FAIL_SKIPPED="A test was skipped with no reason"
FAIL_FOCUSED="A focused test"
FAIL_SWALLOWED="An error is swallowed"

check "clean diff passes" 0 "✓ hold-the-bar"

# ── Suppressions: no reason fails; a reason on the line, or a comment above, passes ──────────────
printf '// @ts-ignore\nconst y: number = "s"\n' >>"$tmp/src/x.ts"
check "@ts-ignore with no reason" 1 "$FAIL_SUPPRESSION"

printf '// @ts-expect-error the fixture is deliberately the wrong type\n' >>"$tmp/src/x.ts"
check "@ts-expect-error with a reason on the line" 0 "✓ hold-the-bar"

printf '// eslint-disable-next-line no-console\n' >>"$tmp/src/x.ts"
check "eslint-disable with rule names only" 1 "$FAIL_SUPPRESSION"

printf '// eslint-disable-next-line no-console -- the CLI prints its result\n' >>"$tmp/src/x.ts"
check "eslint-disable with ' -- why'" 0 "✓ hold-the-bar"

printf '// The CLI prints its result to the terminal.\n// eslint-disable-next-line no-console\n' >>"$tmp/src/x.ts"
check "eslint-disable with a comment directly above" 0 "✓ hold-the-bar"

printf '// The CLI prints its result.\n\n// eslint-disable-next-line no-console\n' >>"$tmp/src/x.ts"
check "a comment two lines above, past a blank, is not a reason" 1 "$FAIL_SUPPRESSION"

printf 'const k = "AKIAEXAMPLE" // gitleaks:allow\n' >>"$tmp/src/x.ts"
check "gitleaks:allow with no reason" 1 "$FAIL_SUPPRESSION"

printf 'const k = "AKIAEXAMPLE" // gitleaks:allow a documented example key\n' >>"$tmp/src/x.ts"
check "gitleaks:allow with a reason" 0 "✓ hold-the-bar"

printf '/* istanbul ignore next */\n' >>"$tmp/src/x.ts"
check "istanbul ignore with no reason" 1 "$FAIL_SUPPRESSION"

printf -- '-- squawk-ignore ban-drop-column\nALTER TABLE t DROP COLUMN c;\n' >>"$tmp/migrations/0001.sql"
check "squawk-ignore with no reason above" 1 "$FAIL_SUPPRESSION"

printf -- '-- squawk-ignore ban-drop-column the column is unused\nALTER TABLE t DROP COLUMN c;\n' >>"$tmp/migrations/0001.sql"
check "squawk-ignore's own line is rule names, not a reason" 1 "$FAIL_SUPPRESSION"

printf -- '-- The columns are unread since 0010; dropped in one deploy.\n-- squawk-ignore ban-drop-column\nALTER TABLE t DROP COLUMN c;\n-- squawk-ignore ban-drop-column\nALTER TABLE t DROP COLUMN d;\n' >>"$tmp/migrations/0001.sql"
check "a run of squawk-ignore/statement pairs shares the reason above" 0 "✓ hold-the-bar"

printf '// We never use eslint-disable in this module.\n' >>"$tmp/src/x.ts"
check "a directive named in prose is a mention" 0 "✓ hold-the-bar"

printf '/**\n * @ts-expect-error\n */\n' >>"$tmp/src/x.ts"
check "a directive on a JSDoc continuation line is a mention" 0 "✓ hold-the-bar"

printf 'const src = "// @ts-ignore"\nconst rule = "-- squawk-ignore ban-drop-column"\n' >>"$tmp/src/x.ts"
check "a directive inside a string is a mention" 0 "✓ hold-the-bar"

printf '/**\n * The fixture is deliberately the wrong type here.\n */\n// @ts-expect-error\n' >>"$tmp/src/x.ts"
check "a JSDoc block directly above is a reason (directive)" 0 "✓ hold-the-bar"

printf '{/*\n  The label is read by the screen reader instead.\n*/}\n{/* eslint-disable-next-line jsx-a11y/no-autofocus */}\n' >>"$tmp/src/x.ts"
check "a multi-line JSX comment directly above is a reason" 0 "✓ hold-the-bar"

printf '/**\n * teardown: the cluster may already be gone.\n */\np.catch(() => {})\n' >>"$tmp/src/x.ts"
check "a JSDoc block directly above is a reason (catch)" 0 "✓ hold-the-bar"

printf '/**\n */\n// @ts-ignore\n' >>"$tmp/src/x.ts"
check "an empty block above is not a reason" 1 "$FAIL_SUPPRESSION"

printf 'const x = 1 /* a b */\n// @ts-ignore\n' >>"$tmp/src/x.ts"
check "code ending in a block comment above is not a reason" 1 "$FAIL_SUPPRESSION"

printf 'const re = /\\s*/\np.catch(() => {})\n' >>"$tmp/src/x.ts"
check "a regex ending in */ above is not a reason" 1 "$FAIL_SWALLOWED"

printf -- '-- The five DROPs below are each preceded by a squawk-ignore\n' >>"$tmp/migrations/0001.sql"
check "a squawk-ignore named in a SQL comment is a mention" 0 "✓ hold-the-bar"

printf '{/* The label is read by the screen reader instead. */}\n{/* eslint-disable-next-line jsx-a11y/no-autofocus */}\n' >>"$tmp/src/x.ts"
check "a JSX comment above is a reason" 0 "✓ hold-the-bar"

printf '// The fixture is deliberately malformed.\n// eslint-disable-next-line no-explicit-any\n// @ts-ignore\n' >>"$tmp/src/x.ts"
check "a run of mixed directives shares the reason above" 0 "✓ hold-the-bar"

printf '#cache = new Map()\n// @ts-ignore\n' >>"$tmp/src/x.ts"
check "a #private field above is not a comment" 1 "$FAIL_SUPPRESSION"

printf -- '-- The columns are unread since 0010.\n-- squawk-ignore ban-drop-column\nALTER TABLE t\n  DROP COLUMN c;\n-- squawk-ignore ban-drop-column\nALTER TABLE t DROP COLUMN d;\n' >>"$tmp/migrations/0001.sql"
check "a squawk run whose statement spans two lines shares the reason" 0 "✓ hold-the-bar"

printf '// @ts-ignore\r\nconst z = 1\r\n' >>"$tmp/src/x.ts"
check "a CRLF line is still read" 1 "$FAIL_SUPPRESSION"

mkdir -p "$tmp/src/a b" && printf '// The fixture is the wrong type on purpose.\n// @ts-ignore\n' >"$tmp/src/a b/c.ts" && git -C "$tmp" add -A
check "a path with a space is read (the reason above is found)" 0 "✓ hold-the-bar"

mkdir -p "$tmp/src/a b" && printf '// @ts-ignore\n' >"$tmp/src/a b/c.ts" && git -C "$tmp" add -A
check "a path with a space is reported" 1 "src/a b/c.ts:1"

# From a subdirectory the file must still be READ (the reason above is found), not only reported.
mkdir -p "$tmp/src/a b" && printf '// The fixture is the wrong type on purpose.\n// @ts-ignore\n' >"$tmp/src/a b/c.ts" && git -C "$tmp" add -A
out="$(cd "$tmp/src" && env -u GITHUB_ACTIONS node "$guard" base 2>&1)"
code=$?
if [ "$code" -eq 0 ] && grep -qF "✓ hold-the-bar" <<<"$out"; then printf '✓ %s\n' "runs from a subdirectory (files read from the top)"
else printf '✗ from a subdirectory: exit %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi
git -C "$tmp" reset -q --hard base && git -C "$tmp" clean -qfd

# A check that cannot run is red with its reason (exit 2), never a pass.
out="$(cd "$tmp" && env -u GITHUB_ACTIONS node "$guard" no-such-ref 2>&1)"
code=$?
if [ "$code" -eq 2 ] && grep -qF "hold-the-bar could not run" <<<"$out"; then printf '✓ %s\n' "a bad base exits 2 with the reason"
else printf '✗ a bad base: exit %s\n%s\n' "$code" "$out"; fails=$((fails + 1)); fi

printf '*.ts -diff\n' >"$tmp/.gitattributes" && git -C "$tmp" add -A
check "an edit to .gitattributes warns" 0 "The bar itself changed"

# ── Tests made easier ───────────────────────────────────────────────────────────────────────────
printf 'it.only("o", () => {})\n' >>"$tmp/src/a.test.ts"
check ".only fails" 1 "$FAIL_FOCUSED"

printf '// Debugging this one case on purpose.\nit.only("o", () => {})\n' >>"$tmp/src/a.test.ts"
check ".only fails even with a reason" 1 "$FAIL_FOCUSED"

printf 'it.skip("s", () => {})\n' >>"$tmp/src/a.test.ts"
check ".skip with no reason" 1 "$FAIL_SKIPPED"

printf 'xit("s", () => {})\n' >>"$tmp/src/a.test.ts"
check "xit with no reason" 1 "$FAIL_SKIPPED"

printf '// Flaky on CI until the clock fix lands.\nit.skip("s", () => {})\n' >>"$tmp/src/a.test.ts"
check ".skip with a comment above" 0 "✓ hold-the-bar"

printf 'test.skip(isMobile, "the drag needs a pointer")\n' >>"$tmp/e2e/e.spec.ts"
check "Playwright test.skip(cond, 'why') carries its reason" 0 "✓ hold-the-bar"

printf 'test.skip(isMobile)\n' >>"$tmp/e2e/e.spec.ts"
check "Playwright test.skip(cond) with no reason" 1 "$FAIL_SKIPPED"

printf 'it.skip("renders the list", () => {})\n' >>"$tmp/src/a.test.ts"
check "a skipped test's own title is not a reason" 1 "$FAIL_SKIPPED"

printf 'describe.skip("My suite", () => {})\n' >>"$tmp/src/a.test.ts"
check "a skipped suite's title is not a reason" 1 "$FAIL_SKIPPED"

printf 'describe.skipIf(isCI)("runs only locally", () => {})\n' >>"$tmp/src/a.test.ts"
check "skipIf(cond)('title') has no reason" 1 "$FAIL_SKIPPED"

printf 'test.skip(\n  isMobile,\n  "the drag needs a pointer",\n)\n' >>"$tmp/e2e/e.spec.ts"
check "a Prettier-wrapped test.skip(cond, why) carries its reason" 0 "✓ hold-the-bar"

printf 'it.todo("the refusal for a cleared day")\n' >>"$tmp/src/a.test.ts"
check "it.todo is a register entry, not a skip" 0 "✓ hold-the-bar"

printf 'const cases = ["describe.skip", "it.only"]\n' >>"$tmp/src/a.test.ts"
check "a pattern inside a string is a mention" 0 "✓ hold-the-bar"

printf ' * it.only("x") is the shape we refuse\n' >>"$tmp/src/a.test.ts"
check "a pattern on a comment line is a mention" 0 "✓ hold-the-bar"

printf 'it.only("o", () => {})\n' >>"$tmp/src/x.ts"
check "a non-test file is not scanned for focused tests" 0 "✓ hold-the-bar"

# ── Swallowed errors ────────────────────────────────────────────────────────────────────────────
printf 'try { f() } catch {}\n' >>"$tmp/src/x.ts"
check "an empty catch" 1 "$FAIL_SWALLOWED"

printf 'p.catch(() => {})\n' >>"$tmp/src/x.ts"
check "an empty .catch callback" 1 "$FAIL_SWALLOWED"

printf 'await pg.stop().catch(() => {}) // teardown: the cluster may be gone\n' >>"$tmp/src/x.ts"
check "an empty .catch with a reason on the line" 0 "✓ hold-the-bar"

printf 'try { f() } catch { /* best effort: the hook fails open */ }\n' >>"$tmp/src/x.ts"
check "a catch that says why inside is not empty" 0 "✓ hold-the-bar"

# ── Warnings: printed, exit 0 ───────────────────────────────────────────────────────────────────
git -C "$tmp" rm -q src/b.test.ts
check "a deleted test file warns" 0 "A test file was deleted"

git -C "$tmp" rm -q src/b.test.ts
check "a deleted test file counts toward fewer cases" 0 "fewer test cases"

sed -i.bak '/expect(2)/d' "$tmp/src/a.test.ts" && rm "$tmp/src/a.test.ts.bak"
check "fewer expect() in a test that stayed warns" 0 "Assertions were removed"

printf 'throw new Error("not implemented")\n' >>"$tmp/src/x.ts"
check "'not implemented' warns" 0 "Not implemented"

printf 'on: [push, pull_request]\n' >"$tmp/.github/workflows/ci.yml"
check "an edit to a workflow warns" 0 "The bar itself changed"

# ── Scope ───────────────────────────────────────────────────────────────────────────────────────
printf '// mentions eslint-disable and it.only in prose\n' >"$tmp/notes.md"
check "markdown is not scanned" 0 "✓ hold-the-bar"

printf '// @ts-ignore\n' >>"$tmp/src/x.ts"
check "--committed ignores an uncommitted edit" 0 "✓ hold-the-bar" --committed

printf '// @ts-ignore\n' >>"$tmp/src/x.ts" && git -C "$tmp" commit -qam wip
check "--committed sees a commit" 1 "$FAIL_SUPPRESSION" --committed

# ── CI annotations: a crafted file name cannot start a second workflow command ──────────────────
odd="$tmp/src/a%0A::error::x.ts"
printf 'try { f() } catch {}\n' >"$odd"
printf 'try { f() } catch {}\n' >"$tmp/src/a"$'\n'"::warning title=pwn::injected.ts"
git -C "$tmp" add -A
out="$(cd "$tmp" && GITHUB_ACTIONS=true node "$guard" base 2>&1)"
if grep -q '^::error file=src/a%250A%3A%3Aerror%3A%3Ax.ts,line=1::' <<<"$out" && ! grep -q '^::error::x' <<<"$out" &&
  ! grep -q '^::warning title=pwn' <<<"$out"; then
  printf '✓ %s\n' "annotation escapes %%, : and , in a path"
else
  printf '✗ annotation escaping:\n%s\n' "$out"
  fails=$((fails + 1))
fi
git -C "$tmp" reset -q --hard base && git -C "$tmp" clean -qfd

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] && echo "all hold-the-bar self-tests passed" || exit 1
