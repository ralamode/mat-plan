import { CATALOG_FIXTURE_OPTIONS } from '@mat-plan/shared/catalog/fixture';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/dal/session', () => ({ sessionUserOrNull: vi.fn() }));
vi.mock('@/lib/dal/program/picker', () => ({ getItemPickerData: vi.fn() }));

import { getItemPickerData } from '@/lib/dal/program/picker';
import { sessionUserOrNull } from '@/lib/dal/session';

import { GET } from './route';

const OWN = {
  publicId: '019826b4-0000-7000-8000-00000000e001',
  owner: 'household' as const,
  name: 'Sandbag carry',
  trackingType: 'distance' as const,
  unitDefault: null,
  isBodyweight: false,
};
const ITEMS = { options: [CATALOG_FIXTURE_OPTIONS[0]!, OWN] };

const answer = async (response: Response) => ({
  status: response.status,
  body: await response.text(),
  headers: [...response.headers.entries()].sort(),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sessionUserOrNull).mockResolvedValue({ userId: 'u' });
  vi.mocked(getItemPickerData).mockResolvedValue(ITEMS as never);
});

describe('GET /programs/items (BETA1-G1 2w8)', () => {
  it('the household’s own items and the library, never cached', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ITEMS);
    expect(response.headers.get('cache-control')).toBe('no-store, private');
  });

  it('🔴 signed out reads nothing, and answers byte-identically to no household', async () => {
    vi.mocked(sessionUserOrNull).mockResolvedValueOnce(null);
    const signedOut = await answer(await GET());
    expect(getItemPickerData).not.toHaveBeenCalled();
    vi.mocked(getItemPickerData).mockResolvedValueOnce(null);
    const noHousehold = await answer(await GET());
    expect(signedOut.status).toBe(404);
    expect(noHousehold).toEqual(signedOut);
    expect(signedOut.headers).toContainEqual(['cache-control', 'no-store, private']);
  });

  it('a key the schema does not name never leaves (a slug, an internal id)', async () => {
    vi.mocked(getItemPickerData).mockResolvedValueOnce({
      options: [{ ...OWN, id: 41, slug: 'sandbag-carry' }],
      recentIds: [OWN.publicId],
    } as never);
    expect(await (await GET()).json()).toEqual({ options: [OWN] });
  });
});
