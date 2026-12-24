import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SENTRY_DATA_COLLECTION } from '@/lib/sentry-scrub';

/**
 * The wiring half of SENTRY_DATA_COLLECTION's guarantee: both runtime configs actually pass it. The
 * constant's own test pins its values; this pins that nothing ships `Sentry.init` without it.
 */
const init = vi.hoisted(() => vi.fn());
vi.mock('@sentry/nextjs', () => ({ init }));
vi.mock('@/lib/env', () => ({ env: { SENTRY_DSN: undefined } }));

describe.each([
  ['server', () => import('./sentry.server.config')],
  ['edge', () => import('./sentry.edge.config')],
])('sentry.%s.config', (_runtime, load) => {
  beforeEach(() => {
    init.mockClear();
    vi.resetModules();
  });

  it('passes the shared dataCollection, so no field falls back to its collect-everything default', async () => {
    await load();
    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0]?.[0]).toMatchObject({ dataCollection: SENTRY_DATA_COLLECTION });
  });
});

/**
 * The route manifest stays off (`next.config.ts` says why): from `@sentry/nextjs` 11.27.0 it makes the
 * server keep request paths, athletes' public ids included, in memory. This runs Sentry's real
 * `withSentryConfig`, so a bump that renames or ignores the option fails here.
 */
describe('the Sentry route manifest', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('TURBOPACK', '1');
  });
  afterEach(() => vi.unstubAllEnvs());

  const MANIFEST = '_sentryRouteManifest';

  it('is not injected into the build', async () => {
    const { default: config } = await import('./next.config');
    const built = JSON.stringify(config);
    // Sentry's injection ran at all: without this, an empty config would pass.
    expect(built).toContain('_sentryNextJsVersion');
    expect(built).not.toContain(MANIFEST);
  });

  it('would be injected without the option, so the test above can fail', async () => {
    const { withSentryConfig } = await import('@sentry/nextjs/config');
    expect(JSON.stringify(withSentryConfig({}, { silent: true }))).toContain(MANIFEST);
  });

  it('is off only while the app ships no browser SDK, whose events it would name', () => {
    const found = ['', 'src/'].flatMap((dir) =>
      ['ts', 'tsx', 'js', 'mjs'].map((ext) => `${dir}instrumentation-client.${ext}`),
    );
    expect(found.filter((file) => existsSync(resolve(import.meta.dirname, file)))).toEqual([]);
  });
});
