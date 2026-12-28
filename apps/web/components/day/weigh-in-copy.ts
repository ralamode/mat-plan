import { BODYWEIGHT_COPY, SETTINGS_COPY, type SingleValueCopy } from '@/lib/constants';

/** L13's button, which `otherUnit` names, so the hint cannot name a button that is not there. */
const FIX_NUMBER = 'Fix the number';

/** An empty ✓ on a new named weigh-in, or on an archived athlete's logged one (`blankSave`). */
const ENTER_WEIGH_IN = 'Enter the weigh-in, then ✓.';

/**
 * **The weigh-in's lines on the day page** (BETA1-G1 chunk 0 PR 9, P36, P37; spec L12 Simple, L13):
 * the change since the last weigh-in, the note that asks before a far weight is saved, and the
 * announcement (a ✓'s or a Change's) that names the weight and joins the change to it (A-05). Lane L's
 * module. G1b's named weigh-ins (Before practice, After practice, Before bed) are here too, ahead of
 * the screen that shows them (chunk 9 W0, D1). The section's other words stay in `BODYWEIGHT_COPY`
 * (`lib/constants.ts`).
 *
 * 🔴 **L17: each stays a plain difference, for every profile.** No cut wording, goal or rate, and no
 * figure but the weight, its reference and their difference: `weigh-in-copy.test.ts` renders each
 * line for a child's profile with a loss and holds it to `CHILD_WEIGH_IN_EXCLUDED_WORDS`. One
 * wording for every profile kind, so nothing here asks whether a profile is a child
 * (contract-refresh-3: that waits for the first line that differs by kind). L13's note carries no
 * percentage, for anyone: a share of bodyweight is how a cut is talked about (P37).
 *
 * A `day` is `lastTimeWhen`'s ("Tue", "Nov 3" from a week back, "Nov 3, 2025" from 300 days), as
 * `BODYWEIGHT_COPY.lastTime` takes it, except the `said*` lines', which is `saidWhen`'s, spelled out.
 * A weight is `formatValueUnit`'s; `refDay`'s `when` is
 * `noteWhen`'s, ready to stand before "weigh-in" ("Tuesday’s", "the Nov 3, 2025"), and `refToday`'s
 * `time` is `minutesToClock`'s. A signed `diff` ("−0.4 lb") is the caller's.
 */
export const WEIGH_IN_COPY = {
  /** L12 Simple: "Since Tue: −0.4 lb (0.4 lb less)". `change` is `more`, `less` or `same`. */
  since: (day: string, diff: string, change: string) => `Since ${day}: ${diff} (${change})`,
  /** The last weigh-in was in the other unit: shown as logged, never converted. */
  sinceOther: (day: string, value: string) => `${day}: ${value} (another unit)`,
  /**
   * The two lines above as the announcement says them, heard and never seen: the day spelled out
   * (`saidWhen`) and the difference once, in words. "Since Tuesday: 0.4 lb less".
   */
  saidSince: (day: string, change: string) => `Since ${day}: ${change}`,
  /** Named as a weigh-in, so the earlier weight is not heard as a second one just logged. */
  saidOther: (day: string, value: string) => `Weigh-in on ${day}: ${value}, another unit`,
  /** `n` carries its unit: "0.4 lb more". */
  more: (n: string) => `${n} more`,
  less: (n: string) => `${n} less`,
  same: 'the same',
  /** The default weigh-in only: a named one with none before it in its slot says nothing. */
  first: 'First weigh-in',
  /**
   * The ✓'s announcement for a new weigh-in, with the weight, so a typo is heard: "Bodyweight logged:
   * 70.5 lb". The prototype's `bw.logged` shape with the app's subject, "Bodyweight", where the
   * prototype says "Weigh-in". A named weigh-in uses `loggedAs`. A Change says
   * `BODYWEIGHT_COPY.announcedChanged`, which already names its value.
   */
  logged: (value: string) => `${BODYWEIGHT_COPY.announcedLogged}: ${value}`,
  /** The same for any weigh-in: "Before practice weigh-in logged: 70.5 lb". `what` is a `slotWhat`. */
  loggedAs: (what: string, value: string) => `${what} logged: ${value}`,
  /**
   * A-05: what a ✓ or a Change announces, then each change line, as the prototype's `bw.announce`
   * joins them: "Bodyweight logged: 70.5 lb. Since Tuesday: 0.4 lb less". An empty line is dropped; with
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

  // ── The named weigh-ins (L12 Detailed) ───────────────────────────────────────────────────────────
  /**
   * A weigh-in's name in three places: its row's label and the choice (`slot`), a sentence's start
   * (`slotWhat`) and mid-sentence (`slotOf`). The keys are the slots' stored spellings (spec K8), and
   * `lastNight`: Before bed as it is offered before noon, when it belongs to yesterday. The default
   * slot is "Bodyweight", the app's word, where the prototype says "Weigh-in".
   */
  slot: {
    morning: BODYWEIGHT_COPY.heading,
    'pre-practice': 'Before practice',
    'post-practice': 'After practice',
    bedtime: 'Before bed',
    lastNight: 'Last night, before bed',
  },
  slotWhat: {
    morning: BODYWEIGHT_COPY.heading,
    'pre-practice': 'Before practice weigh-in',
    'post-practice': 'After practice weigh-in',
    bedtime: 'Before bed weigh-in',
    lastNight: 'Last night’s Before bed weigh-in',
  },
  slotOf: {
    morning: 'bodyweight',
    'pre-practice': 'the Before practice weigh-in',
    'post-practice': 'the After practice weigh-in',
    bedtime: 'the Before bed weigh-in',
    lastNight: 'last night’s Before bed weigh-in',
  },
  add: '+ Add another weigh-in',
  which: 'Which weigh-in?',
  /** A weigh-in picked and not logged yet, taken back. */
  unadd: 'Don’t add',
  unaddLabel: (of: string) => `Don’t add ${of}`,
  unadded: (what: string) => `${what} not added.`,
  /** Two weigh-ins can be open at once, so each one's controls name it. */
  logLabel: (of: string) => `Log ${of}`,
  unitLabel: (of: string) => `Unit for ${of}`,
  blankLog: ENTER_WEIGH_IN,
  /** A named slot that is already taken; the default one keeps `BODYWEIGHT_COPY.dayTaken`. */
  taken: (what: string, value: string) =>
    `${what} is already logged (${value}). Change that one, or pick another.`,
  /** A named weigh-in's Change editor, as `BODYWEIGHT_COPY` is the default one's. */
  slotCopy: (of: string, what: string) =>
    ({
      changeSubject: of,
      saveLabel: `Save ${of}`,
      clearLabel: `Clear ${of}`,
      cancelLabel: `Cancel changing ${of}`,
      clearHint: BODYWEIGHT_COPY.clearHint,
      blankSave: ENTER_WEIGH_IN,
      announcedLogged: `${what} logged`,
      announcedChanged: (value: string) => `${what} changed to ${value}`,
      announcedCleared: (value: string) => `${what} cleared. It was ${value}.`,
    }) satisfies SingleValueCopy,
  /** Simple, on a day that has a named weigh-in: where the others are turned on. */
  modeLine: 'Practice weigh-ins:',
  modeLink: `${SETTINGS_COPY.heading} → Detailed`,
  /**
   * L13 Detailed: the weigh-in a far weight is measured from, when it has a name or is on the same
   * day. That day may be yesterday and that weigh-in a later one, so neither says "today" or
   * "earlier". `slot` is a named slot's own label, never `lastNight` or `morning`.
   */
  refDaySlot: (when: string, slot: string, value: string) => `${when} ${slot} weigh-in, ${value}`,
  refSameDay: (slot: string, value: string, time?: string) =>
    time ? `the ${slot} weigh-in at ${time}, ${value}` : `the ${slot} weigh-in, ${value}`,
  refSameDayDefault: (value: string, time?: string) =>
    `the ${BODYWEIGHT_COPY.heading} logged ${time ? `at ${time}` : 'that day'}, ${value}`,
  /**
   * Practice and Overnight: "Practice: −0.4 lb (0.4 lb less after practice)", the two weigh-ins under
   * it, and how it is worked out. They show on any day both ends exist, so no line says "this
   * morning" or "last night" (the prototype does). `n`, `a` and `b` carry their units.
   */
  diff: (name: string, diff: string, change: string) => `${name}: ${diff} (${change})`,
  practice: {
    name: 'Practice',
    more: (n: string) => `${n} more after practice`,
    less: (n: string) => `${n} less after practice`,
    same: 'the same after practice',
    from: (a: string, b: string) => `Before practice ${a} → After practice ${b}`,
    how: 'The Practice line is the After practice weigh-in minus the Before practice weigh-in.',
  },
  overnight: {
    name: 'Overnight',
    more: (n: string) => `${n} more in the morning`,
    less: (n: string) => `${n} less in the morning`,
    same: 'the same in the morning',
    from: (day: string, a: string, b: string) =>
      `Before bed ${day} ${a} → ${BODYWEIGHT_COPY.heading} ${b}`,
    how: `The Overnight line is the ${BODYWEIGHT_COPY.heading} logged before noon minus the Before bed weigh-in from the night before.`,
  },
  /** The two ends are in two units (RG33): "Practice: —", heard as "Practice: not worked out". */
  cant: (name: string) => `${name}:`,
  cantMark: '—',
  cantSaid: 'not worked out',
  cantWhy: (name: string, a: string, b: string) =>
    `${name} isn’t worked out across two units (${a} and ${b}).`,
} as const;
