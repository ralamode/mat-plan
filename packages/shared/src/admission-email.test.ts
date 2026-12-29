import { describe, expect, it } from 'vitest';

import {
  ADMISSION_EMAIL_MAX_LENGTH,
  hasAdmissionEmailShape,
  isAdmittableEmail,
} from './admission-email';

/** An address of exactly `length` characters, every one of them allowed. */
const ofLength = (length: number) => `${'a'.repeat(length - '@example.test'.length)}@example.test`;

describe('the admission address check', () => {
  it('pins the longest valid address', () => {
    expect(ADMISSION_EMAIL_MAX_LENGTH).toBe(254);
  });

  it.each([
    ['parent@example.test', true, true],
    ['a+tag@mail.example.test', true, true],
    ['ann@gmail', true, false],
    ['ann@gmail.', true, false],
    ['ann@.gmail', true, false],
    ['ann@gmail..com', true, false],
    ['a@b@example.test', true, true],
    ['a@example.test@gmail', true, false],
    ['no-at-sign', false, false],
    ['two words@example.test', false, false],
    ['café@example.test', false, false],
    ['', false, false],
    [ofLength(254), true, true],
    [ofLength(255), false, false],
  ])('%j: shape %s, admittable %s', (email, shape, admittable) => {
    expect(hasAdmissionEmailShape(email)).toBe(shape);
    expect(isAdmittableEmail(email)).toBe(admittable);
  });
});
