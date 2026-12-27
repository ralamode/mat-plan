import { afterEach, describe, expect, it, vi } from 'vitest';

import { LISTED_ITEMS_PATH } from '@/lib/program-routes';

import { loadListedItems } from './items-loader';

/** The live items read (BETA1-G1 2w8): a list, `null` for the 404, a rejection for the rest. */

const answers = (response: Response) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response),
  );
const { signal } = new AbortController();
const load = () => loadListedItems(signal);

afterEach(() => vi.unstubAllGlobals());

describe('loadListedItems', () => {
  it('reads the route, uncached, and hands back its list', async () => {
    answers(Response.json({ options: [] }));
    expect(await load()).toEqual({ options: [] });
    expect(fetch).toHaveBeenCalledWith(
      LISTED_ITEMS_PATH,
      expect.objectContaining({ cache: 'no-store', signal }),
    );
  });

  it('a 404 is null: trying again cannot help', async () => {
    answers(new Response('Not found', { status: 404 }));
    expect(await load()).toBeNull();
  });

  it('a field a newer deploy added is ignored', async () => {
    answers(Response.json({ options: [], slug: 'x' }));
    expect(await load()).toEqual({ options: [] });
  });

  it('a 500, a page of HTML or an answer with no list rejects', async () => {
    answers(new Response('no', { status: 500 }));
    await expect(load()).rejects.toThrow('500');
    answers(new Response('<html>'));
    await expect(load()).rejects.toThrow();
    answers(Response.json({ items: [] }));
    await expect(load()).rejects.toThrow();
  });
});
