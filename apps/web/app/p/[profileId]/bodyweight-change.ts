import { QUANTITY_DECIMALS, type Unit } from '@mat-plan/shared';

import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';
import { formatValueUnit } from '@/lib/entries/format-value-unit';
import { saidWhen, sinceWhen } from '@/lib/entries/last-time';

/** A weigh-in as the line needs it: its number and unit, as logged. */
type Weight = { value: number; unit: Unit };
/** The weigh-in before, and its day (`YYYY-MM-DD`). */
type PriorWeight = Weight & { day: string };

/**
 * **A logged weigh-in's change since the one before it** (BETA1-G1 3a, L2-1; spec L12 Simple; the
 * prototype's `sinceLine`, `index.html:8580-8594`): "Since Tue: +0.4 lb (0.4 lb more)", with its
 * sign AND in words, rounded to a tenth as the prototype's `signed` and `tenth` are, by
 * `tenthsBetween` (a half rounds away from zero, so a gain and a loss of the same size read alike).
 *
 * - **`prior` null** is a real none (the page read it and found nothing before the day, R4):
 *   "First weigh-in". The caller never passes `null` for "not read".
 * - **Another unit:** the earlier weigh-in as logged, "Thu: 38.6 kg (another unit)". Nothing is
 *   converted and nothing is subtracted.
 *
 * 🔴 **L17: a plain difference, for every profile** (`weigh-in-copy.ts`). The only figures are the
 * difference, twice (signed, then in words); no rate, goal or amount left.
 *
 * Rendered on the server, on the logged row. `announceWeighIn` is its spoken twin.
 */
export function weighInChange(weight: Weight, prior: PriorWeight | null, day: string): string {
  if (!prior) return WEIGH_IN_COPY.first;
  const when = sinceWhen(day, prior.day);
  const diff = difference(weight, prior);
  if (!diff) return WEIGH_IN_COPY.sinceOther(when, formatValueUnit(prior.value, prior.unit));
  return WEIGH_IN_COPY.since(when, diff.signed, diff.words);
}

/**
 * **What a saved weigh-in announces** (A-05): `done` ("Bodyweight logged: 72 lb", "Bodyweight changed
 * to 72 lb"), then its change since the weigh-in before: "Since Wednesday: 1.5 lb more". The one
 * builder for a first log's ✓ and for Change. It is heard and never seen, so the day is spelled out
 * and the difference is said once, in words; the row's line keeps both the sign and the words.
 *
 * The browser builds it from the page's own read of the weigh-in before, the one the row's line uses,
 * so the two agree unless another phone changes that weigh-in in between. `prior` is `null` only for
 * a real none, as in `weighInChange`.
 */
export function announceWeighIn(
  done: string,
  weight: Weight,
  prior: PriorWeight | null,
  day: string,
): string {
  if (!prior) return WEIGH_IN_COPY.announce(done, [WEIGH_IN_COPY.first]);
  const when = saidWhen(day, prior.day);
  const diff = difference(weight, prior);
  return WEIGH_IN_COPY.announce(done, [
    diff
      ? WEIGH_IN_COPY.saidSince(when, diff.words)
      : WEIGH_IN_COPY.saidOther(when, formatValueUnit(prior.value, prior.unit)),
  ]);
}

/**
 * The difference both lines give, signed and in words, decided once so what is heard can never differ
 * from what is shown. `null` for another unit: nothing is converted or subtracted.
 */
function difference(weight: Weight, prior: Weight): { signed: string; words: string } | null {
  if (prior.unit !== weight.unit) return null;
  const diff = tenthsBetween(weight.value, prior.value);
  const amount = formatValueUnit(Math.abs(diff), weight.unit);
  // The prototype's `signed`: a true minus sign, and no sign on zero.
  if (diff > 0) return { signed: `+${amount}`, words: WEIGH_IN_COPY.more(amount) };
  if (diff < 0) return { signed: `−${amount}`, words: WEIGH_IN_COPY.less(amount) };
  return { signed: amount, words: WEIGH_IN_COPY.same };
}

/** A stored weight's places (`numeric(8,3)`), so a weight times this is a whole number. */
const THOUSANDTHS = 10 ** QUANTITY_DECIMALS;
const TENTH = THOUSANDTHS / 10;

/**
 * `value − prior`, rounded to a tenth with **a half away from zero**: +0.25 reads +0.3 and −0.25
 * reads −0.3, where `Math.round` would send the loss to −0.2. Each weight is first made a whole
 * number of thousandths (a stored weight has at most `QUANTITY_DECIMALS` places), so the
 * difference is exact and float error cannot decide a true half: 70.55 after 70.5 is +0.1, never
 * "the same". A converted reference (the far note's other unit) has more places; it is rounded to
 * a thousandth first.
 *
 * 🔴 **One rule for both lines about a weigh-in's gap:** the far note (`bodyweight-far-note.tsx`)
 * takes its unsigned gap from here too, so the note before a save and the change line after it
 * never give one pair of weights two different tenths (60 → 54.85 is 5.2 in both).
 */
export function tenthsBetween(value: number, prior: number): number {
  const diff = Math.round(value * THOUSANDTHS) - Math.round(prior * THOUSANDTHS);
  return (Math.sign(diff) * Math.floor((Math.abs(diff) + TENTH / 2) / TENTH)) / 10;
}
