import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { SRC as SHARED_SRC } from '../../../packages/shared/src/test-support/source-graph';

import { appSources, WEB_DIR } from './source-scan';

/**
 * BETA1-G1 O3: _"No zod schema in `packages/shared` and no component or form in `apps/web` shall
 * name `birthdate`, `age` or `dob`."_ No child's age is asked (spec D18), and `ID-1`'s keep-open item
 * 5 forbids age-based permission logic; this is the guard that keeps both true as the lanes build.
 *
 * **It reads names, not copy.** It walks each file's TypeScript AST and checks what a schema or a
 * form can be keyed by: every identifier, every JSX attribute name, and **every key-shaped string or
 * template literal** (one word or identifier, no spaces). That last rule catches a key however it is
 * written: `name="dob"`, `name={'dob'}`, `{ ['age']: … }`, `const { 'age': a } = x`, `fd.get('dob')`,
 * `fd.set('dob', v)`, `register('age')`, `z.enum(['age'])`, `const FIELD = 'dob'`. JSX text and
 * sentence-shaped strings are prose and are not checked: the privacy notice says, truthfully, that a
 * birthdate is never asked (`lib/privacy/notice-content.ts`).
 *
 * **A name is split into words** on camelCase, PascalCase, snake_case, kebab-case and UPPER_CASE,
 * so `athleteAge`, `AGE_GROUP` and `date-of-birth` are all caught, and `page`, `message` or `stage`
 * are not (a word is matched whole).
 *
 * **Out of scope, as the spec allows:** `packages/db`, where the `birthdate` column and the erasure
 * and ownership code that list every column live. Test files are skipped.
 *
 * Plan: `docs/plans/beta1-g1-5a-onboarding-and-ops.md` → § O-4.
 */

/** Each forbidden name, as the sequence of words a split name must contain. */
const FORBIDDEN: readonly (readonly string[])[] = [
  ['age'],
  ['ages'],
  ['yob'],
  ['dob'],
  ['birthdate'],
  ['birthday'],
  ['birth', 'date'],
  ['date', 'of', 'birth'],
  ['birth', 'year'],
  ['year', 'of', 'birth'],
];

/** Names whose letters alone, ignoring case and separators, are a forbidden abbreviation (`DoB`). */
const FORBIDDEN_LETTERS = new Set(['dob', 'yob']);

/**
 * Word sequences that contain a forbidden one but name something else, each with its reason.
 * Matched before {@link FORBIDDEN}: an `age` inside one of these is not an age.
 */
const EXCEPTIONS: readonly { words: readonly string[]; reason: string }[] = [
  {
    words: ['cookie', 'max', 'age'],
    reason:
      "A cookie's Max-Age (the timezone cookie, `COOKIE_MAX_AGE` in `lib/constants.ts`), not a person's. Only that name: a bare `maxAge` is an age band and is caught",
  },
];

/** `athleteAge` → `['athlete', 'age']`; `DATE_OF_BIRTH` → `['date', 'of', 'birth']`. */
function words(name: string): string[] {
  return (name.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) ?? []).map((w) => w.toLowerCase());
}

function indexOfSequence(haystack: readonly string[], needle: readonly string[], from = 0): number {
  for (let i = from; i + needle.length <= haystack.length; i++) {
    if (needle.every((w, k) => haystack[i + k] === w)) return i;
  }
  return -1;
}

/** Whether a name contains a forbidden word sequence that no exception covers. */
function namesAnAge(name: string): boolean {
  if (FORBIDDEN_LETTERS.has(name.toLowerCase().replace(/[^a-z]/g, ''))) return true;
  const ws = words(name);
  const excused = new Set<number>();
  for (const { words: ex } of EXCEPTIONS) {
    for (let i = indexOfSequence(ws, ex); i !== -1; i = indexOfSequence(ws, ex, i + 1)) {
      for (let k = 0; k < ex.length; k++) excused.add(i + k);
    }
  }
  return FORBIDDEN.some((seq) => {
    for (let i = indexOfSequence(ws, seq); i !== -1; i = indexOfSequence(ws, seq, i + 1)) {
      if (!seq.some((_, k) => excused.has(i + k))) return true;
    }
    return false;
  });
}

/** One word or identifier, no spaces: a string that can be a key, as opposed to a sentence. */
const KEY_SHAPED = /^[A-Za-z][\w-]*$/;

/** Every name in one source text that a schema or a form could be keyed by, with its line. */
function namesIn(text: string, fileName = 'source.tsx'): { name: string; line: number }[] {
  const kind = /\.[jt]sx$/.test(fileName) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const found: { name: string; line: number }[] = [];
  const add = (name: string, node: ts.Node) =>
    found.push({ name, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });

  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) add(node.text, node);
    else if (ts.isJsxAttribute(node)) add(node.name.getText(sf), node.name);
    else if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      KEY_SHAPED.test(node.text)
    )
      add(node.text, node);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** The forbidden names in one source text. */
function ageNamesIn(text: string, fileName?: string): { name: string; line: number }[] {
  return namesIn(text, fileName).filter(({ name }) => namesAnAge(name));
}

/** `apps/web/{app,components,lib}` and `packages/shared/src`, test files excepted. */
function scannedFiles(): string[] {
  const web = appSources().filter((f) => /^(app|components|lib)\//.test(relative(WEB_DIR, f)));
  const shared = globSync('**/*.{ts,tsx}', { cwd: SHARED_SRC })
    .filter((f) => !/\.test\.tsx?$/.test(f))
    .map((f) => join(SHARED_SRC, f));
  return [...web, ...shared].sort();
}

describe('O3: no schema or form names an age (BETA1-G1)', () => {
  it('scans a real number of files from both trees (a guard over nothing passes)', () => {
    const files = scannedFiles();
    expect(files.some((f) => f.startsWith(SHARED_SRC))).toBe(true);
    expect(files.some((f) => f.startsWith(join(WEB_DIR, 'components')))).toBe(true);
    expect(files.length).toBeGreaterThan(200);
  });

  it('finds no name for an age, a birthdate or a date of birth', () => {
    const hits = scannedFiles().flatMap((file) =>
      ageNamesIn(readFileSync(file, 'utf8'), file).map(
        ({ name, line }) => `${relative(join(WEB_DIR, '../..'), file)}:${line} ${name}`,
      ),
    );
    expect(hits).toEqual([]);
  });

  describe('its controls', () => {
    it.each([
      ['a zod key', 'const s = z.object({ age: z.number() });'],
      ['a form field', 'export const F = () => <input name="dob" />;'],
      ['a FormData read', "const v = formData.get('dob');"],
      ['a compound name', 'const athleteAge = 9;'],
      ['a quoted key', "const x = { 'date_of_birth': 1 };"],
      ['a constant', 'export const BIRTH_YEAR = 2015;'],
      ['an id attribute', 'export const F = () => <label htmlFor="birthDate">x</label>;'],
      ['a JSX expression value', "export const F = () => <input name={'dob'} />;"],
      ['a computed key', "const s = z.object({ ['age']: z.number() });"],
      ['a quoted destructure', "const { 'age': a } = x;"],
      ['a FormData write', "fd.set('dob', v);"],
      ['a named constant', "const BIRTH_FIELD = 'dob';"],
      ['an enum member', "const k = z.enum(['ages', 'name']);"],
      ['a bare age band', 'const s = z.object({ maxAge: z.number() });'],
      ['an abbreviation', 'const DoB = 1;'],
      ['year of birth', 'const yearOfBirth = 2015;'],
    ])('catches %s', (_, source) => {
      expect(ageNamesIn(source)).not.toEqual([]);
    });

    it.each([
      ['a string of copy', "const copy = 'Any age is welcome';"],
      ['a comment', '// age is never asked\nconst x = 1;'],
      ['JSX text', 'export const F = () => <p>Your age</p>;'],
      ['the cookie max-age template', 'const c = `tz=x; max-age=${COOKIE_MAX_AGE}`;'],
      ['the cookie constant', 'export const COOKIE_MAX_AGE = 1;'],
      ['words that contain the letters', 'const page = usage + message + stage + image;'],
    ])('passes %s', (_, source) => {
      expect(ageNamesIn(source)).toEqual([]);
    });

    it('every exception carries its reason', () => {
      for (const ex of EXCEPTIONS) expect(ex.reason.length).toBeGreaterThan(20);
    });
  });
});
