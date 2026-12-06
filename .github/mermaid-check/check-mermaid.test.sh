#!/usr/bin/env bash
# Self-test for check-mermaid.mjs (DX-20). Runs in .github/workflows/pr-mermaid.yml after that
# workflow's install, never in guards:test (which runs before any install). No network.
# Every case asserts the exit code AND the exact summary line, so a crash (exit 3, no summary) or a
# parser that accepts everything (case 3) fails the suite.
set -u
cd "$(dirname "$0")"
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
sed -i.bak 's/T\["'"'"'Add "x" as/T["'"'"'Add \\"x\\" as/' "$TMP/traps.md" && rm -f "$TMP/traps.md.bak"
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
#    terminal escape reaches stdout.
ESC=$'\e'
RLO="$(printf '\342\200\256')" # U+202E, right-to-left override
cat > "$TMP/inject.md" <<EOF
${F}mermaid
::warning::forged first line ${RLO}reversed
${F}

${F}mermaid
sequenceDiagram
  A->>B: x; a ##[error]forged %0A::notice::forged ${ESC}]52;c;cHduZWQ=${ESC}\\
  Note over A: x
${F}
EOF
OUT="$(GITHUB_ACTIONS=true node check-mermaid.mjs --file "$TMP/inject.md" 2>/dev/null)"
code=$?
if [ "$code" = 1 ] && [ "$(printf '%s\n' "$OUT" | tail -n 1)" = '2 mermaid block(s), 2 failing' ]; then
  ok 'injection fixture: both blocks fail'
else
  bad "injection fixture: exit $code, summary '$(printf '%s\n' "$OUT" | tail -n 1)'"
fi
token="$(printf '%s\n' "$OUT" | sed -n 's/^::stop-commands::\(.*\)$/\1/p' | head -n 1)"
if [ -z "$token" ]; then
  bad 'injection: no stop-commands window'
else
  outside="$(printf '%s\n' "$OUT" | awk -v t="::$token::" -v s="::stop-commands::$token" '
    $0 == s { inwin = 1; print; next }
    $0 == t { inwin = 0; print; next }
    !inwin { print }')"
  stray="$(printf '%s\n' "$outside" | sed 's/^[[:space:]]*//' | grep -E '^::' |
    grep -vxF -e "::stop-commands::$token" -e "::$token::" |
    grep -vE '^::error::[0-9]+ of [0-9]+ Mermaid block\(s\) do not parse; the log above names each one$')"
  if [ -z "$stray" ]; then ok 'injection: no workflow command outside the window but our own'; else bad "injection: stray command outside the window: $stray"; fi
  if printf '%s\n' "$outside" | grep -qF '##['; then bad 'injection: ##[ outside the window'; else ok 'injection: no ##[ outside the window'; fi
  if printf '%s\n' "$OUT" | grep -qF 'forged first line'; then ok 'injection: the forged line is reported (inside the window)'; else bad 'injection: the forged block is not reported'; fi
fi
if printf '%s' "$OUT" | grep -q "$ESC"; then bad 'injection: an escape character reached stdout'; else ok 'injection: no escape character on stdout'; fi
if printf '%s' "$OUT" | grep -qF "$RLO"; then bad 'injection: a bidi override reached stdout'; else ok 'injection: no bidi override on stdout'; fi

# 8. The --event source.
printf '{"pull_request":{"number":7,"body":null}}' > "$TMP/null-body.json"
run 'an empty description passes' 0 '0 mermaid block(s), 0 failing' -- --event "$TMP/null-body.json"
node -e 'const fs=require("fs");fs.writeFileSync(process.argv[2],JSON.stringify({pull_request:{number:7,body:fs.readFileSync(process.argv[1],"utf8")}}))' "$TMP/traps.md" "$TMP/traps.json"
run 'a description with the traps fails' 1 '4 mermaid block(s), 4 failing' -- --event "$TMP/traps.json"
has 'the description is named as the source' 'PR #7 description  block 1 at line 3'
printf '{}' > "$TMP/empty.json"
run 'a payload with no pull_request is a usage error' 2 '' -- --event "$TMP/empty.json"
run 'a missing payload file is a usage error' 2 '' -- --event "$TMP/nope.json"
OUT="$(GITHUB_RUN_ATTEMPT=2 node check-mermaid.mjs --event "$TMP/null-body.json" 2>&1)"
if [ $? = 2 ] && printf '%s' "$OUT" | grep -qF 'edit the description to re-check'; then ok 'a re-run attempt is refused'; else bad "a re-run attempt is not refused: $OUT"; fi
run 'no arguments is a usage error' 2 '' --

echo "check-mermaid self-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
