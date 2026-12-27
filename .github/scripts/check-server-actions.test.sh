#!/usr/bin/env bash
# Self-test for check-server-actions.mjs: one small tree, broken one way per case. Every red case
# names the path, the line where there is one, the reason AND how many findings there are, so a case
# cannot pass because some other rule went red. Each case gets its own copy of the tree, so nothing
# is undone or deleted between cases.
#
# This file may spell the directive any way it likes: the check reads only JavaScript and TypeScript.
#
#   bash .github/scripts/check-server-actions.test.sh
set -uo pipefail
source "$(cd "$(dirname "$0")" && pwd)/scratch-git.sh" || exit 1

check="$(cd "$(dirname "$0")" && pwd)/check-server-actions.mjs"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
cases=0

LIST=apps/web/test/server-actions.json
MODULE=apps/web/app/setup-actions.ts
MENTION=apps/web/test/note.ts
OTHER=apps/web/lib/other.ts
COMPONENT=apps/web/app/page.tsx
NL=$'\n'

# ── The green tree ───────────────────────────────────────────────────────────────────────────────
good="$tmp/good"
mkdir -p "$good/apps/web/app" "$good/apps/web/test" "$good/apps/web/lib"
cat >"$good/$LIST" <<'JSON'
{
  "modules": {
    "apps/web/app/setup-actions.ts": {
      "imports": ["@mat-plan/shared"],
      "data": { "@/lib/dal/setup": ["writeSetup"] }
    }
  },
  "mentions": ["apps/web/test/note.ts"]
}
JSON
# The comments are the false alarms the plan names: each must stay green.
cat >"$good/$MODULE" <<'TS'
'use server';

import { schema } from '@mat-plan/shared';
import type { State } from './state';
import type * as Shapes from './shapes';
import { type Row, writeSetup } from '@/lib/dal/setup';
import { type Only } from './only';

/**
 * Every action here is an `export async function` and nothing else. The rows this module can export
 * * are its own; a reader takes them from" the list, and an export
 * and its test ride together.
 */
export type Result = State | Row | Only | Shapes.One;
export interface Input {
  name: string;
}

export async function setUp(input: Input): Promise<Result> {
  return writeSetup(schema.parse(input));
}
export async function generic<T>(input: T) {
  return input;
}
TS
cat >"$good/$MENTION" <<'TS'
// A test that looks for the words use server, and a pattern that holds them: neither is a directive.
export const pattern = /^['"]use server['"]/;
export const words = 'the use server directive';
TS
cat >"$good/$COMPONENT" <<'TSX'
export default function Page() {
  return (
    <main>
      <p>It's a page's text, "quoted", with data: a script of sorts.</p>
      <p>metadata:description</p>
      <br />
    </main>
  );
}
TSX
echo "export const other = 1;" >"$good/$OTHER"
echo "export declare const other: number;" >"$good/apps/web/lib/other.d.ts"
# Not a source file: nothing in it can register an action.
printf '%s\n' "'use server' in prose, and 'use\\x20server' too." >"$good/notes.md"
git -C "$good" init -q -b main --template=
git -C "$good" add -A

# fresh: the next case's own copy, staged. The check reads the index for names and the disk for text.
fresh() {
  repo="$tmp/case-$cases"
  cp -R "$good" "$repo"
}
# put <path> <text> · add <path> <text>: write or append, then stage.
put() {
  mkdir -p "$(dirname "$repo/$1")"
  printf '%s' "$2" >"$repo/$1"
  git -C "$repo" add -A
}
add() {
  printf '%s' "$2" >>"$repo/$1"
  git -C "$repo" add -A
}
# swap <path> <old> <new>: replace text that must be there, exactly once.
swap() {
  OLD="$2" NEW="$3" node -e '
    const fs = require("node:fs");
    const [path] = process.argv.slice(1);
    const parts = fs.readFileSync(path, "utf8").split(process.env.OLD);
    if (parts.length !== 2) { console.error("swap: the old text is there " + (parts.length - 1) + " times"); process.exit(1); }
    fs.writeFileSync(path, parts.join(process.env.NEW));' "$repo/$1" || fails=$((fails + 1))
  git -C "$repo" add -A
}
run() { out="$(cd "$repo" && node "$check" 2>&1)"; code=$?; }

bad() {
  printf '✗ %s\n%s\n' "$1" "$out"
  fails=$((fails + 1))
}
green() {
  run
  cases=$((cases + 1))
  if [ "$code" -eq 0 ] && grep -qF 'Server Action check OK' <<<"$out"; then printf '✓ green: %s\n' "$1"; else bad "$1: want green, got exit $code"; fi
  fresh
}
# red <name> <finding, from its first character> [how many findings, 1 unless given]
red() {
  run
  cases=$((cases + 1))
  if [ "$code" -eq 1 ] && grep -qF "  $2" <<<"$out" &&
    grep -qF "Server Action check: ${3:-1} finding(s)." <<<"$out"; then
    printf '✓ red: %s\n' "$1"
  else bad "$1: want exit 1, ${3:-1} finding(s) and «$2», got exit $code"; fi
  fresh
}
fresh

# ── Green ────────────────────────────────────────────────────────────────────────────────────────
green 'the tree as it stands, false alarms included'
out="$(cd "$repo/apps/web/lib" && node "$check" some-base-commit 2>&1)"
code=$?
cases=$((cases + 1))
{ [ "$code" -eq 0 ] && grep -qF '5 source files, 1 action modules, 1 mentions' <<<"$out"; } &&
  printf '✓ green: started in a subfolder, with a base commit it ignores\n' ||
  bad 'started in a subfolder: want green over the whole tree'
fresh

# ── The tree ─────────────────────────────────────────────────────────────────────────────────────
blob="$(git -C "$repo" rev-parse ":$OTHER")"
git -C "$repo" update-index --add --cacheinfo "100644,$blob,apps/web/lib/absent.ts"
red 'a tracked file that cannot be read' '"apps/web/lib/absent.ts"  a tracked source file that cannot be read'
ln -s other.ts "$repo/apps/web/lib/link.ts" && git -C "$repo" add -A
red 'a symbolic link' '"apps/web/lib/link.ts"  a symbolic link'
git -C "$repo" update-index --add --cacheinfo 160000,1111111111111111111111111111111111111111,vendor/sub
red 'a submodule' '"vendor/sub"  a submodule'
for config in apps/web/.babelrc apps/web/.babelrc.json apps/web/babel.config.cjs babel.config.js \
  apps/web/babel.config.js/index.js; do
  put "$config" '{}'
  red "a Babel config named $config" "\"$config\"  a Babel config"
done
mkdir "$tmp/no-repo"
out="$(cd "$tmp/no-repo" && GIT_CEILING_DIRECTORIES="$tmp" node "$check" 2>&1)"
code=$?
cases=$((cases + 1))
[ "$code" -eq 2 ] && printf '✓ exit 2: no repository to list\n' || bad "no repository: want exit 2, got $code"
fresh

# ── The list ─────────────────────────────────────────────────────────────────────────────────────
git -C "$repo" mv "$LIST" apps/web/test/renamed.json
red 'no list' "\"$LIST\"  cannot be read as JSON"
put "$LIST" '{ "modules": ::error::planted'
run
grep -qF 'planted' <<<"$out" && bad 'the parse error must not quote the list'
red 'a list that does not parse' "\"$LIST\"  cannot be read as JSON"
put "$LIST" '{ "modules": {}, "mentions": [] }'
red 'zero modules' "\"$LIST\"  lists no modules"
put "$LIST" '[]'
red 'a list of the wrong kind' "\"$LIST\"  must hold exactly"
swap "$LIST" '"mentions"' '"notes": [], "mentions"'
red 'an unknown key' "\"$LIST\"  must hold exactly"
swap "$LIST" '"imports"' '"writes": [], "imports"'
red "an unknown key in a module's pins" "\"$LIST\"  has a module that does not hold exactly"
swap "$LIST" '"mentions"' '"mentions": [], "mentions"'
red 'a repeated key' "\"$LIST\"  holds a repeated key"
swap "$LIST" '"data": {' '"data": { "@/lib/dal/setup": ["anything"],'
red "a repeated key in a module's pins" "\"$LIST\"  holds a repeated key"
swap "$LIST" '["writeSetup"]' '"writeSetup"'
red 'names that are not a list' "\"$LIST\"  has a \"data\" entry that is not a list"
swap "$LIST" '["@mat-plan/shared"]' '["@mat-plan/shared", "@/lib/dal/other"]'
red 'the data layer pinned without names' "\"$LIST\"  has a data-layer import under \"imports\""
swap "$LIST" '["@mat-plan/shared"]' '["@mat-plan/shared", "@mat-plan/db"]'
red 'the database package pinned without names' "\"$LIST\"  has a data-layer import under \"imports\""
swap "$LIST" '"data": {' '"data": { "@/lib/other": ["other"],'
red 'another import pinned as data' "\"$LIST\"  has an import under \"data\" that is not the data layer"
swap "$LIST" '["apps/web/test/note.ts"]' '["apps/web/test/note.ts", "apps/web/test/note.ts"]'
red 'a mention listed twice' "\"$LIST\"  repeats a mention"

# ── Discovery and the directive ──────────────────────────────────────────────────────────────────
put "$COMPONENT" "export default function Page() {
  async function save() {
    'use server';
  }
  return <form action={save}>It's here</form>;
}
"
red 'an action inside a component' "\"$COMPONENT\":3  names the directive and is not in"
put apps/web/lib/tool.mjs "'use server';${NL}export async function a() {}${NL}"
red 'an unlisted .mjs' '"apps/web/lib/tool.mjs":1  names the directive and is not in'
put apps/web/lib/LOUD.TSX '// use server'
red 'an unlisted file with an upper-case extension' '"apps/web/lib/LOUD.TSX":1  names the directive'
put $'apps/web/lib/a\n::error::b.ts' '// use server'
red 'a path holding a line break is printed as JSON' '"apps/web/lib/a\n::error::b.ts":1  names the directive'

DIRECTIVE_IN_MENTION="is listed as a mention and holds a real directive"
put "$MENTION" '"use server";'
red 'a mention that becomes a module' "\"$MENTION\":1  $DIRECTIVE_IN_MENTION"
add "$MENTION" "/* a note */ 'use server';"
red 'a directive after a comment' "\"$MENTION\":4  $DIRECTIVE_IN_MENTION"
put "$MENTION" "'use strict'; 'use server';"
red 'a directive after another directive' "\"$MENTION\":1  $DIRECTIVE_IN_MENTION"
add "$MENTION" "async function a() { 'use server'; }"
red 'a directive after a brace' "\"$MENTION\":4  $DIRECTIVE_IN_MENTION"
put "$MENTION" $'// a note\xe2\x80\xa8\'use server\';'
red 'a directive after a Unicode line separator' "\"$MENTION\":1  $DIRECTIVE_IN_MENTION"
put "$MENTION" 'export const nothing = 1;'
red 'a stale mention' "\"$MENTION\"  is in $LIST → mentions and does not name the directive"

ONCE='must hold the directive exactly once'
add "$MODULE" "async function inner() {${NL}  'use server';${NL}}${NL}"
red 'a module with two directives' "\"$MODULE\"  $ONCE"
put "$MODULE" "// first${NL}$(cat "$good/$MODULE")"
red 'a module whose directive is not first' "\"$MODULE\"  $ONCE"
swap "$MODULE" "'use server';" ''
red 'a listed module with no directive' "\"$MODULE\"  is in $LIST → modules and is not a tracked module"
git -C "$repo" mv "$MODULE" apps/web/app/setup-actions.txt
red 'a listed module that is gone' "\"$MODULE\"  is in $LIST → modules and is not a tracked module"

# ── Disguises ────────────────────────────────────────────────────────────────────────────────────
ESCAPED='spells the directive with a string escape'
for spelling in 'use\x20server' 'use\u0020server' 'use\u{20}server' 'use\40server' 'u\se server' "use \\${NL}server"; do
  add "$OTHER" "async function a() { '$spelling'; }"
  red "the directive spelled ${spelling/$NL/(line break)}" "\"$OTHER\"  $ESCAPED"
done
add "$MODULE" "async function inner() { 'use\\x20server'; }"
red 'an escaped directive in a registered module' "\"$MODULE\"  $ESCAPED"

SCHEME='holds a script as a URL of the data scheme'
for url in \
  'data:text/javascript,%22use%20server%22' 'data:text/javascript;base64,J3VzZSBzZXJ2ZXInOw==' \
  ' data:text/javascript,1' '\ndata:text/javascript,1' '\tdata:text/javascript,1' \
  $'\xc2\x85data:text/javascript,1' 'DATA:Application/JavaScript,1' 'd\x61ta:text/java\x73cript,1' \
  'data:text/javasc\Ript,1'; do
  add "$OTHER" "import { a } from '$url';"
  red "a script import of $(LC_ALL=C tr -cd ' -~' <<<"$url")" "\"$OTHER\"  $SCHEME"
done

DOOR="holds one of the bundler's internal words"
for word in turbopackLoader private-next-rsc-action-validate __next_internal_action_entry_do_not_use__ 'turbopack\x4coader'; do
  add "$OTHER" "import a from './a' with { x: '$word' };"
  red "the bundler's word $word" "\"$OTHER\"  $DOOR"
done

put apps/web/lib/other.tsx 'export const other = 2;'
red 'two files that differ only in their extension' '"apps/web/lib/other.tsx"  differs from "apps/web/lib/other.ts" only in its extension'

# ── Exports of a registered module ───────────────────────────────────────────────────────────────
FORM='an export that is not'
last="$(($(wc -l <"$good/$MODULE") + 1))"
at_end="\"$MODULE\":$last"
while IFS= read -r line; do
  add "$MODULE" "$line$NL"
  red "$line" "$at_end  $FORM"
done <<'CASES'
/** Saves. */ export async function hidden() {}
  export async function indented() {}
export const arrow = async () => {};
export let later;
export function notAsync() {}
export class Thing {}
export { setUp as other };
export default async function named() {}
export async function* stream() {}
export/**/async function glued() {}
export enum Kind {}
CASES
for star in "export * from './z';" "export *${NL}  from './z';" "export * as z from './z';"; do
  add "$MODULE" "$star$NL"
  red "${star/$NL/(line break)}" "$at_end  $FORM" 2
done

# ── Imports of a registered module ───────────────────────────────────────────────────────────────
# import_case <findings> <reason> <statement, at the end of the module>
import_case() {
  add "$MODULE" "$3$NL"
  red "${3//$NL/(line break)}" "$at_end  $2" "$1"
}
NOT_PLAIN="a \`from\` and a string that is not a plain"
import_case 1 'a dynamic import' "const a = () => import('./z');"
import_case 1 "a call to the CommonJS loader" "const a = require('./z');"
import_case 1 "a call to the CommonJS loader" "const a = require?.('./z');"
import_case 1 'an import for its side effects' "import './z';"
import_case 2 "$NOT_PLAIN" "export { z } from './z';"
import_case 1 "$NOT_PLAIN" 'import { z } from "./z";'
import_case 1 "$NOT_PLAIN" "import { z } from \"./it's\";"
import_case 1 "$NOT_PLAIN" "import { z } from './z\\${NL}z';"
import_case 1 "$NOT_PLAIN" "  import { z } from './z';"
# The comment's own string runs on into the import: both must be reported, not the first alone.
import_case 2 "$NOT_PLAIN" "// taken from \"a\\${NL}import { z } from \"./z\";"
import_case 1 'a comment between an import and its specifier' "import { z } from /* a */ './z';"
import_case 1 'a comment between an import and its specifier' "const a = () => import/**/('./z');"
import_case 1 'a comment between an import and its specifier' "import /* a */ './z';"
import_case 1 'a comment between an import and its specifier' "const a = require/**/('./z');"
import_case 1 'a comment between an import and its specifier' "const a = require?./**/('./z');"
import_case 1 'a comment between an import and its specifier' "const a = () => import // a${NL}('./z');"
import_case 1 'an import whose names cannot be read' "import { /* a */ z } from './z';"
import_case 1 'a star or default import of the data layer' "import * as dal from '@/lib/dal/setup';"
import_case 1 'a star or default import of the data layer' "import dal from '@/lib/dal/setup';"
import_case 1 'imports "../lib/dal/setup", which is not pinned' "import { writeSetup } from '../lib/dal/setup';"
import_case 1 'imports "@/lib/z", which is not pinned' "import { z } from '@/lib/z';"
import_case 1 'imports "@/lib/z", which is not pinned' "import {} from '@/lib/z';"
import_case 1 'imports "@/lib/z", which is not pinned' "import type from '@/lib/z';"
import_case 1 'imports "@/lib/z", which is not pinned' "import { type as x } from '@/lib/z';"
import_case 1 'imports "eraseAll" from the data layer, which is not pinned' "import { eraseAll } from '@/lib/dal/setup';"
import_case 1 'imports "eraseAll" from the data layer, which is not pinned' "import { eraseAll as writeSetup } from '@/lib/dal/setup';"
swap "$MODULE" "import { schema } from '@mat-plan/shared';" ''
red 'a pinned import that is gone' "\"$MODULE\"  no longer imports \"@mat-plan/shared\": drop its pin"
swap "$MODULE" 'type Row, writeSetup }' 'type Row, type writeSetup }'
red 'a pinned name that is gone' "\"$MODULE\"  no longer imports \"writeSetup\" from \"@/lib/dal/setup\": drop its pin"

scratch_git_unchanged || fails=$((fails + 1))
[ "$fails" -eq 0 ] || { printf '%s failure(s) in %s cases\n' "$fails" "$cases"; exit 1; }
printf 'All %s cases passed.\n' "$cases"
