import { z } from 'zod';

/** An error body's own names over HTTP, where what a word carries sits beside them (ADR 0010 §6). */
const PROBLEM_KEYS = new Set(['type', 'title', 'status', 'detail', 'instance']);

/** What each refusal word carries, by word. A word left out carries nothing. */
type Carries<Word extends string> = { readonly [W in Word]?: z.ZodRawShape };
// An empty shape is nothing at all: zod's own answer for one bars every key, `ok` included.
type Shape<S> = [keyof S] extends [never]
  ? unknown
  : S extends z.ZodRawShape
    ? z.output<z.ZodObject<S>>
    : never;
type Flat<T> = { [K in keyof T]: T[K] } & {};

/** `resultOf`'s answer as a type: the success, the words that carry nothing, and each that does. */
export type ResultOf<S extends z.ZodRawShape, Word extends string, C extends Carries<Word>> =
  | Flat<{ ok: true } & Shape<S>>
  | { ok: false; reason: Exclude<Word, keyof C> }
  | { [W in keyof C]: Flat<{ ok: false; reason: W } & Shape<C[W]>> }[keyof C];

/**
 * **A write's result, built one way** (Beta 1 gate 2, spec § Delta 1, item 1): its success, its
 * refusal words, and what each word carries. Only the named word carries its data, and it must; a
 * key sent with any other word is dropped.
 *
 * ⚠️ **What a refusal carries is as private as a read.** Only `reason` goes to a log or an error
 * report. `carriedKeys` names the rest, for a slice's test to assert.
 *
 * The refusals are a union of their own, on `reason`: two `ok: false` arms side by side in one
 * `discriminatedUnion('ok')` throw at the first parse.
 */
export function resultOf<
  S extends z.ZodRawShape,
  const Word extends string,
  const C extends Carries<Word>,
>(success: S, words: readonly Word[], carries: C): z.ZodType<ResultOf<S, Word, C>> {
  for (const [word, shape] of Object.entries<z.ZodRawShape | undefined>(carries)) {
    if (!(words as readonly string[]).includes(word))
      throw new Error(`${word} carries data and is not one of the words`);
    const taken = Object.keys(shape ?? {}).filter((key) => PROBLEM_KEYS.has(key));
    if (taken.length > 0) throw new Error(`${word} carries a name HTTP takes: ${taken.join()}`);
  }
  const carrying = words.filter((word) => carries[word] !== undefined);
  const plain = words.filter((word) => carries[word] === undefined);
  // Every write has a word that carries nothing: the transport's two.
  if (plain.length === 0) throw new Error('a result needs a refusal that carries nothing');
  const plainArm = z.object({ ok: z.literal(false), reason: z.enum(plain) });
  const carryingArms = carrying.map((word) =>
    z.object({ ...carries[word], ok: z.literal(false), reason: z.literal(word) }),
  );
  return z.discriminatedUnion('ok', [
    z.object({ ...success, ok: z.literal(true) }),
    z.discriminatedUnion('reason', [plainArm, ...carryingArms]),
  ]) as unknown as z.ZodType<ResultOf<S, Word, C>>;
}

/** The keys each word carries, `reason` and `ok` aside: what must reach no log and no error report. */
export function carriedKeys(carries: Carries<string>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(carries).map(([word, shape]) => [word, Object.keys(shape ?? {})]),
  );
}
