import { LOAD_BASIS, type LoadBasis, type QuantitySlot } from '../quantity-slots';
import { FAR_WEIGHT } from '../soft-notes';
import {
  CONVERTED_WEIGHT_DECIMALS,
  convertWeight,
  isMassUnit,
  type MassUnit,
  type Unit,
} from '../units';
import { WEIGHT_OUTCOME, type WeightOutcome } from './actions';
import type { KeptProgramWeight, KeptWeight } from './program-shapes';
import type { CheckProgramWeight, CheckWeight } from './writes';

/**
 * **The check on a prescribed weight** (chunk 9 plan R19, R20): is it far above what an athlete last
 * lifted, and has a person already said to keep it. Pure, and written once for every write that asks:
 * the workout save, then Put on and Restore. A target is shared by everyone on a program and an empty
 * ✓ logs it, so a mistyped one is caught before it is stored.
 *
 * **It never suggests, changes or lowers a number.** It decides only which ones to ask about.
 *
 * Its own subpath, `@mat-plan/shared/program/weight-check`, never the root barrel: a screen reads
 * the answer, not the rule.
 */

/** A weight as the check compares it. `basis: null` is "nobody said" (`LOAD_BASES`). */
export type ComparedWeight = { value: number; unit: MassUnit; basis: LoadBasis | null };

/** One logged set's weight. `noCopy` is the never-copy mark (spec L9): a kept far weight. */
export type LoggedWeight = ComparedWeight & { day: string; noCopy: boolean };

/** Two weights count the same thing, or one of them does not say what it counts. */
const comparable = (a: ComparedWeight, b: ComparedWeight) =>
  a.basis === null || b.basis === null || a.basis === b.basis;

/**
 * Whether `target` is far above `last` (spec L9's two predicates, `FAR_WEIGHT`), in `last`'s unit and
 * never rounded. **When either side does not say what it counts, either predicate asks:** a needless
 * question costs one tap. A weight that is not above the last one is never far, so 0 after 0 is not.
 * Weights with two different stated bases are not compared, so not far.
 */
export function isFarWeight(target: ComparedWeight, last: ComparedWeight): boolean {
  if (!comparable(target, last)) return false;
  const value = convertWeight(target.value, target.unit, last.unit);
  if (value <= last.value) return false;
  const farTotal =
    value > FAR_WEIGHT.times * last.value && value - last.value > FAR_WEIGHT[last.unit];
  const farEach = value >= FAR_WEIGHT.eachTimes * last.value;
  if (target.basis === null || last.basis === null) return farTotal || farEach;
  return target.basis === LOAD_BASIS.total ? farTotal : farEach;
}

/**
 * The weight `target` is compared with: **the heaviest unmarked, comparable set on the athlete's
 * latest day that has one** (the latest day alone; maintainer, 2026-12-23), or `null`. `logged` is
 * one athlete's sets of the same movement in the same slot, in any order: of two equal weights, one
 * that says what it counts and one that does not, the one that does not is taken, because then either
 * predicate asks (`isFarWeight`).
 */
export function lastComparableWeight(
  target: ComparedWeight,
  logged: readonly LoggedWeight[],
): LoggedWeight | null {
  const pounds = (w: LoggedWeight) => convertWeight(w.value, w.unit, 'lb');
  return logged
    .filter((set) => !set.noCopy && comparable(target, set))
    .reduce<LoggedWeight | null>((best, set) => {
      if (best === null || set.day > best.day) return set;
      if (set.day < best.day) return best;
      const more = pounds(set) - pounds(best);
      return more > 0 || (more === 0 && set.basis === null) ? set : best;
    }, null);
}

/** One prescribed weight: where it sits, and the movement it is for. */
export type PrescribedWeight = ComparedWeight & {
  prescriptionClientId: string;
  itemPublicId: string;
  slot: QuantitySlot;
};

type Quantity = { slot: QuantitySlot; unit: Unit; value: number | null };
type Card = { prescriptionClientId: string; itemPublicId: string; quantities: readonly Quantity[] };

/** The weights a program's cards prescribe: a mass with a number. "Log in this unit" is not one. */
export function prescribedWeights(cards: readonly Card[]): PrescribedWeight[] {
  return cards.flatMap(({ prescriptionClientId, itemPublicId, quantities }) =>
    quantities.flatMap(({ slot, unit, value }) =>
      value !== null && isMassUnit(unit)
        ? [{ prescriptionClientId, itemPublicId, slot, value, unit, basis: null }]
        : [],
    ),
  );
}

/**
 * The weights a save would add or change: those whose value or unit is not the stored one's, for the
 * same card and slot. A replayed save changes none, so it never asks.
 */
export function changedWeights(cards: readonly Card[], stored: readonly Card[]) {
  const before = prescribedWeights(stored);
  return prescribedWeights(cards).filter(
    (now) =>
      !before.some(
        (was) =>
          was.prescriptionClientId === now.prescriptionClientId &&
          was.slot === now.slot &&
          was.value === now.value &&
          was.unit === now.unit,
      ),
  );
}

/** The outcomes that make the workout save ask: a new group has no history, and must still save. */
export const SAVE_ASKS_ON: readonly WeightOutcome[] = [WEIGHT_OUTCOME.far];
/** Put on and Restore ask on no history too: a weight nobody can compare is named, never passed. */
export const START_ASKS_ON: readonly WeightOutcome[] = [
  WEIGHT_OUTCOME.far,
  WEIGHT_OUTCOME.no_history,
];

type ComparedAthlete = { profilePublicId: string; name: string };
type SentAthlete = CheckWeight['athletes'][number];

/** `last` as the answer carries it: also in the target's unit, rounded to show, when units differ. */
function shownLast(last: LoggedWeight, unit: MassUnit) {
  const { value, day } = last;
  if (last.unit === unit) return { value, unit: last.unit, day };
  const scale = 10 ** CONVERTED_WEIGHT_DECIMALS;
  const inTargetUnit = Math.round(convertWeight(value, last.unit, unit) * scale) / scale;
  return { value, unit: last.unit, day, inTargetUnit };
}

/**
 * **The weights to ask about**, `[]` when the write may go on. Each weight is compared for each
 * athlete; it is asked about when an athlete whose outcome is in `asksOn` is not covered by `kept`:
 * the same card, slot, number and unit, naming that athlete with the last weight they have now. An
 * entry then names every `far` and every `no_history` athlete, the `far` ones first, the covered ones
 * included, so what the person keeps next is the whole note.
 *
 * `athletes` are the caller's to choose (who is on the program, never an archived one), and `logged`
 * gives one athlete's sets of the weight's movement and slot.
 */
export function weightsToCheck({
  weights,
  athletes,
  logged,
  kept,
  asksOn,
}: {
  weights: readonly PrescribedWeight[];
  athletes: readonly ComparedAthlete[];
  logged: (profilePublicId: string, weight: PrescribedWeight) => readonly LoggedWeight[];
  kept: readonly KeptWeight[];
  asksOn: readonly WeightOutcome[];
}): CheckWeight[] {
  return weights.flatMap((weight) => {
    const { prescriptionClientId, slot, value, unit } = weight;
    const mine = kept.find(
      (k) =>
        k.prescriptionClientId === prescriptionClientId &&
        k.slot === slot &&
        k.value === value &&
        k.unit === unit,
    );
    const covered = (profilePublicId: string, last: LoggedWeight | null) => {
      const shown = mine?.athletes.find((a) => a.profilePublicId === profilePublicId);
      if (!shown) return false;
      if (shown.last === null || last === null) return shown.last === last;
      return shown.last.value === last.value && shown.last.unit === last.unit;
    };

    const far: SentAthlete[] = [];
    const noHistory: SentAthlete[] = [];
    let asks = false;
    for (const { profilePublicId, name } of athletes) {
      const last = lastComparableWeight(weight, logged(profilePublicId, weight));
      const who = { profilePublicId, name };
      let outcome: WeightOutcome = WEIGHT_OUTCOME.near;
      if (last === null) {
        outcome = WEIGHT_OUTCOME.no_history;
        noHistory.push({ outcome, ...who });
      } else if (isFarWeight(weight, last)) {
        outcome = WEIGHT_OUTCOME.far;
        far.push({ outcome, ...who, last: shownLast(last, unit) });
      }
      if (asksOn.includes(outcome) && !covered(profilePublicId, last)) asks = true;
    }
    return asks
      ? [{ prescriptionClientId, slot, value, unit, athletes: [...far, ...noHistory] }]
      : [];
  });
}

/** One workout of a program someone is starting, as the check reads it. */
export type StartedWorkout = {
  programName: string;
  workoutPublicId: string;
  workoutName: string;
  cards: readonly (Card & { itemName: string })[];
};

/**
 * **The weights to ask about before someone starts, or starts again** (R20): every prescribed weight
 * of `workouts`, in their order, each with where it sits. For Put on, the program's workouts and the
 * athletes it would newly put on; for Restore, the workouts of every program the one athlete is on as
 * of today or starting later. **Matched one workout at a time**, because a card's id is unique within
 * its workout only: the same card id kept in another workout covers nothing here.
 *
 * 🔴 **When any weight asks, the answer is every one that would, the kept ones included.** The person
 * keeps the whole list with one button, so what is shown is always the whole next `keptWeights`. An
 * answer of only the new ones would drop the rest from the next request and never finish; Restore's
 * form without JavaScript has nowhere else to hold them.
 */
export function programWeightsToCheck({
  workouts,
  kept,
  ...compared
}: {
  workouts: readonly StartedWorkout[];
  kept: readonly KeptProgramWeight[];
  athletes: readonly ComparedAthlete[];
  logged: (profilePublicId: string, weight: PrescribedWeight) => readonly LoggedWeight[];
}): CheckProgramWeight[] {
  const ask = (covers: readonly KeptProgramWeight[]) =>
    workouts.flatMap(({ programName, workoutPublicId, workoutName, cards }) => {
      const names = new Map(cards.map((card) => [card.prescriptionClientId, card.itemName]));
      return weightsToCheck({
        ...compared,
        weights: prescribedWeights(cards),
        kept: covers.filter((k) => k.workoutPublicId === workoutPublicId),
        asksOn: START_ASKS_ON,
      }).map((weight) => ({
        ...weight,
        programName,
        workoutPublicId,
        workoutName,
        itemName: names.get(weight.prescriptionClientId)!,
      }));
    });
  return ask(kept).length > 0 ? ask([]) : [];
}
