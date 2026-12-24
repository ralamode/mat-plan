import { describe, expect, it } from 'vitest';

import { FAR_WEIGHT, LATE_GRACE_MS, SURE_GRACE_MS } from './soft-notes';

describe('the soft notes’ graces and the far weight (Beta 1 spec K8, L6, L9)', () => {
  it('pins when a weight is far', () => {
    expect(FAR_WEIGHT).toEqual({ times: 2, lb: 20, kg: 9, eachTimes: 2 });
  });

  it('pins both values', () => {
    expect(SURE_GRACE_MS).toBe(1000);
    expect(LATE_GRACE_MS).toBe(700);
  });
});
