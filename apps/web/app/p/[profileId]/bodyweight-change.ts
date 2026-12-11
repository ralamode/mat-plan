import { QUANTITY_DECIMALS, type Unit } from '@mat-plan/shared';

import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';
import { formatValueUnit } from '@/lib/entries/format-value-unit';
import { sinceWhen } from '@/lib/entries/last-time';

/** A weigh-in as the line needs it: its number and unit, as logged. */
type Weight = { value: number; unit: Unit };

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
 * Neither server nor client: the logged row renders it on the server, and the ✓'s announcement
 * (A-05, `bodyweight-form.tsx`) builds the same line in the browser from the same read of the
 * weigh-in before, so the two agree unless another phone changes that weigh-in in between.
 */
export function weighInChange(
  weight: Weight,
  prior: (Weight & { day: string }) | null,
  day: string,
): string {
  if (!prior) return WEIGH_IN_COPY.first;
  const when = sinceWhen(day, prior.day);
  if (prior.unit !== weight.unit) {
    return WEIGH_IN_COPY.sinceOther(when, formatValueUnit(prior.value, prior.unit));
  }
  const diff = tenthsBetween(weight.value, prior.value);
  const amount = formatValueUnit(Math.abs(diff), weight.unit);
  // The prototype's `signed`: a true minus sign, and no sign on zero.
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  const words =
    diff > 0
      ? WEIGH_IN_COPY.more(amount)
      : diff < 0
        ? WEIGH_IN_COPY.less(amount)
        : WEIGH_IN_COPY.same;
  return WEIGH_IN_COPY.since(when, `${sign}${amount}`, words);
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
