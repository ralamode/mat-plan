import { describe, expect, it } from 'vitest';

import { normalizeAdmissionEmail } from './admission';

/**
 * The address setup compares is the one `admissions.email` stores (K13: lower-cased;
 * `admissions_email_shape_check`). 5a item 7: a verified primary matches case-insensitively.
 */
describe('normalizeAdmissionEmail', () => {
  it('trims and lower-cases, as the admission is stored', () => {
    expect(normalizeAdmissionEmail('  Parent.One@Example.COM \n')).toBe('parent.one@example.com');
  });

  it('leaves a stored address unchanged (the correction and the writer agree)', () => {
    const stored = 'parent.one@example.com';
    expect(normalizeAdmissionEmail(stored)).toBe(stored);
    expect(normalizeAdmissionEmail(normalizeAdmissionEmail(' A@B.c '))).toBe('a@b.c');
  });

  it('does not validate: an inner space survives, so it matches no stored row', () => {
    expect(normalizeAdmissionEmail('a b@c.d')).toBe('a b@c.d');
  });
});
