import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stripComments } from './comments';

describe('stripComments', () => {
  it('takes out line and block comments, docblocks included', () => {
    const src = ['/** doc */', 'const a = 1; // trailing', '/* block */ const b = 2;'].join('\n');
    expect(stripComments(src)).toBe(['', 'const a = 1; ', ' const b = 2;'].join('\n'));
  });

  it('takes out a docblock that closes the file', () => {
    expect(stripComments('a();\n\n/** A dangling docblock. */\n')).toBe('a();\n\n\n');
  });

  it('keeps the line breaks a comment held, so line numbers still match the file', () => {
    const src = 'a();\n/**\n * two\n * lines\n */\nb();';
    const out = stripComments(src);
    expect(out.split('\n')).toHaveLength(src.split('\n').length);
    expect(out.split('\n')[5]).toBe('b();');
  });

  it('joins the code around an inline block comment as the regex copies did', () => {
    expect(stripComments('f(/* x */ a, /* y */b);')).toBe('f( a, b);');
  });

  it('keeps a // or /* inside a string, a template or a regex literal', () => {
    const src = [
      "const url = 'https://example.test/a'; // c",
      'const say = "say //x /* not a comment */";',
      'const t = `a // ${x /* gone */} b /* kept */`;',
      'const re = /\\/\\*[\\s\\S]*?\\*\\//g;',
    ].join('\n');
    expect(stripComments(src)).toBe(
      [
        "const url = 'https://example.test/a'; ",
        'const say = "say //x /* not a comment */";',
        'const t = `a // ${x } b /* kept */`;',
        'const re = /\\/\\*[\\s\\S]*?\\*\\//g;',
      ].join('\n'),
    );
  });

  it('keeps a // or /* in a template middle, between two substitutions', () => {
    const src = 'const t = `a ${x} // b /* c ${y} d`;';
    expect(stripComments(src)).toBe(src);
  });

  it('keeps a shebang whole, a /* in it included', () => {
    expect(stripComments('#!/usr/bin/env -S node --import=./x/*\nrun(); // c', 'a.mjs')).toBe(
      '#!/usr/bin/env -S node --import=./x/*\nrun(); ',
    );
  });

  it('does not let a /* inside a // comment hide the code after it', () => {
    const src = '// reads writers/program/*\nconst kept = lockProgram();\n/* a */ done();';
    expect(stripComments(src)).toBe('\nconst kept = lockProgram();\n done();');
  });

  it('takes out a JSX comment and keeps JSX text, a // in it included', () => {
    const src = 'const e = (\n  <p>\n    {/* note */}\n    see // this\n  </p>\n);';
    expect(stripComments(src, 'e.tsx')).toBe(
      'const e = (\n  <p>\n    {}\n    see // this\n  </p>\n);',
    );
  });

  it('parses a .ts file as TS, so a <T> cast is not read as JSX', () => {
    expect(stripComments('const n = <number>x; // c', 'n.ts')).toBe('const n = <number>x; ');
  });

  it('caches by file name as well as text, so one text read as TS and as TSX keeps both answers', () => {
    const text = 'const e = <p>see // this</p>;';
    expect(stripComments(text, 'e.tsx')).toBe(text);
    expect(stripComments(text, 'e.ts')).not.toBe(text);
    expect(stripComments(text, 'e.tsx')).toBe(text);
  });

  it('refuses a file outside the JS/TS family', () => {
    expect(() => stripComments('a { color: red } /* c */', 'globals.css')).toThrow(
      /globals\.css is not a JS or TS source file/,
    );
  });

  it('reads its own source: the regex literals in the copies it replaced were what broke them', () => {
    const self = new URL('./comments.ts', import.meta.url);
    const out = stripComments(readFileSync(self, 'utf8'), self.pathname);
    expect(out).not.toMatch(/Parsed, not pattern-matched/);
    expect(out).toContain("text.startsWith('//', at)");
    expect(out).toContain("text.startsWith('/*', at)");
  });
});
