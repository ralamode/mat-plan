import { afterEach, describe, expect, it, vi } from 'vitest';

import { LISTED_ITEMS_PATH } from '@/lib/program-routes';

import { loadListedItems } from './items-loader';

/** The live items read (BETA1-G1 2w8): a list, `null` for the 404, a rejection for the rest. */

const answers = (response: Response) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => response),
  );
const load = () => loadListedItems(new AbortController().signal);

afterEach(() => vi.unstubAllGlobals());

describe('loadListedItems', () => {
  it('reads the route, uncached, and hands back its list', async () => {
    answers(Response.json({ options: [] }));
    expect(await load()).toEqual({ options: [] });
    expect(fetch).toHaveBeenCalledWith(
      LISTED_ITEMS_PATH,
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('a 404 is null: trying again cannot help', async () => {
    answers(new Response('Not found', { status: 404 }));
    expect(await load()).toBeNull();
  });

  it('a 500, a page of HTML or a list with an unknown key rejects', async () => {
    answers(new Response('no', { status: 500 }));
    await expect(load()).rejects.toThrow('500');
    answers(new Response('<html>'));
    await expect(load()).rejects.toThrow();
    answers(Response.json({ options: [], slug: 'x' }));
    await expect(load()).rejects.toThrow();
  });
});
