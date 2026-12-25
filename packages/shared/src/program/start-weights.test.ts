import { describe, expect, it } from 'vitest';

import { MAX_HOUSEHOLD_ATHLETES } from '../profiles';

import { familyProgram, FIXTURE_TODAY, fixtureIds } from './fixtures';
import { WEEKDAYS } from '../day';
import {
  assignDraftSchema,
  keptProgramWeightsSchema,
  MAX_KEPT_PROGRAM_PAIRS,
  MAX_KEPT_PROGRAM_WEIGHTS,
} from './program-shapes';
import { KEPT_WEIGHTS_FIELD, keptWeightsFromForm, keptWeightsToForm } from './kept-weights-form';
import { restoreAthleteSchema } from './writes';

/** The weights kept on Put on and on Restore (chunk 9 plan R20). */

const uuid = (n: number) => `ffffffff-ffff-7fff-8fff-${n.toString(16).padStart(12, '0')}`;
const kept = (n: number, athletes = 1) => ({
  workoutPublicId: uuid(1),
  prescriptionClientId: uuid(n),
  slot: 'distance',
  value: 99999.999,
  unit: 'lb',
  athletes: Array.from({ length: athletes }, (_, a) => ({
    profilePublicId: uuid(a),
    last: { value: 99999.999, unit: 'lb' },
  })),
});
const takes = (list: unknown) => keptProgramWeightsSchema.safeParse(list).success;

describe('keptProgramWeightsSchema', () => {
  it('takes one card id in two workouts, and refuses one weight kept twice', () => {
    expect(takes([kept(1), { ...kept(1), workoutPublicId: uuid(2) }])).toBe(true);
    // One card's two weights are two entries.
    expect(takes([kept(1), { ...kept(1), slot: 'vest' }])).toBe(true);
    expect(takes([kept(1), { ...kept(1), value: 5 }])).toBe(false);
  });

  it('🔴 is bounded by entries and by entry-and-athlete pairs', () => {
    const entries = Array.from({ length: MAX_KEPT_PROGRAM_WEIGHTS }, (_, n) => kept(n));
    expect(takes(entries)).toBe(true);
    expect(takes([...entries, kept(MAX_KEPT_PROGRAM_WEIGHTS)])).toBe(false);

    const each = MAX_HOUSEHOLD_ATHLETES;
    const most = Array.from({ length: MAX_KEPT_PROGRAM_PAIRS / each }, (_, n) => kept(n, each));
    expect(takes(most)).toBe(true);
    expect(takes([...most, kept(most.length)])).toBe(false);
  });

  it('🔴 the longest list it takes fits in a Server Action’s 1 MB request', () => {
    // Entries first, then the pairs left over, one athlete at a time: the largest text it accepts.
    const spare = MAX_KEPT_PROGRAM_PAIRS - MAX_KEPT_PROGRAM_WEIGHTS;
    const full = Math.floor(spare / (MAX_HOUSEHOLD_ATHLETES - 1));
    const list = Array.from({ length: MAX_KEPT_PROGRAM_WEIGHTS }, (_, n) =>
      kept(n, n < full ? MAX_HOUSEHOLD_ATHLETES : 1),
    );
    expect(takes(list)).toBe(true);
    expect(JSON.stringify(list).length).toBeLessThan(1_000_000);
  });
});

describe('assignDraftSchema: the kept weights', () => {
  const draft = {
    programPublicId: familyProgram.programPublicId,
    profilePublicIds: [fixtureIds.athlete('a3')],
    from: FIXTURE_TODAY,
    weekdays: [...WEEKDAYS],
  };

  it('are optional, and absent stays absent: such a Put on is not checked', () => {
    expect('keptWeights' in assignDraftSchema.parse(draft)).toBe(false);
    expect(assignDraftSchema.parse({ ...draft, keptWeights: [] }).keptWeights).toEqual([]);
    expect(assignDraftSchema.safeParse({ ...draft, keptWeights: [kept(1)] }).success).toBe(true);
    const { workoutPublicId: _, ...noWorkout } = kept(1);
    expect(assignDraftSchema.safeParse({ ...draft, keptWeights: [noWorkout] }).success).toBe(false);
  });
});

describe('restoreAthleteSchema', () => {
  const profileId = fixtureIds.athlete('a1');
  // As the action reads a form.
  const restores = (field: string | null) => {
    const form = new FormData();
    if (field !== null) form.set(KEPT_WEIGHTS_FIELD, field);
    return restoreAthleteSchema.safeParse({
      profileId,
      [KEPT_WEIGHTS_FIELD]: keptWeightsFromForm(form.get(KEPT_WEIGHTS_FIELD)),
    });
  };

  it('takes the list itself, and no list, which is Undo', () => {
    expect(restoreAthleteSchema.parse({ profileId })).toEqual({ profileId });
    const body = { profileId, keptWeights: [kept(1)] };
    expect(restoreAthleteSchema.parse(body)).toEqual(body);
  });

  it('reads the list from a form’s text, and a form with no field as no list', () => {
    expect(restores(null).data?.keptWeights).toBeUndefined();
    expect(restores(null).success).toBe(true);
    expect(restores('[]').data?.keptWeights).toEqual([]);
    expect(restores(JSON.stringify([kept(1)])).data?.keptWeights).toEqual([kept(1)]);
  });

  it('what a form writes is what the action reads, the empty list included', () => {
    // The third has an athlete with no history, whose `last` is null.
    const none = { ...kept(3), athletes: [{ ...kept(3).athletes[0]!, last: null }] };
    const lists = [[], keptProgramWeightsSchema.parse([kept(1), kept(2, 2), none])];
    for (const list of lists) {
      const read = restores(keptWeightsToForm(list));
      expect(read.success).toBe(true);
      expect(read.data?.keptWeights).toEqual(list);
    }
  });

  it('pins the field’s name: a page open across a deploy still sends it', () => {
    expect(KEPT_WEIGHTS_FIELD).toBe('keptWeights');
  });

  it.each([
    ['text that is not JSON', '[{'],
    ['an empty field', ''],
    ['JSON that is not a list', '{}'],
    ['null', 'null'],
    ['a weight kept twice', JSON.stringify([kept(1), kept(1)])],
  ])('refuses %s, and never throws', (_name, field) => {
    expect(restores(field).success).toBe(false);
  });

  it('refuses a file sent as the field', () => {
    const keptWeights = keptWeightsFromForm(new File(['[]'], 'kept.json'));
    expect(restoreAthleteSchema.safeParse({ profileId, keptWeights }).success).toBe(false);
  });
});
