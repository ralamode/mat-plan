import { globSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { SRC as SHARED_SRC } from '../../../packages/shared/src/test-support/source-graph';

import { appSources, WEB_DIR } from './source-scan';

/**
 * BETA1-G1 O3: _"No zod schema in `packages/shared` and no component or form in `apps/web` shall
 * name `birthdate`, `age` or `dob`."_ No child's age is asked (spec D18), and `ID-1`'s keep-open item
 * 5 forbids age-based permission logic; this is the guard that keeps both true as the lanes build.
 *
 * **It reads names, not copy.** It walks each file's TypeScript AST and checks:
 *
 * - every identifier and every JSX attribute name;
 * - every **key-shaped** static string or template literal (one word or identifier, no spaces), so
 *   `const FIELD = 'dob'`, `register('age')` and `z.enum(['age'])` are caught;
 * - **any** static string, spaces, dots and brackets included, in a position that is a key: an
 *   object or binding property name (computed ones too), a JSX `name`, `id` or `htmlFor` value, an
 *   element access, or the first argument of a FormData-style `get`, `getAll`, `has`, `set`,
 *   `append` or `delete`. So `name="athlete[dob]"`, `fd.set('athlete.age', v)` and
 *   `{ 'date of birth': … }` are caught.
 *
 * JSX text and sentence-shaped strings elsewhere are prose and are not checked: the privacy notice
 * says, truthfully, that a birthdate is never asked (`lib/privacy/notice-content.ts`). A template
 * with `${…}` in it is not resolved.
 *
 * **A name is split into words** on camelCase, PascalCase, snake_case, kebab-case and UPPER_CASE,
 * so `athleteAge`, `AGE_GROUP` and `date-of-birth` are all caught, and `page`, `message` or `stage`
 * are not (a word is matched whole).
 *
 * **Where it looks:** every source file under `apps/web` (`appSources()`, so a new directory is
 * covered the day it appears), `packages/shared/src` and `packages/db/src`. Test files are skipped.
 * The spec's exception, the existing `birthdate` column, is a file-scoped exception below: any other
 * age column, or a writer that names `birthdate`, fails.
 *
 * Plan: `docs/plans/beta1-g1-5a-onboarding-and-ops.md` → § O-4.
 */

/** Each forbidden name, as the sequence of words a split name must contain. */
const FORBIDDEN: readonly (readonly string[])[] = [
  ['age'],
  ['ages'],
  ['born'],
  ['birth'],
  ['birthdate'],
  ['birthday'],
  ['birthyear'],
  ['dateofbirth'],
  ['yearofbirth'],
  ['dob'],
  ['yob'],
  ['do', 'b'], // athleteDoB splits as athlete, Do, B
  ['yo', 'b'],
  ['date', 'of', 'birth'],
];

/** Names whose letters alone, ignoring case and separators, are a forbidden abbreviation (`D.O.B.`). */
const FORBIDDEN_LETTERS = new Set(['dob', 'yob']);

/**
 * Word sequences that contain a forbidden one but name something else, each with its reason.
 * Matched before {@link FORBIDDEN}: an `age` inside one of these is not an age.
 */
/**
 * Named, file-scoped exceptions. `max` caps how many times the name may occur in each file, so an
 * exception for one declaration cannot quietly cover a second.
 */
const EXCEPTIONS: readonly {
  name: string;
  files: readonly string[];
  max?: number;
  reason: string;
}[] = [
  {
    name: 'COOKIE_MAX_AGE',
    files: [
      'apps/web/lib/constants.ts',
      'apps/web/components/layout/tz-sync.tsx',
      'apps/web/scripts/capture.ts',
    ],
    reason:
      "A cookie's Max-Age (the timezone cookie), not a person's. Exactly this name, in these files: a bare maxAge elsewhere is an age band and is caught",
  },
  {
    name: 'birthdate',
    files: ['packages/db/src/schema.ts'],
    max: 2, // profiles' declaration: the property key and its SQL column name, `birthdate: date('birthdate')`
    reason:
      'The spec O3 exception: the existing profiles.birthdate column, declared once. No writer, reader or form may name it',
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

/** Whether a name contains a forbidden word sequence. */
function namesAnAge(name: string): boolean {
  if (FORBIDDEN_LETTERS.has(name.toLowerCase().replace(/[^a-z]/g, ''))) return true;
  const ws = words(name);
  return FORBIDDEN.some((seq) => indexOfSequence(ws, seq) !== -1);
}

/** The hits left once each exception has used up its allowance in this file. */
function overExceptions<T extends { name: string }>(hits: readonly T[], repoPath: string): T[] {
  const used = new Map<string, number>();
  return hits.filter(({ name }) => {
    const ex = EXCEPTIONS.find((e) => e.name === name && e.files.includes(repoPath));
    if (!ex) return true;
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return ex.max !== undefined && n > ex.max;
  });
}

/** Whether a hit is one of the named, file-scoped exceptions. */
function excepted(name: string, repoPath: string): boolean {
  return EXCEPTIONS.some((ex) => ex.name === name && ex.files.includes(repoPath));
}

/** One word or identifier, no spaces: a string that can be a key, as opposed to a sentence. */
const KEY_SHAPED = /^[A-Za-z][\w-]*$/;
const KEYED_ATTRIBUTES = new Set(['name', 'id', 'htmlFor']);
const KEYED_CALLS = new Set(['get', 'getAll', 'has', 'set', 'append', 'delete']);

const isStatic = (n: ts.Node): n is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral =>
  ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);

/** Whether a static string sits where a key goes, so any spelling of it is checked. */
function inKeyPosition(node: ts.Node, sf: ts.SourceFile): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isComputedPropertyName(parent)) return true;
  if (
    (ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isMethodDeclaration(parent)) &&
    parent.name === node
  )
    return true;
  if (ts.isBindingElement(parent) && parent.propertyName === node) return true;
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
  const attr = ts.isJsxExpression(parent) ? parent.parent : parent;
  if (attr && ts.isJsxAttribute(attr) && KEYED_ATTRIBUTES.has(attr.name.getText(sf))) return true;
  return (
    ts.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    ts.isPropertyAccessExpression(parent.expression) &&
    KEYED_CALLS.has(parent.expression.name.text)
  );
}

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
    else if (isStatic(node) && (KEY_SHAPED.test(node.text) || inKeyPosition(node, sf)))
      add(node.text, node);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** {@link FORBIDDEN_LETTERS} in raw text: the letters in order, with no other letter among them. */
const LETTERS_IN_TEXT = [...FORBIDDEN_LETTERS].map(
  (letters) => new RegExp(`(?<![a-z])${[...letters].join('[^a-z]*')}(?![a-z])`, 'i'),
);

/**
 * Whether a text could hold a forbidden name, without parsing it. Parsing all 500 files took the scan
 * past vitest's 5 s limit under coverage; this leaves about a fifth of them to parse.
 *
 * It may say yes to a file with no such name (a comment, a sentence), never no to one that has it and
 * parses (`0bage` is a syntax error, read as `0b` and `age`).
 * Without a backslash, a name's text is exactly the characters in the file, and whatever delimits it
 * is not a letter, so its words are a run of the whole text's words. A backslash can spell a letter
 * (`\u0061ge`) or put one against the name (`'\nage'`), so a file with one is always parsed.
 */
function mayNameAnAge(text: string): boolean {
  return text.includes('\\') || LETTERS_IN_TEXT.some((re) => re.test(text)) || namesAnAge(text);
}

/** The forbidden names in one source text. */
function ageNamesIn(text: string, fileName?: string): { name: string; line: number }[] {
  if (!mayNameAnAge(text)) return [];
  return namesIn(text, fileName).filter(({ name }) => namesAnAge(name));
}

const REPO = resolve(WEB_DIR, '../..');
const DB_SRC = join(REPO, 'packages/db/src');
const SOURCE = '**/*.{ts,tsx,js,jsx,mjs,cjs}';
const NOT_A_TEST = (f: string) => !/\.test\.[cm]?[jt]sx?$/.test(f);

/** Every source file under `apps/web`, `packages/shared/src` and `packages/db/src`, tests excepted. */
function scannedFiles(): string[] {
  const under = (dir: string) =>
    globSync(SOURCE, { cwd: dir })
      .filter(NOT_A_TEST)
      .map((f) => join(dir, f));
  return [...appSources(), ...under(SHARED_SRC), ...under(DB_SRC)].sort();
}

describe('O3: no schema or form names an age (BETA1-G1)', () => {
  it('scans every source tree it names, and any new directory in them', () => {
    const files = scannedFiles().map((f) => relative(REPO, f));
    for (const tree of [
      'apps/web/app/',
      'apps/web/components/',
      'apps/web/lib/',
      'apps/web/scripts/', // outside app, components and lib: appSources() is not narrowed
      'packages/shared/src/',
      'packages/db/src/',
    ])
      expect(
        files.some((f) => f.startsWith(tree)),
        tree,
      ).toBe(true);
    expect(files).toContain('packages/db/src/schema.ts');
    expect(files.length).toBeGreaterThan(300);
  });

  it('finds no name for an age, a birthdate or a date of birth', () => {
    const hits = scannedFiles().flatMap((file) =>
      overExceptions(ageNamesIn(readFileSync(file, 'utf8'), file), relative(REPO, file)).map(
        ({ name, line }) => `${relative(REPO, file)}:${line} ${name}`,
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
      ['a static template constant', 'const FIELD = `dob`;'],
      ['a static template key', 'fd.set(`age`, v);'],
      ['a dotted form name', 'export const F = () => <input name="athlete.age" />;'],
      ['a bracketed form name', 'export const F = () => <input name="athlete[dob]" />;'],
      ['a spaced zod key', "const s = z.object({ 'date of birth': z.string() });"],
      ['a dotted FormData key', "fd.set('athlete.age', v);"],
      ['born', 'const dateBorn = 1;'],
      ['a birth month', 'const birthMonth = 3;'],
      ['a compact date of birth', 'const dateofbirth = 1;'],
      ['an embedded DoB', 'const athleteDoB = 1;'],
      ['a max-age outside its file', 'const COOKIE_MAX_AGE_X = 1;'],
      ['an escaped identifier', 'const \\u0061ge = 1;'],
      ['an escaped key', "fd.set('\\x64ob', v);"],
      ['a key after an escaped line break', "fd.set('\\nage', v);"],
      ['a spaced-out abbreviation', "const x = { 'D. O. B.': 1 };"],
    ])('catches %s', (_, source) => {
      expect(ageNamesIn(source)).not.toEqual([]);
    });

    it.each([
      ['a string of copy', "const copy = 'Any age is welcome';"],
      ['a comment', '// age is never asked\nconst x = 1;'],
      ['JSX text', 'export const F = () => <p>Your age</p>;'],
      ['a cookie max-age string', 'const c = `tz=x; max-age=31536000`;'],
      ['words that contain the letters', 'const page = usage + message + stage + image;'],
    ])('passes %s', (_, source) => {
      expect(ageNamesIn(source)).toEqual([]);
    });

    it('an exception holds only for its own name, in its own files', () => {
      expect(excepted('COOKIE_MAX_AGE', 'apps/web/lib/constants.ts')).toBe(true);
      expect(excepted('COOKIE_MAX_AGE', 'apps/web/components/day/day-screen.tsx')).toBe(false);
      expect(excepted('maxAge', 'apps/web/lib/constants.ts')).toBe(false);
      expect(excepted('birthdate', 'packages/db/src/writers/ownership.ts')).toBe(false);
    });

    it("a second birthdate column in schema.ts is not covered by the first one's exception", () => {
      const schema =
        "export const a = pgTable('a', { birthdate: date('birthdate') });\nexport const b = pgTable('b', { birthdate: date('birthdate') });";
      expect(overExceptions(ageNamesIn(schema), 'packages/db/src/schema.ts')).toHaveLength(2);
    });

    it('every exception is still needed: its name occurs in each of its files', () => {
      for (const ex of EXCEPTIONS)
        for (const file of ex.files)
          expect(
            ageNamesIn(readFileSync(join(REPO, file), 'utf8'), file).some(
              (h) => h.name === ex.name,
            ),
            `${ex.name} in ${file}`,
          ).toBe(true);
    });
  });
});
