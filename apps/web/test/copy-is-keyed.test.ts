import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { WEB_DIR } from './source-scan';

/**
 * **Every sentence a screen shows comes from a copy module, by key** (BETA1-G1 chunk 0 PR 9, P39;
 * `I18N-1`'s first step). A string written inline in JSX is one a test cannot read by name, a second
 * spelling of a line can drift from the first, and a later translation cannot find it.
 *
 * **It reads** every `.tsx` under {@link COPY_KEYED_PATHS}, tests excluded, and flags:
 *
 * - JSX text with a letter in it, once entities are decoded;
 * - a string or template literal with a letter, reached from a JSX child;
 * - in any attribute but {@link NOT_COPY_ATTRIBUTES}, a **prose-shaped** string or template: a space
 *   inside a static part, a leading capital, or a closing `.`, `…`, `!` or `?`. So `aria-label`,
 *   `title`, `ariaLabel`, `hint` and `legend` are covered, and an id or a key-shaped value is not.
 *
 * It walks through `?:` (the branches), `&&`, `||`, `??`, `+` and parentheses, and reads a template's
 * static parts only. It never walks into a call: `fmt(d, 'short')`'s argument is not copy.
 *
 * **Its limit:** a sentence built outside JSX (a `.ts` module, a hook, a local `const`, an
 * `announce()` argument) is not seen, nor is a file outside the constant. Those are held by each
 * module's copy tests and by review. Plan: `docs/plans/beta1-g1-chunk-0-contract.md` → § Refresh ·
 * PR 9 (P39).
 */

/**
 * Where the rule reaches, relative to `apps/web`: a directory (ending in `/`) or one file, each a
 * literal path (no glob, so `[profileId]` is not a character class). It starts as the three G1 lanes'
 * UI entries that hold a `.tsx`, and **widens toward `I18N-1`'s "every user-facing path"; it does not narrow when the
 * lanes end**: it is the rule's reach, not a copy of the lanes' lists.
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
  // Lane P (programs). Its `app/programs/how-to/` holds a route handler and no `.tsx`.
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
] as const;

/** Attributes whose value is never copy: classes, styles, image sources and SVG geometry. */
const NOT_COPY_ATTRIBUTES = new Set([
  'className',
  'style',
  'sizes',
  'srcSet',
  'd',
  'viewBox',
  'points',
  'transform',
]);

export type CopyFinding = {
  /** `text`: JSX text. `child`: a literal reached from a JSX child. `attribute`: a prose value. */
  kind: 'text' | 'child' | 'attribute';
  /** The static text, with `${…}` where a template has a placeholder. */
  text: string;
  line: number;
};

const LETTER = /\p{L}/u;

/** Entities decode to what they show; a named one counts as a glyph (`&middot;`, `&nbsp;`). */
function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&[a-z][a-z0-9]*;/gi, ' ');
}

/** A literal's static parts, or null for anything that is not a string or template literal. */
function staticParts(node: ts.Expression): string[] | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
  }
  return null;
}

/** The literals an expression can render: through `?:`'s branches, `&&`, `||`, `??`, `+`, `( )`. */
function renderedLiterals(node: ts.Expression): ts.Expression[] {
  if (ts.isParenthesizedExpression(node)) return renderedLiterals(node.expression);
  if (ts.isConditionalExpression(node)) {
    return [...renderedLiterals(node.whenTrue), ...renderedLiterals(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.AmpersandAmpersandToken ||
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.PlusToken
    ) {
      return [...renderedLiterals(node.left), ...renderedLiterals(node.right)];
    }
    return [];
  }
  return staticParts(node) ? [node] : [];
}

const shown = (parts: string[]) => parts.join('${…}');

/** A space inside a static part, a leading capital, or a closing `.`, `…`, `!` or `?`. */
function isProseShaped(parts: string[]): boolean {
  const whole = parts.join('');
  if (!LETTER.test(whole)) return false;
  if (parts.some((p) => /\S\s+\S|^\s+\S|\S\s+$/.test(p))) return true;
  const first = parts[0] ?? '';
  return /^\p{Lu}/u.test(first) || /[.…!?]$/.test(parts.at(-1) ?? '');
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
  const at = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const text = decodeEntities(node.text).trim();
      if (LETTER.test(text)) found.push({ kind: 'text', text, line: at(node) });
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      for (const literal of renderedLiterals(node.expression)) {
        const parts = staticParts(literal)!;
        if (LETTER.test(parts.join(''))) {
          found.push({ kind: 'child', text: shown(parts), line: at(literal) });
        }
      }
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(file);
      const value = node.initializer;
      const expression = ts.isJsxExpression(value) ? value.expression : value;
      if (!NOT_COPY_ATTRIBUTES.has(name) && expression && ts.isExpression(expression)) {
        for (const literal of renderedLiterals(expression)) {
          const parts = staticParts(literal)!;
          if (isProseShaped(parts)) {
            found.push({ kind: 'attribute', text: shown(parts), line: at(literal) });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Every `.tsx` the rule reaches, relative to `apps/web`, tests excluded. */
function scannedFiles(): string[] {
  return globSync('**/*.tsx', { cwd: WEB_DIR })
    .filter((f) => !/(^|\/)(node_modules|\.next)\//.test(f))
    .filter((f) => !/\.test\.tsx$/.test(f))
    .filter((f) => COPY_KEYED_PATHS.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)))
    .sort();
}

describe('every sentence a screen shows is keyed (G1)', () => {
  it('each entry in COPY_KEYED_PATHS reaches at least one file', () => {
    const files = scannedFiles();
    for (const entry of COPY_KEYED_PATHS) {
      const reached = files.filter((f) =>
        entry.endsWith('/') ? f.startsWith(entry) : f === entry,
      );
      expect(reached.length, entry).toBeGreaterThan(0);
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
  ];
  for (const [name, source, kind, text] of red) {
    it(`flags ${name}`, () => {
      expect(unkeyedCopy(source).map(({ kind, text }) => ({ kind, text }))).toEqual([
        { kind, text },
      ]);
    });
  }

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
  ];
  for (const [name, source] of green) {
    it(`leaves ${name} alone`, () => {
      expect(unkeyedCopy(source)).toEqual([]);
    });
  }
});
