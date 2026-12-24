import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { importsOf } from './import-graph';
import { appSources, code, WEB_DIR } from './source-scan';

/**
 * **`SIGN_IN_COPY` is read by the sign-in page, a server component, and by nothing else that ships.**
 *
 * It lives in `lib/constants.ts`, which is in the chunk every route loads. One read from client code
 * puts the whole object back in that chunk (about 650 B, #1135), which is under the bundle-size
 * check's tolerance, so that check stays green.
 *
 * The readers are pinned by name rather than found by walking the client graph: a helper with no
 * `'use client'` of its own is client code as soon as a client component imports it, and the pin
 * catches it either way. It matches the name, so a read that never spells it (`Object.values` over
 * a namespace import) is not seen.
 */
const NAME = /\bSIGN_IN_COPY\b/g;
const HOME = 'lib/constants.ts';
/** Add a file only if it is a server component that no client code imports (check that by hand). */
const SERVER_READERS = ['app/sign-in/[[...rest]]/page.tsx'];

/** Playwright specs read it too, and nothing in these folders reaches a browser bundle. */
const NOT_SHIPPED = /^(?:e2e|scripts|test)\//;

const mentions = (file: string) => code(join(WEB_DIR, file)).match(NAME)?.length ?? 0;

describe('the sign-in screen’s copy stays out of the client bundle', () => {
  it('only the sign-in page reads it', () => {
    const readers = appSources()
      .map((f) => relative(WEB_DIR, f))
      .filter((f) => !NOT_SHIPPED.test(f) && f !== HOME)
      // The raw text first: stripping comments parses, and only a few files name it at all.
      .filter((f) => readFileSync(join(WEB_DIR, f), 'utf8').includes('SIGN_IN_COPY'))
      .filter((f) => mentions(f) > 0);
    expect(
      readers,
      'a client read of SIGN_IN_COPY puts the sign-in screen’s text on every route: give the string its own constant, as PRIVACY_LINK_LABEL has. A new server component that reads it: add it to SERVER_READERS',
    ).toEqual(SERVER_READERS);
  });

  it.each(SERVER_READERS)('%s is not a client component', (file) => {
    expect(importsOf(join(WEB_DIR, file)).client).toBe(false);
  });

  it('nothing else in lib/constants.ts is built from it', () => {
    expect(mentions(HOME), 'its declaration is the one mention').toBe(1);
  });
});
