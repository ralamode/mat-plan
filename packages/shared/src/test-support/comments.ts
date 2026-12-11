import ts from 'typescript';

/**
 * A source file's code with its comments out: the one comment stripper behind every test and proof
 * that matches calls, names or directives in source text (`apps/web/test/source-scan.ts`'s `code()`,
 * this folder's `source-graph.ts`, `packages/db`'s scope guards and `db:verify`'s source pins).
 * Test support only: nothing in the package's exports imports this file.
 *
 * **Parsed, not pattern-matched.** It had five regex copies in three spellings, and each was wrong
 * somewhere a real file reaches: a `//` inside a string or a regex literal cut the rest of its line,
 * a `/*` inside a `//` comment (a glob such as `writers/program/*`) hid the code after it, and the
 * one copy anchored at line start kept every JSX `{/* … *\/}` comment. Only the parser knows which
 * `//` is a comment, so the comments taken out are the ones TypeScript itself skips as trivia: the
 * text between tokens, never a string, template, regex literal or JSX text.
 *
 * Each comment is replaced by the line breaks it held and nothing else, so line numbers still match
 * the file, and code on both sides of an inline comment joins as the regex copies joined it
 * (`f(/* x *\/ a)` reads `f( a)`).
 *
 * Memoized by file name and text: the scope guards read about 600 files in about 20 tests, and a
 * parse per read took `scope.test.ts` from under half a second to 16 on CI (#1033's review).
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
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, false);
  // Keyed by start: an empty node (an empty list, a token error recovery inserted) reports the
  // next token's trivia as its own, so the same comment can be found twice.
  const comments = new Map<number, number>();
  const visit = (node: ts.Node): void => {
    // A JSDoc block is a child in the tree, but its text is trivia of the token that follows it,
    // where the walk below finds it. Filtered, not skipped: the end-of-file token carries the JSDoc
    // of a docblock that closes a file, and is still the token whose trivia holds it.
    const children = node.getChildren(file).filter((child) => !isJsDoc(child));
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    // A token. JSX text holds no trivia: a `//` there is text a person sees.
    if (node.kind !== ts.SyntaxKind.JsxText) {
      commentsIn(text, node.getFullStart(), node.getStart(file), comments);
    }
  };
  visit(file);
  let out = '';
  let at = 0;
  for (const [start, end] of [...comments].sort(([a], [b]) => a - b)) {
    out += text.slice(at, start) + text.slice(start, end).replace(/[^\n]/g, '');
    at = end;
  }
  out += text.slice(at);
  STRIPPED.set(key, out);
  return out;
}

const STRIPPED = new Map<string, string>();

const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

const isJsDoc = (node: ts.Node) =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;

/** The comments in `text[from, to)`, a token's leading trivia: whitespace and comments only. */
function commentsIn(text: string, from: number, to: number, into: Map<number, number>): void {
  let at = from;
  while (at < to) {
    if (text.startsWith('//', at)) {
      const eol = text.indexOf('\n', at);
      const end = eol === -1 || eol > to ? to : eol;
      into.set(at, end);
      at = end;
    } else if (text.startsWith('/*', at)) {
      const close = text.indexOf('*/', at + 2);
      const end = close === -1 || close + 2 > to ? to : close + 2;
      into.set(at, end);
      at = end;
    } else {
      at += 1;
    }
  }
}
