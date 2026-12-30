#!/usr/bin/env bash
# Self-test for check-bundle-size.mjs (PERF-1 (b)). Offline: every case is two fake projects, the
# PR's and its base's, copies of one `mktemp -d` git repo, with real chunk files of known sizes and
# the small `.next` JSON the guard reads. Expected numbers are literals, never computed by the guard (docs/lessons.md → "THE
# RECURRING ONE"). Plans: docs/plans/perf-1-bundle-size.md → Test plan, and
# docs/plans/perf-1-bundle-guard-vs-main.md → Acceptance (the comparison with the base's build).
#
#   bash .github/scripts/check-bundle-size.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

guard="$(cd "$(dirname "$0")" && pwd)/check-bundle-size.mjs"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
n=0

# ── The green template ─────────────────────────────────────────────────────────────────────────────
# The app-paths manifest is the REAL 20-key one from a Next 16.4.5 build, copied literally: 17 `/page`
# keys, minus `/_global-error/page`, is 16 rows.
t="$tmp/template"
nx="$t/apps/web/.next"
mkdir -p "$nx/diagnostics" "$nx/server" "$nx/static/chunks/app" "$t/.github"
cat >"$nx/server/app-paths-manifest.json" <<'EOF'
{
  "/_global-error/page": "app/_global-error/page.js",
  "/_not-found/page": "app/_not-found/page.js",
  "/design/program/page": "app/design/program/page.js",
  "/design/tokens/page": "app/design/tokens/page.js",
  "/favicon.ico/route": "app/favicon.ico/route.js",
  "/p/[profileId]/edit/page": "app/p/[profileId]/edit/page.js",
  "/p/[profileId]/export/route": "app/p/[profileId]/export/route.js",
  "/p/[profileId]/page": "app/p/[profileId]/page.js",
  "/p/[profileId]/routine/page": "app/p/[profileId]/routine/page.js",
  "/p/new/page": "app/p/new/page.js",
  "/p/page": "app/p/page.js",
  "/page": "app/page.js",
  "/privacy/page": "app/privacy/page.js",
  "/programs/[programId]/page": "app/programs/[programId]/page.js",
  "/programs/[programId]/workouts/[workoutId]/page": "app/programs/[programId]/workouts/[workoutId]/page.js",
  "/programs/[programId]/workouts/new/page": "app/programs/[programId]/workouts/new/page.js",
  "/programs/how-to/[optionId]/route": "app/programs/how-to/[optionId]/route.js",
  "/programs/items/route": "app/programs/items/route.js",
  "/programs/page": "app/programs/page.js",
  "/settings/page": "app/settings/page.js",
  "/sign-in/[[...rest]]/page": "app/sign-in/[[...rest]]/page.js"
}
EOF
printf '{"name":"Next.js","version":"16.4.5"}' >"$nx/diagnostics/framework.json"
printf '{"pages":{},"polyfillFiles":["static/chunks/polyfill.js"],"rootMainFiles":[]}' >"$nx/build-manifest.json"
ROUTES=(/ /_not-found /design/program /design/tokens /p/[profileId]/edit /p/[profileId] \
  /p/[profileId]/routine /p/new /p /privacy /programs/[programId] \
  /programs/[programId]/workouts/[workoutId] /programs/[programId]/workouts/new /programs /settings \
  /sign-in/[[...rest]])
# Every route loads shared.js (600 B) + its own r<i>.js (400 B), except /p/[profileId], whose own
# chunk is 10,000 B so it can shrink by 8 KiB. lazy.js is dynamic()-only; the polyfill and the
# source map are not counted.
head -c 600 /dev/zero >"$nx/static/chunks/shared.js"
head -c 50000 /dev/zero >"$nx/static/chunks/polyfill.js"
head -c 999 /dev/zero >"$nx/static/chunks/shared.js.map"
head -c 100 /dev/zero >"$nx/static/chunks/app/lazy.js"
stats='['
for i in "${!ROUTES[@]}"; do
  r="${ROUTES[$i]}"
  if [ "$r" = "/p/[profileId]" ]; then head -c 10000 /dev/zero >"$nx/static/chunks/r$i.js"
  else head -c 400 /dev/zero >"$nx/static/chunks/r$i.js"; fi
  [ "$i" -gt 0 ] && stats+=','
  stats+="{\"route\":\"$r\",\"firstLoadUncompressedJsBytes\":1,\"firstLoadChunkPaths\":[\".next/static/chunks/shared.js\",\".next/static/chunks/r$i.js\"]}"
done
printf '%s]' "$stats" >"$nx/diagnostics/route-bundle-stats.json"
# The /p/[profileId] chunk, by name, for the cases that grow or shrink it.
for i in "${!ROUTES[@]}"; do [ "${ROUTES[$i]}" = "/p/[profileId]" ] && PROFILE_CHUNK="r$i.js"; done
# Every row of the template, as the guard measures it: 1,000 B a route (600 + 400), 10,600 B on
# /p/[profileId] (600 + 10,000), 100 B of lazy chunks.
g() { git -C "$t" -c user.name=t -c user.email=t@example.invalid "$@"; }
git init -q "$t" && g add -A && g commit -qm 'the base'
BASE_SHA_GREEN="$(g rev-parse HEAD)"

# fresh: the PR's project in $p (cwd for the guard) and the base's in $bp, both copies of the template
# (so the base folder's HEAD is BASE_SHA_GREEN); the default env reset to a pull_request.
fresh() {
  n=$((n + 1)); p="$tmp/c$n"; bp="$tmp/b$n"; cp -R "$t" "$p"; cp -R "$t" "$bp"
  c="$p/apps/web/.next/static/chunks"; bc="$bp/apps/web/.next/static/chunks"
  pn="$p/apps/web/.next"; bn="$bp/apps/web/.next"
  EV=pull_request; BO=success; BBO=success; SKIP=; BS="$BASE_SHA_GREEN"; CI=; EVF=; LBL=
  XARGS=(--base-next-dir "$bn")
}
# json <file> <js mutating x> : edit a fixture JSON file
json() {
  node -e 'const fs=require("fs"),f=process.argv[1]; let x=JSON.parse(fs.readFileSync(f)); x=(new Function("x", process.argv[2]+"; return x"))(x); fs.writeFileSync(f, JSON.stringify(x))' "$1" "$2"
}
# addroute <.next dir> <route> : one more page, loading only shared.js (600 B)
addroute() {
  json "$1/server/app-paths-manifest.json" "x[$(node -e 'console.log(JSON.stringify(process.argv[1]+"/page"))' "$2")] = 'x'"
  json "$1/diagnostics/route-bundle-stats.json" "x.push({route: $(node -e 'console.log(JSON.stringify(process.argv[1]))' "$2"), firstLoadUncompressedJsBytes: 1, firstLoadChunkPaths: ['.next/static/chunks/shared.js']})"
}
# droproute <.next dir> <route>
droproute() {
  json "$1/server/app-paths-manifest.json" "delete x[$(node -e 'console.log(JSON.stringify(process.argv[1]+"/page"))' "$2")]"
  json "$1/diagnostics/route-bundle-stats.json" "x = x.filter((r) => r.route !== $(node -e 'console.log(JSON.stringify(process.argv[1]))' "$2"))"
}
# expect <name> <exit> <text> : run the guard in $p; a text starting with ! must NOT appear
expect() {
  # The runner's own event and label never reach a case: CI runs this suite inside a real PR or push.
  out="$(cd "$p" && env -u GITHUB_ACTIONS -u GITHUB_STEP_SUMMARY -u GITHUB_EVENT_PATH \
    -u BUNDLE_GROWTH_ACCEPTED GITHUB_EVENT_NAME="$EV" \
    BUILD_OUTCOME="$BO" BASE_BUILD_OUTCOME="$BBO" SKIP_BUNDLE_BASE="$SKIP" BASE_SHA="$BS" \
    ${CI:+GITHUB_ACTIONS=true} ${EVF:+GITHUB_EVENT_PATH="$EVF"} ${LBL:+BUNDLE_GROWTH_ACCEPTED="$LBL"} \
    node "$guard" --summary "$p/summary.md" ${XARGS[@]+"${XARGS[@]}"} 2>&1)"
  code=$?
  if [ "${3#!}" != "$3" ]; then grep -qF -- "${3#!}" <<<"$out" && hit=0 || hit=1
  else { [ -z "$3" ] || grep -qF -- "$3" <<<"$out"; } && hit=1 || hit=0; fi
  if [ "$code" -ne "$2" ] || [ "$hit" -ne 1 ]; then
    printf '✗ %s: want exit %s + "%s", got %s\n%s\n' "$1" "$2" "$3" "$code" "$out"
    [ -n "${GITHUB_ACTIONS:-}" ] && printf '::error::check-bundle-size self-test: %s (want exit %s, got %s)\n' "$1" "$2" "$code"
    fails=$((fails + 1))
  else printf '✓ %s\n' "$1"; fi
}
# event <body> : a pull_request event file for this case; EVF names it. `null` writes a JSON null
# (a PR with no description). The label is LBL=true, as CI sets BUNDLE_GROWTH_ACCEPTED.
event() {
  EVF="$p/event.json"
  node -e 'const [f, b] = process.argv.slice(1); require("fs").writeFileSync(f, JSON.stringify({ pull_request: { body: b === "null" ? null : b, labels: [] } }))' "$EVF" "$1"
}
grow() { head -c "$2" /dev/zero >>"$c/$1"; }
growbase() { head -c "$2" /dev/zero >>"$bc/$1"; }
# insummary <name> <text> : the step summary file of the last run has <text>
insummary() {
  if grep -qF -- "$2" "$p/summary.md" 2>/dev/null; then printf '✓ %s\n' "$1"
  else printf '✗ %s: want "%s" in the summary file\n' "$1" "$2"; fails=$((fails + 1)); fi
}

# ── Acceptance 1–2: compared with the base's build; the boundary ──────────────────────────────────
fresh; expect "equal to the base, real 20-key manifest" 0 '| / | 1000 | 1000 | 0 |'
expect "pass is in the status line" 0 'Bundle size: **pass**'
insummary "the summary file has the table" '| / | 1000 | 1000 | 0 |'
insummary "the summary names the base" "the base's build (${BASE_SHA_GREEN:0:12}"
fresh; grow "$PROFILE_CHUNK" 8192; expect "+8192 is on the boundary and passes" 0 '| /p/[profileId] | 10600 | 18792 | +8.0 KiB |'
fresh; grow "$PROFILE_CHUNK" 8193
expect "+8193 on /p/[profileId] fails" 1 "::error::bundle: /p/[profileId] +8.0 KiB (+8,193 B; 10,600 → 18,793); budget +8.0 KiB against the base's build"
fresh; grow app/lazy.js 8193
expect "dynamic()-only chunk grows 8193, no route moves" 1 '::error::bundle: (lazy client chunks) +8.0 KiB (+8,193 B; 100 → 8,293)'
fresh; grow app/lazy.js 8193; expect "dynamic()-only growth moves no route" 1 '!::error::bundle: /p/'
# The point of the change: growth already on main is not this PR's. Both builds carry +20,000 B.
fresh; grow "$PROFILE_CHUNK" 20000; growbase "$PROFILE_CHUNK" 20000
expect "growth the base already has is not this PR's" 0 '| /p/[profileId] | 30600 | 30600 | 0 |'
fresh; growbase "$PROFILE_CHUNK" 20000; grow "$PROFILE_CHUNK" 28193
expect "on a grown base, the PR's own +8193 still fails" 1 '+8,193 B; 30,600 → 38,793'
# A regrouping (#798): the shared chunk becomes one copy per route. The files on disk grow 9,000 B,
# past the budget, but no route loads more and no lazy chunk moves, so it passes.
fresh; rm "$c/shared.js"
for i in "${!ROUTES[@]}"; do head -c 600 /dev/zero >"$c/s$i.js"; done
json "$pn/diagnostics/route-bundle-stats.json" 'x.forEach((r, i) => { r.firstLoadChunkPaths = r.firstLoadChunkPaths.map((q) => q.endsWith("/shared.js") ? `.next/static/chunks/s${i}.js` : q); })'
expect "a regrouping that duplicates shared code across routes passes" 0 '| (lazy client chunks) | 100 | 100 | 0 |'
# A symlink in first-load to a lazy chunk: compared by real path, so the chunk leaves the lazy row.
fresh; ln -s app/lazy.js "$c/alias.js"
json "$pn/diagnostics/route-bundle-stats.json" 'x[0].firstLoadChunkPaths.push(".next/static/chunks/alias.js")'
expect "a first-load symlink to a lazy chunk takes it out of the lazy row" 0 '| (lazy client chunks) | 100 | 0 | -100 B |'

# ── Acceptance 3: a shrink passes ─────────────────────────────────────────────────────────────────
fresh; head -c 1000 /dev/zero >"$c/$PROFILE_CHUNK"
expect "-9000 passes (no committed headroom to hide growth in)" 0 '| /p/[profileId] | 10600 | 1600 | -8.8 KiB |'

# ── Acceptance 4: new and gone routes are flagged, not failed ─────────────────────────────────────
fresh; addroute "$pn" /extra
expect "a route new in the PR is a warning" 0 '::warning::bundle: /extra is new in this PR (600 B); nothing to compare it with'
expect "a new route is in the status line" 0 'New, not budgeted: /extra (600 B).'
expect "a new route is in the table" 0 '| /extra | — | 600 | new |'
fresh; droproute "$pn" /privacy
expect "a route gone in the PR is a notice" 0 '::notice::bundle: /privacy is gone in this PR (was 1,000 B)'
expect "a gone route is in the table" 0 '| /privacy | 1000 | — | gone |'

# ── Acceptance 5: fail closed when the base was not measured ──────────────────────────────────────
fresh; BS=; expect "BASE_SHA empty on a pull_request" 2 'BASE_SHA is empty on a pull_request'
fresh; XARGS=(); expect "no --base-next-dir on a pull_request" 2 '--base-next-dir is required'
fresh; XARGS=(--base-next-dir "$pn"); expect "the base is this PR's own .next" 2 "this PR's own .next"
fresh; ln -s "$pn" "$tmp/same$n"; XARGS=(--base-next-dir "$tmp/same$n")
expect "the base is this PR's own .next through a symlink" 2 "this PR's own .next"
fresh; XARGS=(--base-next-dir "$tmp/nowhere"); expect "the base's .next does not exist" 2 "the base's build: no"
fresh; git -C "$bp" -c user.name=t -c user.email=t@example.invalid commit -q --allow-empty -m 'not the base'
expect "the base folder is not at BASE_SHA" 2 'the base folder is at'
fresh; BS=0000000000000000000000000000000000000001; expect "BASE_SHA names a missing commit" 2 "cannot read the base folder's commit"
for o in skipped failure cancelled ''; do
  fresh; BBO="$o"; expect "BASE_BUILD_OUTCOME=${o:-empty} fails closed" 2 "the base's build outcome is ${o:-(empty)}"
done
fresh; rm "$bn/diagnostics/route-bundle-stats.json"
expect "a refusal on the base's side names the base's build" 2 "the base's build: cannot read route-bundle-stats.json"
fresh; rm "$pn/diagnostics/route-bundle-stats.json"
expect "a refusal on the PR's side names the PR's build" 2 "this PR's build: cannot read route-bundle-stats.json"
fresh; XARGS=(--base-next-dir); expect "--base-next-dir with no value" 2 '--base-next-dir needs a value'

# ── Acceptance 6: the ci-skip-bundle-base label ───────────────────────────────────────────────────
fresh; SKIP=true; BBO=failure; rm -rf "$bn"
expect "label + a failed base build: not compared, a warning" 0 '::warning::bundle: not compared'
insummary "label: the summary says not compared" 'Bundle size: **not compared**'
expect "label: never says pass" 0 '!**pass**'
fresh; SKIP=true; grow "$PROFILE_CHUNK" 8193; expect "label + a base that built: still compared" 1 '+8,193 B'
fresh; SKIP=true; BBO=skipped; expect "label + a skipped base build still fails closed" 2 "the base's build outcome is skipped"
fresh; SKIP=1; BBO=failure; expect "only SKIP_BUNDLE_BASE=true is the label" 2 "the base's build outcome is failure"

# ── The bundle-growth-accepted label and the body's attribution lines ─────────────────────────────
WHY='the extras section and its writes, needed on first paint'
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/p/[profileId]\`: $WHY"; LBL=true
expect "label + a line for the grown row: accepted" 0 "::warning::bundle: /p/[profileId] +8.0 KiB (+8,193 B; 10,600 → 18,793); past the budget +8.0 KiB, accepted under the bundle-growth-accepted label: $WHY"
expect "accepted: the table marks the row" 0 '| /p/[profileId] | 10600 | 18793 | +8.0 KiB, accepted |'
expect "accepted: the status line" 0 'Bundle size: **growth accepted**, 1 row(s) past +8.0 KiB'
expect "accepted: never says pass" 0 '!**pass**'
expect "accepted: no error" 0 '!::error::'
insummary "accepted: the summary names the row and its delta" '/p/[profileId] (+8.0 KiB)'
grep -qF -- "$WHY" "$p/summary.md" && { printf '✗ the reason reached the step summary\n'; fails=$((fails + 1)); } \
  || printf '✓ the reason is not in the step summary\n'
fresh; grow "$PROFILE_CHUNK" 8193; event "Some summary text."; LBL=true
expect "the label alone accepts nothing" 1 'the PR has the bundle-growth-accepted label, but its body has no line "Bundle growth `/p/[profileId]`: <what grew and why>"'
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/p/[profileId]\`: $WHY"
expect "a line alone accepts nothing" 1 'the PR body attributes it; add the bundle-growth-accepted label, then push'
expect "unlabelled: the reason is never printed" 1 "!$WHY"
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/p/[profileId]\`: $WHY"; LBL=1
expect "only BUNDLE_GROWTH_ACCEPTED=true is the label" 1 'the PR body attributes it'
fresh; grow "$PROFILE_CHUNK" 8193; event 'no line here'
expect "neither: the error says how" 1 'if this growth is intended, add the bundle-growth-accepted label'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
expect "no event file: the row fails, with the existing error" 1 "budget +8.0 KiB against the base's build. the PR has the bundle-growth-accepted label"
fresh; grow "$PROFILE_CHUNK" 8193; grow app/lazy.js 8193; event "- Bundle growth \`/p/[profileId]\`: $WHY"; LBL=true
expect "two rows past, one attributed: fails" 1 '::error::bundle: (lazy client chunks) +8.0 KiB'
expect "two rows past: the attributed one is a warning" 1 '::warning::bundle: /p/[profileId] +8.0 KiB'
expect "two rows past: the status counts both" 1 '1 row(s) grew past +8.0 KiB against the base'"'"'s build ('"${BASE_SHA_GREEN:0:12}"', Next 16.4.5) and are not accepted (1 more accepted'
fresh; grow "$PROFILE_CHUNK" 8193; grow app/lazy.js 8193; LBL=true
event "$(printf '* Bundle growth `/p/[profileId]`: %s\r\n\t+ Bundle growth `(lazy client chunks)`: the add sheets, loaded once Add shows' "$WHY")"
expect "CRLF body, list markers, the lazy row attributed: accepted" 0 'Bundle size: **growth accepted**, 2 row(s) past'
fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf 'intro\rBundle growth `/p/[profileId]`: %s' "$WHY")"; LBL=true
expect "a CR-only body is split" 0 'Bundle size: **growth accepted**'
fresh; grow "$PROFILE_CHUNK" 8193; event "-Bundle growth \`/p/[profileId]\`: $WHY"; LBL=true
expect "a list marker with no space after it does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "**Bundle growth** \`/p/[profileId]\`: $WHY"; LBL=true
expect "a bold prefix does not count" 1 'its body has no line'
for empty in '<!-->' '<!--->'; do
  fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf '%s text\nBundle growth `/p/[profileId]`: %s' "$empty" "$WHY")"; LBL=true
  expect "$empty is an empty comment" 0 'Bundle size: **growth accepted**'
done
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/privacy\`: $WHY"; LBL=true
expect "a line for a different row does not count" 1 '::error::bundle: /p/[profileId]'
fresh; grow "$PROFILE_CHUNK" 8193; event 'Bundle growth `/p/[profileId]`: too short'; LBL=true
expect "a reason under 20 characters does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth /p/[profileId]: $WHY"; LBL=true
expect "the row without backticks does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "bundle growth \`/p/[profileId]\`: $WHY"; LBL=true
expect "another casing does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf '<!--\nBundle growth `/p/[profileId]`: %s\n-->' "$WHY")"; LBL=true
expect "a line inside an HTML comment does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf 'text <!-- a --> more\n<!--\nBundle growth `/p/[profileId]`: %s' "$WHY")"; LBL=true
expect "a line after an unclosed comment does not count" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf '<!-- x -->\nBundle growth `/p/[profileId]`: %s' "$WHY")"; LBL=true
expect "a line after a closed comment counts" 0 'Bundle size: **growth accepted**'
fresh; grow "$PROFILE_CHUNK" 8193; event "$(printf '```\nBundle growth `/p/[profileId]`: %s\n```' "$WHY")"; LBL=true
expect "a line inside a code fence counts (a reader can see it)" 0 'Bundle size: **growth accepted**'
fresh; grow "$PROFILE_CHUNK" 8193; event null; LBL=true
expect "a null body with the label: fails" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
event "$(printf 'Bundle growth `/p/[profileId]`: short\nBundle growth `/p/[profileId]`: first reason that qualifies, it counts\nBundle growth `/p/[profileId]`: second reason, which is ignored')"
expect "the first line that qualifies wins" 0 'label: first reason that qualifies, it counts'
expect "a later line is not printed" 0 '!second reason'
fresh; grow "$PROFILE_CHUNK" 8193; event 'Bundle growth `/p/[profileId]`: a|b %0A ::error::injected and more'; LBL=true
expect "a reason is escaped in the annotation" 0 'label: a|b %250A ::error::injected and more'
fresh; grow "$PROFILE_CHUNK" 8193; event 'Bundle growth `/p/[profileId]`: masks it ##[add-mask]FAIL and ##[stop-commands]t'; LBL=true
expect "##[ in a reason is broken" 0 'label: masks it ## [add-mask]FAIL and ## [stop-commands]t'
grep -qF '##[' <<<"$out" && { printf '✗ a raw ##[ reached the log\n'; fails=$((fails + 1)); } || printf '✓ no raw ##[ in the log\n'
# Invisible characters, built from octal bytes so the test source holds none (hooks.test.sh's way):
# U+202E, U+2066, U+200F, U+200B, U+2028, U+E0041 (a tag character).
rlo="$(printf '\342\200\256')"; lri="$(printf '\342\201\246')"; rlm="$(printf '\342\200\217')"
zws="$(printf '\342\200\213')"; lsep="$(printf '\342\200\250')"; tag="$(printf '\363\240\201\201')"
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
event "$(printf 'Bundle growth `/p/[profileId]`: bidi %s and %s and %s, zw %s, sep %s, tag %s, tab\there and esc \033[31m' "$rlo" "$lri" "$rlm" "$zws" "$lsep" "$tag")"
expect "invisible characters become ?" 0 'label: bidi ? and ? and ?, zw ?, sep ?, tag ?, tab?here and esc ?[31m'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true; z=; for _ in $(seq 1 25); do z+="$zws"; done
event "Bundle growth \`/p/[profileId]\`: $z"
expect "25 zero-width spaces are not a reason" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true; z=; for _ in $(seq 1 25); do z+="$(printf '\343\205\244')"; done
event "Bundle growth \`/p/[profileId]\`: $z"
expect "25 Hangul fillers (letters that render blank) are not a reason" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true; event "$(printf 'Bundle growth `/p/[profileId]`:\t%s\t' "$WHY")"
expect "a tab around the reason is trimmed, not printed" 0 "label: $WHY"
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true; event "Bundle growth \`/p/[profileId]\`: a b c d e f g h i j k l m n o p q r s"
expect "19 letters with spaces between are not a reason" 1 'its body has no line'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
event "Bundle growth \`/p/[profileId]\`: $(node -e 'process.stdout.write("twenty-five letters are here ok " + "\u{1F600}".repeat(400))')"
expect "the cut counts code points, never splitting a pair" 0 "$(node -e 'const r = "twenty-five letters are here ok " + "\u{1F600}".repeat(400); process.stdout.write("label: " + [...r].slice(0, 300).join("") + "…")')"
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/p/[profileId]\`: $(printf 'x%.0s' $(seq 1 400))"; LBL=true
expect "a reason past 300 characters is cut" 0 "label: $(printf 'x%.0s' $(seq 1 300))…"
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({ pull_request: { body: "\n".repeat(65536) + "Bundle growth `/p/[profileId]`: after a long run of empty lines", labels: [] } }))' "$p/event.json"; EVF="$p/event.json"
expect "a 65,536-line body is parsed" 0 'Bundle size: **growth accepted**'
fresh; grow "$PROFILE_CHUNK" 8193; LBL=true
node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({ pull_request: { body: "<!--".repeat(16000), labels: [] } }))' "$p/event.json"; EVF="$p/event.json"
expect "a body of repeated <!-- is parsed" 1 'its body has no line'
# Read only when a row is past the budget; then an unreadable or misshapen event is exit 2.
fresh; EVF="$tmp/no-such-event.json"; LBL=true; expect "within the budget, the event is never read" 0 'Bundle size: **pass**'
fresh; grow "$PROFILE_CHUNK" 8193; EVF="$tmp/no-such-event.json"; LBL=true
expect "past the budget, an unreadable event: cannot measure" 2 'cannot read the pull_request event'
fresh; grow "$PROFILE_CHUNK" 8193; EVF="$p/event.json"; printf '{"pull_request":{"body":1}}' >"$EVF"
expect "a body that is not a string or null" 2 'pull_request.body is neither a string nor null'
fresh; grow "$PROFILE_CHUNK" 8193; EVF="$p/event.json"; printf '{"ref":"refs/heads/main"}' >"$EVF"
expect "an event with no pull_request" 2 'the event has no pull_request object'
# A push never reads the label or the event.
fresh; EV=push; BS=; BBO=; XARGS=(); grow "$PROFILE_CHUNK" 9000; EVF="$tmp/no-such-event.json"; LBL=true
expect "push: the event is not read" 0 'Bundle size: **reported**'
# Sealed: the runner's own event and label (a labelled PR, or main's push payload) change no case.
fresh; grow "$PROFILE_CHUNK" 8193
printf '{"pull_request":{"body":"Bundle growth `/p/[profileId]`: an ambient line from the runner","labels":[]}}' >"$tmp/ambient-pr.json"
GITHUB_EVENT_PATH="$tmp/ambient-pr.json" BUNDLE_GROWTH_ACCEPTED=true expect "a labelled ambient event changes nothing" 1 '+8,193 B'
printf '{"ref":"refs/heads/main"}' >"$tmp/ambient-push.json"
GITHUB_EVENT_PATH="$tmp/ambient-push.json" expect "a push-shaped ambient event changes nothing" 1 'if this growth is intended'
fresh; grow "$PROFILE_CHUNK" 8193; event "Bundle growth \`/p/[profileId]\`: $WHY"
BUNDLE_GROWTH_ACCEPTED=true expect "an ambient label changes nothing" 1 'the PR body attributes it'

# ── Acceptance 7: a push reports and does not gate; other events refuse ──────────────────────────
fresh; EV=push; BS=; BBO=; XARGS=(); grow "$PROFILE_CHUNK" 9000
expect "push: reported, not compared, even past the budget" 0 'Bundle size: **reported**'
expect "push: the sizes table" 0 '| /p/[profileId] | 19600 |'
fresh; EV=push; BS=; BBO=; XARGS=(); rm "$pn/diagnostics/framework.json"
expect "push: cannot measure is still exit 2" 2 "main's build: cannot read framework.json"
fresh; EV=; expect "GITHUB_EVENT_NAME empty" 2 'GITHUB_EVENT_NAME is (empty)'
fresh; EV=workflow_dispatch; expect "another event" 2 'the guard runs on pull_request or push'

# ── The Next version ──────────────────────────────────────────────────────────────────────────────
fresh; printf '{"name":"Next.js","version":"16.5.0"}' >"$pn/diagnostics/framework.json"
expect "a different Next in the PR is printed" 0 'Next 16.4.5 → 16.5.0'
expect "a different Next: the table is still drawn" 0 '| / | 1000 | 1000 | 0 |'

# ── Cannot measure: stats, shape, paths, count, inputs (the PR's build) ──────────────────────────
fresh; printf '[]' >"$pn/diagnostics/route-bundle-stats.json"; expect "stats file is []" 2 'no routes'
fresh; json "$pn/diagnostics/route-bundle-stats.json" 'x[0].extra = 1'
expect "an extra key" 2 'must have exactly ['
fresh; json "$pn/diagnostics/route-bundle-stats.json" 'x[3].chunks = x[3].firstLoadChunkPaths; delete x[3].firstLoadChunkPaths'
expect "a renamed key" 2 'must have exactly ['
fresh; json "$pn/diagnostics/route-bundle-stats.json" 'x[0].firstLoadChunkPaths.push(".next/static/chunks/gone.js")'
expect "chunk path missing on disk" 2 '.next/static/chunks/gone.js'
fresh; head -c 5 /dev/zero >"$p/apps/web/x.js"
json "$pn/diagnostics/route-bundle-stats.json" 'x[0].firstLoadChunkPaths.push(".next/static/../../x.js")'
expect "chunk path escapes .next/static (../)" 2 'outside .next/static'
fresh; head -c 5 /dev/zero >"$p/outside.js"; ln -s "$p/outside.js" "$c/link.js"
json "$pn/diagnostics/route-bundle-stats.json" 'x[0].firstLoadChunkPaths.push(".next/static/chunks/link.js")'
expect "chunk path escapes .next/static (symlink)" 2 'outside .next/static'
fresh; json "$pn/server/app-paths-manifest.json" 'x["/extra/page"] = "app/extra/page.js"'
expect "manifest /page count != stats rows (a route Next skipped)" 2 'count'
fresh; rm "$pn/server/app-paths-manifest.json"; expect "manifest missing" 2 'app-paths-manifest.json'
fresh; rm "$pn/diagnostics/framework.json"; expect "framework.json missing" 2 'framework.json'
fresh; json "$pn/diagnostics/route-bundle-stats.json" 'x.push(x[0])'
expect "a duplicate route" 2 'repeats the route /'
fresh; json "$pn/build-manifest.json" 'delete x.polyfillFiles'
expect "polyfillFiles missing" 2 'polyfillFiles'
fresh; json "$pn/build-manifest.json" 'x.polyfillFiles = "static/chunks/polyfill.js"'
expect "polyfillFiles not an array" 2 'polyfillFiles'
fresh; json "$pn/diagnostics/route-bundle-stats.json" 'x[0].firstLoadChunkPaths = []'
expect "an empty firstLoadChunkPaths" 2 'must be a non-empty string[]'
fresh; printf '{"name":"Next.js","version":16}' >"$pn/diagnostics/framework.json"
expect "a non-string framework version" 2 'framework.json has no string version'
fresh; json "$pn/server/app-paths-manifest.json" 'x["/k/page"] = "x"'
json "$pn/diagnostics/route-bundle-stats.json" 'x.push({route: "constructor", firstLoadUncompressedJsBytes: 1, firstLoadChunkPaths: [".next/static/chunks/shared.js"]})'
expect "a route named constructor is refused" 2 'must be a string that starts with /'
fresh; json "$pn/server/app-paths-manifest.json" 'x["/k/page"] = "x"'
json "$pn/diagnostics/route-bundle-stats.json" 'x.push({route: "(lazy client chunks)", firstLoadUncompressedJsBytes: 1, firstLoadChunkPaths: [".next/static/chunks/shared.js"]})'
expect "a route cannot overwrite the (lazy client chunks) row" 2 'must be a string that starts with /'
fresh; XARGS=(--next-dir); expect "--next-dir with no value" 2 '--next-dir needs a value'

# ── The Build step's outcome ──────────────────────────────────────────────────────────────────────
fresh; BO=skipped; BBO=skipped; rm -rf "$pn" "$bn"
expect "BUILD_OUTCOME=skipped" 0 '::notice::bundle size not measured (docs/tooling-only change (changed-scopes.mjs)); job still reports success.'
fresh; BO=skipped; BBO=skipped; expect "skipped never says pass" 0 '!pass'
insummary "skipped: the summary still has a status line" 'Bundle size: **not measured**'
fresh; EV=push; BS=; XARGS=(); BO=skipped; expect "skipped on a push: not measured" 0 'Bundle size: **not measured**'
fresh; BO=failure; expect "BUILD_OUTCOME=failure" 2 'cannot measure'
insummary "cannot measure: the summary still has a status line" 'Bundle size: **could not measure**'
fresh; BO=cancelled; expect "BUILD_OUTCOME=cancelled" 2 'cannot measure'
fresh; BO=; expect "BUILD_OUTCOME empty locally: measures" 0 '| / | 1000 | 1000 | 0 |'
fresh; BO=; CI=1; expect "BUILD_OUTCOME empty on CI: miswired step" 2 'BUILD_OUTCOME is empty on CI'
fresh; CI=1; expect "on CI with an outcome: measures" 0 '| / | 1000 | 1000 | 0 |'

# ── Escaping: a route name reaches the table and the annotations escaped ─────────────────────────
# Both builds have /a|b%0A, /d\|e and the newline route, so each reaches a TABLE ROW; /n|ew%0A is new
# in the PR only, so it reaches the warning annotation.
fresh; for d in "$pn" "$bn"; do addroute "$d" '/a|b%0A'; addroute "$d" '/d\|e'; addroute "$d" $'/c\n::warning::injected'; done
addroute "$pn" '/n|ew%0A'; addroute "$bn" '/g|one'
expect "a route named /a|b%0A is escaped in its table row" 0 '| /a\|b%250A | 600 | 600 | 0 |'
expect "a route's own backslash is escaped, so its | stays inside the cell" 0 '| /d\\\|e | 600 | 600 | 0 |'
expect "a new route's name is escaped in its annotation" 0 '::warning::bundle: /n|ew%250A is new in this PR'
expect "and in its table row" 0 '| /n\|ew%250A | — | 600 | new |'
expect "a gone route's name is escaped in its table row" 0 '| /g\|one | 600 | — | gone |'
expect "a route with a newline cannot start a workflow command" 0 '/c%0A::warning::injected'
grep -q '^::warning::injected' <<<"$out" && { printf '✗ a newline in a route reached the log raw\n'; fails=$((fails + 1)); } \
  || printf '✓ no raw workflow command from a route name\n'
fresh; EV=push; BS=; BBO=; XARGS=(); addroute "$pn" '/s|ize'
expect "a route's name is escaped in a push's table row" 0 '| /s\|ize | 600 |'
# The line the failure asks for is one the check then accepts, with a \ or a | in the route's name.
odd() { fresh; for d in "$pn" "$bn"; do addroute "$d" '/z\y|x'; done; grow shared.js 9000; LBL=true; }
odd; event 'nothing'; expect "a grown route with a backslash and a | asks for its line" 1 'Bundle growth `/z\y|x`: '
hint="$(grep -F '::error::bundle: /z' <<<"$out" | grep -o 'Bundle growth `[^`]*`' | head -1)"
odd; event "$hint: $WHY"; expect "that line, pasted into the body, is accepted for its row" 1 '::warning::bundle: /z\y|x '
fresh; BS='%0A::error::x'; expect "BASE_SHA is escaped in a refusal" 2 'BASE_SHA %250A::error::x'

# ── Contract: the tolerance, imported (the literal once, here) ────────────────────────────────────
out="$(node --input-type=module -e "import * as G from '$guard'; console.log(G.TOLERANCE_BYTES)" 2>&1)"
if [ "$out" = 8192 ]; then printf '✓ TOLERANCE_BYTES is 8192, and importing runs nothing\n'
else printf '✗ TOLERANCE_BYTES: want "8192", got\n%s\n' "$out"; fails=$((fails + 1)); fi

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] && printf '\ncheck-bundle-size self-test: all passed\n' && exit 0
printf '\ncheck-bundle-size self-test: %s failed\n' "$fails"
exit 1
