import { join } from 'node:path';

import { describe, expect, expectTypeOf, it } from 'vitest';

import { protectedPageFiles, routeOf } from '@/e2e/app-routes';
import { WEB_DIR } from '@/test/source-scan';

import { SETTINGS_PATH, SIGN_IN_PATH } from './constants';
import { safeInternalPath } from './safe-redirect';
import {
  SIGN_IN_RETURN_PARAM,
  SIGN_IN_RETURN_PATHS,
  signInPathReturningTo,
  type SignInReturnPath,
} from './sign-in-return';

describe('signInPathReturningTo', () => {
  it('uses the parameter Clerk reads', () => {
    expect(SIGN_IN_RETURN_PARAM).toBe('redirect_url');
  });

  it('carries a listed path, encoded', () => {
    expect(signInPathReturningTo(SETTINGS_PATH)).toBe('/sign-in?redirect_url=%2Fsettings');
  });

  it('is the bare sign-in page with no path', () => {
    expect(signInPathReturningTo()).toBe(SIGN_IN_PATH);
  });

  it.each([
    'https://example.org/',
    '//example.org',
    '/p/019a0000-0000-7000-8000-000000000001',
    `${SETTINGS_PATH}/`,
    `${SETTINGS_PATH}?next=https://example.org`,
    '',
  ])('🔴 drops a value that is not on the list, even through a cast: %s', (value) => {
    expect(signInPathReturningTo(value as SignInReturnPath)).toBe(SIGN_IN_PATH);
  });
});

describe('SIGN_IN_RETURN_PATHS', () => {
  const appDir = join(WEB_DIR, 'app');
  const staticProtectedRoutes = protectedPageFiles(appDir)
    .map((file) => routeOf(appDir, file))
    .filter((route) => !route.includes('['));

  it.each(SIGN_IN_RETURN_PATHS)('🔴 %s is a real, protected page with no id in it', (path) => {
    expect(staticProtectedRoutes).toContain(path);
    expect(safeInternalPath(path)).toBe(path);
  });

  it('🔴 its type is never widened to any string', () => {
    expectTypeOf<string>().not.toExtend<SignInReturnPath>();
    expectTypeOf<`/p/${string}`>().not.toExtend<SignInReturnPath>();
  });
});
