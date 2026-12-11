import ts from 'typescript';

/**
 * A source file's code with its comments out: the one comment stripper behind every test and proof
 * that matches calls, names or directives in source text (`apps/web/test/source-scan.ts`'s `code()`,
 * this folder's `source-graph.ts`, `packages/db`'s scope guards and `db:verify`'s source pins).
 * Test support only: nothing in the package's exports imports this file.
 *
 * **Parsed, not pattern-matched.** It had five regex copies in three spellings, and each was wrong
 * somewhere a real file reaches: a `/*` inside a string (a glob such as `'**\/*.ts'`) hid the code up
 * to the next `*\/`, a `//` inside a regex literal cut the rest of its line, and the one copy anchored
 * at line start kept every JSX `{/* … *\/}` comment. Only the parser knows where a string, template,
 * regex literal or JSX text runs; outside those, a `//` or `/*` can only open a comment. So the parser
 * marks those spans and a plain scan takes out every comment between them. That assumes the file
 * parses: a string error recovery skips is no span, so a `//` inside it would read as a comment.
 *
 * Each comment is replaced by the line breaks it held and nothing else, so line numbers still match
 * the file, and code on both sides of an inline comment joins as the regex copies joined it
 * (`f(/* x *\/ a)` reads `f( a)`).
 *
 * Memoized by file name and text: the scope guards read about 600 files in about 20 tests, and a
 * parse per read took `scope.test.ts` from under half a second to 16 on CI (#1033's review). JSDoc
 * is not parsed, which nothing here reads.
 *
 * `fileName` picks the grammar (`.tsx`/`.jsx` parse JSX; a `<T>x` cast is TS only). A name outside
 * the JS/TS family throws: CSS and SQL have other comment rules, and parsing them as TypeScript
 * would remove the wrong text without a word.
 */
export function stripComments(text: string, fileName = 'source.ts'): string {
  if (!SOURCE_FILE.test(fileName)) {
    throw new Error(`stripComments: ${fileName} is not a JS or TS source file`);
  }
  const key = `${fileName}\0${text}`;
  const known = STRIPPED.get(key);
  if (known !== undefined) return known;

  const out = withoutComments(text, literalSpans(text, fileName));
  STRIPPED.set(key, out);
  return out;
}

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

const STRIPPED = new Map<string, string>();

/** The tokens whose text may hold a `//` or `/*` that is not a comment. */
const LITERALS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.JsxText,
]);

/** Where each literal runs, `[start, end)`, in file order. */
function literalSpans(text: string, fileName: string): [number, number][] {
  const file = ts.createSourceFile(
    fileName,
    text,
    { languageVersion: ts.ScriptTarget.Latest, jsDocParsingMode: ts.JSDocParsingMode.ParseNone },
    false,
  );
  const spans: [number, number][] = [];
  const visit = (node: ts.Node): void => {
    if (LITERALS.has(node.kind)) {
      // JSX text has no trivia: all of it, from its first character, is text a person sees.
      spans.push([node.kind === ts.SyntaxKind.JsxText ? node.pos : node.getStart(file), node.end]);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return spans.sort(([a], [b]) => a - b);
}

/** `text` with every comment outside `spans` replaced by the line breaks it held. */
function withoutComments(text: string, spans: readonly [number, number][]): string {
  let out = '';
  let kept = 0;
  let at = text.startsWith('#!') ? lineEnd(text, 0) : 0;
  let span = 0;
  while (at < text.length) {
    const next = spans[span];
    if (next && at >= next[0]) {
      at = Math.max(at, next[1]);
      span += 1;
      continue;
    }
    const end = text.startsWith('//', at)
      ? lineEnd(text, at)
      : text.startsWith('/*', at)
        ? blockEnd(text, at)
        : -1;
    if (end === -1) {
      at += 1;
      continue;
    }
    out += text.slice(kept, at) + text.slice(at, end).replace(/[^\n]/g, '');
    kept = at = end;
  }
  return out + text.slice(kept);
}

const lineEnd = (text: string, from: number) => {
  const eol = text.indexOf('\n', from);
  return eol === -1 ? text.length : eol;
};

const blockEnd = (text: string, from: number) => {
  const close = text.indexOf('*/', from + 2);
  return close === -1 ? text.length : close + 2;
};
