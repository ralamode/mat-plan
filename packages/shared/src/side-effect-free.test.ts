/**
 * `packages/shared/package.json` declares `"sideEffects": false`, which lets the app's bundler drop
 * any shared module whose exports a route does not use. That is only safe while importing a module
 * DOES nothing beyond defining its exports. A module that registered something on import (a zod
 * `globalRegistry` entry, a `.meta()` id, a global, a polyfill) would keep working in tests, which
 * never tree-shake, and silently lose the registration in a production build. This test holds the
 * package to the promise the flag makes.
 *
 * What it checks, per non-test `.ts` file under `src/`:
 *   - no bare `import 'x'` (an import kept only for its effect);
 *   - every top-level statement is an import, an export or a declaration; the one expression allowed
 *     is a type check of a bare name (`X satisfies T;`), and `export default` takes only a name;
 *   - no global, prototype or zod-registry write anywhere in the file (`globalThis`, `declare global`,
 *     `.prototype`, `Object.defineProperty`, `Object.setPrototypeOf`, `.register(`, `.meta(`,
 *     `globalRegistry`, `z.config(`): those are effects even inside a `const`.
 * What it does not check: a `const` whose initializer calls a function with a hidden effect. The
 * list above is the known ways that happens here; a new one is added to it, not argued past.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));
const PACKAGE_JSON = join(SRC, '..', 'package.json');

const GLOBAL_WRITES = [
  /\bglobalThis\b/,
  /\bdeclare\s+global\b/,
  /\.prototype\b/,
  /\bObject\.(defineProperty|setPrototypeOf)\b/,
  /\.register\s*\(/,
  /\.meta\s*\(/,
  /\bglobalRegistry\b/,
  /\bz\.config\s*\(/,
];

const DECLARATION_KINDS = new Set([
  ts.SyntaxKind.ImportDeclaration,
  ts.SyntaxKind.ExportDeclaration,
  ts.SyntaxKind.VariableStatement,
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.ClassDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.InterfaceDeclaration,
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

/** Every reason `text` (a module's source) could do something on import, as `line: what`. */
function importEffects(text: string): string[] {
  const file = ts.createSourceFile('m.ts', text, ts.ScriptTarget.Latest, true);
  const at = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const found: string[] = [];
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement) && !statement.importClause) {
      found.push(`${at(statement)}: bare import ${statement.moduleSpecifier.getText()}`);
    } else if (ts.isExpressionStatement(statement)) {
      const typeCheckOfAName =
        ts.isSatisfiesExpression(statement.expression) &&
        ts.isIdentifier(statement.expression.expression);
      if (!typeCheckOfAName) {
        found.push(
          `${at(statement)}: top-level expression \`${statement.getText().slice(0, 60)}\``,
        );
      }
    } else if (ts.isExportAssignment(statement)) {
      if (!ts.isIdentifier(statement.expression)) {
        found.push(`${at(statement)}: \`export default\` of an expression runs it on import`);
      }
    } else if (ts.isClassDeclaration(statement)) {
      for (const member of statement.members) {
        const isStatic = ts.canHaveModifiers(member)
          ? ts.getModifiers(member)?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)
          : false;
        if (
          ts.isClassStaticBlockDeclaration(member) ||
          (isStatic && ts.isPropertyDeclaration(member))
        ) {
          found.push(`${at(member)}: static class member runs on import`);
        }
      }
    } else if (!DECLARATION_KINDS.has(statement.kind)) {
      found.push(`${at(statement)}: top-level ${ts.SyntaxKind[statement.kind]}`);
    }
  }
  text.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    for (const pattern of GLOBAL_WRITES) {
      if (pattern.test(line)) found.push(`${i + 1}: global or registry write (${pattern.source})`);
    }
  });
  return found;
}

describe('@mat-plan/shared is free of import side effects ("sideEffects": false)', () => {
  it('declares "sideEffects": false', () => {
    expect(JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')).sideEffects).toBe(false);
  });

  it('every module only defines its exports on import', () => {
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(50);
    const offenders = files.flatMap((path) =>
      importEffects(readFileSync(path, 'utf8')).map((what) => `${relative(SRC, path)}:${what}`),
    );
    expect(offenders).toEqual([]);
  });

  it('catches each kind of import effect it claims to', () => {
    expect(importEffects("import './polyfill';")).toHaveLength(1);
    expect(importEffects('register();')).toHaveLength(1);
    expect(importEffects('if (x) y = 1;')).toHaveLength(1);
    expect(importEffects('class A { static b = f(); }')).toHaveLength(1);
    expect(importEffects('class A { static { f(); } }')).toHaveLength(1);
    expect(importEffects('const s = z.string().meta({ id: "a" });')).toHaveLength(1);
    expect(importEffects('const s = z.string().register(z.globalRegistry, {});')).toHaveLength(2);
    expect(importEffects('globalThis.x = 1;')).toHaveLength(2);
    expect(importEffects('z.config({});')).toHaveLength(2);
    expect(importEffects('f() satisfies unknown;')).toHaveLength(1);
    expect(importEffects('export default f();')).toHaveLength(1);
    expect(importEffects('Array.prototype.last = () => 1;')).toHaveLength(2);
    expect(importEffects('const a = Object.defineProperty({}, "x", {});')).toHaveLength(1);
    expect(importEffects('const b = Object.setPrototypeOf({}, null);')).toHaveLength(1);
  });

  it('allows what has no run-time effect', () => {
    expect(
      importEffects(
        [
          "import { z } from 'zod';",
          "import type { T } from './t';",
          "export * from './a';",
          'export const S = z.object({});',
          'export function f() { const m = new Map(); m.set(1, 2); }',
          'export type U = T;',
          'X satisfies Record<string, T>;',
          'const D = 1;',
          'export default D;',
          '// a comment naming .meta( and globalThis',
        ].join('\n'),
      ),
    ).toEqual([]);
  });
});
