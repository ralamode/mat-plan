import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { lineOf } from './import-graph';
import { appSources, WEB_DIR } from './source-scan';

/**
 * **Every sentence a screen shows comes from a copy module, by key** (BETA1-G1 chunk 0 PR 9, P39;
 * `I18N-1`'s first step). A string written inline in JSX is one a test cannot read by name, a second
 * spelling of a line can drift from the first, and a later translation cannot find it.
 *
 * **It reads** every `.tsx` under {@link COPY_KEYED_PATHS}, tests excluded, and flags:
 *
 * - JSX text with a letter in it, once entities are decoded;
 * - a string or template literal with a letter, reached from a JSX child;
 * - in an attribute that is always copy ({@link isCopyAttribute}: `aria-label`, `title`, `alt`,
 *   `placeholder`, `label`, a `…Label` prop, `hint`, `legend`, `children`), any literal with a letter;
 * - in any other attribute but {@link isNotCopyAttribute}'s (classes, styles, ids and id lists, link
 *   and form plumbing, `data-*`, SVG geometry), a **prose-shaped** literal: a space inside a static
 *   part, a leading capital, or a closing `.`, `…`, `!` or `?`. So an id or a key-shaped value passes;
 * - either of the last two in a property of an object literal spread as attributes
 *   (`{...{ title: 'Save' }}`, also behind `?:`, `&&`, `||`, `??` or parentheses), by the property's
 *   name; a computed name is read as an attribute that is not copy, so a prose-shaped value is red.
 *   A spread of anything else (`{...props}`, a call) is not read.
 *
 * It walks through `?:` (the branches), `&&`, `||`, `??`, `+`, parentheses, `as`, `satisfies`, `!`,
 * an array's elements and a template's `${…}`, and reads a template's static parts as its text. It
 * never walks into a call: `fmt(d, 'short')`'s argument is not copy.
 *
 * **Its limit:** a sentence built outside JSX (a `.ts` module, a hook, a local `const`, an
 * `announce()` argument, a callback's returned string, an object passed as a prop) is not seen, nor
 * is a file outside the constant. Those are held by each module's copy tests and by review. Plan:
 * `docs/plans/beta1-g1-chunk-0-refresh-pr-9.md` → § Refresh · PR 9 (P39).
 */

/**
 * Where the rule reaches, relative to `apps/web`: a directory (ending in `/`) or one file, each a
 * literal path (no glob, so `[profileId]` is not a character class). It starts as the three G1 lanes'
 * UI entries that hold a `.tsx`, and **widens toward `I18N-1`'s "every user-facing path"; it does not
 * narrow when the lanes end**: it is the rule's reach, not a copy of the lanes' lists.
 */
export const COPY_KEYED_PATHS = [
  // Lane L (logging).
  'components/day/',
  'app/p/[profileId]/bodyweight-amend.tsx',
  'app/p/[profileId]/bodyweight-form.tsx',
  'app/p/[profileId]/bodyweight-receipt.tsx',
  'app/p/[profileId]/bodyweight-section.tsx',
  'app/p/[profileId]/day-nav.tsx',
  'app/p/[profileId]/day-nav-live.tsx',
  // Lane P (programs).
  'components/program-builder/',
  'app/programs/[programId]/',
  'app/programs/layout.tsx',
  'app/programs/loading.tsx',
  'app/programs/not-found.tsx',
  'app/programs/page.tsx',
  // Lane O (onboarding and settings).
  'app/sign-in/',
  'components/onboarding/',
  'app/settings/',
  // In no lane: the weight check that Put on and Settings share.
  'components/weights-check/',
] as const;

/**
 * A lane's entries that hold no `.tsx` today, so the floor cannot be asked of them. Each must stay
 * empty of `.tsx`: the first one added goes red here, and the entry moves to {@link COPY_KEYED_PATHS}.
 */
const NO_TSX_YET = ['app/programs/how-to/', 'app/programs/items/'] as const;

const reaches = (entry: string, file: string) =>
  entry.endsWith('/') ? file.startsWith(entry) : file === entry;

/** Attributes whose value is always copy: any letter in it is a sentence a person reads or hears. */
const isCopyAttribute = (name: string) =>
  /^(aria-label|aria-description|aria-valuetext|aria-roledescription|title|alt|placeholder|label|hint|legend|children)$/.test(
    name,
  ) || /Label$/.test(name);

/**
 * Attributes whose value is never copy: classes and styles, ids and lists of ids, `role` (a list of
 * role tokens), link and form plumbing, `data-*`, image sources and SVG geometry.
 */
const isNotCopyAttribute = (name: string) =>
  /^(className|style|sizes|srcSet|d|viewBox|points|transform|id|key|name|role|form|htmlFor|rel|target|method|accept|media|aria-describedby|aria-labelledby|aria-controls|aria-owns|aria-errormessage|autoComplete|pattern|headers)$/.test(
    name,
  ) ||
  /ClassName$/.test(name) ||
  /^data-/.test(name);

export type CopyFinding = {
  /** `text`: JSX text. `child`: a literal reached from a JSX child. `attribute`: a copy value. */
  kind: 'text' | 'child' | 'attribute';
  /** The static text, with `${…}` where a template has a placeholder. */
  text: string;
  line: number;
};

const LETTER = /\p{L}/u;

/**
 * Named entities that show a glyph, never a letter: spacing, dashes, dots, quotes, arrows and signs.
 * Any other named entity counts as a letter (`&agrave;` is "à"), so an unlisted one errs toward red.
 */
const GLYPH_ENTITIES = new Set([
  'nbsp',
  'ensp',
  'emsp',
  'thinsp',
  'zwj',
  'zwnj',
  'middot',
  'bull',
  'hellip',
  'mdash',
  'ndash',
  'minus',
  'times',
  'divide',
  'plusmn',
  'deg',
  'amp',
  'lt',
  'gt',
  'quot',
  'apos',
  'lsquo',
  'rsquo',
  'ldquo',
  'rdquo',
  'laquo',
  'raquo',
  'rarr',
  'larr',
  'uarr',
  'darr',
  'harr',
  'copy',
  'reg',
  'trade',
  'le',
  'ge',
  'ne',
  'infin',
  'frac12',
  'frac14',
  'frac34',
  'sup2',
  'prime',
  'Prime',
  'permil',
  'lrm',
  'rlm',
  'shy',
  'sbquo',
  'bdquo',
  'lsaquo',
  'rsaquo',
  'dagger',
  'euro',
  'pound',
  'cent',
  'sect',
  'para',
]);

/** A numeric entity's character; one past Unicode's last code point shows U+FFFD, never a letter. */
const fromCodePoint = (n: number) => (n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd');

/** Entities decode to what they show: a number to its character, a named one by {@link GLYPH_ENTITIES}. */
function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => fromCodePoint(Number(dec)))
    .replace(/&([a-z][a-z0-9]*);/gi, (_, name: string) => (GLYPH_ENTITIES.has(name) ? ' ' : 'x'));
}

/** A literal's static parts, or null for anything that is not a string or template literal. */
function staticParts(node: ts.Expression): string[] | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
  }
  return null;
}

const WALKED_OPERATORS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.PlusToken,
]);

/**
 * The literals an expression can render: through `?:`'s branches, `&&`, `||`, `??`, `+`, `( )`,
 * `as`, `satisfies`, `!`, an array's elements and a template's `${…}`; never into a call.
 */
function renderedLiterals(node: ts.Expression): ts.Expression[] {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return renderedLiterals(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...renderedLiterals(node.whenTrue), ...renderedLiterals(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    return WALKED_OPERATORS.has(node.operatorToken.kind)
      ? [...renderedLiterals(node.left), ...renderedLiterals(node.right)]
      : [];
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.flatMap((e) => (ts.isSpreadElement(e) ? [] : renderedLiterals(e)));
  }
  if (ts.isTemplateExpression(node)) {
    return [node, ...node.templateSpans.flatMap((s) => renderedLiterals(s.expression))];
  }
  return staticParts(node) ? [node] : [];
}

/**
 * The object literals a JSX spread can apply: through `( )`, `as`, `satisfies`, `!`, `?:`'s branches
 * and either side of `&&`, `||` and `??` (`{...(busy ? { title: 'Saving…' } : {})}`).
 */
function spreadObjects(node: ts.Expression): ts.ObjectLiteralExpression[] {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return spreadObjects(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...spreadObjects(node.whenTrue), ...spreadObjects(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    return node.operatorToken.kind === ts.SyntaxKind.PlusToken ||
      !WALKED_OPERATORS.has(node.operatorToken.kind)
      ? []
      : [...spreadObjects(node.left), ...spreadObjects(node.right)];
  }
  return ts.isObjectLiteralExpression(node) ? [node] : [];
}

const shown = (parts: string[]) => parts.join('${…}');
const hasLetter = (parts: string[]) => LETTER.test(parts.join(''));

/** A space inside a static part, a leading capital, or a closing `.`, `…`, `!` or `?`. */
function isProseShaped(parts: string[]): boolean {
  if (!hasLetter(parts)) return false;
  if (parts.some((p) => /\S\s+\S|^\s+\S|\S\s+$/.test(p))) return true;
  return /^\p{Lu}/u.test(parts[0] ?? '') || /[.…!?]$/.test(parts.at(-1) ?? '');
}

/** The scanner: a pure function of one source, so its red cases need no file. */
export function unkeyedCopy(source: string, fileName = 'scan.tsx'): CopyFinding[] {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: CopyFinding[] = [];
  const add = (kind: CopyFinding['kind'], text: string, node: ts.Node) =>
    found.push({ kind, text, line: lineOf(file, node) });

  const attribute = (name: string, expression: ts.Expression) => {
    if (isNotCopyAttribute(name)) return;
    const isCopy = isCopyAttribute(name) ? hasLetter : isProseShaped;
    for (const literal of renderedLiterals(expression)) {
      const parts = staticParts(literal)!;
      if (isCopy(parts)) add('attribute', shown(parts), literal);
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      if (LETTER.test(decodeEntities(node.text))) add('text', node.text.trim(), node);
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      for (const literal of renderedLiterals(node.expression)) {
        const parts = staticParts(literal)!;
        if (hasLetter(parts)) add('child', shown(parts), literal);
      }
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const value = node.initializer;
      const expression = ts.isJsxExpression(value) ? value.expression : value;
      if (expression && ts.isExpression(expression)) attribute(node.name.getText(file), expression);
    } else if (ts.isJsxSpreadAttribute(node)) {
      // `{...{ placeholder: 'Name' }}` is the attribute written another way. A computed name
      // (`{...{ [ATTR]: '' }}`) is not known, so it gets the rule of an attribute that is not.
      for (const object of spreadObjects(node.expression)) {
        for (const property of object.properties) {
          if (!ts.isPropertyAssignment(property)) continue;
          const name =
            ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)
              ? property.name.text
              : '';
          attribute(name, property.initializer);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Every `.tsx` under `apps/web`, relative to it, tests excluded (`appSources()`'s list). */
const appTsx = () =>
  appSources()
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => relative(WEB_DIR, f));

/** Every `.tsx` the rule reaches. */
const scannedFiles = () => appTsx().filter((f) => COPY_KEYED_PATHS.some((p) => reaches(p, f)));

describe('every sentence a screen shows is keyed (G1)', () => {
  it('each entry in COPY_KEYED_PATHS reaches at least one file', () => {
    const files = scannedFiles();
    for (const entry of COPY_KEYED_PATHS) {
      expect(files.filter((f) => reaches(entry, f)).length, entry).toBeGreaterThan(0);
    }
  });

  it('an entry that holds no .tsx yet still holds none (it joins COPY_KEYED_PATHS when it does)', () => {
    const files = appTsx();
    for (const entry of NO_TSX_YET) {
      expect(
        files.filter((f) => reaches(entry, f)),
        entry,
      ).toEqual([]);
    }
  });

  it('no file under COPY_KEYED_PATHS writes a sentence inline', () => {
    const findings = scannedFiles().flatMap((f) =>
      unkeyedCopy(readFileSync(join(WEB_DIR, f), 'utf8'), f).map(
        (x) => `${f}:${x.line} ${x.kind} "${x.text}"`,
      ),
    );
    expect(findings).toEqual([]);
  });
});

describe('the scanner goes red once, for the right reason (G2)', () => {
  const red: [string, string, CopyFinding['kind'], string][] = [
    ['JSX text', '<p>Save</p>', 'text', 'Save'],
    ['a string child', "<p>{'Save'}</p>", 'child', 'Save'],
    ['a template child', '<p>{`Save ${n}`}</p>', 'child', 'Save ${…}'],
    ['a ternary’s branch', "<p>{p ? 'Saving' : COPY.save}</p>", 'child', 'Saving'],
    ['after &&', "<p>{p && 'Saved'}</p>", 'child', 'Saved'],
    ['after ??', "<p>{x ?? 'None'}</p>", 'child', 'None'],
    [
      'a template in a ternary',
      '<a aria-label={p ? `${d}, today` : d} />',
      'attribute',
      '${…}, today',
    ],
    ['a prose title', '<button title="Save set" />', 'attribute', 'Save set'],
    ['a prose prop', '<Field hint="Pick a day" />', 'attribute', 'Pick a day'],
    [
      'a prose template prop',
      '<Control ariaLabel={`${x} for ${y}`} />',
      'attribute',
      '${…} for ${…}',
    ],
    ['after ||', "<p>{x || 'None'}</p>", 'child', 'None'],
    ['either side of +', "<p>{'Set ' + n}</p>", 'child', 'Set '],
    ['inside parentheses', "<p>{('Save')}</p>", 'child', 'Save'],
    ['a fragment’s child', "<>{'Save'}</>", 'child', 'Save'],
    ['through as', "<p>{'Save' as string}</p>", 'child', 'Save'],
    ['an array’s element', "<p>{['Save', x]}</p>", 'child', 'Save'],
    ['a leading capital alone', '<Field info="Saved" />', 'attribute', 'Saved'],
    ['a closing stop alone', '<Field info="saved." />', 'attribute', 'saved.'],
    [
      'one lowercase word in a copy attribute',
      '<button aria-label="close" />',
      'attribute',
      'close',
    ],
    ['a placeholder', '<input placeholder="search" />', 'attribute', 'search'],
    ['one word in a title', '<svg title="check" />', 'attribute', 'check'],
    ['one word in an alt', '<img alt="logo" />', 'attribute', 'logo'],
    ['one word in a label prop', '<Field label="weight" />', 'attribute', 'weight'],
    ['one word in a …Label prop', '<Field unitLabel="kg" />', 'attribute', 'kg'],
    ['one word in a hint', '<Field hint="day" />', 'attribute', 'day'],
    ['one word in a legend', '<Fieldset legend="unit" />', 'attribute', 'unit'],
    ['one word in a children prop', '<Field children="none" />', 'attribute', 'none'],
    ['through satisfies', "<p>{'Save' satisfies string}</p>", 'child', 'Save'],
    ['through !', "<p>{('Save' as string | undefined)!}</p>", 'child', 'Save'],
    [
      'a copy attribute in a literal spread',
      "<input {...{ placeholder: 'name' }} />",
      'attribute',
      'name',
    ],
    [
      'a prose prop in a literal spread',
      "<Field {...{ info: 'Pick a day' }} />",
      'attribute',
      'Pick a day',
    ],
    ['a letter written as a named entity', '<span>&agrave;</span>', 'text', '&agrave;'],
    [
      'a copy attribute in a conditional spread',
      "<button {...(p ? { title: 'Saving…' } : {})} />",
      'attribute',
      'Saving…',
    ],
    ['a spread after &&', "<button {...(x && { 'aria-label': 'close' })} />", 'attribute', 'close'],
    [
      'a prose value under a computed name',
      "<b {...{ [A]: 'Pick a day' }} />",
      'attribute',
      'Pick a day',
    ],
  ];
  for (const [name, source, kind, text] of red) {
    it(`flags ${name}`, () => {
      expect(unkeyedCopy(source).map(({ kind, text }) => ({ kind, text }))).toEqual([
        { kind, text },
      ]);
    });
  }

  it('reads a literal inside a template’s ${…}', () => {
    expect(unkeyedCopy("<p>{`${n} ${n === 1 ? 'set' : 'sets'}`}</p>").map((f) => f.text)).toEqual([
      'set',
      'sets',
    ]);
  });

  it('visits both branches of a ternary', () => {
    expect(unkeyedCopy("<p>{p ? 'Saving' : 'Save'}</p>").map((f) => f.text)).toEqual([
      'Saving',
      'Save',
    ]);
  });

  // Each control would go red only if the scanner matched something other than copy.
  const green: [string, string][] = [
    ['a keyed reference', '<h2>{DAY_COPY.heading}</h2>'],
    ['glyph-only text', '<span>✓</span><span>·</span>'],
    ['a call’s string argument', "<p>{fmt(d, 'short')}</p>"],
    ['a class string', '<p className="px-2 py-1" />'],
    ['a space child', "<p>{x}{' '}{y}</p>"],
    ['a separator child', "<p>{x}{' · '}{y}</p>"],
    ['an entity', '<p>{x}&middot;{y}</p>'],
    ['an id template', '<input id={`${ids}-name`} />'],
    ['letters only inside ${}', '<p>{`${COPY.a}${COPY.b}`}</p>'],
    ['a key-shaped value', '<input type="text" inputMode="decimal" autoComplete="off" />'],
    ['a link’s rel', '<a rel="noopener noreferrer" target="_blank" />'],
    ['a list of ids', '<input aria-describedby={`${id}-hint ${id}-error`} />'],
    ['a class prop', '<Field inputClassName="px-2 py-1" />'],
    ['form plumbing', '<form method="POST" />'],
    ['a data attribute', '<div data-state="open now" />'],
    ['an empty alt (decorative)', '<img alt="" />'],
    ['field plumbing', '<input autoComplete="username webauthn" pattern="\\d+ \\d+" />'],
    ['a cell’s headers', '<td headers="a b" />'],
    ['a role fallback list', '<button role="switch checkbox" />'],
    ['a spread of props', '<input {...props} />'],
    ['plumbing in a literal spread', "<input {...{ className: 'px-2 py-1', id: 'a b' }} />"],
    ['glyph entities', '<p>&nbsp;&mdash;&hellip;&rarr;&le;&frac12;&prime;</p>'],
    ['an empty value under a computed name', "<p {...{ [DAY_TODAY_ATTR]: '' }} />"],
    ['a numeric entity past Unicode', '<p>&#x110000;</p>'],
  ];
  for (const [name, source] of green) {
    it(`leaves ${name} alone`, () => {
      expect(unkeyedCopy(source)).toEqual([]);
    });
  }
});
