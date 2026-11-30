import {
  catalogHowToOf,
  catalogOptionOf,
  TRACKING_TYPE,
  type CatalogOptionTaxonomy,
  type Unit,
} from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { CATALOG_FIXTURE } from '@mat-plan/shared/catalog/fixture';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../db', () => ({ db: { the: 'db' } }));
// CAT-3 K29: the library in effect, set per test (under vitest the real `lib/env.ts` would pick the
// test library, since DATABASE_URL is local). The name-to-list map has its own test.
const library = vi.hoisted(() => ({ entries: undefined as unknown }));
vi.mock('../catalog-library', async () => {
  const { CATALOG_MOVEMENTS: real } = await import('@mat-plan/shared/catalog/data');
  library.entries = real;
  return {
    get CATALOG_LIBRARY() {
      return library.entries;
    },
  };
});
vi.mock('../household', () => ({ getHouseholdScope: vi.fn() }));
vi.mock('@mat-plan/db', () => ({ movementOptions: vi.fn(async () => []) }));

import { movementOptions, type MovementOption } from '@mat-plan/db';

import { newCard } from '@/components/program-builder/editor-draft';
import type { MovementOptionDTO } from '@/lib/movements/movement-option';

import { db } from '../db';
import { getHouseholdScope } from '../household';
import { getHowTo, getItemPickerData, pickerOptionOf } from './picker';

/**
 * The item picker's data (FAM-1 7a-ii; CAT-3 P11-i): which rows are listed, and what a listed
 * catalog row is made of. The library entries are the real const's, so a test on "Sled push" is a
 * test on an entry that disagrees with the row it is given.
 */

const SCOPE = { householdId: 7 } as never;
/** The row's declared unit. `packages/shared` has no named map of units, so the code is typed here. */
const LB: Unit = 'lb';
const entry = (slug: string) => {
  const found = CATALOG_MOVEMENTS.find((e) => e.slug === slug);
  if (!found) throw new Error(`fixture: no library entry ${slug}`);
  return found;
};

/** One entry's taxonomy, as the tables hold it for its row (`catalogArmOption`, P11-ii-a/b). */
const taxonomyOf = (slug: string) => {
  const e = entry(slug);
  return {
    modality: e.modality,
    pattern: e.pattern,
    equipment: [...e.equipment],
    primaryMuscle: e.primaryMuscle,
    secondaryMuscles: [...e.secondaryMuscles],
  };
};

/**
 * A catalog row as lane P's read gives it since P11-ii-a: the database row's identity, the library's
 * aliases and labels by slug, and the tables' taxonomy (`catalogArmOption` builds it; its own test
 * covers the mapping). This file tests only that the DAL copies it.
 */
const catalogRow = (over: Partial<Extract<MovementOption, { owner: 'catalog' }>>) =>
  ({
    publicId: '019826b4-0000-7000-8000-00000000e001',
    owner: 'catalog',
    slug: 'sled_push',
    name: 'Sled Push',
    trackingType: TRACKING_TYPE.weight_reps,
    unitDefault: LB,
    isBodyweight: false,
    aliases: [],
    taxonomy: taxonomyOf('sled_push'),
    supervision: entry('sled_push').supervision ?? null,
    hasInstructions: entry('sled_push').instructions !== undefined,
    ...over,
  }) satisfies MovementOption;
const own = {
  publicId: '019826b4-0000-7000-8000-00000000e009',
  owner: 'household',
  name: 'Garage Circuit',
  trackingType: TRACKING_TYPE.reps,
  unitDefault: null,
  isBodyweight: false,
} satisfies MovementOption;

const CATALOG_KEYS = [
  'aliases',
  'equipment',
  'hasInstructions',
  'isBodyweight',
  'modality',
  'name',
  'owner',
  'pattern',
  'primaryMuscle',
  'publicId',
  'secondaryMuscles',
  'supervision',
  'trackingType',
  'unitDefault',
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getHouseholdScope).mockResolvedValue(SCOPE);
  library.entries = CATALOG_MOVEMENTS;
});

describe('which rows the picker lists', () => {
  it('every catalog row the read lists and the household’s own items, in the read’s order', async () => {
    const listed = catalogRow({
      slug: 'pull-up',
      name: 'Pull-Up',
      trackingType: TRACKING_TYPE.reps,
    });
    const hidden = catalogRow({ slug: 'back_squat', name: 'Back Squat' });
    vi.mocked(movementOptions).mockResolvedValueOnce([listed, hidden, own]);
    const data = await getItemPickerData();
    expect(data?.options.map((o) => o.name)).toEqual(['Pull-Up', 'Back Squat', 'Garage Circuit']);
    expect(vi.mocked(movementOptions).mock.calls).toEqual([[db, SCOPE, CATALOG_MOVEMENTS]]);
  });

  it('CAT-3 K29: on a fixtures database the read is given the test library', async () => {
    library.entries = CATALOG_FIXTURE;
    await getItemPickerData();
    expect(vi.mocked(movementOptions).mock.calls).toEqual([[db, SCOPE, CATALOG_FIXTURE]]);
  });

  it('no household: null, and nothing is read', async () => {
    vi.mocked(getHouseholdScope).mockResolvedValueOnce(null);
    expect(await getItemPickerData()).toBeNull();
    expect(movementOptions).not.toHaveBeenCalled();
  });
});

describe('a listed catalog row: the library’s metadata on the database row’s identity (board, 2026-11-17)', () => {
  it('🔴 a tracking type the library disagrees with shows the ROW’s, and so does the card built from it', () => {
    const library = entry('sled_push');
    expect(library.trackingType).not.toBe(TRACKING_TYPE.weight_reps); // the disagreement is real
    const option = pickerOptionOf(catalogRow({}))!;
    expect(option).toMatchObject({
      name: 'Sled Push',
      trackingType: TRACKING_TYPE.weight_reps,
      unitDefault: LB,
    });
    // What a person types into: the editor's card reads the option, so it is the row's too.
    const card = newCard(option, '019826b4-0000-7000-8000-00000000f001');
    expect(card.item.trackingType).toBe(TRACKING_TYPE.weight_reps);
    expect(card.item.itemName).toBe('Sled Push');
  });

  it('the taxonomy, supervision and instructions are copied from the read, field by field', () => {
    // A supervised row, so a DAL that dropped the label fails here.
    const row = catalogRow({ supervision: 'coach', hasInstructions: true });
    const option = pickerOptionOf(row)!;
    expect(option.owner).toBe('catalog');
    expect(option).toMatchObject({
      ...row.taxonomy,
      supervision: row.supervision,
      hasInstructions: row.hasInstructions,
    });
  });

  it('the aliases are the read’s (the join is `catalogArmOption`’s, so `newItem` sees the same ones)', () => {
    const option = pickerOptionOf(
      catalogRow({ aliases: ['Anti-rotation press', 'Cable Pallof press'] }),
    )!;
    expect(option.owner === 'catalog' && option.aliases).toEqual([
      'Anti-rotation press',
      'Cable Pallof press',
    ]);
  });

  it('🔴 a row with no join rows keeps its empty equipment: "No equipment", copied, never dropped', () => {
    const option = pickerOptionOf(
      catalogRow({
        taxonomy: {
          modality: 'mobility',
          pattern: null,
          equipment: [],
          primaryMuscle: null,
          secondaryMuscles: [],
        },
      }),
    )!;
    expect(option).toMatchObject({ equipment: [], primaryMuscle: null, secondaryMuscles: [] });
    expect('group' in option).toBe(false);
  });

  it('🔴 the slug stops at the DAL: a listed option carries exactly these keys', () => {
    expect(Object.keys(pickerOptionOf(catalogRow({}))!).sort()).toEqual(CATALOG_KEYS);
    expect(Object.keys(pickerOptionOf(own)!).sort()).toEqual([
      'isBodyweight',
      'name',
      'owner',
      'publicId',
      'trackingType',
      'unitDefault',
    ]);
  });
});

/**
 * Type pins (CAT-3 P11-i; lane P's owed line on `MovementOption` and `MovementOptionDTO`): a
 * household row IS an option as it stands; a catalog row is one with the library's whole taxonomy,
 * never with part of it. (CAT-3 PR 2: the read builds no option without a taxonomy, so the pin that
 * a bare built-in is an option went with that arm.)
 */
/** Equipment without the rest of the taxonomy: never an option. */
type CatalogDTOBase = Omit<
  Extract<MovementOption, { owner: 'catalog' }>,
  'slug' | 'taxonomy' | 'supervision' | 'hasInstructions'
>;
type HalfFilled = CatalogDTOBase & {
  equipment: CatalogOptionTaxonomy['equipment'];
};
it('the option types: a whole taxonomy, never half (compile-time pins)', () => {
  const own = (x: Extract<MovementOption, { owner: 'household' }>): MovementOptionDTO => x;
  const withTaxonomy = (x: CatalogDTOBase & CatalogOptionTaxonomy): MovementOptionDTO => x;
  const halfFilled = (x: HalfFilled): MovementOptionDTO =>
    // Justified: a NEGATIVE type pin. The test IS that this does not compile; if it ever does, tsc fails here.
    // @ts-expect-error never a HALF-filled taxonomy
    x;
  expect([own, withTaxonomy, halfFilled].every((f) => typeof f === 'function')).toBe(true);
});

describe('getHowTo: one option’s steps, resolved among the caller’s own options (FAM-1 7b)', () => {
  const WITH_STEPS = CATALOG_MOVEMENTS.find((e) => e.instructions !== undefined)!;
  const ID = '019826b4-0000-7000-8000-00000000e001';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getHouseholdScope).mockResolvedValue(SCOPE);
    library.entries = CATALOG_MOVEMENTS;
  });

  it('CAT-3 K29: on a fixtures database the steps come from the test library', async () => {
    const fixtureWithSteps = CATALOG_FIXTURE.find((e) => e.instructions !== undefined)!;
    library.entries = CATALOG_FIXTURE;
    vi.mocked(movementOptions).mockResolvedValueOnce([catalogRow({ slug: fixtureWithSteps.slug })]);
    expect(await getHowTo(ID)).toEqual(catalogHowToOf(CATALOG_FIXTURE, fixtureWithSteps.slug));
  });

  it('a library row with steps: its name, steps and label, nothing else (the strict schema)', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([catalogRow({ slug: WITH_STEPS.slug })]);
    const howTo = await getHowTo(ID);
    expect(howTo).toEqual(catalogHowToOf(CATALOG_MOVEMENTS, WITH_STEPS.slug));
    expect(Object.keys(howTo!).sort()).toEqual(['instructions', 'name', 'supervision']);
  });

  it('an id in capitals is the same option (ids compare lower-case)', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([catalogRow({ slug: WITH_STEPS.slug })]);
    expect(await getHowTo(ID.toUpperCase())).not.toBeNull();
  });

  it('🔴 a household item is null, even one whose stored slug is a library slug', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([
      { ...own, publicId: ID, slug: WITH_STEPS.slug } as never,
    ]);
    expect(await getHowTo(ID)).toBeNull();
  });

  it('a catalog row with no library entry (K22) is null', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([
      catalogRow({ slug: 'no_such_entry', supervision: null, hasInstructions: false }),
    ]);
    expect(await getHowTo(ID)).toBeNull();
  });

  it('🔴 an id that is not among the caller’s options is null: another household’s id looks unknown', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([catalogRow({ slug: WITH_STEPS.slug })]);
    expect(await getHowTo('019826b4-0000-7000-8000-0000000000ff')).toBeNull();
  });

  it('a non-uuid id is null before any query; no household is null', async () => {
    expect(await getHowTo('not-a-uuid')).toBeNull();
    expect(movementOptions).not.toHaveBeenCalled();
    vi.mocked(getHouseholdScope).mockResolvedValueOnce(null);
    expect(await getHowTo(ID)).toBeNull();
  });

  it('the option list still carries no instructions (rule 11, P16)', async () => {
    vi.mocked(movementOptions).mockResolvedValueOnce([catalogRow({ slug: WITH_STEPS.slug })]);
    const data = await getItemPickerData();
    expect(data!.options.every((o) => !('instructions' in o))).toBe(true);
  });
});

/**
 * CAT-3 P11-ii-b (b5): the size of what the picker is handed, measured over the real library (the
 * read's shape, built here from `catalogOptionOf`), and at 1,000 options, above today's list. JSON
 * length stands in for the RSC payload; household item names are free text, so this is never measured
 * on production. The figures go in the PR body; the ceilings are what a regression would cross.
 */
describe('(b5) the picker payload, measured', () => {
  const asRead = (index: number, e: (typeof CATALOG_MOVEMENTS)[number]) => {
    const o = catalogOptionOf(e, `019826b4-0000-7000-8000-${String(index).padStart(12, '0')}`);
    return {
      publicId: o.publicId,
      owner: 'catalog' as const,
      slug: e.slug,
      name: o.name,
      trackingType: o.trackingType,
      unitDefault: o.unitDefault,
      isBodyweight: o.isBodyweight,
      aliases: o.aliases,
      taxonomy: {
        modality: o.modality,
        pattern: o.pattern,
        equipment: o.equipment,
        primaryMuscle: o.primaryMuscle,
        secondaryMuscles: o.secondaryMuscles,
      },
      supervision: o.supervision,
      hasInstructions: o.hasInstructions,
    } satisfies MovementOption;
  };
  const bytesOf = async (options: MovementOption[]) => {
    vi.mocked(movementOptions).mockResolvedValueOnce(options);
    return Buffer.byteLength(JSON.stringify(await getItemPickerData()), 'utf8');
  };

  it('the real library, and 1,000 options', async () => {
    const real = CATALOG_MOVEMENTS.map((e, i) => asRead(i, e));
    const thousand = Array.from({ length: 1000 }, (_, i) =>
      asRead(i, CATALOG_MOVEMENTS[i % CATALOG_MOVEMENTS.length]!),
    );
    // Measured 2026-11-28 (CAT-3 PR 2, the old built-ins gone): 626 options, 217,557 bytes; 1,000
    // options, 348,829 (about 349 each). Carrying each option's steps (rule 11, P16) would cross the
    // ceilings many times.
    expect(await bytesOf(real), 'the real library').toBeLessThan(240_000);
    expect(await bytesOf(thousand), '1,000 library options').toBeLessThan(400_000);
  });
});
