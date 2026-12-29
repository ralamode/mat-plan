import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';

import { carriedKeys, resultOf } from './result-of';

const CARRIES = { full: { limit: z.number() }, taken: { by: z.string() } };
const schema = resultOf({ id: z.string() }, ['invalid', 'full', 'retry', 'taken'], CARRIES);
type Result = z.infer<typeof schema>;

describe('resultOf: a success, refusal words, and what each word carries', () => {
  it('takes the success and each word, and hands back what was sent', () => {
    for (const value of [
      { ok: true, id: 'a' },
      { ok: false, reason: 'invalid' },
      { ok: false, reason: 'retry' },
      { ok: false, reason: 'full', limit: 3 },
      { ok: false, reason: 'taken', by: 'b' },
    ]) {
      expect(schema.parse(value)).toEqual(value);
    }
  });

  it('refuses a word it does not have, and a carrying word without its data', () => {
    for (const value of [
      { ok: true },
      { ok: false },
      { ok: false, reason: 'gone' },
      { ok: false, reason: 'full' },
      { ok: false, reason: 'taken', limit: 3 },
    ]) {
      expect(schema.safeParse(value).success, JSON.stringify(value)).toBe(false);
    }
  });

  it('🔴 drops what one word carries when it is sent with another', () => {
    expect(schema.parse({ ok: false, reason: 'invalid', by: 'b' })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(schema.parse({ ok: false, reason: 'full', limit: 3, by: 'b' })).toEqual({
      ok: false,
      reason: 'full',
      limit: 3,
    });
  });

  it('types each answer: the word narrows to what it carries', () => {
    expectTypeOf<Extract<Result, { ok: true }>>().toEqualTypeOf<{ ok: true; id: string }>();
    expectTypeOf<Extract<Result, { reason: 'full' }>['limit']>().toEqualTypeOf<number>();
    expectTypeOf<Extract<Result, { ok: false }>['reason']>().toEqualTypeOf<
      'invalid' | 'full' | 'retry' | 'taken'
    >();
    // With nothing carried, no arm carries.
    const plain = resultOf({}, ['invalid'], {});
    expectTypeOf<z.infer<typeof plain>>().toEqualTypeOf<
      { ok: true } | { ok: false; reason: 'invalid' }
    >();
  });

  it('refuses, when built, data for a word it lacks and a name an HTTP error body takes', () => {
    expect(() => resultOf({}, ['invalid'] as string[], CARRIES)).toThrow('not one of the words');
    expect(() => resultOf({}, ['invalid', 'full'], { full: { status: z.string() } })).toThrow(
      'HTTP',
    );
  });

  it('names the keys a log must not take, by word', () => {
    expect(carriedKeys(CARRIES)).toEqual({ full: ['limit'], taken: ['by'] });
  });
});
