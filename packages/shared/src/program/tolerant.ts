import { z } from 'zod';

import { QUANTITY_SLOT_CODES } from '../quantity-slots';
import { dayPlanSchema } from './day-shapes';
import { READ_VALUE_ORIGIN, READ_VALUE_ORIGINS } from './value-origins';

/**
 * Reading ANOTHER build's day (Beta 1 spec K5; chunk 0 plan, P3). **Its own subpath,
 * `@mat-plan/shared/program/tolerant`, never the root barrel**: no screen reads another build's day
 * until a second transport exists (ADR 0010), and the barrel is what `'use client'` components
 * import, so a schema there is client JavaScript on every route that reads it. In the barrel this
 * module cost the day page about 600 B (PERF-1's bundle guard, CI runs 46570495340 and
 * 46575326291).
 */

const KNOWN_SLOTS: ReadonlySet<unknown> = new Set(QUANTITY_SLOT_CODES);
const KNOWN_ORIGINS: ReadonlySet<unknown> = new Set(READ_VALUE_ORIGINS);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A later build's quantity: an object in a list, whose `slot` this build does not know. */
function inAnUnknownSlot(value: unknown): boolean {
  return isPlainObject(value) && 'slot' in value && !KNOWN_SLOTS.has(value.slot);
}

/**
 * A normalised COPY of `value`, at any depth: a list loses each quantity in a slot this build does
 * not know, and an `origin` this build cannot read becomes `unknown`. Nothing else changes, and
 * the input is never mutated (the fixtures are deep-frozen, and a caller may still hold it).
 *
 * **An `origin` is rewritten only beneath an `origins` key** (`logged.origins`,
 * `unticked.origins`). Elsewhere a key may be text a person typed: `restAfter` is keyed by a
 * superset's group, so `{ origin: 'Rest 90 s' }` is a rest, and it is left as it is. A `slot` is
 * read only on an object in a list, and every list in `DayPlan` that holds one is a quantity list.
 */
function withoutALaterBuildsMembers(value: unknown, beneathOrigins = false): unknown {
  if (Array.isArray(value)) {
    return value
      .filter((member) => !inAnUnknownSlot(member))
      .map((member) => withoutALaterBuildsMembers(member, beneathOrigins));
  }
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, member]) => [
      key,
      beneathOrigins && key === 'origin' && !KNOWN_ORIGINS.has(member)
        ? READ_VALUE_ORIGIN.unknown
        : withoutALaterBuildsMembers(member, beneathOrigins || key === 'origins'),
    ]),
  );
}

/**
 * **What a consumer of ANOTHER build's payload parses a day with.** It builds a normalised copy of
 * the raw value, with two repairs at any depth: a quantity whose `slot` is not a `QuantitySlot` is
 * left out of its list, and an `origin` in an `origins` block that is not a `ReadValueOrigin` reads
 * `unknown`. The copy
 * is then parsed by `dayPlanSchema` itself, so there is one set of member rules, and a key the
 * schema does not name is dropped as always. Its output is a `DayPlan`.
 *
 * 🔴 **`dayPlanSchema` stays strict, and producers are proved against it** (the resolver's proof,
 * the fakes): an origin or a slot outside its list is a producer's bug, and only the strict schema
 * catches it. "Strict" is about members, not keys: it is not a `z.strictObject`.
 */
export const tolerantDayPlanSchema = z.preprocess(
  (value) => withoutALaterBuildsMembers(value),
  dayPlanSchema,
);
