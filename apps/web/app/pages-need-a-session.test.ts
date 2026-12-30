import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { isPublicPath, PUBLIC_PATHS } from '@/lib/public-paths';
import {
  appFiles,
  handlerFiles,
  MIN_PROTECTED_PAGES,
  pageFiles,
  routeOf as routeOfIn,
} from '@/e2e/app-routes';
import {
  code,
  exportedActionSlices,
  serverActionModules,
  USE_SERVER_MENTION_RE,
  USE_SERVER_RE,
  WEB_DIR,
} from '@/test/source-scan';

/**
 * SEC-1's invariant as a test, not a sentence (OSS-2). The proxy is NOT the boundary: every page and
 * Route Handler re-checks the session itself. OSS-2 made the first exception (the public landing), and
 * a prose rule plus a unit test of a string function would not notice a future page that forgets the
 * call — DUALS-1's merge accident (#153) was exactly that kind of silent loss.
 *
 * 🔴 **At `1d` this file's subject narrowed from "gated or session'd" to "needs a session", and it is
 * MORE load-bearing than before, not less.** The proxy's gate bounce used to be a second, independent
 * thing standing between a stranger and a page. It is gone, so these per-route assertions are now the
 * only thing that notices a page which forgets to check anything.
 * ✅ **Renamed from `pages-are-gated.test.ts` at `AUTH-1` PR C.** `1d` moved the contents (the
 * subject narrowed from "gated" to "needs a session"); the rename and its citation sweep were held
 * back so that PR's diff stayed about behaviour. ⚠️ `git log --follow` is what shows the history
 * across the move.
 *
 * Source is matched with comments STRIPPED, so a `// TODO: requireSession()` cannot satisfy it.
 */

const APP_DIR = dirname(fileURLToPath(import.meta.url));

// The route helpers are shared with the signed-out runtime sweep (`e2e/app-routes.ts`), which is
// why they take the app directory as an argument.
const routeOf = (file: string) => routeOfIn(APP_DIR, file);
const pages = pageFiles(APP_DIR);
const handlers = handlerFiles(APP_DIR);
const app = (pattern: string) => appFiles(APP_DIR, pattern);

/**
 * Is every use of `requireSession` in this source a plain `await requireSession()`, or one with a
 * route constant from `lib/constants.ts`? Read from the syntax tree, not the text, and closed: any
 * use it does not recognise (an alias, a wrapped or unawaited call, the function passed on) refuses
 * the file, and so does a constant whose name is given to anything besides its own import.
 * The run-time list in `lib/sign-in-return.ts` is the boundary; this keeps a request's value from
 * being handed to it at all.
 */
function sessionCallsAreSafe(src: string): boolean {
  const file = ts.createSourceFile(
    'page.tsx',
    src,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const identifiers: ts.Identifier[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) identifiers.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  const named = (name: string) => identifiers.filter((id) => id.text === name);

  /** This identifier is `{ name }` in an import from exactly that module, with no alias. */
  const importedFrom = (id: ts.Identifier, module: string): boolean => {
    const specifier = id.parent;
    if (!ts.isImportSpecifier(specifier) || specifier.propertyName) return false;
    const from = specifier.parent.parent.parent.moduleSpecifier;
    return ts.isStringLiteral(from) && from.text === module;
  };
  /** This identifier gives its name to something: a declaration, a parameter, a binding, a key. */
  const names = (id: ts.Identifier) => (id.parent as { name?: ts.Node }).name === id;

  const isRouteConstant = (arg: ts.Expression): boolean => {
    if (!ts.isIdentifier(arg) || !/^[A-Z][A-Z0-9_]*_PATH$/.test(arg.text)) return false;
    const bindings = named(arg.text).filter(names);
    return bindings.length === 1 && importedFrom(bindings[0]!, '@/lib/constants');
  };
  const isSafeCall = (id: ts.Identifier): boolean => {
    const call = id.parent;
    return (
      ts.isCallExpression(call) &&
      call.expression === id &&
      !call.questionDotToken &&
      ts.isAwaitExpression(call.parent) &&
      (call.arguments.length === 0 ||
        (call.arguments.length === 1 && isRouteConstant(call.arguments[0]!)))
    );
  };

  const uses = named('requireSession');
  const imports = uses.filter((id) => importedFrom(id, '@/lib/dal/session'));
  const calls = uses.filter((id) => !imports.includes(id));
  return imports.length === 1 && calls.length > 0 && calls.every(isSafeCall);
}

describe('every page requires a session or is deliberately public', () => {
  it('finds the pages (an empty glob would pass everything below)', () => {
    expect(pages.length).toBeGreaterThan(2);
  });

  it.each(pages.map((f) => [routeOf(f), f]))('%s', (route, file) => {
    const src = code(file);
    // 🔴 **ONE conjunct at `1d`, and it must stay a conjunct of one — never an alternation.**
    // `1c-3b` required BOTH `requireGatedPage()` and `requireSession()`; `1d` deletes the former.
    // ⚠️ The standing rule in this file is that a regex accepting EITHER helper proves neither, and
    // that rule is why the gate conjunct was DELETED rather than folded into an `||` with the
    // session one. If a second boundary helper ever arrives, add a second independent check.
    // ✅ Still one helper: JOIN-1 let it take one optional constant, and checks every call.
    const sessioned = sessionCallsAreSafe(src);
    expect(
      sessioned || isPublicPath(route),
      `${route} must await requireSession(), or be a public path (PUBLIC_PATHS / ` +
        `PUBLIC_PATH_TREES). Found session=${sessioned}.`,
    ).toBe(true);
  });
});

describe('nothing from a request can become the way back after sign-in (JOIN-1)', () => {
  const IMPORT = "import { SETTINGS_PATH } from '@/lib/constants';\n";
  const HELPER = "import { requireSession } from '@/lib/dal/session';\n";

  it.each([
    ['no argument', 'await requireSession();'],
    ['an imported route constant', `${IMPORT}await requireSession(SETTINGS_PATH);`],
  ])('accepts %s', (_name, src) => {
    expect(sessionCallsAreSafe(HELPER + src)).toBe(true);
  });

  it.each([
    ['no call at all', 'export default function Page() {}'],
    ['a call nobody awaits', 'void requireSession();'],
    ['a value from the address', 'await requireSession((await searchParams).next);'],
    ['a built string', 'await requireSession(`/p/${id}`);'],
    [
      'a request value in a local named like a constant',
      'const NEXT_PATH = (await searchParams).next as never;\nawait requireSession(NEXT_PATH);',
    ],
    [
      'a request value in a local that shadows the import',
      `${IMPORT}const SETTINGS_PATH = (await searchParams).next as never;\nawait requireSession(SETTINGS_PATH);`,
    ],
    [
      'a parameter that shadows the import',
      `${IMPORT}async function go(SETTINGS_PATH: never) { await requireSession(SETTINGS_PATH); }`,
    ],
    [
      'a destructured parameter that shadows the import',
      `${IMPORT}export default async function Page({ SETTINGS_PATH }: never) { await requireSession(SETTINGS_PATH); }`,
    ],
    [
      'a renamed destructured value that shadows the import',
      `${IMPORT}async function go() { const { next: SETTINGS_PATH } = (await searchParams) as never; await requireSession(SETTINGS_PATH); }`,
    ],
    [
      'an array value that shadows the import',
      `${IMPORT}async function go() { const [SETTINGS_PATH] = values as never; await requireSession(SETTINGS_PATH); }`,
    ],
    [
      'an import that exists only inside a string',
      `const text = "import { SETTINGS_PATH } from '@/lib/constants'";\nimport { next as SETTINGS_PATH } from './other';\nawait requireSession(SETTINGS_PATH);`,
    ],
    [
      'a constant of the same name from another module',
      "import { SETTINGS_PATH } from './other';\nawait requireSession(SETTINGS_PATH);",
    ],
    [
      'a wrapped bad call beside a good one',
      `${IMPORT}await requireSession(SETTINGS_PATH);\nawait (requireSession)(next);`,
    ],
    [
      'the helper under another name beside a good call',
      'const check = requireSession;\nawait requireSession();\nawait check(next);',
    ],
    ['an optional call', 'await requireSession?.();'],
    ['a call that exists only inside a string', "const text = 'await requireSession()';"],
    [
      'a bad call beside a good one',
      `${IMPORT}await requireSession(SETTINGS_PATH);\nawait requireSession(next);`,
    ],
  ])('🔴 refuses %s', (_name, src) => {
    expect(sessionCallsAreSafe(HELPER + src)).toBe(false);
  });

  const sources = globSync('{app,components,lib}/**/*.{ts,tsx,js,jsx,mjs,cjs}', { cwd: WEB_DIR })
    .filter((f) => !/\.test\.[jt]sx?$/.test(f))
    .map((f) => ({ file: f, src: code(join(WEB_DIR, f)) }));

  it('🔴 refuses a helper of the same name from another module', () => {
    const src = "import { requireSession } from './other';\nawait requireSession();";
    expect(sessionCallsAreSafe(src)).toBe(false);
  });

  it('🔴 only pages call requireSession, so the check above sees every call', () => {
    const callers = sources.filter(({ src }) => /\brequireSession\b/.test(src));
    expect(callers.length).toBeGreaterThan(MIN_PROTECTED_PAGES);
    expect(callers.map(({ file }) => file).filter((f) => !/(^|\/)page\.[jt]sx?$/.test(f))).toEqual([
      'lib/dal/session.ts',
    ]);
  });

  /** Every way to hand Clerk a return address: its parameter, its props and its redirect helpers. */
  const RETURN_ADDRESS_RE =
    /SIGN_IN_RETURN_PARAM|redirect_?url|returnBackUrl|after_?sign_?(?:in|up)_?url|redirectToSignIn|\bauth\.protect\(/i;

  it('🔴 only the helper hands Clerk a way back, beside the constant default', () => {
    const writers = [...sources, { file: 'proxy.ts', src: code(join(WEB_DIR, 'proxy.ts')) }].filter(
      ({ src }) => RETURN_ADDRESS_RE.test(src),
    );
    expect(writers.map(({ file }) => file).sort()).toEqual([
      'components/layout/clerk-root.tsx', // the default, `APP_HOME_PATH`
      'lib/sign-in-return.ts',
    ]);
  });

  it('🔴 the default in ClerkRoot is the only return address there, and it is a constant', () => {
    const root = code(join(WEB_DIR, 'components/layout/clerk-root.tsx'));
    expect(root.match(/\b\w*redirect_?url\w*\s*=\s*\{[^}]*\}/gi)).toEqual([
      'signInFallbackRedirectUrl={APP_HOME_PATH}',
    ]);
  });

  it.each([
    '`/sign-in?redirect_url=${next}`',
    '`/sign-in?sign_in_force_redirect_url=${next}`',
    'void signOut({ redirectUrl: next });',
    'await auth.protect();',
    'return redirectToSignIn();',
    '<RedirectToSignIn />',
    '<SignInButton forceRedirectUrl={athletePath(id)} />',
  ])('🔴 sees %s', (src) => {
    expect(src).toMatch(RETURN_ADDRESS_RE);
  });
});

describe('every Route Handler checks the session itself', () => {
  /**
   * 🔴 AUTH-1 1a. The sibling page suite has had a non-vacuity floor since OSS-2; this one had none,
   * so an empty glob would have passed it silently. 1a is the chunk that leans on it: removing the
   * `api` exclusion from `proxy.ts`'s matcher closes the "/api hole", and `docs/tech-debt.md`'s own
   * prescription for that hole was "do BOTH" — drop the exclusion AND prove a check per handler. A
   * per-handler proof that can go vacuous is not the second half.
   */
  it('finds the handlers (an empty glob would pass everything below)', () => {
    expect(handlers.length).toBeGreaterThan(0);
  });

  it.each(handlers.map((f) => [routeOf(f), f]))('%s', (route, file) => {
    const src = code(file);
    // ⚠️ **Not an alternation, and never was meant to be.** It once accepted `isValidGateCookie`
    // too, because the export handler hand-rolled the gate predicate's body; that copy went at
    // `1c-3b` and the gate itself at `1d`, leaving one named helper. A handler that reintroduces a
    // raw cookie read fails here rather than quietly passing.
    //
    // 🔴 **A KNOWN SHAPE PROBLEM, recorded so the next author widens it the RIGHT way.** This asks
    // for both calls TEXTUALLY in the handler file, while the action half of this suite was reshaped
    // the opposite way: an action delegates to `enterMutation` and the conjuncts are asserted once
    // in the helper, precisely because seven copies of a predicate is seven places to drop one. The
    // `/api/sync` handler is next — it would be `app/api/sync/route.ts`, and today's only handler is
    // `app/p/[profileId]/export/route.ts` — and if it routes through a shared entry helper
    // — the correct shape by that argument — it contains NEITHER spelling and goes red here. It fails
    // CLOSED, so nothing is silently unprotected. **Then: mirror the action half** (accept delegation
    // plus the returned-refusal backreference), do NOT inline the predicate again and do NOT loosen
    // this to an alternation. With one handler in the tree there is nothing yet to generalise from.
    const sessioned = /\bsessionUserOrNull\s*\(/.test(src);
    expect(
      sessioned,
      `${route}/route.ts must check a session itself. Found session=${sessioned}.`,
    ).toBe(true);
  });
});

/**
 * A `'use server'` function reachable from a PUBLIC page's module graph — root layout, error boundary and
 * every other root-segment file included — would be bundled for that page, and so invokable by an
 * unauthenticated POST to it with only its own session check in the way. Public pages reach none.
 * ⚠️ At `1d` this matters more: the gate bounce that used to stop such a POST before it reached Next
 * is gone, and `e2e/landing.spec.ts` lost the runtime arm that proved it (see `tech-debt.md`).
 *
 * Follows local imports only (`@/…` and relative), including `export … from` re-exports and dynamic
 * `import()`; a package cannot contain this app's actions. The directive is matched ANYWHERE (inline
 * `'use server'` inside a function counts too) — over-matching is the safe direction here.
 */
const SPECIFIER_RE =
  /(?:^\s*(?:import|export)\s[^'"]*?from\s*|^\s*import\s*|\bimport\(\s*)['"]([^'"]+)['"]/gm;

function resolveLocal(spec: string, from: string): string | null {
  const base = spec.startsWith('@/')
    ? join(WEB_DIR, spec.slice(2))
    : spec.startsWith('.')
      ? resolve(dirname(from), spec)
      : null;
  if (!base) return null;
  const candidates = /\.tsx?$/.test(base)
    ? [base]
    : ['.ts', '.tsx', '/index.ts', '/index.tsx'].map((ext) => base + ext);
  return candidates.find((c) => existsSync(c)) ?? null;
}

function localGraph(entries: string[]): string[] {
  const seen = new Set<string>();
  const stack = [...entries];
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, spec] of code(file).matchAll(SPECIFIER_RE)) {
      const next = resolveLocal(spec!, file);
      if (next) stack.push(next);
    }
  }
  return [...seen];
}

/** The segment's own non-page files (layout, error, not-found, template, loading) render with it. */
const segmentFiles = (dir: string) =>
  globSync('*.tsx', { cwd: dir })
    .filter((f) => f !== 'page.tsx' && !/\.test\.tsx$/.test(f))
    .map((f) => join(dir, f));

/**
 * Every segment from `app/` down to the page's own, each with its non-page files: all of them render
 * around the page. (Only the root and the page's own were read before, which could not see a layout in
 * between, such as `app/sign-in/layout.tsx` above `app/sign-in/[[...rest]]/page.tsx`.)
 */
function ancestorSegmentFiles(page: string): string[] {
  const dirs: string[] = [];
  for (let dir = dirname(page); dir.startsWith(APP_DIR); dir = dirname(dir)) {
    dirs.push(dir);
    if (dir === APP_DIR) break;
  }
  return dirs.flatMap(segmentFiles);
}

describe('public pages pull no Server Action into their module graph', () => {
  const publicPages = pages.filter((f) => isPublicPath(routeOf(f)));

  it('has at least one public page to check', () => {
    expect(publicPages.length).toBeGreaterThan(0);
  });

  // ⚠️ Repointed at `1d`: this named `app/gate/actions.ts`, which `1d` deletes — so the detector's
  // own non-vacuity check threw ENOENT rather than failing with a useful message. It must name a
  // module that really does carry the directive, which is now the only one left.
  it('can see an action module (the detector is not vacuous)', () => {
    expect(USE_SERVER_MENTION_RE.test(code(join(APP_DIR, 'p', '[profileId]', 'actions.ts')))).toBe(
      true,
    );
  });

  it.each(publicPages.map((f) => [routeOf(f), f]))('%s (with its segment files)', (_r, file) => {
    // The root segment's files render with EVERY page, so they are always in the graph.
    const graph = localGraph([file, ...ancestorSegmentFiles(file)]);
    expect(graph.length).toBeGreaterThan(2);
    const actions = graph.filter((f) => USE_SERVER_MENTION_RE.test(code(f)));
    expect(actions.map((f) => relative(WEB_DIR, f))).toEqual([]);
  });
});

/**
 * 🔴 AUTH-1 1a — the limitation above, answered rather than restated.
 *
 * The suite follows LOCAL imports only, because "a package cannot contain this app's actions". 1a
 * put `<ClerkProvider>` in the root layout, so `@clerk/nextjs` was in EVERY public page's module
 * graph; since the Clerk-off-public-pages fix it is in one public page's graph, `/sign-in` (public,
 * but provided by its own layout), and it is still the first third-party package there — and it does ship `'use server'` modules, which
 * the runbook's grep box predicted and which this pins so a bump cannot add a third unnoticed.
 *
 * Both are benign, and that is the statement the plan asked for in place of extending the crawler:
 *
 *  - `app-router/server-actions.js` → `invalidateCacheAction()` deletes a cookie named
 *    `__clerk_invalidate_cache_cookie_${Date.now()}`, which by construction never exists. It reads
 *    nothing, writes nothing durable and takes no arguments, so an unauthenticated POST to it
 *    accomplishes nothing.
 *  - `app-router/keyless-actions.js` → `deleteKeylessAction()` returns immediately unless
 *    `canUseKeyless`, which `next.config.ts` pins OFF via `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED`. Even
 *    armed it only removes Clerk's own local development key file.
 *
 * ⚠️ **Re-verify on every `@clerk/nextjs` bump.** A red row here means Clerk added or renamed a
 * Server Action reachable from `/sign-in` and every signed-in page, and that is an auth-path change to be
 * reviewed by hand in its own PR — the treatment `.github/SECURITY.md` already gives
 * `claude-code-action` — not routine Dependabot noise.
 */
describe('@clerk/nextjs is the first package in a public graph, so its Server Actions are pinned', () => {
  const CLERK_ESM = resolve(WEB_DIR, 'node_modules/@clerk/nextjs/dist/esm');

  it('is installed where this suite can read it', () => {
    expect(existsSync(CLERK_ESM)).toBe(true);
  });

  it('ships exactly the two known, benign actions', () => {
    const found = globSync('**/*.js', { cwd: CLERK_ESM })
      .filter((f) => USE_SERVER_MENTION_RE.test(readFileSync(join(CLERK_ESM, f), 'utf8')))
      .sort();
    expect(found).toEqual(['app-router/keyless-actions.js', 'app-router/server-actions.js']);
  });
});

/**
 * AUTH-1 1b-bis — **every Server Action re-checks the boundary itself.**
 *
 * `beta-1.md` § 3 asked for this by "extending the existing export-enumeration test". That test
 * (`p/[profileId]/use-server-exports.test.ts`) is an export-SHAPE guard — it would happily pass
 * `export async function evilAction()` with no auth, no zod and no gate check. The shape guard stays
 * where it is; the auth assertion lands here, in the file whose job already is "every entry point
 * re-checks the boundary itself".
 *
 * ⚠️ **This is a source-text guard.** It proves the call is PRESENT, not that it runs BEFORE the DAL —
 * that is `actions.test.ts`'s `expect(getProfileByPublicId).not.toHaveBeenCalled()`. Both halves
 * together are the claim; neither alone is.
 *
 * **Three things it deliberately does not cover**, named here rather than left to be discovered:
 * an **inline** `'use server'` closure inside a page or component (not an export, so neither half sees
 * it); an **anonymous default export** (no name to enumerate); and Route Handlers, which the second
 * `describe` in this file covers separately. **Re-exports are NOT a gap** — `use-server-exports.test.ts`
 * fails any export that is not `export (default )?async function`, so `export { x } from './y'` is
 * already a red build.
 */
describe('every Server Action re-checks the boundary itself (AUTH-1 1b-bis)', () => {
  /**
   * 🔴 **EMPTY at `1d`, and that is the allowlist working as designed.** Its one entry was
   * `app/gate/actions.ts` — the gate action, which issued the gate and so could not require the thing
   * it was about to grant. `1d` deletes that file, and the dead-entry assertion below is what FORCED
   * the entry to go with it: an allowlist that outlives its subject silently excuses a path somebody
   * may later recreate.
   *
   * ⚠️ **`it.each([])` REGISTERS NO TESTS** — probed, Vitest 5.0.5, and it emits no warning — so the
   * dead-entry loop below now proves nothing on its own. `expect(ALLOWLIST).toEqual([])` is what
   * keeps the emptiness ASSERTED rather than merely true, and it is also the thing that goes red if
   * a future author adds an entry without reinstating the `existsSync` loop's coverage.
   */
  const ALLOWLIST: string[] = [];

  /**
   * 🔴 **1c SWITCHES this, it does not WIDEN it.** A regex matching `hasGateAccess|requireSession`
   * passes on either and therefore proves neither — and that is precisely the edit an author reaches
   * for when the suite goes red under time pressure. 1b-bis asserted the gate call directly because
   * that is what shipped then.
   *
   * 🔴 **1c-3b made it three conjuncts, and review on #323 collapsed the seven copies into
   * `enterMutation` _(maintainer, 2026-11-01)_ — so the guard splits in two rather than loosening:**
   *
   *  - **per action**, below: the action must call `enterMutation`, and the module must import it
   *    from the ONE pinned alias — so "calls something named like the helper" is not enough.
   *  - **once, in the helper**: the three conjuncts appear there IN ORDER. The old per-action scan
   *    could not assert order at all (seven slices, three independent presence checks); one
   *    definition can. That is the half that is strictly stronger than what 1c-3b shipped.
   */
  const ENTRY_CALL = /\bawait\s+enterMutation\s*\(/;
  /**
   * 🔴 **ONE literal, and it is the ALIAS — never an alternation (WP-1).** The helper moved up to
   * `app/p/` so every `/p` action module can reach it, and the obvious edit was to accept `'./'` OR
   * `'../'`. **This file's standing rule forbids that** (the one-conjunct notes above;
   * `docs/features/write-path.md` invariant 1): a regex matching either passes on either and proves
   * neither.
   * ⚠️ **The alternation would also open a shadow**, which is the concrete reason rather than the
   * stylistic one: a NEW local `app/p/[profileId]/mutation-entry.ts` — a weaker `enterMutation` that
   * skips the limiter — would satisfy `'./mutation-entry'` from `actions.ts`, while the order `it`
   * below inspects only the canonical file. That is the "local function of the same name" hole this
   * conjunct exists for, returning as a local MODULE.
   * ⚠️ **"Both depths" was never enough anyway:** the CRUD-1 spec puts V1-22's program edit actions
   * under `app/p/[profileId]/program/`, a THIRD depth. The alias is depth-independent.
   */
  /** One action's Sentry wrap: its own name, then straight to the async callback (no options object). */
  const sentryWrap = (name: string) =>
    new RegExp(
      `Sentry\\.withServerActionInstrumentation\\(\\s*(['"\`])${name}\\1\\s*,\\s*async\\b`,
      'g',
    );
  /** Sentry as a namespace import, so the wrap above is the only way in. */
  const SENTRY_IMPORT = /^import \* as Sentry from '@sentry\/nextjs';$/m;

  const ENTRY_IMPORT = /import\s*\{\s*enterMutation\s*\}\s*from\s*'@\/app\/p\/mutation-entry'/;
  /**
   * 🔴 **The one source-half conjunct the collapse WEAKENED, restored.** Before it, the gate was one
   * inseparable expression — `if (!(await hasGateAccess())) return {…}` — so matching the call and
   * dropping the result was not really expressible. Two statements can come apart: a bare
   * `await enterMutation(NO_PROFILE_LOG);` with no return satisfies `ENTRY_CALL` and checks nothing.
   * Backreferenced, so the binding returned is the one that was tested. Found by the security lens
   * on #323.
   */
  const ENTRY_REFUSAL = /if\s*\(\s*!\s*(\w+)\.ok\s*\)\s*return\s+\1\s*;/;

  /** AUTH-1 1c-3b, and from `1d` the only boundary conjunct before every mutation. */
  const SESSION_CALL = /\bsessionUserOrNull\s*\(/;
  /**
   * 🔴 **The limiter needs a SOURCE guard, because no behavioural test can catch its absence.**
   * `checkMutationLimit` fails open, and under vitest `mutationLimiter` is always `null` — so every
   * call answers `allowed: true`. A call placed after the write, or whose result is ignored, is
   * invisible to the entire suite. `rate-limit.ts`'s own docblock warns about exactly this shape one
   * level up ("a sizing test asserted the new number and passed"). An eighth action that forgets it
   * fails here instead.
   */
  const LIMITER_CALL = /\bcheckMutationLimit\s*\(/;

  /** Every `'use server'` module under `apps/web`, by path relative to it. */
  const modules = serverActionModules().map((f) => relative(WEB_DIR, f));

  /**
   * The discovered set must EQUAL this list, so a Server Action module appearing anywhere in the app
   * is a visible test edit rather than a silent gap. ⚠️ Pre-1b-bis the only enumeration was rooted at
   * `app/`, so a `'use server'` module under `components/` or `lib/` was invisible to everything.
   */
  it('finds exactly the Server Action modules this app is known to have', () => {
    // ⚠️ `app/gate/actions.ts` was the other entry until `1d` deleted it.
    // PROF-1 a-r adds the second LIVE entry — the household-level athlete module WP-1's fixed set
    // reserved. Every assertion in this describe now runs over both, which is the point of the list.
    //
    // 🔴 **ONE ENTRY PER LINE, SORTED, each with its own trailing comment (FAM-1 step 0b).** This is
    // the one line every new Server Action module still edits by hand, so two lanes adding a module
    // each must not meet on it. Sorted, their paths fall into different gaps; one per line, git
    // merges both insertions; and the comment is what stops the formatter folding the array back
    // onto one line. Add yours where it sorts, with a comment saying whose it is.
    expect(modules.sort()).toEqual([
      'app/p/[profileId]/actions.ts', // the per-athlete day actions
      'app/p/[profileId]/clear-day-actions.ts', // Clear this day and Restore all (V1-9b B1-2)
      'app/p/[profileId]/row-actions.ts', // the day page's row writes (FAM-1 12b)
      'app/p/profile-actions.ts', // athlete management (PROF-1)
      'app/programs/actions.ts', // the program builder (FAM-1 7a-i)
      'app/settings/actions.ts', // renaming the group (GROUP-1)
      'app/settings/movements/actions.ts', // renaming an exercise the group added (MOV-1)
      'app/setup-actions.ts', // household setup (Beta 1 G1, chunk 2w PR 2w1)
    ]);
  });

  it('the scan is not vacuous', () => {
    expect(modules.length).toBeGreaterThan(0);
  });

  it('does not mistake a module that merely mentions the directive for an action module', () => {
    // `action-state.ts` says `'use server'` inside a docblock and exports a type and a const.
    const actionState = join(APP_DIR, 'p', '[profileId]', 'action-state.ts');
    expect(USE_SERVER_MENTION_RE.test(readFileSync(actionState, 'utf8'))).toBe(true);
    expect(USE_SERVER_RE.test(code(actionState))).toBe(false);
  });

  // 🔴 The emptiness is asserted, not assumed — see ALLOWLIST's note on `it.each([])`.
  it('the allowlist is empty, so nothing is excused from the boundary', () => {
    expect(ALLOWLIST).toEqual([]);
  });

  // ⚠️ Registers ZERO cases while the allowlist is empty. Kept deliberately: the moment an entry is
  // added it starts proving that entry is not dead, and the assertion above is what covers the gap
  // in the meantime.
  it.each(ALLOWLIST)('%s is allowlisted and still exists (no dead entries)', (rel) => {
    expect(existsSync(join(WEB_DIR, rel))).toBe(true);
  });

  const guarded = modules.filter((rel) => !ALLOWLIST.includes(rel));

  it('the Sentry wrap check refuses the options form, another name and no wrap at all', () => {
    const one = (body: string, name = 'saveAction') => (body.match(sentryWrap(name)) ?? []).length;
    expect(
      one(`return await Sentry.withServerActionInstrumentation('saveAction', async () => {`),
    ).toBe(1);
    expect(
      one(`Sentry.withServerActionInstrumentation(\n    'saveAction',\n    async () => {`),
    ).toBe(1);
    expect(
      one(`Sentry.withServerActionInstrumentation('saveAction', { headers }, async () => {`),
    ).toBe(0);
    expect(one(`Sentry.withServerActionInstrumentation('otherAction', async () => {`)).toBe(0);
    expect(one(`return await save();`)).toBe(0);
  });

  it('something is actually being guarded after the allowlist is subtracted', () => {
    expect(guarded.length).toBeGreaterThan(0);
  });

  it.each(guarded)('%s — every exported action checks the boundary', (rel) => {
    const src = code(join(WEB_DIR, rel));
    // Each exported function from its declaration to the next one (or EOF), so a single check in
    // ONE action cannot satisfy the whole module. (`exportedActionSlices` is this file's own
    // slicing, hoisted to `test/source-scan.ts` unchanged when a second guard needed it.)
    const slices = exportedActionSlices(join(WEB_DIR, rel));
    expect(slices.length).toBeGreaterThan(0);

    // Each of the three must appear INSIDE the action's own slice. Reported separately so a failure
    // names which conjunct went missing rather than just "the boundary".
    const report = (re: RegExp) =>
      slices.filter(({ body }) => !re.test(body)).map(({ name }) => name);

    expect(report(ENTRY_CALL), 'actions missing the awaited enterMutation() call').toEqual([]);
    expect(report(ENTRY_REFUSAL), 'actions that call enterMutation but drop its refusal').toEqual(
      [],
    );
    // Sentry: each action is wrapped exactly once, under its own name, in the two-argument form
    // `(name, async () => …)`. The options form `(name, { headers, formData, recordResponse }, cb)`
    // is how a request's cookie or a form's body would reach a captured event (plan row 7a; the
    // scrubber is the defence in depth, `lib/sentry-scrub.ts`).
    expect(
      slices
        .filter(({ name, body }) => (body.match(sentryWrap(name)) ?? []).length !== 1)
        .map(({ name }) => name),
      'actions not wrapped exactly once as withServerActionInstrumentation(<their name>, async …)',
    ).toEqual([]);
    expect(
      SENTRY_IMPORT.test(src),
      `${rel} must import Sentry as \`import * as Sentry from '@sentry/nextjs'\` (an aliased import would escape the scan)`,
    ).toBe(true);
    // A local function of the same name would satisfy the slice scan above and check nothing.
    expect(
      ENTRY_IMPORT.test(src),
      `${rel} must import enterMutation from '@/app/p/mutation-entry' (the ONE pinned specifier — never a relative path, which a local shadow module could satisfy)`,
    ).toBe(true);
  });

  /**
   * 🔴 **The conjuncts themselves, and their ORDER, asserted once where they now live.**
   *
   * `enterMutation` is the whole boundary for seven actions, so a conjunct dropped here is dropped
   * everywhere at once — and the order is load-bearing, not stylistic: the limiter is keyed on the
   * principal, so it MUST come after the session, and both must come before the caller's zod parse
   * and DB read or an unauthenticated flood buys Redis and Postgres work. Nothing behavioural can
   * see any of this: the limiter fails open and is `null` under vitest.
   *
   * ⚠️ **Two conjuncts at `1d`, not three** — the gate's position assertion went with the gate. The
   * surviving ordering claim (session before limiter) is the one that was load-bearing, because it
   * is the one keyed on a value the earlier check produces.
   */
  it('enterMutation holds the session and the limiter — in that order', () => {
    const src = code(join(APP_DIR, 'p', 'mutation-entry.ts')); // WP-1 moved it out of the dynamic
    // segment; this path moves with it or the read throws ENOENT and takes the only
    // order proof with it.;
    const session = src.search(SESSION_CALL);
    const limiter = src.search(LIMITER_CALL);
    expect(session, 'the session check').toBeGreaterThan(-1);
    expect(limiter, 'checkMutationLimit').toBeGreaterThan(-1);
    expect(session, 'the principal must exist before it can key the limiter').toBeLessThan(limiter);
  });
});

/**
 * **UI-5's landmark invariant as a test.** The shell exists so that `<main>` is declared in ONE place
 * instead of nine, and two things depend on that being true and staying true:
 *
 * - `components/ui/sheet.tsx:433` patches `tabIndex` onto `document.querySelector('main')` for its
 *   focus fallback. `querySelector` takes the FIRST match, so a second `<main>` silently decides which
 *   element that fallback lands on.
 * - 🔴 **axe will never say so.** `landmark-no-duplicate-main`, `landmark-one-main` and
 *   `landmark-unique` are all tagged `best-practice`, and `e2e/a11y.spec.ts` scans `wcag2a`/`wcag2aa`
 *   only. A duplicate landmark is invisible to every automated check this repo runs — which is why it
 *   gets a source scan rather than a note in a docblock.
 *
 * The scan is textual on purpose: it is checking what the source DECLARES, not what a render produces,
 * so a page that reintroduces its own `<main>` fails here at `pnpm test` speed.
 */
describe('UI-5 · one <main>, declared in the shell', () => {
  /**
   * The pages that render their own `<main>`, each because it is not an app screen.
   *
   * ⚠️ **A named list, not an exclusion pattern.** A new page that needs its own landmark has to be
   * added here with a reason, which is the point: the failure is the conversation.
   */
  const OWN_MAIN: Record<string, string> = {
    // A full-width token gallery (UI-3), deliberately `max-w-5xl` — wider than the shell's content
    // measure, with no athlete to switch to and no rail to show.
    'design/tokens/page.tsx': 'the UI-3 token gallery is a full-width tool, not an app screen',
  };

  // ⚠️ **One definition each, used by the self-test below AND the per-page assertions.** They were
  // written twice — a literal in the self-test and the same literal in the loop — so a typo in the
  // second was invisible to the first: the self-test proved a COPY worked. A correctness lens
  // caught it, and it is the exact defect this suite's header warns about twice.
  const MAIN_TAG_RE = /<main[\s>]/;
  const SHELL_TAG_RE = /<AppShell[\s>]/;

  const authenticated = pages.filter((f) => !isPublicPath(routeOf(f)));

  it('finds the authenticated pages (an empty glob would pass everything below)', () => {
    expect(authenticated.length).toBeGreaterThanOrEqual(MIN_PROTECTED_PAGES);
  });

  // ⚠️ The non-vacuity floor above counts pages; this one proves the MATCHER works. Without it a
  // typo in the regex would pass every page silently — the shape of defect this suite's own header
  // warns about twice.
  it('the matcher catches a bare <main> (a broken regex would pass everything)', () => {
    expect(MAIN_TAG_RE.test('return <main className="x">hi</main>;')).toBe(true);
    expect(MAIN_TAG_RE.test('return <AppShell>hi</AppShell>;')).toBe(false);
    expect(SHELL_TAG_RE.test('return <AppShell busy>hi</AppShell>;')).toBe(true);
    expect(SHELL_TAG_RE.test('return <AppShellSomethingElse />;')).toBe(false);
  });

  it.each(authenticated.map((f) => [relative(APP_DIR, f), f]))('%s', (name, file) => {
    const src = code(file);
    const declaresMain = MAIN_TAG_RE.test(src);
    const usesShell = SHELL_TAG_RE.test(src);

    if (name in OWN_MAIN) {
      expect(declaresMain, `${name} is listed in OWN_MAIN (${OWN_MAIN[name]})`).toBe(true);
      expect(usesShell, `${name} renders its own <main>, so it must not also use AppShell`).toBe(
        false,
      );
      return;
    }

    expect(usesShell, `${name} must render <AppShell> — or join OWN_MAIN with a reason`).toBe(true);
    expect(
      declaresMain,
      `${name} must not declare its own <main>; the shell owns the landmark`,
    ).toBe(false);
    // The constant the shell replaced. A page still spreading it is a page the shell did not reach:
    // it would centre a second column inside the grid cell and ignore the rail entirely.
    expect(src).not.toMatch(/\bPAGE_SHELL_CLASS\b/);
  });

  /**
   * The `loading.tsx` files by NAME, because the glob above is `**​/page.tsx` and would never see
   * them — and they are the files that matter most here. Each renders a `<main aria-busy>` that sits
   * in the DOM BESIDE the streamed page's for as long as the stream takes: the one moment this app
   * really does have two `<main>` elements. That was the geometry guard's first red, before
   * `networkidle`.
   *
   * ⚠️ **Two of them, and the pairing is the point** (`UI-5`): `/p` renders no rail and a day page
   * renders one, so a single shared fallback had to reserve the wrong frame for one of them and
   * shift the column 32px when the page resolved. `nav` is what each asserts.
   *
   * `programs/loading.tsx` was missing from this list until `td-nav-rail-memory` (2026-11-30).
   * `settings/loading.tsx` was added with the fallback itself (2026-12-10): before it, a click on
   * the rail's Settings row showed nothing until the page rendered.
   */
  const LOADING = [
    {
      path: 'p/loading.tsx',
      nav: false,
      why: '/p has no rail — the page IS the athlete switcher (elsewhere under /p it renders the athlete fallback: FrameForRoute)',
    },
    { path: 'p/[profileId]/loading.tsx', nav: true, why: 'a day page reserves the rail column' },
    {
      path: 'p/new/loading.tsx',
      nav: true,
      why: '/p/new renders a rail, so its fallback reserves one',
    },
    {
      path: 'programs/loading.tsx',
      nav: true,
      why: 'every program page renders a rail, so its fallback reserves one (and marks Programs)',
    },
    {
      path: 'settings/loading.tsx',
      nav: true,
      why: 'household settings renders a rail, so its fallback reserves one (and marks Settings)',
    },
    {
      path: 'settings/movements/loading.tsx',
      nav: true,
      why: 'the rename screen renders a rail, so its fallback reserves one (and marks Settings)',
    },
  ] as const;

  // 🔴 **Anchored to the `<AppShell` TAG, not to the file.** `/\bbusy\b/` over the whole source is
  // satisfied by an `aria-busy` on any element (`\b` treats `-` as a boundary) and by any identifier
  // named `busy`; `includes('nav={false}')` by that prop on any JSX element. Either file could drop
  // the prop from `AppShell`, keep the string elsewhere, and stay green — which is the same
  // "assertion that cannot fail on the thing it names" class this suite already fixed three of.
  // `[^>]*` spans newlines, so a multi-line tag still matches.
  const shellProp = (prop: string) => new RegExp(`<AppShell\\b[^>]*\\b${prop}`);

  it.each(LOADING.map((l) => [l.path, l] as const))('%s renders the shell', (name, spec) => {
    const file = join(APP_DIR, spec.path);
    expect(existsSync(file), `${name} exists (a renamed file would pass vacuously)`).toBe(true);
    const src = code(file);
    expect(src).toMatch(SHELL_TAG_RE);
    expect(src).not.toMatch(MAIN_TAG_RE);
    expect(src, 'the busy state is what this file is FOR').toMatch(shellProp('busy'));
    // `nav={false}` opts out of the reserved rail column; its absence opts in. Asserted per file
    // because getting it backwards is invisible at phone widths and is a layout shift at `lg`.
    expect(shellProp('nav=\\{false\\}').test(src), spec.why).toBe(!spec.nav);
  });
});

/**
 * 🔴 **Clerk is on every page but the two public ones, and only there** (plan:
 * docs/plans/td-clerk-off-public-pages.md; the rules are `components/layout/clerk-root.tsx`'s).
 *
 * "Public" here is `PUBLIC_PATHS` (`/`, `/privacy`), NOT `isPublicPath`, which also covers `/sign-in`:
 * that page is reachable without a session but needs Clerk's card, so it keeps the provider.
 */
describe('Clerk is provided on every page except the public ones', () => {
  const CLERK_ROOT = join(WEB_DIR, 'components', 'layout', 'clerk-root.tsx');
  const isClerkFree = (f: string) => (PUBLIC_PATHS as readonly string[]).includes(routeOf(f));
  const clerkPages = pages.filter((f) => !isClerkFree(f));
  const freePages = pages.filter(isClerkFree);
  const rendersClerkRoot = (file: string) => /<ClerkRoot>/.test(code(file));

  // Everything that renders WITHOUT the provider: the root layout and its boundaries, which also
  // stand in for a segment's own when the root's not-found or error renders, and the public pages.
  // Every non-page file of the root segment (layout, not-found, error, and any loading, template or
  // global-error added later), not a hand-kept list.
  const ROOT_ONLY = segmentFiles(APP_DIR);
  const freeGraph = localGraph([...ROOT_ONLY, ...freePages]);

  it('finds both kinds of page (an empty list would pass everything below)', () => {
    expect(clerkPages.length).toBeGreaterThan(3);
    expect(freePages.map(routeOf).sort()).toEqual([...PUBLIC_PATHS].sort());
  });

  // (1) A page outside PUBLIC_PATHS has a layout on its way up that renders `<ClerkRoot>`.
  it.each(clerkPages.map((f) => [routeOf(f), f]))('%s is inside a ClerkRoot layout', (_r, file) => {
    const layouts = ancestorSegmentFiles(file).filter(
      (f) => f.endsWith('/layout.tsx') && f !== join(APP_DIR, 'layout.tsx'),
    );
    expect(
      layouts.some(rendersClerkRoot),
      `no layout above ${relative(WEB_DIR, file)} renders <ClerkRoot>`,
    ).toBe(true);
  });

  // (2) Nothing that renders without the provider pulls Clerk in, through any local import.
  it('the root layout, its boundaries and the public pages import no Clerk code', () => {
    expect(freeGraph.length).toBeGreaterThan(3);
    const clerky = freeGraph.filter((f) => f === CLERK_ROOT || /['"]@clerk\//.test(code(f)));
    expect(clerky.map((f) => relative(WEB_DIR, f))).toEqual([]);
  });

  // (3) The P0 rule: from a page with no provider, a `<Link>` may only point at a page with no provider.
  // Anything else must be a plain `<a>`: a client navigation into a Clerk segment would load Clerk
  // with a nonce the page's CSP does not allow. An ALLOWLIST of targets, so a new constant, a
  // template literal or a variable cannot slip past; `item.href` is the footer's, whose items are `/`
  // and the privacy path (`components/layout/site-footer.tsx`).
  const LINK_HREF = /<Link\b[^>]*?\bhref=(?:\{([^}]*)\}|(['"][^'"]*['"]))/g;
  const SAFE_HREFS = new Set(["'/'", '"/"', 'PRIVACY_PATH', 'item.href']);
  const unsafeLinks = (src: string) =>
    [...src.matchAll(LINK_HREF)]
      .map((m) => (m[1] ?? m[2])!.trim())
      .filter((href) => !SAFE_HREFS.has(href));
  it('no page without the provider has a <Link> to anything but a public page', () => {
    const offenders = freeGraph.flatMap((f) =>
      unsafeLinks(code(f)).map((href) => `${relative(WEB_DIR, f)}: ${href}`),
    );
    expect(offenders).toEqual([]);
  });
  it.each([
    '<Link href={SIGN_IN_PATH}>',
    '<Link href={ADD_ATHLETE_PATH}>',
    '<Link href={`${SIGN_IN_PATH}?x=1`}>',
    "<Link href='/p'>",
    '<Link className="x" href={target}>',
  ])('the link rule catches %s', (jsx) => {
    expect(unsafeLinks(jsx)).not.toEqual([]);
  });
  it.each(['<Link href={PRIVACY_PATH}>', "<Link href='/'>", '<a href={SIGN_IN_PATH}>'])(
    'the link rule passes %s',
    (jsx) => {
      expect(unsafeLinks(jsx)).toEqual([]);
    },
  );

  // (4) No props: a remounted provider skips `clerk.load()`, so a second configuration would be
  // silently ignored (`clerk-root.tsx`).
  it('every <ClerkRoot> is rendered with no props', () => {
    const uses = app('**/*.tsx').filter((f) => /<ClerkRoot\b/.test(code(f)));
    expect(uses.length).toBeGreaterThan(3);
    const withProps = uses.filter((f) => /<ClerkRoot\s+[^>]/.test(code(f)));
    expect(withProps.map((f) => relative(WEB_DIR, f))).toEqual([]);
  });
});
