#!/usr/bin/env bash
# Self-test for code-health.mjs (docs/plans/td-code-health-measure.md → Test plan). The measures are
# checked through the exported functions; scope, refusals, the entry point and the exact JSON through a
# throwaway repo. No network. Runs in guards:test.
#
#   bash .github/scripts/code-health.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPT="$HERE/code-health.mjs"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
fail=0
ok() { echo "✓ $1"; }
no() { fail=$((fail + 1)); echo "✗ $1"; }

# --- The measures, through the exported functions. Each check prints one ✓/✗ line. ---------------
cat >"$T/pure.mjs" <<'JS'
const { measureFile, duplication, queue, categoryOf, toJson, THRESHOLDS } = await import(process.argv[2]);
let checks = 0;
const lines = (...l) => l.join('\n') + '\n';
const check = (name, got, want) => {
  checks++;
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(g === w ? `✓ ${name}` : `✗ ${name}: want ${w}, got ${g}`);
};
const m = (src, path = 'apps/web/lib/x.ts') => measureFile(path, src).result;

// comment share
check('// and a three-line block: 4 of 8 lines', m(lines('const a = 1;', '// one', '/*', ' * two', ' */', 'const b = 2;', 'const c = 3;', 'const d = 4;')).commentShare, 0.5);
check('a trailing comment is code', m(lines('const a = 1; // note')).commentShare, 0);
check('// inside a string is code', m(lines("const u = 'http://x';")).commentShare, 0);
check('/* inside a string opens no block', m(lines("const s = '/* not';", 'const t = 2;')).commentShare, 0);
check('a one-line /* */ closes before the next line', m(lines('/* x */', 'const a = 1;')).commentShare, 0.5);
check('code after a closed comment is code', m(lines('/** @type {X} */ const y = 1;')).commentShare, 0);
check('a JSX {/* */} line is a comment', m(lines('<div>', '{/* note */}', '</div>'), 'apps/web/components/x.tsx').commentShare, 1 / 3);
check('a JSX comment closed as */ } is a comment', m(lines('{/* FAM-1 */ }'), 'apps/web/components/x.tsx'), { category: 'product', lines: 1, commentShare: 1, historyMarkers: 1 });
check('a three-line JSX comment is three comment lines', m(lines('<div>', '{/*', '  note', '*/}', '</div>'), 'apps/web/components/x.tsx').commentShare, 0.6);
check('an empty file has share 0', m('\n\n').commentShare, 0);

// history markers
check('an id, a PR and a marker count 3', m(lines('// FAM-1 and #912 ⚠️')).historyMarkers, 3);
check('none of the named non-ids counts',
  m(lines('// UTF-8, SHA-256, UTC-7, CRC-32, ISO-8601, RFC-9110, ES-2022, CVE-2024, GHSA-37, TLS-1, HTTP-2')).historyMarkers, 0);
check('a colour is not a PR', m(lines('// #808080')).historyMarkers, 0);
check('an id in code counts 0', m(lines("const id = 'FAM-1 #912';")).historyMarkers, 0);
check('ids inside a block count', m(lines('/**', ' * CAT-3, chunk V1-22b', ' */')).historyMarkers, 2);

// duplication: twenty-character code lines, so six of them make exactly 120 characters
const L = (i) => `const v${String(i).padStart(2, '0')} = ${'x'.repeat(8)};`.padEnd(20, ' ').slice(0, 20);
const block = (from, n) => Array.from({ length: n }, (_, i) => L(from + i));
const dup = (files) => {
  const code = new Map(Object.entries(files).map(([p, src]) => [p, measureFile(p, src).code]));
  return Object.fromEntries([...duplication(code)].map(([p, d]) => [p, [d.lines.size, [...d.partners].sort()]]));
};
check('a 6-line repeat marks 6 in each and names the partner',
  dup({ 'a.ts': lines(...block(0, 6)), 'b.ts': lines('let z = 0;', ...block(0, 6)) }),
  { 'a.ts': [6, ['b.ts']], 'b.ts': [6, ['a.ts']] });
check('a 5-line repeat marks none',
  dup({ 'a.ts': lines(...block(0, 5)), 'b.ts': lines(...block(0, 5)) }), { 'a.ts': [0, []], 'b.ts': [0, []] });
check('a 7-line repeat marks 7, not 12',
  dup({ 'a.ts': lines(...block(0, 7)), 'b.ts': lines(...block(0, 7)) }), { 'a.ts': [7, ['b.ts']], 'b.ts': [7, ['a.ts']] });
const short = [...block(0, 5), L(5).slice(0, 19)];
check('a 119-character window marks none',
  dup({ 'a.ts': lines(...short), 'b.ts': lines(...short) }), { 'a.ts': [0, []], 'b.ts': [0, []] });
check('a 120-character window marks it',
  block(0, 6).join('').length === 120 && dup({ 'a.ts': lines(...block(0, 6)), 'b.ts': lines(...block(0, 6)) })['a.ts'][0], 6);
check('no window spans two files',
  dup({ 'a.ts': lines(...block(0, 3)), 'b.ts': lines(...block(3, 3)), 'c.ts': lines(...block(0, 6)) }),
  { 'a.ts': [0, []], 'b.ts': [0, []], 'c.ts': [0, []] });
check('a repeat inside one file counts',
  dup({ 'a.ts': lines(...block(0, 6), 'let z = 0;', ...block(0, 6)) }), { 'a.ts': [12, []] });
check('comments, blanks and imports are not part of a window',
  dup({ 'a.ts': lines("import x from 'y';", ...block(0, 3), '// note', '', ...block(3, 3)), 'b.ts': lines(...block(0, 6)) }),
  { 'a.ts': [6, ['b.ts']], 'b.ts': [6, ['a.ts']] });
check('the marked lines are real line numbers',
  [...duplication(new Map([['a.ts', measureFile('a.ts', lines('// c', ...block(0, 6))).code], ['b.ts', measureFile('b.ts', lines(...block(0, 6))).code]])).get('a.ts').lines].sort((x, y) => x - y),
  [2, 3, 4, 5, 6, 7]);

// tests
const t = (src) => m(src, 'apps/web/lib/x.test.ts');
check('three vi.mock calls', t(lines("vi.mock('a');", "vi.mock('b');", "vi.mock('c');", "// vi.mock('d');")).mocks, 3);
check('vi.mock in a string or a trailing comment is not a call',
  t(lines(`const example = "vi.mock('x')";`, "const y = 1; // vi.mock('z')")).mocks, 0);
check('reads a .tsx path: 1', t(lines("const s = readFileSync(join(dir, 'page.tsx'), 'utf8');")).readsSourceAsText, 1);
check('call and literal on different lines: 1',
  t(lines("const files = ['a.ts', 'b.ts'];", "for (const f of files) readFileSync(join(dir, f), 'utf8');")).readsSourceAsText, 1);
check('a .ts literal only in an import: 0',
  t(lines("import { x } from './y.ts';", "const s = readFileSync('styles.css', 'utf8');")).readsSourceAsText, 0);
check('reads .css, names x.ts only in a comment: 0',
  t(lines('// mirrors `x.ts`', "const s = readFileSync('globals.css', 'utf8');")).readsSourceAsText, 0);
check('a .ts path only in a multi-line import, import() or vi.mock(): 0',
  t(lines('import {', '  a,', "} from './x.ts';", "const m = await import('./y.mjs');", "vi.mock('./z.ts');",
    "const s = readFileSync('fixture.json', 'utf8');")).readsSourceAsText, 0);
check('imports source-scan: 1', t(lines("import { scan } from '../test/source-scan';")).readsSourceAsText, 1);
check('a product file has no test measures', 'mocks' in m(lines("vi.mock('a');")), false);

// categories (the plan's scope cases)
check('categories', ['apps/web/app/p/page.tsx', 'apps/web/app/p/page.test.tsx', 'apps/web/test/source-scan.ts',
  'apps/web/e2e/day.spec.ts', 'packages/db/scripts/verify.ts', 'apps/web/foo.ts'].map(categoryOf),
  ['product', 'test', 'test', 'test', 'tooling', null]);

// the JSON rounds the share it prints, and keeps the raw one for the queue
check('the JSON rounds a share to three places',
  JSON.parse(toJson(new Map([['a.ts', { commentShare: 1 / 3 }]]))).files['a.ts'].commentShare, 0.333);

// queue order
const r = (o) => ({ category: 'product', lines: 10, commentShare: 0, historyMarkers: 0, duplicatedLines: 0, duplicatePartners: [], ...o });
check('a share just over the threshold crosses it (unrounded)', queue(new Map([['x.ts', r({ commentShare: 141 / 402 })]])).length, 1);
check('two thresholds rank above one larger file',
  queue(new Map([['big.ts', r({ lines: 900 })], ['small.ts', r({ commentShare: 0.9, historyMarkers: 99 })], ['fine.ts', r({})]])).map((q) => q.path),
  ['small.ts', 'big.ts']);
check('thresholds are the plan\'s', THRESHOLDS,
  { lines: 400, commentShare: 0.35, historyMarkers: 10, duplicatedLines: 30, mocks: 5, readsSourceAsText: 0 });
console.log(`checks: ${checks}`);
JS
pure_out="$(node "$T/pure.mjs" "$SCRIPT" 2>&1)"
pure_rc=$?
echo "$pure_out"
fail=$((fail + $(grep -c '^✗' <<<"$pure_out")))
# A check that throws stops the rest: the exit status and the count catch it, not the ✗ lines.
PURE_CHECKS=38
[ "$pure_rc" -eq 0 ] || no "the pure checks exited $pure_rc"
grep -qx "checks: $PURE_CHECKS" <<<"$pure_out" || no "the pure checks did not all run (want checks: $PURE_CHECKS)"
# Importing the module must not run the report.
! grep -qF '# Code health' <<<"$pure_out" || no "importing code-health.mjs ran the report"

# --- A fixture repo: one file per category, plus the out-of-scope kinds. -------------------------
R="$T/repo"
mkdir -p "$R/apps/web/lib" "$R/apps/web/test" "$R/.github/scripts" "$R/packages/db/migrations"
printf '// FAM-1\nexport const a = 1;\n' >"$R/apps/web/lib/a.ts"
printf "vi.mock('x');\nit('a', () => {});\n" >"$R/apps/web/lib/a.test.ts"
printf "export const scan = (p) => readFileSync(p, 'utf8');\n" >"$R/apps/web/test/source-scan.ts"
printf 'console.log(1);\n' >"$R/.github/scripts/t.mjs"
printf 'export const m = 1;\n' >"$R/packages/db/migrations/0001_x.ts"
printf '/**\n * GENERATED — DO NOT EDIT.\n */\nexport const g = 1;\n' >"$R/apps/web/lib/generated.ts"
# A generated file in no category is out of scope too, not "unclassified".
mkdir -p "$R/tools" && printf '// GENERATED — DO NOT EDIT\nexport const h = 1;\n' >"$R/tools/gen.ts"
# B.ts beside a.ts: code-unit order puts B.ts first, a locale sort would put it second. (Not A.ts: a
# case-insensitive file system makes that a.ts.) Its share is one third, so the JSON's rounding shows.
printf '// x\nexport const b = 1;\nexport const c = 2;\n' >"$R/apps/web/lib/B.ts"
printf 'export default {};\n' >"$R/apps/web/next.config.ts"
printf '# doc\n' >"$R/README.md"
git -C "$R" init -q && git -C "$R" add -A && git -C "$R" -c user.email=t@t -c user.name=t commit -qm init

# The exact JSON, byte for byte: an unsorted key, a locale sort or an unrounded share fails here.
golden="$T/golden.json"
cat >"$golden" <<'EOF'
{
  "files": {
    ".github/scripts/t.mjs": {
      "category": "tooling",
      "commentShare": 0,
      "duplicatePartners": [],
      "duplicatedLines": 0,
      "historyMarkers": 0,
      "lines": 1
    },
    "apps/web/lib/B.ts": {
      "category": "product",
      "commentShare": 0.333,
      "duplicatePartners": [],
      "duplicatedLines": 0,
      "historyMarkers": 0,
      "lines": 3
    },
    "apps/web/lib/a.test.ts": {
      "category": "test",
      "commentShare": 0,
      "duplicatePartners": [],
      "duplicatedLines": 0,
      "historyMarkers": 0,
      "lines": 2,
      "mocks": 1,
      "readsSourceAsText": 0
    },
    "apps/web/lib/a.ts": {
      "category": "product",
      "commentShare": 0.5,
      "duplicatePartners": [],
      "duplicatedLines": 0,
      "historyMarkers": 1,
      "lines": 2
    },
    "apps/web/test/source-scan.ts": {
      "category": "test",
      "commentShare": 0,
      "duplicatePartners": [],
      "duplicatedLines": 0,
      "historyMarkers": 0,
      "lines": 1,
      "mocks": 0,
      "readsSourceAsText": 0
    }
  },
  "thresholds": {
    "commentShare": 0.35,
    "duplicatedLines": 30,
    "historyMarkers": 10,
    "lines": 400,
    "mocks": 5,
    "readsSourceAsText": 0
  },
  "version": 1
}
EOF
if node "$SCRIPT" --json --root "$R" >"$T/out.json" 2>"$T/err" && cmp -s "$golden" "$T/out.json"; then
  ok "the JSON matches the golden, byte for byte (out-of-scope files absent)"
else
  no "the JSON differs from the golden"
  diff "$golden" "$T/out.json" | head -20
  cat "$T/err"
fi

out="$(node "$SCRIPT" --root "$R" 2>&1)"
if [ $? -eq 0 ] && grep -qF '# Code health' <<<"$out" && grep -qF '5 files measured' <<<"$out"; then
  ok "the Markdown report runs"
else no "the Markdown report: $out"; fi

# Entry point: runs through a symlink, as the other scripts do.
ln -s "$SCRIPT" "$T/link.mjs"
if node "$T/link.mjs" --json --root "$R" | cmp -s "$golden" -; then ok "runs through a symlink"
else no "did not run through a symlink"; fi

# --- Refusals: exit 2 and name the cause, never a partial number. --------------------------------
# refuse <name> <substring> <args…>
# Stdout must stay empty: a report printed before the refusal would be a partial number.
refuse() {
  local name="$1" want="$2"
  shift 2
  out="$(node "$SCRIPT" "$@" 2>"$T/stderr")"
  code=$?
  if [ "$code" -eq 2 ] && [ -z "$out" ] && grep -qF -- "$want" "$T/stderr"; then ok "$name"
  else no "$name: want exit 2, empty stdout + \"$want\", got $code: $out $(cat "$T/stderr")"; fi
}
refuse "--top 0 is refused" "--top needs a positive integer" --top 0 --root "$R"
refuse "--top x is refused" "--top needs a positive integer" --top x --root "$R"
refuse "an unknown argument is refused" "unknown argument: --nope" --nope

clone() { rm -rf "$T/c" && cp -R "$R" "$T/c"; }
commit() { git -C "$T/c" add -A && git -C "$T/c" -c user.email=t@t -c user.name=t commit -qm x; }

clone
printf 'export const f = 1;\n' >"$T/c/apps/web/foo.ts" && commit
refuse "a tracked file in no category is named" "apps/web/foo.ts" --root "$T/c"

clone
git -C "$T/c" rm -q apps/web/lib/a.test.ts apps/web/test/source-scan.ts && commit
refuse "a category with no file is named" "no file measured in: test" --root "$T/c"

clone
rm "$T/c/apps/web/lib/a.ts"
refuse "a tracked file missing from disk is named" "apps/web/lib/a.ts" --root "$T/c"

refuse "a folder that is not a repo is refused" "is not in a git work tree" --root "$T"
refuse "a subfolder of a repo is refused, naming the top" "use --root" --root "$R/apps/web"
mkdir -p "$T/norepo"
out="$(cd "$T/norepo" && node "$SCRIPT" 2>"$T/stderr")"
code=$?
if [ "$code" -eq 2 ] && [ -z "$out" ] && grep -qF 'is not in a git work tree' "$T/stderr"; then
  ok "outside a repo with no --root: exit 2, no stack trace"
else no "outside a repo with no --root: got $code: $(cat "$T/stderr")"; fi

# An importer whose own path no longer exists still imports silently (no throw, no report), through
# the modules code-health.mjs imports too.
out="$(node --input-type=module -e "process.argv[1] = '$T/gone-away.mjs'; await import('$SCRIPT'); console.log('imported')" 2>&1)"
if [ "$out" = "imported" ]; then ok "imports silently when argv[1] no longer exists"
else no "import with a missing argv[1]: $out"; fi

scratch_git_unchanged || fail=$((fail + 1))
[ "$fail" -eq 0 ] && echo "code-health: all checks passed" || echo "code-health: $fail failing"
exit $((fail > 0))
