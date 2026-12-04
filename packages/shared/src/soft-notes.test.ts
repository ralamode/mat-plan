import { describe, expect, it } from 'vitest';

import { LATE_GRACE_MS, SURE_GRACE_MS } from './soft-notes';

describe('the soft notes’ graces (Beta 1 spec K8, L6)', () => {
  it('pins both values', () => {
    expect(SURE_GRACE_MS).toBe(1000);
    expect(LATE_GRACE_MS).toBe(700);
  });
});
