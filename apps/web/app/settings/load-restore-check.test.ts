// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** The loader alone; what Group settings does with each outcome is `athlete-list.test.tsx`'s. */
const MODULE = './restore-check';
const fresh = async () => {
  vi.resetModules();
  return import('./load-restore-check');
};

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  vi.doUnmock(MODULE);
  vi.useRealTimers();
});

it('a failed load rejects, and the next call loads again', async () => {
  vi.doMock(MODULE, () => {
    throw new Error('ChunkLoadError');
  });
  const { loadRestoreCheck } = await fresh();
  await expect(loadRestoreCheck()).rejects.toThrow();
  vi.doMock(MODULE, () => ({ RestoreCheck: 'loaded' }));
  expect((await loadRestoreCheck()).RestoreCheck).toBe('loaded');
  expect(vi.getTimerCount()).toBe(0);
});

it('a load that never ends rejects at the limit, not before', async () => {
  vi.doMock(MODULE, () => new Promise<never>(() => {}));
  const { loadRestoreCheck, LOAD_LIMIT_MS } = await fresh();
  const settled = vi.fn();
  loadRestoreCheck().catch(settled);
  await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledOnce();
});
