'use client';

import type { CheckProgramWeight } from '@mat-plan/shared';
import { KEPT_WEIGHTS_FIELD, keptWeightsToForm } from '@mat-plan/shared/program/kept-weights-form';
import { keptProgramWeight, PROFILE_KIND_STANDALONE_LABELS } from '@mat-plan/shared/values';
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useRef, useState } from 'react';

import { archiveAthleteAction, restoreAthleteAction } from '@/app/p/profile-actions';
import { useOnActionSuccess } from '@/app/p/[profileId]/use-on-action-success';
import { LOADING_ANNOUNCE_DELAY_MS } from '@/components/layout/loading-announcer';
import { ExportControl } from '@/components/profiles/export-control';
import { UndoLine } from '@/components/undo-line';
import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { athleteRowId, RESTORE_CHECK_COPY } from '@/components/weights-check/restore-check-text';
import { holdRepeat, useSureGrace } from '@/components/weights-check/sure-grace';
import {
  ANNOUNCE_AFTER_FOCUS_MS,
  ATHLETE_FORM_COPY,
  athleteEditPath,
  exportCsvLabelFor,
  FOCUS_TARGET_CLASS,
  NAME_WRAP_CLASS,
  NO_ATHLETE_SAVE,
  RATE_LIMITED,
  SETTINGS_COPY,
  SETTINGS_PATH,
  UNDO_BUTTON_ATTR,
  UNDO_LABEL,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

import { INITIAL_ACTION_STATE, type ActionState } from '@/app/p/[profileId]/action-state';

import { loadRestoreCheck, type RestoreCheckUi } from './load-restore-check';

import type { HouseholdAthleteDTO } from '@/lib/dal/profiles';

const RESULT_MESSAGE_ID = 'athlete-result';
const ARCHIVE_HELP_ID = 'archive-help';
/** The focus sentinel for "the Undo button", which has no stable id of its own. */
const UNDO_FOCUS = 'undo';
const restoreButtonId = (publicId: string) => `restore-${publicId}`;
const checkHeadingId = (publicId: string) => `restore-check-${publicId}`;

/** "Check, nothing is kept yet": what every Restore button sends first. Undo sends no list at all. */
const NOTHING_KEPT = keptWeightsToForm([]);

/** A wait shorter than this shows no line, so a quick answer doesn't flash one. */
const WAIT_SHOWN_AFTER_MS = 400;

/** `Sent`'s error when the weight check's code didn't load, so nothing was sent. */
const NOT_LOADED = 'not-loaded';

/** One Restore: whose, and the weights kept. `kept` is `null` for Undo, which never asks. */
type Ask = {
  id: string;
  kept: string | null;
  /** The answer the page arrived with: load what shows it, and send nothing. */
  arrived?: ActionState;
};

/** One restore's answer, and what it answered: the server's envelope names no athlete on a refusal. */
type Sent = Ask & { ui: RestoreCheckUi | null; answer: ActionState };

/**
 * Restore, as sent from the hydrated page. A dropped connection is an answer too: it is said in the
 * athlete's row, with their open list and its tick kept, not thrown to the error page.
 *
 * 🔴 **The weight check loads first.** If it can't, nothing is sent and nobody is restored.
 */
async function sendRestore(_prev: Sent | null, ask: Ask): Promise<Sent> {
  const { id, kept, arrived } = ask;
  let ui: RestoreCheckUi | null = null;
  if (kept !== null) {
    try {
      ui = await loadRestoreCheck();
    } catch {
      return { ...ask, ui, answer: { ok: false, error: NOT_LOADED } };
    }
  }
  if (arrived) return { ...ask, ui, answer: arrived };
  const data = new FormData();
  data.set('profileId', id);
  if (kept !== null) data.set(KEPT_WEIGHTS_FIELD, kept);
  try {
    return { ...ask, ui, answer: await restoreAthleteAction(INITIAL_ACTION_STATE, data) };
  } catch {
    return { ...ask, ui, answer: { ok: false, error: NO_ATHLETE_SAVE } };
  }
}

/** Why a restore failed, naming the athlete, except for the rate limit's own words. */
const failureText = (error: string, name: string) =>
  error === RATE_LIMITED
    ? RATE_LIMITED
    : error === NOT_LOADED
      ? RESTORE_CHECK_COPY.loadFailed(name)
      : ATHLETE_FORM_COPY.restoreFailed(name);

/** The weights one athlete's Restore was answered with. */
type Check = {
  id: string;
  weights: readonly CheckProgramWeight[];
  /** Rows changed since the list before, on a second answer; `null` on the first. */
  changed: ReadonlySet<string> | null;
  /** What shows them; `null` while it loads for a check the page arrived with. */
  ui: RestoreCheckUi | null;
};

/** A check the page arrived with: a Restore sent before the script loaded. Its entries name who. */
function arrivedCheck({ checkWeights }: ActionState): Check | null {
  const id = checkWeights?.[0]?.athletes[0]?.profilePublicId;
  return id ? { id, weights: checkWeights!, changed: null, ui: null } : null;
}

/**
 * One form + one submit, for the two id-only actions (PROF-1 b).
 *
 * 🔴 **Archive and Restore were nine near-verbatim lines apart**, differing in the action, two copy
 * strings and one `aria-describedby`. `V1-9b`'s delete and restore would have made that four copies,
 * which is the shape the maintainer's N4 rule names.
 *
 * ⚠️ **`onSubmit` + `preventDefault` is the real guard; `aria-disabled` alone was theatre.** The
 * first version put `aria-disabled` on a `type="submit"` inside a `<form action={…}>` and claimed a
 * double tap was prevented. It is not: `aria-disabled` does not stop a native submit, so two actions
 * dispatched — and a screen reader was told "dimmed" about a control that still fired, which is worse
 * than no attribute at all. Both writers are idempotent, so nothing broke; the claim was the defect.
 *
 * `onSend` is Restore's: once hydrated the island sends it (`sendRestore`). Before that, `action` is
 * the browser's own POST, with the same fields.
 */
function IdActionButton({
  action,
  profileId,
  label,
  ariaLabel,
  describedBy,
  pending,
  held,
  kept,
  onSend,
  buttonId,
}: {
  action: (formData: FormData) => void;
  profileId: string;
  label: string;
  ariaLabel: string;
  describedBy?: string;
  pending: boolean;
  /** A tap at this time is a double tap's second half (`useSureGrace`). */
  held: (at: number) => boolean;
  /** Restore's list of kept weights (`KEPT_WEIGHTS_FIELD`). */
  kept?: string;
  onSend?: () => void;
  buttonId?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const ignored = pending || held(e.timeStamp);
        if (ignored || onSend) e.preventDefault();
        if (!ignored) onSend?.();
      }}
    >
      <input type="hidden" name="profileId" value={profileId} />
      {kept === undefined ? null : <input type="hidden" name={KEPT_WEIGHTS_FIELD} value={kept} />}
      <Button
        id={buttonId}
        type="submit"
        onKeyDown={holdRepeat}
        variant="outline"
        size="sm"
        className={PENDING_CLASS}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-disabled={pending || undefined}
      >
        {label}
      </Button>
    </form>
  );
}

/**
 * ONE row shape, a `controls` prop, and the 360px math done once (PROF-1 b).
 *
 * 🔴 **Why this is a component and not two near-identical blocks.** The Athletes and Archived
 * sections differ only in which buttons they carry, and the maintainer's N4 rule is explicit: a block
 * that appears twice gets parameterized at the second copy. The concrete payoff here is the width
 * math — two copies is how the 360px fix lands in one section and is missed in the other.
 *
 * ## The width math, at 360px
 *
 * `360 − px-4×2 = 328` in `<main>`, and the card's own `px-4` leaves **296px**. At `text-sm`/500,
 * Geist is ≈7.5px/char, and `Button size="sm"` adds ≈22px of padding and border:
 *
 * | Thing | ≈px |
 * | --- | --- |
 * | `Edit` | 52 |
 * | `Archive` / `Restore` | 74 |
 * | `↓ Export CSV` | 120 |
 * | a 40-char name at `text-base`/500 | **340 — wider than the card on its own** |
 *
 * So the row is **two stacked lines**, never one of four items. One row of
 * name + kind + Edit + Archive leaves `296 − 52 − 74 − 45 − 24 = 101px` for the name, which is four
 * lines of `wrap-anywhere` beside two 44px buttons floated by `items-center` — and **nothing in CI
 * sees it**: `scrollWidth` never grows, and the tap-target gate measures height.
 *
 * - The name and the kind are **one inline text run**, so the kind flows after the name instead of
 *   being a sibling flex item competing for width. `NAME_WRAP_CLASS` carries the `min-w-0` that lets
 *   a long name break at all.
 * - The controls sit on their own `flex-wrap` line, so at 200% text an item wraps **whole** rather
 *   than being clipped (`Restore` + `↓ Export CSV` ≈ 222px, which doubles past 296).
 */
function AthleteRow({
  athlete,
  controls,
  children,
}: {
  athlete: HouseholdAthleteDTO;
  controls: React.ReactNode;
  /** Under the controls: Restore's weight check, and why a restore failed. */
  children?: React.ReactNode;
}) {
  return (
    <li
      id={athleteRowId(athlete.id)}
      // Focusable only programmatically: restore moves focus here so a screen-reader user lands on
      // the athlete who came back rather than on `<body>`. It is not a tab stop.
      tabIndex={-1}
      className="focus-visible:ring-ring flex flex-col gap-2 rounded-lg border px-4 py-3 outline-none focus-visible:ring-3"
    >
      <p className={NAME_WRAP_CLASS}>
        <span className="font-medium">{athlete.name}</span>{' '}
        <span className="text-muted-foreground text-sm whitespace-nowrap">
          · {PROFILE_KIND_STANDALONE_LABELS[athlete.kind]}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">{controls}</div>
      {children}
    </li>
  );
}

/** A first Restore's wait: seen after a moment, and said (by the page's one live region) if long. */
function WaitLine({ text, onLong }: { text: string; onLong: (text: string) => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = setTimeout(() => setShown(true), WAIT_SHOWN_AFTER_MS);
    const say = setTimeout(() => onLong(text), LOADING_ANNOUNCE_DELAY_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(say);
    };
    // One wait, one line: `onLong` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return shown ? (
    <p className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>{text}</p>
  ) : null;
}

/**
 * Household settings' one interactive island (PROF-1 b).
 *
 * The server page owns the data and the headings; this owns the three things only a client can do:
 * the forms, the one live region, and focus.
 *
 * ## Focus is TRANSITION-driven, and the order is announce-AFTER-focus
 *
 * 🔴 **`useOnActionSuccess`'s shape, not a mount effect.** A mount effect fires on any remount — a
 * parent key change, a replayed pre-hydration submit — and cannot tell "this person just archived"
 * from "the island re-rendered". The repo already settled this
 * (`[profileId]/use-on-action-success.ts`); here the trigger is `useActionState`'s object identity.
 *
 * 🔴 **Focus first, then announce one frame later.** A synchronous focus change makes VoiceOver speak
 * the focused element and commonly suppresses or interleaves a pending `polite` region, so an
 * announcement set in the same commit as the focus move is the one most likely to be swallowed. The
 * approved prototype orders it the same way, with a ~60ms gap.
 *
 * ## Restore asks about the weights; Undo never does (chunk 9 plan P10, R20)
 *
 * Restore sends an empty kept list. An answer with `checkWeights` means **they are still archived**,
 * and `RestoreCheck` opens in their row; its code loads on the tap, before anything is sent
 * (`sendRestore`). One is open at a time, and an open one stays until another
 * answer replaces it, so a second Restore that fails costs nothing. Undo sends no list, which the
 * server doesn't check; opening that athlete's check withdraws it for good, since it has no timer.
 *
 * 🔴 **One grace for the whole island** (`useSureGrace`), after every answer to a Restore and whenever
 * a check opens or closes: the rows move under the finger, a wait invites a second tap, and neither
 * may land on another athlete's Restore or Archive.
 */
export function AthleteList({
  athletes,
  canArchive,
  canExport,
}: {
  athletes: HouseholdAthleteDTO[];
  /** `canArchiveAthletes` from the DAL — a boolean, never the role and never the scope. */
  canArchive: boolean;
  /** `canExportAthletes` from the DAL (FAM-1 export follow-up), the same kind of boolean. */
  canExport: boolean;
}) {
  const [archiveState, archive, archivePending] = useActionState(
    archiveAthleteAction,
    INITIAL_ACTION_STATE,
  );
  // Restore twice: the action itself for the browser's own POST, before the script loads, whose
  // answer this page then ARRIVES with; and `sendRestore` for every tap after that.
  const [arrivedState, restoreNatively] = useActionState(
    restoreAthleteAction,
    INITIAL_ACTION_STATE,
  );
  const [sent, send, restorePending] = useActionState(sendRestore, null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [firstCheck] = useState(() => arrivedCheck(arrivedState));
  const [check, setCheck] = useState(firstCheck);
  const [confirmed, setConfirmed] = useState(false);
  /** The answer whose failure "Keep archived" put away. */
  const [dismissed, setDismissed] = useState<typeof sent>(null);
  const grace = useSureGrace();

  const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
  const [result, setResult] = useState<{
    kind: 'archived' | 'restored';
    id: string;
    /** Their weight check has opened since: Undo, which doesn't ask, is withdrawn. */
    asked?: true;
  } | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    /** `null`: focus stays where it is. */
    id: string | null;
    n: number;
    /** Said after the focus. Absent: the result line. */
    say?: string;
    /** The rows moved, or a wait ended: a tap now is a double tap's second half. */
    moved?: true;
    /**
     * After a wait, focus moves only if it is still where that athlete's Restore left it. If not,
     * `text` is said in place of `say`.
     */
    elsewhere?: { athlete: string; text: string };
  } | null>(null);
  const focusOn = (
    id: string | null,
    more: Omit<NonNullable<typeof focusTarget>, 'id' | 'n'> = {},
  ) => setFocusTarget((f) => ({ id, n: (f?.n ?? 0) + 1, ...more }));
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? '';

  // 🔴 **The repo's hook, imported — not its body copied a fifth and sixth time.** The first version
  // of this island re-implemented `useOnActionSuccess`'s `seen`/identity-compare inline, twice, while
  // its own comment said "the repo already settled this". That hook's docblock exists *because* the
  // idiom had been copy-pasted four times; a reuse lens pointed out I had just made it six.
  useOnActionSuccess(archiveState, () => {
    if (!archiveState.savedId) return;
    setResult({ kind: 'archived', id: archiveState.savedId });
    // Restored elsewhere and archived again here: a check left from before is out of date.
    if (check?.id === archiveState.savedId) {
      setCheck(null);
      setConfirmed(false);
    }
    focusOn(UNDO_FOCUS);
  });
  // The hook's idiom, for an answer that has a third outcome: the weights to check first.
  const [seen, setSeen] = useState(sent);
  if (sent !== seen) {
    setSeen(sent);
    const { savedId, checkWeights } = sent?.answer ?? {};
    if (savedId) {
      setCheck(null);
      setResult({ kind: 'restored', id: savedId });
      focusOn(athleteRowId(savedId), {
        // Undo always moves: its button goes, and it waits for nothing but the save.
        elsewhere:
          sent?.kept === null
            ? undefined
            : { athlete: savedId, text: SETTINGS_COPY.restoredResult(nameOf(savedId)) },
        moved: true,
      });
    } else if (sent?.ui && checkWeights) {
      const { id, ui } = sent;
      const changed =
        check?.ui && check.id === id ? ui.changedRows(check.weights, checkWeights) : null;
      const say = ui.summaryOf(checkWeights);
      setCheck({ id, weights: checkWeights, changed, ui });
      setConfirmed(false);
      setResult((r) => (r?.id === id ? { ...r, asked: true } : r));
      focusOn(checkHeadingId(id), {
        say,
        elsewhere: {
          athlete: id,
          text: `${RESTORE_CHECK_COPY.heading(nameOf(id), changed !== null)} ${say}`,
        },
        moved: true,
      });
    } else if (check && !check.ui) {
      // The page arrived with a check that didn't load: put it away, so the next tap is a new Restore.
      setCheck(null);
      focusOn(restoreButtonId(check.id), {
        say: '',
        elsewhere: { athlete: check.id, text: '' },
        moved: true,
      });
    } else {
      // A failure: said by its own alert, and focus stays on the button that was tapped.
      focusOn(null, { say: '', moved: true });
    }
  }

  const pending = archivePending || restorePending;
  const failureId = useId();
  const waitId = useId();

  // Derived once, used by the effect AND the render. It was written out twice before.
  const resultMessage =
    result?.kind === 'archived'
      ? SETTINGS_COPY.archivedResult(nameOf(result.id))
      : result
        ? SETTINGS_COPY.restoredResult(nameOf(result.id))
        : '';

  // 🔴 **The refusal a person can actually hit, which the first version dropped on the floor.**
  // `enterMutation` returns `NO_ATHLETE_SAVE` when a session has lapsed — iOS evicting a backgrounded
  // settings tab is the ordinary way — and `RATE_LIMITED` under the mutation limiter. Neither needs a
  // crafted request. Without this the parent taps Restore on the gym floor, `pending` flips and
  // clears, and **nothing changes**: no text, no announcement, no focus. So they tap again, which the
  // limiter counts. `role="alert"` rather than the polite region, because there is something to act
  // on — and an alert MAY mount with its text, unlike `Announcer` (see its rule 1).
  //
  // A restore's failure is said in that athlete's row, where the tap was; Undo's, one the page
  // arrived with (it names nobody) and archive's are said here.
  const live = athletes.filter((a) => !a.archived);
  const archived = athletes.filter((a) => a.archived);
  const failure =
    sent?.answer.error && sent !== dismissed && !restorePending
      ? { id: sent.id, text: failureText(sent.answer.error, nameOf(sent.id)) }
      : null;
  const inRow = !!failure && sent?.kept !== null && archived.some((a) => a.id === failure.id);
  const error =
    (inRow ? null : failure?.text) ?? (sent ? null : arrivedState.error) ?? archiveState.error;

  // The page arrived with a check: focus its heading unless something else has it
  // (`use-arrival-focus.ts`'s rule, decided once; that file loads zod, which this page may not), and
  // load its lists. Nothing is sent.
  const arrivalSettled = useRef(false);
  useEffect(() => {
    if (!firstCheck || arrivalSettled.current) return;
    arrivalSettled.current = true;
    const active = document.activeElement;
    if (!active || active === document.body)
      document.getElementById(checkHeadingId(firstCheck.id))?.focus();
    startTransition(() => send({ id: firstCheck.id, kept: NOTHING_KEPT, arrived: arrivedState }));
  }, [firstCheck, arrivedState, send]);

  /** Restore, for the hydrated page. `kept` is `null` for Undo, which never asks. */
  function restore(id: string, kept: string | null) {
    // Undo has nothing to wait for but the save, so no row says it is checking.
    setSendingId(kept === null ? null : id);
    startTransition(() => send({ id, kept }));
  }

  function tapRestore(id: string) {
    if (check?.id !== id) return restore(id, NOTHING_KEPT);
    // Its list is open already: back to its top, unticked, so a double tap can't meet an active send.
    setConfirmed(false);
    focusOn(checkHeadingId(id), { say: '', moved: true });
  }

  function keepArchived() {
    if (!check) return;
    setCheck(null);
    if (sent?.id === check.id) setDismissed(sent);
    focusOn(restoreButtonId(check.id), { say: '', moved: true });
  }

  useEffect(() => {
    if (!focusTarget) return;
    // Focus SYNCHRONOUSLY…
    const { id, elsewhere } = focusTarget;
    const el =
      id === UNDO_FOCUS
        ? document.querySelector<HTMLElement>(`[${UNDO_BUTTON_ATTR}]`)
        : id === null
          ? null
          : document.getElementById(id);
    if (focusTarget.moved) grace.restart();
    const active = document.activeElement;
    // Safari doesn't focus a tapped button: it focuses the row around it.
    const left =
      elsewhere !== undefined &&
      !!active &&
      active !== document.body &&
      active.id !== restoreButtonId(elsewhere.athlete) &&
      active.id !== athleteRowId(elsewhere.athlete) &&
      !el?.closest('[role="group"]')?.contains(active);
    if (!left) {
      el?.focus();
      // A list opens under its heading: bring the heading up, not only into view at the bottom.
      if (check && id === checkHeadingId(check.id)) el?.scrollIntoView?.();
    }
    // …then let the region change land a frame later, so the focus speech does not swallow it.
    const t = setTimeout(
      () =>
        setAnnouncement({
          text: (left ? elsewhere.text : focusTarget.say) ?? resultMessage,
          key: focusTarget.n,
        }),
      ANNOUNCE_AFTER_FOCUS_MS,
    );
    return () => clearTimeout(t);
    // The TRANSITION is what should re-run this, not every render that recomputes the message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget]);

  return (
    <>
      {/* The ONE persistent live region for this page. ⚠️ Mounted unconditionally and with NO class
          that hides it while empty: `empty:hidden` resolves to `display:none`, which takes the region
          out of the accessibility tree and makes the next message silent (`announcer.tsx` rule 3 —
          added after a-r's rename form shipped exactly that bug). */}
      <Announcer message={announcement.text} messageKey={announcement.key} />

      {/* Between the heading and the first section, so Undo is the first stop after the way back, and on screen. */}
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <UndoLine
        message={resultMessage}
        messageId={RESULT_MESSAGE_ID}
        undoLabel={result ? SETTINGS_COPY.undoLabel(nameOf(result.id)) : UNDO_LABEL}
        pending={pending}
        onUndo={
          result?.kind === 'archived' && !result.asked
            ? () => {
                if (grace.within()) return;
                // Undo IS restore — the same writer and the same action, so a lost Undo line costs a
                // scroll to the Restore button, never a capability.
                restore(result.id, null);
              }
            : undefined
        }
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{SETTINGS_COPY.athletes}</h2>
        {/* PERMANENT, and above the controls it explains — not in the Archived empty state, which
            disappears the moment anyone is archived. For a member the same slot states why there is
            no Archive button, because that is where they look for it. */}
        <p id={ARCHIVE_HELP_ID} className="text-muted-foreground text-sm">
          {canArchive ? SETTINGS_COPY.archiveHelp : SETTINGS_COPY.ownerOnly}
        </p>
        <ul className="flex flex-col gap-2">
          {live.map((a) => (
            <AthleteRow
              key={a.id}
              athlete={a}
              controls={
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`${athleteEditPath(a.id)}?from=${SETTINGS_PATH}`}
                      aria-label={SETTINGS_COPY.editFor(a.name)}
                    >
                      {SETTINGS_COPY.edit}
                    </Link>
                  </Button>
                  {canArchive ? (
                    <IdActionButton
                      action={archive}
                      profileId={a.id}
                      label={SETTINGS_COPY.archive}
                      ariaLabel={SETTINGS_COPY.archiveFor(a.name)}
                      describedBy={ARCHIVE_HELP_ID}
                      pending={pending}
                      held={grace.within}
                    />
                  ) : null}
                </>
              }
            />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{SETTINGS_COPY.archived}</h2>
        {archived.length === 0 ? (
          <p className="text-muted-foreground text-sm">{SETTINGS_COPY.archivedEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {archived.map((a) => (
              <AthleteRow
                key={a.id}
                athlete={a}
                controls={
                  <>
                    {/* Restore is ANY member (decision M1) — no `canArchive` branch. */}
                    <IdActionButton
                      action={restoreNatively}
                      onSend={() => tapRestore(a.id)}
                      kept={NOTHING_KEPT}
                      profileId={a.id}
                      buttonId={restoreButtonId(a.id)}
                      label={SETTINGS_COPY.restore}
                      ariaLabel={SETTINGS_COPY.restoreFor(a.name)}
                      describedBy={inRow && failure?.id === a.id ? failureId : undefined}
                      pending={pending}
                      held={grace.within}
                    />
                    {/* Maintainer decision N3 (no history → the reason, never an EOCD-only zip) and
                        the FAM-1 export follow-up (only the owner sees either), in one component. */}
                    <ExportControl
                      profileId={a.id}
                      hasHistory={a.hasHistory}
                      canExport={canExport}
                      // SC 2.5.3: the accessible name must CONTAIN the visible text.
                      ariaLabel={exportCsvLabelFor(a.name)}
                      surface="settings"
                    />
                  </>
                }
              >
                {check?.id === a.id ? (
                  <div
                    role="group"
                    aria-labelledby={checkHeadingId(a.id)}
                    className="flex flex-col gap-4 border-t pt-3"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && !pending) keepArchived();
                    }}
                  >
                    {/* Here, not with the lists: it is there first when the page arrives with a check,
                        and keeps its focus when they load under it. */}
                    <h3
                      id={checkHeadingId(a.id)}
                      tabIndex={-1}
                      autoFocus={check === firstCheck}
                      aria-describedby={check.ui ? undefined : waitId}
                      className={cn(
                        'scroll-mt-4 rounded-sm text-base font-semibold',
                        NAME_WRAP_CLASS,
                        FOCUS_TARGET_CLASS,
                      )}
                    >
                      {RESTORE_CHECK_COPY.heading(a.name, check.changed !== null)}
                    </h3>
                    {check.ui ? (
                      <check.ui.RestoreCheck
                        weights={check.weights}
                        changed={check.changed}
                        name={a.name}
                        confirmed={confirmed}
                        onConfirmed={setConfirmed}
                        pending={pending}
                        sending={restorePending && sendingId === a.id}
                        grace={grace}
                        failureId={failureId}
                        onKeep={keepArchived}
                        onRestore={() =>
                          restore(a.id, keptWeightsToForm(check.weights.map(keptProgramWeight)))
                        }
                      />
                    ) : (
                      <p
                        id={waitId}
                        className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}
                      >
                        {RESTORE_CHECK_COPY.wait(a.name)}
                      </p>
                    )}
                  </div>
                ) : restorePending && sendingId === a.id ? (
                  <WaitLine
                    text={RESTORE_CHECK_COPY.wait(a.name)}
                    onLong={(text) => setAnnouncement((said) => ({ ...said, text }))}
                  />
                ) : null}
                {/* Last, so it moves nothing in the row: a retry is still under the same finger. */}
                {inRow && failure?.id === a.id ? (
                  <p
                    id={failureId}
                    role="alert"
                    className={cn('text-destructive text-sm', NAME_WRAP_CLASS)}
                  >
                    {failure.text}
                  </p>
                ) : null}
              </AthleteRow>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
