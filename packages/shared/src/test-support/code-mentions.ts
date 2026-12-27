import { readFileSync } from 'node:fs';

import { code } from './source-graph';

/**
 * Does this file's code, comments aside, contain `name`? (A `.sql` file is matched whole.)
 *
 * The raw text is matched first and only a file that matches is parsed to take its comments out.
 * Stripping comments only removes text, and a comment cannot sit inside an identifier, so a file
 * whose raw text never spells the name cannot name it once stripped. Parsing every file instead
 * took a whole-tree scan past vitest's 5 s limit under coverage, where it runs several times slower.
 *
 * ⚠️ `name` must match **one identifier or word**, without the `g` flag. A pattern that spans several
 * tokens (`foo\(bar`) can match only after a comment between them is gone; match that against
 * `code()` directly.
 */
export function codeMentions(file: string, name: RegExp): boolean {
  return name.test(readFileSync(file, 'utf8')) && name.test(code(file));
}
