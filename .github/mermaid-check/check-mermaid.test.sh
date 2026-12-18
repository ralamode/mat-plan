#!/usr/bin/env bash
# Self-test for check-mermaid.mjs (DX-20). Runs in .github/workflows/pr-mermaid.yml after that
# workflow's install, never in guards:test (which runs before any install). No network.
# Every case asserts the exit code AND the exact summary line, so a crash (exit 3, no summary) or a
# parser that accepts everything (case 3) fails the suite.
set -u
cd "$(dirname "$0")"
# The workflow runs this with its own env: a re-run would pass GITHUB_RUN_ATTEMPT=2, which every
# --event case below would read as a refused re-run. Each case sets what it tests, nothing else.
export GITHUB_RUN_ATTEMPT=1
unset GITHUB_ACTIONS
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass=0
fail=0

ok() { pass=$((pass + 1)); echo "  ok   $1"; }
bad() { fail=$((fail + 1)); echo "  FAIL $1"; }

# run <name> <expected exit> <expected summary or ""> -- <args…>; leaves stdout in $OUT.
run() {
  local name="$1" want_code="$2" want_summary="$3"
  shift 4
  OUT="$(node check-mermaid.mjs "$@" 2>"$TMP/stderr")"
  local code=$?
  if [ "$code" != "$want_code" ]; then
    bad "$name: exit $code, want $want_code ($(head -c 300 "$TMP/stderr"))"
    return
  fi
  if [ -n "$want_summary" ] && [ "$(printf '%s\n' "$OUT" | tail -n 1)" != "$want_summary" ]; then
    bad "$name: summary '$(printf '%s\n' "$OUT" | tail -n 1)', want '$want_summary'"
    return
  fi
  ok "$name"
}
has() { if printf '%s\n' "$OUT" | grep -qF -- "$2"; then ok "$1"; else bad "$1: output lacks '$2'"; fi; }

F='```'

# 1. No Mermaid at all.
printf 'Just text.\n\n%sts\nconst x = 1;\n%s\n' "$F" "$F" > "$TMP/none.md"
run 'no mermaid passes' 0 '0 mermaid block(s), 0 failing' -- --file "$TMP/none.md"

# 2. One valid block of each type this repo uses.
cat > "$TMP/valid.md" <<EOF
${F}mermaid
flowchart TD
  A["load — ONE text column"] -->|'quoted'| B{"rhombus · →"}
${F}

${F}mermaid
sequenceDiagram
  W->>DB: profile in scope (x), archived?
  Note over W: fine
${F}

${F}mermaid
erDiagram
  HOUSEHOLD ||--o{ PROFILE : has
${F}

${F}mermaid
gantt
  title Plan
  section One
  Build the check : 2026-12-05, 1d
${F}
EOF
run 'valid flowchart, sequence, ER and gantt pass' 0 '4 mermaid block(s), 0 failing' -- --file "$TMP/valid.md"

# 3. The four traps in docs/lessons.md, one block each. This case is what fails if the parser
#    accepted everything.
cat > "$TMP/traps.md" <<EOF
Intro line.

${F}mermaid
sequenceDiagram
  W->>DB: profile in scope (x); archived?
  Note over W: x
${F}

${F}mermaid
flowchart TD
  L["\`load\` — ONE text column"] --> B
${F}

${F}mermaid
flowchart TD
  T["'Add \"x\" as a new movement'"] --> B
${F}

${F}mermaid
gantt
  title t
  section s
  Gantt (this) and the ledger : 2026-01-01, 1d
${F}
EOF
# The third trap must hold a backslash-quote inside the label, the way the lessons entry shows it.
if grep -qF 'Add \"x\" as' "$TMP/traps.md"; then ok 'trap 3 fixture holds a backslash-quote'; else bad 'trap 3 fixture lacks the backslash-quote'; fi
run 'the four lessons traps fail' 1 '4 mermaid block(s), 4 failing' -- --file "$TMP/traps.md"
has 'trap 1 (; in a sequence message) is named with its line' 'block 1 at line 3 (sequenceDiagram)'
has 'trap 2 (backtick in a label) is named with its line' 'block 2 at line 9 (flowchart TD)'
has 'trap 3 (escaped quote in a label) is named with its line' 'block 3 at line 14 (flowchart TD)'
has 'trap 4 (gantt keyword in a task) is named with its line' 'block 4 at line 19 (gantt)'

# 4. Not diagrams: a quoted example inside a longer outer fence, and a block inside an HTML comment.
cat > "$TMP/not-diagrams.md" <<EOF
${F}\`markdown
${F}mermaid
sequenceDiagram
  A->>B: broken; on purpose
${F}
${F}\`

<!--
${F}mermaid
sequenceDiagram
  A->>B: broken; commented out
${F}
-->
EOF
run 'examples and commented-out blocks are not parsed' 0 '0 mermaid block(s), 0 failing' -- --file "$TMP/not-diagrams.md"

# 5. Diagrams GitHub does render: in a block quote, in a list item; and CRLF line endings.
cat > "$TMP/containers.md" <<EOF
> ${F}mermaid
> sequenceDiagram
>   A->>B: broken; in a quote
> ${F}

- a list item

  ${F}mermaid
  flowchart TD
    L["\`load\` — in a list"] --> B
  ${F}
EOF
run 'blocks in a block quote and a list item are found' 1 '2 mermaid block(s), 2 failing' -- --file "$TMP/containers.md"
printf '%s&#109;ermaid\nsequenceDiagram\n  A->>B: broken; behind a character reference\n%s\n' "$F" "$F" > "$TMP/entity.md"
run 'an info string written as a character reference is still mermaid' 1 '1 mermaid block(s), 1 failing' -- --file "$TMP/entity.md"
printf '%smermaid\r\nflowchart TD\r\n  A --> B\r\n%s\r\n' "$F" "$F" > "$TMP/crlf.md"
run 'CRLF line endings parse' 0 '1 mermaid block(s), 0 failing' -- --file "$TMP/crlf.md"

# 6. A label full of HTML parses like any other (DOMPurify sanitises it under jsdom). That no script
#    runs rests on the JSDOM options in check-mermaid.mjs (no runScripts, no resources), not on
#    this case: inside jsdom a script would not see Node's process, so no assertion here could fail.
cat > "$TMP/hostile.md" <<EOF
${F}mermaid
flowchart TD
  A["<img src=x onerror='alert(1)'><script>alert(1)</script>"] --> B
${F}
EOF
run 'a label full of HTML parses' 0 '1 mermaid block(s), 0 failing' -- --file "$TMP/hostile.md"

# 7. Injection: description text and parser messages cannot act as workflow commands, and no
#    terminal escape or bidi control reaches stdout. The reported first line carries both, next to a
#    printable sentinel that must survive, so the check cannot pass by the line going unreported.
ESC=$'\e'
RLO="$(printf '\342\200\256')" # U+202E, right-to-left override
LRM="$(printf '\342\200\216')" # U+200E, left-to-right mark
cat > "$TMP/inject.md" <<EOF
${F}mermaid
::warning::forged ${ESC}]52;c;cHduZWQ=${ESC}\\ ${RLO}${LRM}SENTINEL-1
${F}

${F}mermaid
sequenceDiagram
  A->>B: x; a ##[error]forged %0A::notice::forged
  Note over A: x
${F}
EOF
OUT="$(GITHUB_ACTIONS=true node check-mermaid.mjs --file "$TMP/inject.md" 2>"$TMP/stderr")"
code=$?
if [ "$code" = 1 ] && [ "$(printf '%s\n' "$OUT" | tail -n 1)" = '2 mermaid block(s), 2 failing' ]; then
  ok 'injection fixture: both blocks fail'
else
  bad "injection fixture: exit $code, summary '$(printf '%s\n' "$OUT" | tail -n 1)'"
fi
if [ -s "$TMP/stderr" ]; then bad "injection: stderr is not empty: $(head -c 200 "$TMP/stderr")"; else ok 'injection: nothing on stderr'; fi
# Exactly one window: one stop line, then one matching resume line, then our one annotation.
starts="$(printf '%s\n' "$OUT" | grep -n '^::stop-commands::' || true)"
token="$(printf '%s\n' "$starts" | sed -n 's/^[0-9]*:::stop-commands::\(.*\)$/\1/p')"
if [ "$(printf '%s\n' "$starts" | grep -c .)" != 1 ] || [ -z "$token" ]; then
  bad "injection: want exactly one stop-commands line, got: $starts"
else
  start_n="${starts%%:*}"
  end_n="$(printf '%s\n' "$OUT" | grep -nxF "::$token::" | cut -d: -f1)"
  ann_n="$(printf '%s\n' "$OUT" | grep -nE '^::error::[0-9]+ of [0-9]+ Mermaid block\(s\) fail; the log above names each one$' | cut -d: -f1)"
  if [ -n "$end_n" ] && [ "$(printf '%s\n' "$end_n" | grep -c .)" = 1 ] && [ "$end_n" -gt "$start_n" ] &&
    [ -n "$ann_n" ] && [ "$ann_n" -gt "$end_n" ]; then
    ok 'injection: one window, closed, then the annotation'
  else
    bad "injection: window or annotation out of order (start $start_n, end '$end_n', annotation '$ann_n')"
  fi
  outside="$(printf '%s\n' "$OUT" | awk -v s="$start_n" -v e="${end_n:-999999}" 'NR < s || NR > e')"
  stray="$(printf '%s\n' "$outside" | sed 's/^[[:space:]]*//' | grep -E '^::' |
    grep -vE '^::error::[0-9]+ of [0-9]+ Mermaid block\(s\) fail; the log above names each one$')"
  if [ -z "$stray" ]; then ok 'injection: no workflow command outside the window but our own'; else bad "injection: stray command outside the window: $stray"; fi
  if printf '%s\n' "$outside" | grep -qF '##['; then bad 'injection: ##[ outside the window'; else ok 'injection: no ##[ outside the window'; fi
fi
if printf '%s\n' "$OUT" | grep -qF 'SENTINEL-1'; then ok 'injection: the forged line is reported'; else bad 'injection: the forged line is not reported'; fi
if printf '%s' "$OUT" | grep -q "$ESC"; then bad 'injection: an escape character reached stdout'; else ok 'injection: no escape character on stdout'; fi
if printf '%s' "$OUT" | grep -qF "$RLO"; then bad 'injection: a bidi override reached stdout'; else ok 'injection: no bidi override on stdout'; fi
if printf '%s' "$OUT" | grep -qF "$LRM"; then bad 'injection: a directional mark reached stdout'; else ok 'injection: no directional mark on stdout'; fi

# 8. The --event source.
printf '{"pull_request":{"number":7,"body":null}}' > "$TMP/null-body.json"
run 'an empty description passes' 0 '0 mermaid block(s), 0 failing' -- --event "$TMP/null-body.json"
node -e 'const fs=require("fs");fs.writeFileSync(process.argv[2],JSON.stringify({pull_request:{number:7,body:fs.readFileSync(process.argv[1],"utf8")}}))' "$TMP/traps.md" "$TMP/traps.json"
run 'a description with the traps fails' 1 '4 mermaid block(s), 4 failing' -- --event "$TMP/traps.json"
has 'the description is named as the source' 'PR #7 description  block 1 at line 3'
printf '{"pull_request":{"number":7,"body":42}}' > "$TMP/number-body.json"
run 'a body that is not a string is a usage error' 2 '' -- --event "$TMP/number-body.json"
printf '{}' > "$TMP/empty.json"
run 'a payload with no pull_request is a usage error' 2 '' -- --event "$TMP/empty.json"
run 'a missing payload file is a usage error' 2 '' -- --event "$TMP/nope.json"
OUT="$(GITHUB_RUN_ATTEMPT=2 node check-mermaid.mjs --event "$TMP/null-body.json" 2>&1)"
if [ $? = 2 ] && printf '%s' "$OUT" | grep -qF 'edit the description or push to re-check'; then ok 'a re-run attempt is refused'; else bad "a re-run attempt is not refused: $OUT"; fi
run 'no arguments is a usage error' 2 '' --

# 8b. Contrast: a fill needs a readable color, read per statement, after the block parses.
contrast() { # <name> <exit> <style lines…>: a flowchart with those lines
  local name="$1" code="$2" failing
  shift 2
  failing="$code" # one block, so the exit code is also the number of failing blocks
  { printf '%smermaid\nflowchart TD\n  A --> B\n' "$F"; printf '  %s\n' "$@"; printf '%s\n' "$F"; } > "$TMP/contrast.md"
  run "$name" "$code" "1 mermaid block(s), $failing failing" -- --file "$TMP/contrast.md"
}
contrast 'a named fill with no color fails' 1 'style A fill:lightyellow'
has 'the fill with no color is named' '"style A fill:lightyellow" sets fill but no color'
contrast 'a classDef fill with no color fails' 1 'classDef hot fill:#fde68a,stroke:#b45309'
contrast 'a hex fill with a named color passes' 0 'style A fill:#fff,color:black'
contrast 'the progress chart highlight passes' 0 'style A fill:#fde68a,stroke:#b45309,color:#111827'
contrast 'a hex pair just under 4.5:1 fails' 1 'style A fill:#fff,color:#777777'
has 'the ratio is given' '4.48:1, below 4.5:1'
contrast 'a hex pair just over 4.5:1 passes' 0 'style A fill:#fff,color:#767676'
contrast 'a style after a ; is read' 1 'style A fill:#fff,color:#000;style B fill:#eee'
contrast 'fill:none needs no color' 0 'style A fill:none,stroke:#333' 'style B fill:transparent'
contrast 'fill-opacity is not fill' 0 'style A stroke:#333,fill-opacity:0.5'
contrast 'a commented-out style is not read' 0 '%% style A fill:#fff; style B fill:#eee'
contrast 'two bad styles are one failing block' 1 'style A fill:#fff' 'style B fill:#eee'
has 'the second bad style is named too' '"style B fill:#eee" sets fill but no color'
cat > "$TMP/contrast-containers.md" <<EOF
> ${F}mermaid
> flowchart TD
>   A --> B
>   style A fill:#fff
> ${F}

- a list item

  ${F}mermaid
  flowchart TD
    A --> B
    style A fill:#fff
  ${F}
EOF
run 'a fill in a block quote and in a list item is found' 1 '2 mermaid block(s), 2 failing' -- --file "$TMP/contrast-containers.md"

# 8c. --stdin, alone and the way gh-post.mjs runs it: under node --permission, able to read this
#     folder and nothing else, with PATH as its whole environment. On CI's Node this is the proof that
#     the confined checker works there (docs/plans/dx-outbound-text-check.md, 2).
last() { printf '%s\n' "$OUT" | tail -n 1; }
OUT="$(node check-mermaid.mjs --stdin < "$TMP/traps.md" 2>&1)"
if [ $? = 1 ] && [ "$(last)" = '4 mermaid block(s), 4 failing' ]; then ok '--stdin reads the text piped in'; else bad "--stdin: $OUT"; fi
run '--stdin with --file is a usage error' 2 '' -- --stdin --file "$TMP/valid.md"
run '--stdin with --event is a usage error' 2 '' -- --stdin --event "$TMP/null-body.json"
NODE="$(node -p process.execPath)"
HERE="$(pwd -P)"
confined() { env -i PATH="$PATH" "$NODE" --permission --allow-fs-read="$HERE/*" "$@"; }
OUT="$(confined "$HERE/check-mermaid.mjs" --stdin < "$TMP/valid.md" 2>&1)"
if [ $? = 0 ] && [ "$(last)" = '4 mermaid block(s), 0 failing' ]; then ok 'confined: good blocks pass'; else bad "confined, good blocks: $OUT"; fi
OUT="$(confined "$HERE/check-mermaid.mjs" --stdin < "$TMP/traps.md" 2>&1)"
if [ $? = 1 ] && [ "$(last)" = '4 mermaid block(s), 4 failing' ]; then ok 'confined: bad blocks fail'; else bad "confined, bad blocks: $OUT"; fi
OUT="$(confined "$HERE/check-mermaid.mjs" --file "$TMP/valid.md" 2>&1)"
if [ $? = 2 ] && printf '%s' "$OUT" | grep -qF ERR_ACCESS_DENIED; then ok 'confined: a file outside the folder cannot be read'; else bad "confined, a read outside: $OUT"; fi
denied() { # <name> <code to run>
  OUT="$(confined -e "$2" 2>&1)"
  if [ $? != 0 ] && printf '%s' "$OUT" | grep -qF ERR_ACCESS_DENIED; then ok "confined: $1 is denied"; else bad "confined, $1 is not denied: $OUT"; fi
}
denied 'writing a file' "require('fs').writeFileSync('$TMP/probe', 'x')"
denied 'starting a process' "require('child_process').execFileSync('true')"
denied 'starting a worker' "new (require('worker_threads').Worker)('1', { eval: true })"

# 8d. gh-post.mjs joined to this checker, confined, with the installed packages (its own suite uses a
#     stub). `check` posts nothing, and the term list is made up.
printf '[third-party]\nZebulonquix\n' > "$TMP/terms.txt" && chmod 600 "$TMP/terms.txt"
joined() { MAT_PLAN_PII_TERMS="$TMP/terms.txt" node ../scripts/gh-post.mjs check --body-file "$1" 2>&1; }
OUT="$(joined "$TMP/valid.md")"
if [ $? = 0 ] && [ "$(last)" = 'gh-post: the checks pass; nothing was posted' ]; then ok 'gh-post: good blocks pass'; else bad "gh-post, good blocks: $OUT"; fi
OUT="$(joined "$TMP/traps.md")"
if [ $? = 1 ] && printf '%s\n' "$OUT" | grep -qxF '4 mermaid block(s), 4 failing'; then ok 'gh-post: bad blocks are refused'; else bad "gh-post, bad blocks: $OUT"; fi
has 'gh-post: a bad block is named with its line' 'block 1 at line 3 (sequenceDiagram)'

# 9. Through `pnpm … check`, a relative --file is read from the caller's directory (INIT_CWD), not the
#    package's. Simulated with the variables pnpm sets, so no install runs here.
mkdir -p "$TMP/caller"
cp "$TMP/valid.md" "$TMP/caller/rel.md"
OUT="$(npm_lifecycle_event=check INIT_CWD="$TMP/caller" node check-mermaid.mjs --file rel.md 2>&1)"
if [ $? = 0 ] && [ "$(printf '%s\n' "$OUT" | tail -n 1)" = '4 mermaid block(s), 0 failing' ]; then ok 'a relative path is read from the caller'; else bad "a relative path is not read from the caller: $OUT"; fi

# 10. In CI a usage error is windowed too: stdout holds only the open and close markers.
OUT="$(GITHUB_ACTIONS=true node check-mermaid.mjs --file "$TMP/nope.md" 2>/dev/null)"
code=$?
if [ "$code" = 2 ] && [ "$(printf '%s\n' "$OUT" | wc -l | tr -d ' ')" = 2 ] &&
  printf '%s\n' "$OUT" | head -n 1 | grep -qE '^::stop-commands::[0-9a-f-]{36}$' &&
  [ "$(printf '%s\n' "$OUT" | tail -n 1)" = "::$(printf '%s\n' "$OUT" | head -n 1 | sed 's/^::stop-commands:://')::" ]; then
  ok 'a usage error in CI opens and closes the window'
else
  bad "a usage error in CI is not windowed (exit $code): $OUT"
fi

# 11. A crash exits 3, and nothing printed after it, the crash text or a report, lands outside a
#     stop-commands window. (a) mid-run: a copy of the script throws from a timer while main() waits
#     just before printing its report, so the report must be skipped; deterministic on any Node.
#     (b) after the run: a throw from a preloaded timer, which fires once main() has finished.
outside_of() {
  printf '%s\n' "$1" | awk '
    /^::stop-commands::/ { tok = substr($0, 18); inwin = 1; next }
    inwin && $0 == "::" tok "::" { inwin = 0; next }
    !inwin { print }'
}
crash_case() { # <name> <marker> <also forbidden outside the window, ERE> <command…>
  name="$1" marker="$2" forbid="$3"
  shift 3
  OUT="$(GITHUB_ACTIONS=true "$@" 2>/dev/null)"
  code=$?
  outside="$(outside_of "$OUT")"
  if [ "$code" = 3 ] && printf '%s\n' "$OUT" | grep -qF "$marker" &&
    ! printf '%s\n' "$outside" | grep -qE "$marker|crashed|$forbid"; then
    ok "$name: exits 3 with everything after the crash windowed"
  else
    bad "$name: exit $code, outside the window: $(printf '%s' "$outside" | head -c 300)"
  fi
}
mkdir -p "$TMP/crashcopy"
ln -s "$PWD/node_modules" "$TMP/crashcopy/node_modules"
anchor='for (const r of report) console.log(clean(r));'
if grep -qF "$anchor" check-mermaid.mjs; then
  awk -v a="$anchor" 'index($0, a) > 0 {
      print "  setTimeout(() => { throw new Error(\"late-mid\"); }, 5);"
      print "  await new Promise((r) => setTimeout(r, 50));"
    } { print }' check-mermaid.mjs > "$TMP/crashcopy/check-mermaid.mjs"
  crash_case 'a crash mid-run' late-mid 'FAIL|::error::|mermaid block' node "$TMP/crashcopy/check-mermaid.mjs" --file "$TMP/traps.md"
else
  bad 'a crash mid-run: the report loop this case hooks into was not found'
fi
# The summary and annotation printed before this crash; only the crash text must be windowed.
crash_case 'a crash after the run' late-after '^ +at ' node \
  --import "data:text/javascript,setTimeout(()=>{throw new Error('late-after')},300)" \
  check-mermaid.mjs --file "$TMP/traps.md"

echo "check-mermaid self-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
