'use client';

import {
  addDays,
  CHECK_WEIGHTS,
  type CheckProgramWeight,
  keptProgramWeight,
  type KeptProgramWeight,
  localWeekday,
  MONDAY_FIRST,
  PROGRAM_REFUSAL,
  type ProgramActions,
  type ProgramView,
  type Weekday,
  WEEKDAYS,
} from '@mat-plan/shared';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { SheetFormFooter } from '@/components/ui/sheet-form-footer';
import { holdRepeat, useSureGrace } from '@/components/weights-check/sure-grace';
import {
  APP_HOME_PATH,
  FOCUS_TARGET_CLASS,
  INLINE_LINK_CLASS,
  NAME_WRAP_CLASS,
} from '@/lib/constants';
import { deviceToday } from '@/lib/date';
import { cn } from '@/lib/utils';

import {
  cameFromDayText,
  candidateOnLabel,
  fromText,
  keepLabel,
  keepsText,
  notStartedText,
  orderHintText,
  PUT_ON_COPY,
  putOnNameLabel,
  putOnTitle,
  backOnText,
  sameTargetsText,
  startedText,
  startEffectText,
  startingNamesText,
  startLabel,
  stayOnEitherWayText,
  switchHintText,
  WEIGHTS_CHECK_COPY,
} from './builder-text';
import { lastDayText, weekdayName } from '@/lib/date';
import { formatList } from '@/lib/i18n/plural';
import {
  DAYS_COPY,
  dayRestLabel,
  daysLegend,
  dayWorkoutsLabel,
  everyProgramDayLabel,
  leftOutText,
  needDaysText,
  startingOnDaysText,
} from './move-copy';
import { dropPicks, dropSent, keepPicks, keptPicks, reopenPicks } from './put-on-picks';
import { BuilderLink } from './route-link';
import { DaysFieldset, firstOpenDay } from './week-editor/days-label-fields';
import { focusField, useAttempt } from '@/components/ui/use-attempt';

const SHEET_ID = 'put-on';
const FORM_ID = 'put-on-form';

type When = 'today' | 'tomorrow';

const NONE: ReadonlySet<string> = new Set();

const CHECK_WORDS = {
  tickFirst: WEIGHTS_CHECK_COPY.tickFirst,
  tooMany: WEIGHTS_CHECK_COPY.tooMany,
  goBack: WEIGHTS_CHECK_COPY.goBack,
  start: WEIGHTS_CHECK_COPY.startWith,
  startPending: PUT_ON_COPY.startPending,
};

/** The weights the last Start was answered with; `key` is new for each answer (`focusKey`). */
type Check = {
  /** Loaded with the first answer that has weights: most Starts never show the check. */
  ui: typeof import('@/components/weights-check/weights-to-check');
  key: number;
  weights: readonly CheckProgramWeight[];
  /** Rows changed since the list before, on a second answer; `null` on the first. */
  changed: ReadonlySet<string> | null;
};

/** The program's workouts on a weekday, in the week's order. */
function workoutsOnWeekday(program: ProgramView, weekday: Weekday): string[] {
  const names = new Map(program.workouts.map((w) => [w.workoutPublicId, w.name]));
  return program.week[weekday].map((s) => names.get(s.workoutPublicId) ?? '');
}

/** The program's workouts on a day, if it is one of `days` (every day when `days` is null). */
function workoutsOn(
  program: ProgramView,
  day: string,
  days: ReadonlySet<Weekday> | null,
): string[] {
  const weekday = localWeekday(day) as Weekday;
  return days && !days.has(weekday) ? [] : workoutsOnWeekday(program, weekday);
}

/** The first day after `day` (within a week) the program has a workout on, among `days`. */
function firstWorkoutDay(program: ProgramView, day: string, days: ReadonlySet<Weekday> | null) {
  for (let i = 1; i < 7; i++) {
    const next = addDays(day, i);
    const workouts = workoutsOn(program, next, days);
    if (workouts.length) return { day: next, workouts };
  }
  return null;
}

/**
 * "Put someone on this program" (FAM-1 step 10b; the prototype's `openStart`), in the shared
 * Sheet. The trigger and the dialog show only when the route supplies `putOn` (step 15 wires it).
 *
 * - **Who:** a fieldset of the household's candidates, each with what they keep (stacked under the
 *   name, never squeezed beside it at 360px). Someone already on it is ticked and inactive, "on
 *   it"; someone taken off reads their last day instead (UX panel, 2026-11-16).
 * - **Starting:** two radios, Today or Tomorrow, with a line saying what that day changes, from the
 *   program's own week. A start today is undoable the same day _(maintainer, 2026-11-16)_.
 * - **Start** names its count, and is inactive until someone new is ticked; a tap then says why.
 * - **While a start is sent, who, the days and the start day are locked**, keeping their values and
 *   focus: the answer is about what was sent. Cancel, Escape and ✕ stay live.
 * - Its own refusals are said in the footer, seen and heard; the success line goes to the page's
 *   bar from `onReturned`, once focus is back (the bar is hidden while the sheet is open).
 *
 * Honest on real data (step 15): "Starting: names" above the footer confirms who, by name; someone
 * taken off today is kept on ("They stay on, with no gap.", "Keep n on …"), whatever day is picked;
 * someone joining a program others are on is told the targets are shared; a household with no
 * athlete is sent Home. **Who was just put on is held locally** (`justPutOn`), so the trigger and
 * where focus returns are decided in the same render as the close, not when the page's refresh lands.
 *
 * **The days they train it on** (Beta 1 spec P1), only when `chooseDays`: the page passes it once
 * Change days is wired, which is when the action takes a list shorter than seven (board answer
 * programs-pages-1). Until then the dialog sends all seven, as G1's writer stores. One list for
 * everyone ticked new (`AssignDraft.weekdays` is the same for every athlete put on); someone ticked
 * back on keeps their own days, which the writer leaves as they were. It starts with no day picked
 * (the accepted prototype), and a day the program has no workout on cannot be picked.
 *
 * **Opened from an athlete's day** (Beta 1 crossing 2; the prototype's I-08): `startedFrom` is the
 * athlete the starter's copy named (`takeArrivalAthlete`). Untrusted: it counts only while it names
 * one of this page's candidates who is on no program at all and is offered here; anything else is
 * today's sheet, as are an expired note and a reload. While it counts, the trigger names them and
 * every opening starts with them ticked, their row saying why. **They can be unticked:** the
 * prototype's lock rests on its return to that day after Start (I-03), which is not built, so here
 * it would protect nothing and the only way out would be a reload (UX P1, 2026-12-11). Once they
 * are put on, they are no longer offered, and the sheet is today's again.
 *
 * **It asks about the weights before anyone starts** (chunk 9 plan P9). Start from the form always
 * sends an empty `keptWeights`; when the answer is `check_weights`, nobody was put on, and the same
 * sheet shows those weights in place of the form (`WeightsToCheck`). "Start with these weights"
 * works once that list is ticked (`WeightsConfirm`: no one point, tapped again and again, starts
 * anyone), and sends back exactly what was shown; an answer that differs shows the new list. Go back and Escape
 * return to the form with every pick, and what was shown is forgotten, so any Start after it asks
 * afresh. ✕ and Back close and store nothing. Once a check has shown, the picks outlive every close,
 * and a visit to the workout to change a number, until a Start succeeds (`put-on-picks.ts`).
 */
export function PutOn({
  program,
  putOn,
  takeOffWired,
  chooseDays,
  startedFrom = null,
  onStatus,
}: {
  program: ProgramView;
  putOn: NonNullable<ProgramActions['putOn']>;
  /** Whether Take off is wired: the "to switch instead" line names it. */
  takeOffWired: boolean;
  /** Whether to ask for days (spec P1): the page passes whether Change days is wired. */
  chooseDays: boolean;
  /** The athlete whose day opened this page (the starter's copy); untrusted, matched here. */
  startedFrom?: string | null;
  onStatus: (message: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [when, setWhen] = useState<When>('today');
  const [days, setDays] = useState<ReadonlySet<Weekday>>(new Set());
  const [daysError, setDaysError] = useState<string | null>(null);
  const daysRef = useRef<HTMLFieldSetElement>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const said = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const everyoneOn = useRef<HTMLParagraphElement>(null);
  // Who this dialog just put on, until the page's data changes: by then the data says so itself.
  const [justPutOn, setJustPutOn] = useState<{ for: ProgramView; ids: ReadonlySet<string> }>();
  const held = justPutOn?.for === program ? justPutOn.ids : NONE;
  const { begin, isCurrent, cancel } = useAttempt();
  const [check, setCheck] = useState<Check | null>(null);
  const checks = useRef(0);
  // The answer that was ticked, never a plain yes: a new list is unticked in its first render.
  const [confirmedKey, setConfirmedKey] = useState<number | null>(null);
  const confirmed = !!check && confirmedKey === check.key;
  const grace = useSureGrace();
  const startRef = useRef<HTMLButtonElement>(null);
  const ids = useId();
  const messageId = `${ids}-message`;
  const effectId = `${ids}-effect`;

  const lastDays = new Map(program.athletes.map((a) => [a.profilePublicId, a.lastDay]));
  // Someone on it with a last day (taken off) can be put back on: that undoes the Take off (C15).
  const offered = (c: ProgramView['candidates'][number]) =>
    !held.has(c.profilePublicId) && (!c.on || !!lastDays.get(c.profilePublicId));
  const addable = program.candidates.filter(offered);
  // The athlete whose day opened the page, while they are on no program and offered here (I-08,
  // narrowed to the prototype's own condition: someone who keeps a program sees what they keep).
  const fromDay = startedFrom
    ? addable.find((c) => c.profilePublicId === startedFrom && !c.on && !c.keeps.length)
    : undefined;
  // Only who is offered: someone an earlier Start put on while the sheet was open again is done with,
  // so they are neither counted nor sent a second time.
  const ticked = addable.filter((c) => picked.has(c.profilePublicId));
  // Ticked and on it (taken off today): putting them on keeps them on, from today (C15).
  const back = ticked.filter((c) => c.on).map((c) => c.name);
  const fresh = ticked.filter((c) => !c.on).map((c) => c.name);
  const onlyBack = ticked.length > 0 && fresh.length === 0;
  // Targets are the program's: someone new shares them with whoever stays on it (not taken off
  // today, or ticked back on), or with each other.
  const staying = program.athletes.some((a) => a.lastDay === null) || back.length > 0;
  const sharesTargets = fresh.length > 0 && (staying || fresh.length > 1);
  const keepsOf = (cs: typeof ticked) => [
    ...new Set(cs.flatMap((c) => c.keeps).filter((name) => name !== program.name)),
  ];
  const keeps = keepsOf(ticked);
  // The order hint is only true for a NEW row, which takes its place by the Programs list (D41);
  // someone ticked back on goes back where they were (program-writers invariant 19).
  const freshKeeps = keepsOf(ticked.filter((c) => !c.on));
  const tomorrow = addDays(program.today, 1);
  const from = when === 'today' ? program.today : tomorrow;

  // The days (spec P1). Asked unless everyone ticked is back on, whose days stay as they were.
  const askDays = chooseDays && !onlyBack;
  const needsDays = chooseDays && fresh.length > 0;
  const programDays = MONDAY_FIRST.filter((d) => program.week[d].length);
  // A day with no workout can't be picked, unless the program has none yet: then any day can.
  const restDays = new Set(
    programDays.length ? MONDAY_FIRST.filter((d) => !program.week[d].length) : [],
  );
  // A day picked before the week changed under the sheet and made it a rest day is not sent.
  const pickedDays = MONDAY_FIRST.filter((d) => days.has(d) && !restDays.has(d));
  const allPicked = programDays.every((d) => days.has(d));
  const daysName = fresh.length === 1 ? fresh[0]! : null;
  // Workouts none of the picked days has: what this pick leaves out of their week (UX S1).
  const leftOut = pickedDays.length
    ? program.workouts
        .filter((w) => w.usedOn.length && !w.usedOn.some((d) => days.has(d as Weekday)))
        .map((w) => ({ name: w.name, on: w.usedOn }))
    : [];
  const dayFilter = askDays ? days : null;
  const effectWorkouts = workoutsOn(program, from, dayFilter);
  const notTheirDay =
    !!dayFilter && !effectWorkouts.length && !!workoutsOn(program, from, null).length;

  // The check's first line: who hasn't started, after "The weights changed." on a second answer.
  // Nothing about who when everyone new in it has started meanwhile: "Nobody has started" would be false.
  const checkLead = [
    check?.changed ? WEIGHTS_CHECK_COPY.changedSince : '',
    fresh.length ? notStartedText(fresh) : '',
  ]
    .filter(Boolean)
    .join(' ');

  function openDialog() {
    // Kept since a weight check: only athletes still offered, since a send may have landed.
    const kept = reopenPicks(program.programPublicId, program.today);
    const still = addable.filter((c) => kept?.picked.has(c.profilePublicId));
    if (kept && still.length) {
      setPicked(new Set(still.map((c) => c.profilePublicId)));
      setDays(kept.days);
      setWhen(kept.when);
    } else {
      // Nobody left to keep (a late Start landed, or everyone was unticked): done with.
      if (kept) dropPicks(program.programPublicId);
      setPicked(new Set(fromDay ? [fromDay.profilePublicId] : []));
      setDays(new Set());
      setWhen('today');
    }
    setCheck(null);
    setDaysError(null);
    setMessage('');
    setOpen(true);
  }

  const rememberPicks = () =>
    keepPicks({
      programPublicId: program.programPublicId,
      today: program.today,
      picked,
      when,
      days,
    });

  function close(next: boolean) {
    if (next) return;
    cancel();
    setPending(false);
    // Only once a check has shown: before that, closing forgets the picks, as it always has.
    if (keptPicks(program.programPublicId, program.today)) rememberPicks();
    setCheck(null);
    setOpen(false);
  }

  /** Back to the form with every pick; what was shown is forgotten, so the next Start asks afresh. */
  function goBack() {
    if (pending) return;
    flushSync(() => {
      setCheck(null);
      setMessage('');
    });
    // Start can land where Go back was: a double tap must not send again.
    grace.restart();
    startRef.current?.focus();
  }

  /**
   * Only Start starts: a browser submits a form on Enter in a box or a radio too, so choosing who or
   * which days by keyboard started the program. While a start is sent, an arrow must not move focus
   * to a radio that can't be picked either.
   */
  function onFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    const field = event.target;
    if (field instanceof HTMLInputElement) {
      const moves = pending && field.type === 'radio' && event.key.startsWith('Arrow');
      if (event.key === 'Enter' || moves) event.preventDefault();
      return;
    }
    holdRepeat(event);
  }

  /** `keptWeights`: none from the form; from the check, exactly the weights it showed. */
  async function start(keptWeights: KeptProgramWeight[] = []) {
    if (pending) return;
    // Everyone in the check has started meanwhile: the form shows them as on it.
    if (check && !ticked.length) return goBack();
    if (!ticked.length) return setMessage(PUT_ON_COPY.pickSomeone);
    if (needsDays && !pickedDays.length) {
      // Said with the days and in the footer, and focus goes to the first day (UX S3). Rendered
      // first: the day is scrolled into view with the message in place, and is described by it.
      const need = needDaysText(daysName);
      flushSync(() => {
        setDaysError(need);
        setMessage(need);
      });
      return focusField(firstOpenDay(daysRef.current));
    }
    const mine = begin();
    const sent = ticked.map((c) => c.profilePublicId);
    setPending(true);
    setMessage('');
    let result: Awaited<ReturnType<typeof putOn>>;
    let ui: Check['ui'] | undefined;
    try {
      result = await putOn({
        programPublicId: program.programPublicId,
        profilePublicIds: sent,
        from,
        // The picked days, Monday first. Otherwise every weekday: before Change days is wired
        // the action takes only all seven, and for someone back on the writer ignores them.
        weekdays: needsDays ? pickedDays : [...WEEKDAYS],
        keptWeights,
      });
      // Nobody has started: if this load drops, saying the start failed is true.
      if (!result.ok && result.reason === CHECK_WEIGHTS)
        ui = await import('@/components/weights-check/weights-to-check');
    } catch {
      // A dropped connection is a retry, as the week editor's saves.
      result = { ok: false, reason: PROGRAM_REFUSAL.retry };
    }
    if (!isCurrent(mine)) {
      // The sheet was closed meanwhile, and others may have been picked since: only who was sent.
      if (result.ok) dropSent(program.programPublicId, sent);
      return;
    }
    if (result.ok) dropPicks(program.programPublicId);
    setPending(false);
    if (!result.ok) {
      if (ui && result.reason === CHECK_WEIGHTS) {
        const { weights } = result;
        rememberPicks();
        setCheck({
          ui,
          key: ++checks.current,
          weights,
          changed: check ? ui.changedRows(check.weights, weights) : null,
        });
        grace.restart();
        return;
      }
      if (result.reason === PROGRAM_REFUSAL.retry) return setMessage(PUT_ON_COPY.failed);
      // `invalid`: a page loaded before midnight sends a start that is now yesterday, and a retry
      // would send it again. The page's today is stale: fetch it, as a stale program is.
      said.current =
        result.reason === PROGRAM_REFUSAL.invalid ? PUT_ON_COPY.dayChanged : PUT_ON_COPY.stale;
      setOpen(false);
      router.refresh();
      return;
    }
    // Someone taken off and put back on never left: they are not said to start (C15). The start's
    // day is named against the device's today NOW: the page's `today` is stale past midnight, and
    // Put on's answer carries no day.
    const today = deviceToday();
    said.current = [
      fresh.length ? startedText(fresh, program.name, from, today) : '',
      back.length ? backOnText(back, program.name) : '',
    ]
      .filter(Boolean)
      .join(' ');
    // In the same render as the close: if no one is left to add, the trigger becomes the line now,
    // and focus returns to it, rather than to a trigger the refresh is about to remove.
    setJustPutOn({
      for: program,
      ids: new Set([...held, ...ticked.map((c) => c.profilePublicId)]),
    });
    setOpen(false);
  }

  return (
    <>
      {/* The Sheet stays mounted when the last person is put on: only the trigger becomes a line,
          so the sheet closes (and pops its history entry) and focus has somewhere to return. */}
      {program.candidates.length === 0 ? (
        <p
          ref={everyoneOn}
          tabIndex={-1}
          className={`text-muted-foreground rounded-sm text-sm ${FOCUS_TARGET_CLASS}`}
        >
          {PUT_ON_COPY.addAthleteBefore}
          <BuilderLink
            href={APP_HOME_PATH}
            className={cn(INLINE_LINK_CLASS, 'text-foreground hover:decoration-2')}
          >
            {PUT_ON_COPY.addAthleteLink}
          </BuilderLink>
          {PUT_ON_COPY.addAthleteAfter}
        </p>
      ) : addable.length ? (
        <Button
          ref={trigger}
          type="button"
          variant={program.athletes.length ? 'outline' : 'default'}
          // A name can be one 40-character word: it wraps anywhere, as the rows below do.
          className={cn('h-auto min-h-11 whitespace-normal', NAME_WRAP_CLASS)}
          aria-haspopup="dialog"
          onClick={openDialog}
        >
          {fromDay ? putOnNameLabel(fromDay.name) : PUT_ON_COPY.open}
        </Button>
      ) : (
        <p
          ref={everyoneOn}
          tabIndex={-1}
          className={`text-muted-foreground rounded-sm text-sm ${FOCUS_TARGET_CLASS}`}
        >
          {PUT_ON_COPY.everyoneOn}
        </p>
      )}
      <Sheet
        id={SHEET_ID}
        open={open}
        onOpenChange={close}
        title={check ? WEIGHTS_CHECK_COPY.title : putOnTitle(program.name)}
        returnFocusTo={addable.length ? trigger : everyoneOn}
        onReturned={() => {
          if (said.current) onStatus(said.current);
          said.current = null;
        }}
        focusKey={check?.key}
        footerScrolls
        // Heard after the title: who hasn't started, and what the footer says about the weights.
        status={check ? `${checkLead} ${check.ui.summaryOf(check.weights)}`.trim() : ''}
        statusKey={check?.key}
        onEscapeKeyDown={(event) => {
          if (!check) return;
          event.preventDefault();
          goBack();
        }}
        footer={
          check ? (
            <check.ui.WeightsCheckFooter
              id={`${ids}-check`}
              weights={check.weights}
              confirmed={confirmed}
              message={message}
              pending={pending}
              grace={grace}
              onBack={goBack}
              onStart={() => void start(check.weights.map(keptProgramWeight))}
              words={CHECK_WORDS}
            />
          ) : (
            <div onKeyDown={holdRepeat}>
              <SheetFormFooter
                actionRef={startRef}
                formId={FORM_ID}
                messageId={messageId}
                message={message}
                lead={
                  fresh.length ? (
                    <div className={`flex flex-col gap-1 text-sm ${NAME_WRAP_CLASS}`}>
                      <p className="font-medium">
                        {needsDays && pickedDays.length
                          ? startingOnDaysText(fresh, pickedDays)
                          : startingNamesText(fresh)}
                      </p>
                      {/* In the footer, in view with Start: the one thing to check first (UX P1-U1). */}
                      {sharesTargets ? (
                        <p className="text-muted-foreground">{sameTargetsText(program.name)}</p>
                      ) : null}
                    </div>
                  ) : null
                }
                action={
                  pending
                    ? PUT_ON_COPY.startPending
                    : onlyBack
                      ? keepLabel(ticked.length, program.name)
                      : startLabel(fresh.length, program.name)
                }
                inactive={!ticked.length || (needsDays && !pickedDays.length) || pending}
                onCancel={() => close(false)}
              />
            </div>
          )
        }
      >
        {check ? (
          <div className="flex flex-col gap-4">
            {checkLead ? <p className={`text-sm ${NAME_WRAP_CLASS}`}>{checkLead}</p> : null}
            <check.ui.WeightsToCheck weights={check.weights} changed={check.changed ?? NONE} />
            <p className="text-muted-foreground text-sm">{WEIGHTS_CHECK_COPY.toChange}</p>
            {check.ui.tooManyToKeep(check.weights) ? null : (
              <check.ui.WeightsConfirm
                confirmed={confirmed}
                onConfirmed={(yes) => setConfirmedKey(yes ? check.key : null)}
                pending={pending}
                grace={grace}
              />
            )}
          </div>
        ) : (
          <form
            id={FORM_ID}
            className="flex flex-col gap-4"
            onKeyDown={onFormKeyDown}
            onSubmit={(event) => {
              event.preventDefault();
              if (grace.within(event.timeStamp)) return;
              void start();
            }}
          >
            <p className="text-muted-foreground text-sm">
              {chooseDays ? DAYS_COPY.putOnIntro : PUT_ON_COPY.intro}
            </p>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">{PUT_ON_COPY.who}</legend>
              {program.candidates.map((c) => {
                const lastDay = lastDays.get(c.profilePublicId);
                const fixed = !offered(c);
                // Just put on (the refresh not landed yet): on it, as the data will say.
                const hint = held.has(c.profilePublicId)
                  ? PUT_ON_COPY.onIt
                  : c.on
                    ? lastDay
                      ? lastDayText(lastDay, program.today)
                      : PUT_ON_COPY.onIt
                    : c === fromDay
                      ? cameFromDayText()
                      : keepsText(c.keeps.filter((name) => name !== program.name));
                return (
                  <label
                    key={c.profilePublicId}
                    className={cn(
                      'flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2',
                      fixed && 'text-muted-foreground',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 aria-disabled:opacity-50"
                      checked={fixed || picked.has(c.profilePublicId)}
                      aria-disabled={fixed || pending || undefined}
                      // Its name is the person; what they keep is its description, read after.
                      aria-label={fixed ? candidateOnLabel(c.name, hint) : undefined}
                      aria-labelledby={fixed ? undefined : `${ids}-${c.profilePublicId}-name`}
                      aria-describedby={fixed ? undefined : `${ids}-${c.profilePublicId}`}
                      onChange={() => {
                        if (fixed || pending) return;
                        const next = new Set(picked);
                        if (next.has(c.profilePublicId)) next.delete(c.profilePublicId);
                        else next.add(c.profilePublicId);
                        setPicked(next);
                        setMessage('');
                        setDaysError(null);
                      }}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        id={`${ids}-${c.profilePublicId}-name`}
                        className={`font-medium ${NAME_WRAP_CLASS}`}
                      >
                        {c.name}
                      </span>
                      <span
                        id={`${ids}-${c.profilePublicId}`}
                        className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}
                      >
                        {hint}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            {askDays ? (
              <DaysFieldset
                idPrefix={`${ids}-days`}
                fieldsetRef={daysRef}
                legend={daysLegend(daysName)}
                days={days}
                onDays={(next) => {
                  setDays(next);
                  setDaysError(null);
                  setMessage('');
                }}
                rest={restDays}
                locked={pending}
                dayLabel={(d) => dayWorkoutsLabel(d, workoutsOnWeekday(program, d))}
                restLabel={dayRestLabel}
                error={daysError}
                hint={fresh.length > 1 ? DAYS_COPY.sameForAll : null}
              >
                {pickedDays.length ? (
                  <ul className={`flex flex-col gap-1 text-sm ${NAME_WRAP_CLASS}`}>
                    {pickedDays.map((d) => (
                      <li key={d}>
                        <span className="font-medium">{weekdayName(d, 'short')}</span>{' '}
                        {formatList(workoutsOnWeekday(program, d))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-sm">{DAYS_COPY.none}</p>
                )}
                {leftOut.length ? (
                  <p className={`text-sm ${NAME_WRAP_CLASS}`}>{leftOutText(daysName, leftOut)}</p>
                ) : null}
                {programDays.length ? (
                  // Kept mounted once every program day is picked, so focus is not lost (UX B1).
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 self-start whitespace-normal"
                    aria-disabled={allPicked || pending || undefined}
                    onClick={() => {
                      if (allPicked || pending) return;
                      setDays(new Set(programDays));
                      setDaysError(null);
                      setMessage('');
                    }}
                  >
                    {everyProgramDayLabel(programDays)}
                  </Button>
                ) : null}
              </DaysFieldset>
            ) : null}
            <fieldset className="flex flex-col gap-2" aria-describedby={effectId}>
              <legend className="mb-2 text-sm font-medium">{PUT_ON_COPY.starting}</legend>
              {/* Everyone ticked was taken off today: the day picked would be ignored (C15). */}
              {onlyBack ? (
                <p id={effectId} className="text-muted-foreground text-sm">
                  {PUT_ON_COPY.stayOnNoGap}
                </p>
              ) : null}
              {onlyBack
                ? null
                : (['today', 'tomorrow'] as const).map((option) => (
                    <label
                      key={option}
                      className="flex min-h-11 items-center gap-3 rounded-lg border px-3"
                    >
                      <input
                        type="radio"
                        name="put-on-from"
                        className="size-4 shrink-0 aria-disabled:opacity-50"
                        checked={when === option}
                        aria-disabled={pending || undefined}
                        onChange={() => {
                          if (!pending) setWhen(option);
                        }}
                      />
                      {fromText(option, option === 'today' ? program.today : tomorrow)}
                    </label>
                  ))}
              {onlyBack ? null : (
                <p id={effectId} className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}>
                  {askDays && !pickedDays.length
                    ? DAYS_COPY.pickToSee
                    : startEffectText(
                        when,
                        effectWorkouts,
                        effectWorkouts.length ? null : firstWorkoutDay(program, from, dayFilter),
                        notTheirDay,
                      )}
                  {back.length ? ` ${stayOnEitherWayText(back)}` : null}
                </p>
              )}
            </fieldset>
            {keeps.length ? (
              <div
                className={`text-muted-foreground flex flex-col gap-2 text-sm ${NAME_WRAP_CLASS}`}
              >
                {freshKeeps.length ? <p>{orderHintText(program.name)}</p> : null}
                {takeOffWired ? <p>{switchHintText(keeps)}</p> : null}
              </div>
            ) : null}
          </form>
        )}
      </Sheet>
    </>
  );
}
