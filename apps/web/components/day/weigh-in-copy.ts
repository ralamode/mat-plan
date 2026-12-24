import { BODYWEIGHT_COPY } from '@/lib/constants';

/** L13's button, which `otherUnit` names, so the hint cannot name a button that is not there. */
const FIX_NUMBER = 'Fix the number';

/**
 * **The weigh-in's lines on the day page** (BETA1-G1 chunk 0 PR 9, P36, P37; spec L12 Simple, L13):
 * the change since the last weigh-in, the note that asks before a far weight is saved, and the ✓'s
 * announcement that names the weight and joins the change line to it (A-05). Lane L's
 * module; G1b's named weigh-ins join it. The section's other words stay in `BODYWEIGHT_COPY`
 * (`lib/constants.ts`).
 *
 * 🔴 **L17: each stays a plain difference, for every profile.** No cut wording, goal or rate, and no
 * figure but the weight, its reference and their difference: `weigh-in-copy.test.ts` renders each
 * line for a child's profile with a loss and holds it to `CHILD_WEIGH_IN_EXCLUDED_WORDS`. One
 * wording for every profile kind, so nothing here asks whether a profile is a child
 * (contract-refresh-3: that waits for the first line that differs by kind). L13's note carries no
 * percentage, for anyone: a share of bodyweight is how a cut is talked about (P37).
 *
 * A `day` is `lastTimeWhen`'s ("Tue", "Nov 3" from a week back, "Nov 3, 2025" from 300 days), as `BODYWEIGHT_COPY.lastTime`
 * takes it, and a weight `formatValueUnit`'s; `refDay`'s `when` is `noteWhen`'s, ready
 * to stand before "weigh-in" ("Tuesday’s", "the Nov 3, 2025"), and `refToday`'s `time` is `minutesToClock`'s. A signed `diff` ("−0.4 lb") is the
 * caller's.
 */
export const WEIGH_IN_COPY = {
  /** L12 Simple: "Since Tue: −0.4 lb (0.4 lb less)". `change` is `more`, `less` or `same`. */
  since: (day: string, diff: string, change: string) => `Since ${day}: ${diff} (${change})`,
  /** The last weigh-in was in the other unit: shown as logged, never converted. */
  sinceOther: (day: string, value: string) => `${day}: ${value} (another unit)`,
  /** `n` carries its unit: "0.4 lb more". */
  more: (n: string) => `${n} more`,
  less: (n: string) => `${n} less`,
  same: 'the same',
  first: 'First weigh-in',
  /**
   * The ✓'s announcement for a new weigh-in, with the weight, so a typo is heard: "Bodyweight logged:
   * 70.5 lb". The prototype's `bw.logged` shape with the app's subject, "Bodyweight", where the
   * prototype says "Weigh-in"; G1b's named weigh-ins will need the subject as an argument. A change
   * already names its value (`BODYWEIGHT_COPY.announcedChanged`).
   */
  logged: (value: string) => `${BODYWEIGHT_COPY.announcedLogged}: ${value}`,
  /**
   * A-05: the ✓'s announcement, then each change line, as the prototype's `bw.announce` joins them:
   * "Bodyweight logged: 70.5 lb. Since Tue: −0.4 lb (0.4 lb less)". An empty line is dropped; with
   * none, `done` alone. The app adds one rule: a `done` that already ends in "." gets no second one.
   */
  announce: (done: string, lines: readonly (string | null | undefined)[]) => {
    const said = lines.filter((line): line is string => !!line);
    return said.length ? `${done.replace(/\.$/, '')}. ${said.join('. ')}` : done;
  },
  /** L13: a far weight asks before it is saved. `ref` is one of the two lines below. */
  checkNumber: (value: string, diff: string, ref: string) =>
    `Check the number: ${value} is ${diff} from ${ref}.`,
  /** The weigh-in a far weight is measured from: another day's, or an earlier one today. */
  refDay: (when: string, value: string) => `${when} weigh-in, ${value}`,
  refToday: (value: string, time?: string) =>
    time ? `today’s earlier weigh-in at ${time}, ${value}` : `today’s earlier weigh-in, ${value}`,
  /** Added when the number fits only in the other unit. */
  otherUnit: (unit: string) =>
    `Did you mean ${unit}? If so, tap ${FIX_NUMBER}, switch the unit, then ✓.`,
  saveValue: (value: string) => `Save ${value}`,
  fixNumber: FIX_NUMBER,
} as const;
