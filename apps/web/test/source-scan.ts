import { globSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '../../../packages/shared/src/test-support/comments';

/**
 * Source-text scanning shared by the guards that assert an invariant across every file, rather than
 * over one module's behaviour (AUTH-1 1b-bis).
 *
 * ⚠️ **A source-text guard proves a call is PRESENT, not that it is REACHED** before the DAL. That
 * second half is `actions.test.ts`'s job — its `expect(getProfileByPublicId).not.toHaveBeenCalled()`
 * on an unauthenticated call. Both halves together are the claim; neither alone is. Said here because
 * this module is what a future author will read when they reach for it.
 *
 * `code()` lands here because the same helper had **five** copies, which `docs/tech-debt.md` records;
 * AGENTS.md makes the second occurrence the trigger to extract. The comment stripping under it is
 * `packages/shared/src/test-support/comments.ts`, the one copy this app, `packages/shared` and
 * `packages/db` all read; why it parses rather than pattern-matches is in its docblock.
 */

/** `apps/web`. Derived from this file, not `process.cwd()`, so it holds wherever the runner starts. */
export const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Comments out, strings kept: matching calls and directives in this app's source. */
export function code(file: string): string {
  return stripComments(readFileSync(file, 'utf8'), file);
}

/**
 * Is this module a Server Action module? **Anchored**, so the directive must be the first thing in the
 * file — which is what React requires of it. Run against `code()`, never raw source: both `actions.ts`
 * and `action-state.ts` mention the directive inside a docblock, and `action-state.ts` must NOT be
 * treated as an action module (it exports a type and a const, and demanding a session call inside
 * `INITIAL_ACTION_STATE` is nonsense). Comment-stripping and the anchor are belt and braces.
 */
export const USE_SERVER_RE = /^\s*['"]use server['"]/;

/**
 * Does this file mention the directive ANYWHERE? Deliberately unanchored and deliberately separate
 * from `USE_SERVER_RE`: the public-graph guard asks "could this module graph pull in a Server Action",
 * where **over-matching is the safe direction**, while module selection asks "is this a Server Action
 * module", where over-matching would demand auth calls in files that have none. Two questions, two
 * regexes; collapsing them weakens whichever one loses.
 */
export const USE_SERVER_MENTION_RE = /['"]use server['"]/;

/**
 * Every first-party TypeScript source file under `apps/web`, tests excluded.
 *
 * **Glob-based on purpose.** `use-server-exports.test.ts` had a hand-rolled `readdirSync` recursion,
 * the only copy, while the guards this supports use `globSync` — promoting the recursion would have
 * added a third enumeration idiom to the repo rather than remove one. ✅ That file reads
 * `serverActionModules()` since FAM-1 step 0b, so this is the one enumeration.
 *
 * ⚠️ **Rooted at `apps/web`, not `apps/web/app`.** A `'use server'` module under `components/` or
 * `lib/` is a real Server Action and a real public endpoint, and the pre-existing guards rooted at
 * `app/` cannot see one. Today every such module is under `app/`, which is the only time widening the
 * domain costs nothing.
 */
export function appSources(): string[] {
  // ⚠️ **Not just `{ts,tsx}`.** Next's default `pageExtensions` is `['tsx','ts','jsx','js']` (read
  // from the pinned `next/dist/server/config-shared.js`), so `app/x/page.js` is a real route and
  // `lib/foo.js` really bundles — and every guard built on this helper was blind to both. That was
  // cosmetic while these guards policed conventions; AUTH-1 1c-3a made one of them contain an
  // **authentication bypass**, where a `.js` file reading `process.env` directly would skip the
  // containment AND the boot refusal, because it need not import `lib/env.ts` at all.
  // Widening is free today: the only non-TS sources under `apps/web` are two config `.mjs` files.
  return globSync('**/*.{ts,tsx,js,jsx,mjs,cjs}', { cwd: WEB_DIR })
    .filter((f) => !/(^|\/)(node_modules|\.next)\//.test(f))
    .filter((f) => !/\.test\.[jt]sx?$/.test(f))
    .map((f) => join(WEB_DIR, f))
    .sort();
}

/** The subset of {@link appSources} that are Server Action modules, by {@link USE_SERVER_RE}. */
export function serverActionModules(): string[] {
  return appSources().filter((f) => USE_SERVER_RE.test(code(f)));
}

/**
 * The names a `'use server'` module exports. Only the `export async function <name>` form is matched,
 * which is exactly what `use-server-exports.test.ts` already forces every such export to be — so a
 * re-export (`export { x } from './y'`) is not a gap here, it is a **red build there**. Anonymous
 * `export default async function` has no name to enumerate and is listed as a known limitation.
 */
export function exportedActionNames(file: string): string[] {
  return [...code(file).matchAll(/^export\s+async\s+function\s+([A-Za-z0-9_$]+)/gm)].map(
    (m) => m[1]!,
  );
}

/**
 * Each exported action with its own source: from its declaration to the next exported action's (or
 * EOF), comments stripped. A guard that looks inside one action's slice cannot be satisfied by a
 * call that sits in another action.
 *
 * Hoisted from `pages-need-a-session.test.ts` at FAM-1 step 0b, when the row-policy pin in
 * `mutating-actions.test.ts` became the second guard that needs it.
 * ⚠️ The LAST action's slice runs to the end of the file, so it includes any private helper declared
 * after it. That over-matches for a presence guard and for a "who names this" pin alike, which is
 * the safe direction for both.
 */
export function exportedActionSlices(file: string): { name: string; body: string }[] {
  const src = code(file);
  const starts = exportedActionNames(file).map((name) => ({
    name,
    at: src.search(new RegExp(`^export\\s+async\\s+function\\s+${name}\\b`, 'm')),
  }));
  return starts.map(({ name, at }, i) => ({
    name,
    body: src.slice(at, starts[i + 1]?.at ?? src.length),
  }));
}
