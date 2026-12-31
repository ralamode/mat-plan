import { localDateParts, localDayIso } from './local-day';

/**
 * **Which day it is for an athlete** (spec § The training day; Beta 1 gate 2, S1 A1), from the time
 * zones they have had, not from the phone in their hand. `@mat-plan/shared/training-day`, never the
 * root barrel. Pure: the caller reads the history and the instant, inside its own lock.
 */

/** From this instant on, the athlete's days follow this zone. */
export type ZoneChange = { from: Date; zone: string };

/**
 * Every zone that applied to one athlete, in any order; two from one instant count in the order given.
 * Never empty: while no zone is confirmed there is no training day to ask for. The caller has already
 * settled which row wins, the household's or the athlete's own.
 */
export type ZoneHistory = readonly [ZoneChange, ...ZoneChange[]];

const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` sorts as text. */
const later = (a: string, b: string) => (a > b ? a : b);

/** The date is `held` until `leaves`, then the later of `held` and the local date in `zone`. */
type Rule = { zone: string; held: string; leaves: number };

const dayBy = ({ zone, held, leaves }: Rule, at: number) =>
  at < leaves ? held : later(held, localDayIso(zone, new Date(at)));

/** How far the clocks in `zone` are ahead of UTC, to the minute. */
function clockOffset(zone: string, at: number): number {
  const { year, month, day, hour, minute } = localDateParts(zone, new Date(at));
  return Date.UTC(+year, +month - 1, +day, +hour, +minute) - Math.floor(at / 60_000) * 60_000;
}

/**
 * The first instant, from `from` on, when `rule` no longer gives `held`. It is found once, not asked
 * again at each read: clocks that go back past midnight bring `held` back, and it must not count twice.
 */
function firstLeaves(rule: Rule, held: string, from: number): number {
  const midnight = Date.parse(`${held}T00:00:00Z`) + DAY_MS;
  let at = Math.max(from, rule.leaves);
  while (dayBy(rule, at) === held) {
    // The next midnight, if the clocks don't change before it. If they do, go on from that change.
    const offset = clockOffset(rule.zone, at);
    let next = midnight - offset;
    if (clockOffset(rule.zone, next) !== offset) {
      let same = at;
      while (next - same > 1) {
        const middle = Math.floor((same + next) / 2);
        if (clockOffset(rule.zone, middle) === offset) same = middle;
        else next = middle;
      }
    }
    at = next;
  }
  return at;
}

/**
 * The athlete's date at `instant`. With one zone it is the local date there, before its `from` too.
 *
 * **At a change the date `held` just before it stays until the old rule first leaves it.** From then
 * on it is the later of `held` and the local date in the new zone. The old rule is every change before
 * this one, so two in a row compose. So the date never goes back and no date comes twice: going west
 * `held` lasts longer, and going east the next day is shorter or never comes (`dayOccurs`).
 *
 * The zone being followed is read as it is: if its own clocks go back past midnight, its date does too.
 * No zone's rules do that now; the last was in 2010.
 */
export function trainingDay(history: ZoneHistory, instant: Date): string {
  const [first, ...changes] = [...history].sort((a, b) => a.from.getTime() - b.from.getTime());
  let rule: Rule = { zone: first!.zone, held: '', leaves: -Infinity };
  for (const { from, zone } of changes) {
    if (from > instant) break;
    const held = dayBy(rule, from.getTime() - 1);
    rule = { zone, held, leaves: firstLeaves(rule, held, from.getTime()) };
  }
  return dayBy(rule, instant.getTime());
}

/**
 * Whether `day` is ever the athlete's date. Going east can skip one, and a zone can skip its own (Samoa
 * had no 2011-12-30). Such a date is never tracked: nobody could train on it (TD2).
 *
 * For a day that has not begun, the answer is by the changes made so far.
 */
export function dayOccurs(history: ZoneHistory, day: string): boolean {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  // No zone is a whole day from UTC, so the date is before `day` at the first and after it at the last.
  // The date never goes back, so halving finds `day` if it is there; its UTC noon is tried first.
  let before = midnight - DAY_MS;
  let after = midnight + 2 * DAY_MS;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    const found = trainingDay(history, new Date(middle));
    if (found === day) return true;
    if (found < day) before = middle;
    else after = middle;
  }
  return false;
}
