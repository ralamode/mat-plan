import { catalogOptionOf, EQUIPMENT_CODE, MODALITY, TRACKING_TYPE } from '@mat-plan/shared';
import { CATALOG_MOVEMENTS } from '@mat-plan/shared/catalog/data';
import { describe, expect, it } from 'vitest';

import {
  catalogArmOption,
  catalogTaxonomyOf,
  joinAliases,
  type CatalogArmRow,
  type CatalogArmTaxonomy,
} from './catalog-arm-option';

/**
 * `catalogArmOption`'s two cases (CAT-3 P11-ii plan, Amendment 1, A1.2; CAT-3 PR 2 deleted the old
 * built-ins' two), over the real library, so a test on "Sled push" is a test on an entry that
 * disagrees with the row it is given. Moved here from `apps/web/lib/dal/program/picker.test.ts` when
 * the mapping moved into the read.
 */
const entry = (slug: string) => {
  const found = CATALOG_MOVEMENTS.find((e) => e.slug === slug);
  if (!found) throw new Error(`fixture: no library entry ${slug}`);
  return found;
};
const row = (over: Partial<CatalogArmRow>): CatalogArmRow => ({
  publicId: '019826b4-0000-7000-8000-00000000e001',
  slug: 'sled_push',
  name: 'Sled Push',
  unitDefault: 'lb',
  isBodyweight: false,
  trackingType: TRACKING_TYPE.weight_reps,
  ...over,
});

/** A catalog row's taxonomy as the tables give it, written out (not through `catalogTaxonomyOf`). */
const TABLES: CatalogArmTaxonomy = {
  modality: MODALITY.strength,
  pattern: 'squat',
  equipment: [EQUIPMENT_CODE.kettlebell],
  primaryMuscle: 'quadriceps',
  secondaryMuscles: ['glutes'],
};

describe('a library row with an entry', () => {
  it('🔴 keeps the ROW’s identity where the library disagrees (the row is what a save and a log use)', () => {
    const library = entry('sled_push');
    expect(library.trackingType).not.toBe(TRACKING_TYPE.weight_reps); // the disagreement is real
    expect(catalogArmOption(row({}), library, TABLES)).toMatchObject({
      name: 'Sled Push',
      trackingType: TRACKING_TYPE.weight_reps,
      unitDefault: 'lb',
      isBodyweight: false,
      owner: 'catalog',
    });
  });

  it('takes the library’s aliases, supervision and instructions, as catalogOptionOf gives them, and no group', () => {
    const library = entry('hang_power_clean');
    const fromLibrary = catalogOptionOf(library, 'x');
    const option = catalogArmOption(
      row({ slug: library.slug, name: library.name, trackingType: library.trackingType }),
      library,
      TABLES,
    );
    expect(option).toMatchObject({
      aliases: fromLibrary.aliases,
      supervision: fromLibrary.supervision,
      hasInstructions: fromLibrary.hasInstructions,
    });
    expect('group' in option).toBe(false);
  });

  it('🔴 (b1) the tables’ taxonomy wins over the entry’s', () => {
    const library = entry('hang_power_clean');
    const fromLibrary = catalogOptionOf(library, 'x');
    const option = catalogArmOption(row({ slug: library.slug }), library, TABLES);
    expect(option.taxonomy).toEqual(TABLES);
    expect(option.taxonomy).not.toEqual({
      modality: fromLibrary.modality,
      pattern: fromLibrary.pattern,
      equipment: fromLibrary.equipment,
      primaryMuscle: fromLibrary.primaryMuscle,
      secondaryMuscles: fromLibrary.secondaryMuscles,
    });
  });

  it('🔴 two spellings of one alias are one (the "same name" key), the first spelling kept', () => {
    expect(
      joinAliases(['anti rotation press', 'Anti-rotation press', 'Cable Pallof press']),
    ).toEqual(['anti rotation press', 'Cable Pallof press']);
  });
});

describe('the coach-supervision label', () => {
  it('🔴 a supervised entry’s label is on its option (a test that names supervision can fail on it)', () => {
    const library = entry('back_bridge');
    expect(library.supervision).toBe('coach');
    const option = catalogArmOption(
      row({ slug: library.slug, name: library.name, trackingType: library.trackingType }),
      library,
      TABLES,
    );
    expect(option.supervision).toBe('coach');
  });
});

describe('a library row with no entry in the library given (K22)', () => {
  it('(a9) listed bare, never dropped, with the tables’ taxonomy', () => {
    const option = catalogArmOption(row({ slug: 'cat3_not_in_this_library' }), undefined, TABLES);
    expect(option).toEqual({
      ...row({ slug: 'cat3_not_in_this_library' }),
      owner: 'catalog',
      aliases: [],
      taxonomy: TABLES,
      supervision: null,
      hasInstructions: false,
    });
  });

  it('🔴 a row with no join rows still has a taxonomy, never null: no equipment means "No equipment"', () => {
    const taxonomy = catalogTaxonomyOf([{ id: 3, modality: 'mobility', pattern: null }], {
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
    }).get(3)!;
    expect(catalogArmOption(row({ slug: 'cat3_bare' }), undefined, taxonomy).taxonomy).toEqual({
      modality: 'mobility',
      pattern: null,
      equipment: [],
      primaryMuscle: null,
      secondaryMuscles: [],
    });
  });
});

describe('catalogTaxonomyOf: the tables’ rows become a catalog row’s taxonomy (P11-ii-b)', () => {
  const listed = [
    { id: 7, modality: 'strength', pattern: 'horizontal_push' },
    { id: 9, modality: 'mobility', pattern: null },
  ];
  const none = { equipment: [], primaryMuscles: [], secondaryMuscles: [] };

  it('🔴 (b3) equipment and secondary muscles come back in the vocabulary’s order, not the rows’', () => {
    // Rows in the opposite order to the vocabulary's (`EQUIPMENT`: dumbbell before bench; `MUSCLES`:
    // shoulders before triceps), as a table with no order can return them.
    const taxonomy = catalogTaxonomyOf(listed, {
      equipment: [
        { movementId: 7, code: 'bench' },
        { movementId: 7, code: 'dumbbell' },
      ],
      primaryMuscles: [{ movementId: 7, code: 'chest' }],
      secondaryMuscles: [
        { movementId: 7, code: 'triceps' },
        { movementId: 7, code: 'shoulders' },
      ],
    }).get(7)!;
    expect(taxonomy).toEqual({
      modality: 'strength',
      pattern: 'horizontal_push',
      equipment: ['dumbbell', 'bench'],
      primaryMuscle: 'chest',
      secondaryMuscles: ['shoulders', 'triceps'],
    });
  });

  it('a listed row with no join rows: no equipment, no muscles, and its own modality and pattern', () => {
    expect(catalogTaxonomyOf(listed, none).get(9)).toEqual({
      modality: 'mobility',
      pattern: null,
      equipment: [],
      primaryMuscle: null,
      secondaryMuscles: [],
    });
  });

  it('🔴 (b2) a join row for an id the read did not list throws, never attached or dropped', () => {
    for (const rows of [
      { ...none, equipment: [{ movementId: 8, code: 'bench' }] },
      { ...none, primaryMuscles: [{ movementId: 8, code: 'chest' }] },
      { ...none, secondaryMuscles: [{ movementId: 8, code: 'chest' }] },
    ])
      expect(() => catalogTaxonomyOf(listed, rows), JSON.stringify(rows)).toThrow(/did not list/);
  });

  it('🔴 (b4) a code outside the vocabulary throws (parsed, never passed through)', () => {
    expect(() =>
      catalogTaxonomyOf(listed, { ...none, equipment: [{ movementId: 7, code: 'jetpack' }] }),
    ).toThrow();
    expect(() =>
      catalogTaxonomyOf(listed, { ...none, secondaryMuscles: [{ movementId: 7, code: 'spleen' }] }),
    ).toThrow();
    expect(() => catalogTaxonomyOf([{ id: 7, modality: 'yoga', pattern: null }], none)).toThrow();
    expect(() => catalogTaxonomyOf([{ id: 7, modality: null, pattern: null }], none)).toThrow();
    expect(() =>
      catalogTaxonomyOf([{ id: 7, modality: 'strength', pattern: 'twirl' }], none),
    ).toThrow();
  });

  it('a second primary muscle throws (the one-primary index forbids it)', () => {
    expect(() =>
      catalogTaxonomyOf(listed, {
        ...none,
        primaryMuscles: [
          { movementId: 7, code: 'chest' },
          { movementId: 7, code: 'triceps' },
        ],
      }),
    ).toThrow(/2 primary muscles/);
  });
});
