'use client';

import {
  foldName,
  PROFILE_KIND_LABELS,
  PROFILE_NAME_MAX,
  type ProfileKind,
} from '@mat-plan/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { renameAthleteAction } from '@/app/p/profile-actions';
import {
  ATHLETE_FORM_COPY,
  CHOICE_BUTTON_CLASS,
  INPUT_CLASS,
  NAME_ERROR_ID,
  NAME_WRAP_CLASS,
  FOCUS_TARGET_CLASS,
  NAV_LINK_CLASS,
  SAVING_LABEL,
} from '@/lib/constants';

import { INITIAL_ACTION_STATE, type ActionState } from '../action-state';
import {
  nameStillRefused,
  useArrivalFocus,
  useNameErrors,
  useNothingShown,
  useWarningEditedAway,
} from '../use-arrival-focus';

const NAME_INPUT_ID = 'athlete-name';
const STATUS_ID = `${NAME_INPUT_ID}-status`;

/**
 * Where a refusal puts focus, in order (`td-unhydrated-refusal.md` D4). ONE list for both moves:
 * the native `autofocus` on an answer that arrived before hydration, and the `[state]` effect after.
 * The four arms are mutually exclusive by construction: a stale answer carries no `duplicate` or
 * `fieldErrors`, a duplicate no `fieldErrors`, and only a page-level refusal sets `error`.
 */
function refusalFocusTarget(state: ActionState): 'stale' | 'duplicate' | 'name' | 'error' | null {
  if (state.stale) return 'stale';
  if (state.duplicate) return 'duplicate';
  if ((state.fieldErrors?.name?.length ?? 0) > 0) return 'name';
  if (state.error) return 'error';
  return null;
}

/**
 * The rename form (PROF-1 a-r). Colocated with its route, not in `components/` — islands live beside
 * the page they belong to (PROF-1 D9).
 *
 * ⚠️ **`RenameForm`, not `AthleteForm`, and a-1's add form will NOT import it.** It hard-wires
 * `renameAthleteAction`, carries a hidden `profileId`, and navigates from the client. a-1's add form
 * has no `profileId`, carries a `kind` radio and a `clientId`, and navigates by a SERVER
 * `redirect(…, RedirectType.replace)` (D6) — three differences in the parts that matter, so sharing
 * the component would mean parametrising all three. `ATHLETE_FORM_COPY` is the piece that really is
 * shared. Named for what it is, per AGENTS.md → File organization.
 *
 * ## Controlled, not uncontrolled — a correctness fix, not a preference
 *
 * `name` is React state (D7, UX1 B1). **React 19 resets an uncontrolled field when a form action
 * settles — including on `{ ok: false }`** (`write-path.md` → Traps, the uncontrolled-fields bullet), so an uncontrolled
 * input would EMPTY the name underneath its own "Enter a name." error, leaving the parent staring at
 * a blank field that says it is blank. `e2e/athletes.spec.ts` asserts the field keeps what was typed.
 *
 * ## Two things a review found, both stated here because the first version got them wrong
 *
 * 🔴 **1. `saved` is `state.ok`, NOT a `useOnActionSuccess` transition.** That hook seeds
 * `useState(state)`, so on the FIRST render `state === seen` and `onSuccess` never fires — which is
 * exactly the render a **no-JavaScript** submit produces (the server re-renders with the action's
 * result already in `useActionState`). The first version used the hook and claimed in this docblock
 * that a no-JS submit showed a visible "Name saved." line: **it rendered an empty `<p>`**. Reading
 * `state.ok` directly is correct in both modes — `useActionState` returns a fresh object per submit
 * and `ok` is only ever true after a real save.
 *
 * 🔴 **2. `?from=` is BUILT, and `history.length` alone was not a safe signal.** The first version
 * dropped the param on the grounds that one in-app entry exists today so the allowlist would have one
 * member — which answers what `from` POINTS AT and ignores what it SIGNALS: *that the parent arrived
 * from inside the app at all*. `window.history.length > 1` is true in almost every real phone tab
 * (Safari reuses tabs; a pasted link or a bookmark lands on top of whatever was there), so
 * `back()` would have ejected a parent who typed the URL — the case the comment called "the unsafe
 * direction" is the common one. With `from`: present ⇒ in-app ⇒ `back()` (no duplicate history
 * entry); absent ⇒ `replace(fallbackPath)`. PR b appends `SETTINGS_PATH` to the page's allowlist and
 * this island does not change.
 *
 * ## What the parent actually sees on success
 *
 * **With JavaScript:** they land back on the athlete's day page, whose `<h1>` is the new name. That
 * is the SIGHTED confirmation (UX round 2, U9: _"a pure rename's confirmation is the new `<h1>`"_).
 * ⚠️ A screen reader hears the page's TITLE on arrival, the day ("Today · Fri, Nov 20"), not the
 * `<h1>`: Next's route announcer reads `document.title`, and the title never holds the name (D8). It
 * is `aria-live="assertive"`, so it also pre-empts this polite region on the way out. **Without JavaScript:** no navigation, and the visible "Name saved." line plus the
 * re-rendered `<h1>` above it are the whole confirmation. The region is mounted in both states so a
 * screen reader hears the change rather than a region that appeared with its text already in it.
 */
export function RenameForm({
  profileId,
  name: initialName,
  kind,
  from,
  fallbackPath,
}: {
  profileId: string;
  /** The stored name, from the server. The field seeds from it and the parent edits from there. */
  name: string;
  /**
   * This athlete's kind. ⚠️ **Only used to gate the "both will show as" line** (a-1d-ren): a picker
   * tile shows name AND kind, so a Child and an Adult sharing a name are already distinguishable and
   * that advice would be false. Not rendered — the edit page shows the kind itself.
   */
  kind: ProfileKind;
  /** The allowlisted in-app referrer, or `null` when this page was reached from outside the app. */
  from: string | null;
  /** Where to go when there is no in-app referrer. The athlete's own day page. */
  fallbackPath: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(renameAthleteAction, INITIAL_ACTION_STATE);
  /**
   * Seeded from the FIRST state's echo when the page arrived with a refusal (D3), else the stored
   * name. On a client mount the first state is `INITIAL_ACTION_STATE`, so this is the stored name.
   */
  const [name, setName] = useState(() => state.typed?.name ?? initialName);
  /**
   * 🔴 **The name this form compares against (`seenName`, the stale-rename fix).** Captured ONCE, at
   * mount: from the first answer's echo when the page arrived with one (a `stale` answer's stored
   * name first, else the `seenName` the parent last submitted: D3), else from the stored name.
   * ⚠️ Never from the stored name on an arrived refusal: the field would hold the typed name while
   * this held a newer stored one, and a plain Save would overwrite it with no refusal. It advances ONLY on a `stale` answer, and a later `duplicate` answer
   * does not reset it. ⚠️ Never bound to the `name` prop: any server refresh (the time-zone sync, a
   * revalidate) would then advance it silently while the field keeps stale typing, and the next Save
   * would overwrite with no refusal. `write-path.md` records the invariant.
   */
  const [seenName, setSeenName] = useState(
    () => state.stale?.current ?? state.typed?.seenName ?? initialName,
  );
  /**
   * 🔴 **The stale refusal, LATCHED.** Set on a `stale` answer, kept across a field error or a
   * page-level refusal, and cleared only by `ok` or `duplicate`, which only Save anyway can produce
   * while it shows. Read off `state` alone it would unmount on, say, a blank-name field error, bring
   * the plain Save back with `seenName` already advanced, and let that Save overwrite without the
   * deliberate tap (the PR's correctness lens).
   *
   * ⚠️ **Only once the page has loaded.** Before that each answer mounts this form afresh, so the next
   * refusal drops this one and brings the plain Save back. After a field error that Save carries the
   * `seenName` last submitted: `''` after Enter, which can never overwrite, or the stored name after
   * Save anyway, the deliberate tap. After a page-level refusal the field starts from the stored name too.
   */
  const [stale, setStale] = useState<{ current: string } | null>(() => state.stale ?? null);
  const [answered, setAnswered] = useState(state);
  if (state !== answered) {
    // Adjusting state on a new answer, during render (React's documented pattern), not in an effect.
    setAnswered(state);
    if (state.stale) {
      setSeenName(state.stale.current);
      setStale(state.stale);
    } else if (state.ok || state.duplicate) {
      setStale(null);
    }
  }
  const nameRef = useRef<HTMLInputElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  const staleRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  /**
   * 🔴 **Shown only while the typed name still FOLDS to what the warning was issued for.** `state`
   * persists in `useActionState` until the next submit, so editing past the match would otherwise
   * leave a warning about somebody the parent has stopped typing — and, because the primary submit
   * is unmounted while it shows, a stale callout would also hold the Enter key hostage.
   */
  const duplicate =
    state.duplicate && foldName(name) === state.duplicate.folded ? state.duplicate : null;

  const duplicateMessageId = `${NAME_INPUT_ID}-duplicate`;
  const staleMessageId = `${NAME_INPUT_ID}-stale`;
  const errorMessageId = `${NAME_INPUT_ID}-page-error`;
  /**
   * "Both will show as X" is true only when the two tiles really would be identical — same spelling
   * AND same kind. `collapseWhitespace` is not needed here: `initialName` and the field both pass
   * through the same schema, and the comparison is against the STORED match name.
   */
  const showDisambiguation = Boolean(
    duplicate &&
    !duplicate.match.archived &&
    name.trim() === duplicate.match.name &&
    kind === duplicate.match.kind,
  );

  // Goes as soon as the name is corrected, not at the next save.
  const nameErrors = useNameErrors(state, name);
  const invalid = nameErrors !== null;

  // Below `duplicate`, `stale` and `invalid`: the spoken line lasts only while one of them, or the
  // page-level refusal, is on screen (`useArrivalFocus`'s `reasonShown`).
  const reasonShown = Boolean(duplicate || stale || invalid || state.error);
  const arrival = useArrivalFocus(state, ATHLETE_FORM_COPY.notSavedCheckMessage, reasonShown);
  const nothingShown = useNothingShown(state, pending, reasonShown);
  const { firstState: firstAnswer, settle: settleArrival, arrived: arrivedByPost } = arrival;
  /** The arrived refusal's target, for the native `autofocus` (D4); `null` on every later render. */
  const autoFocusOn = arrival.autoFocus ? refusalFocusTarget(state) : null;
  const warningEditedAway = useWarningEditedAway(nameRef, calloutRef, Boolean(duplicate));

  /**
   * 🔴 **The warning is APPENDED to the field's description, not merely rendered below it.** A
   * screen-reader user hears the callout once, on the focus move; the moment they Shift+Tab back
   * here to change the spelling — which is exactly what the advice asks of them — this association
   * is the only thing that still speaks. Shipped on the add form after a review found three
   * artifacts describing a wiring that no element actually had.
   *
   * Composed here rather than inline: an attribute list is no place for the reasoning, and a `//`
   * comment among JSX attributes is non-standard enough that `tsc` and `esbuild` disagree about it.
   */
  const describedBy =
    [
      invalid ? NAME_ERROR_ID : null,
      duplicate ? duplicateMessageId : null,
      stale ? staleMessageId : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  // Derived, never a transition — see the docblock. True on a no-JS re-render too.
  const saved = state.ok;
  /**
   * The name is locked from the tap on Save until the answer, and after a save until the page changes:
   * the page moves on with what was SENT, so a change typed then would be dropped without a word.
   * Save is disabled for as long, because Enter in a `readOnly` field still submits. Not on a save
   * the page ARRIVED with: the server cannot tell whether scripts will load, and without them nothing
   * navigates, so a locked form would be stuck. The gap that leaves: if they do load, the effect
   * below opens the next page, and a change typed by then is still lost.
   */
  const locked = pending || (saved && state !== firstAnswer);

  useEffect(() => {
    if (!saved) return;
    // `from` is the in-app signal; `history.length > 1` only says the TAB has history, which is
    // nearly always true. Both, or `replace` — `back()` must never be able to leave the app.
    // ⚠️ **And never after a form that arrived by POST** (D5): the browser's own submit pushed the
    // answer as a history entry, so `back()` would land on this same form, not where the parent
    // came from.
    if (from && window.history.length > 1 && !arrivedByPost) router.back();
    else router.replace(from ?? fallbackPath);
  }, [saved, from, router, fallbackPath, arrivedByPost]);

  useEffect(() => {
    // 🔴 A refusal returns focus to the thing that is wrong. `disabled={pending}` blurs the submit
    // button when it disables, so focus is on `<body>` by the time the alert renders: the next Tab
    // would start from the top of the document, past the error, and a screen-reader user would hear
    // the alert with no way back but a blind Tab hunt. D7 promised this (A11Y-2) and the first
    // version did not build it.
    //
    // 🔴 **Keyed on `[state]` ALONE, and it reads `state.duplicate` rather than the derived
    // `duplicate` above.** That derived value depends on TYPING, so a dependency on it would mean a
    // parent who backspaces "Ada B" back to "Ada " re-matches, the callout remounts, and focus is
    // yanked out of the field mid-edit — on a phone that also drops the keyboard under their thumb.
    // The add form documents the same rule for the same reason.
    //
    // The order is `refusalFocusTarget`'s. ⚠️ **The page-level refusal needs its own target, and the
    // add form's old fix did not transfer**: the callout has UNMOUNTED by the time that answer
    // arrives (the envelope carries no `duplicate`), so there is nothing to return to and focus
    // would sit on `<body>`.
    const which = refusalFocusTarget(state);
    // The name was corrected while the answer was on its way: its error is not shown, so there is
    // nothing to focus or point at.
    if (which === 'name' && !nameStillRefused(state, nameRef.current?.value ?? '')) return;
    const target =
      which === 'stale'
        ? staleRef.current
        : which === 'duplicate'
          ? calloutRef.current
          : which === 'name'
            ? nameRef.current
            : which === 'error'
              ? errorRef.current
              : null;
    // The answer this page ARRIVED with (D5): focus only if nothing else is, else a spoken line.
    // Unless the parent already edited the name past a duplicate before load: that warning is about
    // to unmount, so there is nothing to focus or point at (`useWarningEditedAway`).
    if (state !== firstAnswer) target?.focus();
    else if (!(state.duplicate && warningEditedAway(state.duplicate.folded))) {
      settleArrival(target);
    }
  }, [state, firstAnswer, settleArrival, warningEditedAway]);

  useEffect(() => {
    // D7: text typed BEFORE hydration is in the field's DOM but not in state, and the next
    // re-render would overwrite it. Copy it in once, at mount; equal values change nothing.
    const typed = nameRef.current?.value;
    if (typed !== undefined) setName((current) => (typed === current ? current : typed));
  }, []);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {/* 🔴 **The implicit-submission sentinel, FIRST in the form and before any other submit.**
          While the callout shows, the primary "Save name" is unmounted, so without this the
          callout's "Save anyway" — which carries the acknowledgement — becomes the form's DEFAULT
          button, and HTML activates the default on EVERY implicit submission: Enter in the field,
          Enter on a focused control, a soft keyboard's Go, an IME confirm. A parent fixing the name
          and pressing Go would silently save the collision they were being warned about.
          It carries NO `acknowledgedDuplicate`, so it re-posts the plain rename, the server re-warns
          and nothing is written. `hidden` already removes it from the a11y tree and the tab order;
          `aria-hidden` and `tabIndex` are belt-and-braces. A DISABLED default button blocks implicit
          submission outright, which is what `disabled={pending}` buys while one is in flight.
          ⚠️ jsdom implements no implicit submission, so only the e2e can prove the behaviour — the
          unit test pins the STRUCTURE (first submit, unacknowledged). `write-path.md` invariant 4. */}
      {duplicate ? (
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} disabled={pending}>
          {ATHLETE_FORM_COPY.save}
        </button>
      ) : stale ? (
        // The same sentinel for the stale refusal: Enter or Go posts an EMPTY `seenName`. No stored
        // name is ever blank, so the writer can only answer `stale` again (or `ok` with no write, on a
        // replay), on the first Enter and every one after it. Only "Save anyway" below carries the
        // stored name. ⚠️ An earlier version re-posted "the name before the refusal" and advanced it
        // on every answer, so a SECOND Enter carried the stored name and overwrote (the PR's UX lens).
        <button
          type="submit"
          hidden
          aria-hidden="true"
          tabIndex={-1}
          disabled={pending}
          name="seenName"
          value=""
        >
          {ATHLETE_FORM_COPY.save}
        </button>
      ) : null}

      <input type="hidden" name="profileId" value={profileId} readOnly />
      {/* While the stale refusal shows, `seenName` rides on the SUBMITTER (the sentinel, or Save
          anyway), as the acknowledgement does, so there is never a second value to collide with. */}
      {stale ? null : <input type="hidden" name="seenName" value={seenName} readOnly />}

      <div className="flex flex-col gap-2">
        <label htmlFor={NAME_INPUT_ID} className="text-sm font-medium">
          {ATHLETE_FORM_COPY.nameLabel}
        </label>
        {/* The phone-keyboard attributes (UX panel, U14):
              - `autoCapitalize="words"` — a name is capitalised; the default sentence-case gets the
                first word right and every later one wrong ("Mary ann").
              - `autoComplete="off"` — the prototype's own attribute. A name field is otherwise
                offered the DEVICE OWNER's name, which on a shared family phone is the wrong person.
              - `spellCheck={false}` — every name is a misspelling to a dictionary; the red underline
                says the input is wrong when it is not.
              - `enterKeyHint="go"` — this one-field form SUBMITS on the return key. "done" reads on
                iOS as "dismiss the keyboard", which is not what the key does here.
            `w-full` because `INPUT_CLASS` carries no width (U14) — unset, a text input is its
            browser-default ~20ch, narrower at 360px than the names it holds. */}
        <input
          ref={nameRef}
          id={NAME_INPUT_ID}
          autoFocus={autoFocusOn === 'name'}
          name="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          readOnly={locked}
          maxLength={PROFILE_NAME_MAX}
          autoCapitalize="words"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          required
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`${INPUT_CLASS} w-full`}
        />
        {/* `role="alert"`, not the Announcer: a refusal is something the parent must act on before
            the form will save, which is the one case allowed to interrupt. */}
        {nameErrors ? (
          <p id={NAME_ERROR_ID} role="alert" className="text-destructive text-sm">
            {nameErrors.join(' ')}
          </p>
        ) : null}
      </div>

      {duplicate ? (
        <Callout
          ref={calloutRef}
          autoFocus={autoFocusOn === 'duplicate'}
          messageId={duplicateMessageId}
          message={
            <>
              <span className={NAME_WRAP_CLASS}>
                {duplicate.match.archived
                  ? ATHLETE_FORM_COPY.renameDuplicateArchived(
                      duplicate.match.name,
                      PROFILE_KIND_LABELS[duplicate.match.kind],
                    )
                  : ATHLETE_FORM_COPY.renameDuplicateLive(
                      duplicate.match.name,
                      PROFILE_KIND_LABELS[duplicate.match.kind],
                    )}
              </span>
              {showDisambiguation ? (
                <>
                  {' '}
                  <span className={NAME_WRAP_CLASS}>
                    {ATHLETE_FORM_COPY.duplicateDisambiguate(duplicate.match.name)}
                  </span>
                </>
              ) : null}{' '}
              {/* 🔴 **The routes OUT, named with what they preserve.** One button is not a dead end,
                  but only if the alternatives are stated: the field is directly above, and going
                  back leaves this athlete's name exactly as it is — which is the reassuring fact a
                  parent needs and which the add form had no equivalent of. */}
              <span className={NAME_WRAP_CLASS}>
                {ATHLETE_FORM_COPY.renameDuplicateRoutes(initialName, showDisambiguation)}
              </span>
            </>
          }
        >
          {/* ONE choice, `outline`. "Save anyway" is the action that CREATES the ambiguity — the
              same class as the add form's "Add another", which U10 made secondary — so a filled
              primary as the only button on screen is what would produce the dead-end look.
              The acknowledgement rides on the SUBMITTER, so it exists only on the request this
              click produces and a stale value is impossible by construction. */}
          <Button
            type="submit"
            size="lg"
            variant="outline"
            disabled={pending}
            name="acknowledgedDuplicate"
            value={duplicate.folded}
            className={CHOICE_BUTTON_CLASS}
          >
            {ATHLETE_FORM_COPY.saveAnyway}
          </Button>
        </Callout>
      ) : null}

      {stale ? (
        <Callout
          ref={staleRef}
          autoFocus={autoFocusOn === 'stale'}
          messageId={staleMessageId}
          message={
            <span className={NAME_WRAP_CLASS}>{ATHLETE_FORM_COPY.renameStale(stale.current)}</span>
          }
        >
          {/* The overwrite, deliberately: outline and differently labelled from Save name, and it
              carries the stored name as `seenName`, so it applies only if that is still stored. */}
          <Button
            type="submit"
            size="lg"
            variant="outline"
            disabled={pending}
            name="seenName"
            value={stale.current}
            className={CHOICE_BUTTON_CLASS}
          >
            {ATHLETE_FORM_COPY.saveAnyway}
          </Button>
        </Callout>
      ) : null}

      <div className="flex flex-col gap-3">
        {/* `w-fit`, following the prototype (`index.html:2164`, `style="width:fit-content"`): a
            full-width primary button on a one-field form reads as the end of a long flow.
            🔴 **Hidden while the callout shows**, so "Save name" and "Save anyway" are never visible
            together — two near-identical submits is the state a parent misreads, and leaving this
            one mounted would also put it in the Enter-key path beside the sentinel. */}
        {duplicate || stale ? null : (
          <Button
            type="submit"
            size="lg"
            disabled={locked}
            aria-describedby={STATUS_ID}
            className="w-fit text-base"
          >
            {pending ? SAVING_LABEL : ATHLETE_FORM_COPY.save}
          </Button>
        )}

        {/* Mounted in BOTH states with `message=''` until there is one — a live region that mounts
            together with its text is never announced. VISIBLE, because without JavaScript this line
            is the confirmation a sighted parent gets; with JavaScript the day page's `<h1>` is.
            ⚠️ **No `empty:hidden`, and that is the point of this comment.** It was here until
            2026-11-08, and `:empty` → `display:none` takes the region OUT of the accessibility tree
            while it is silent — so when the text arrives the region re-enters *with* its text, which
            is precisely the never-announced case the comment above describes. `announcer.tsx` rule 3
            now states it. Reserving the line also removes the layout shift the hidden version caused
            when the message appeared. */}
        {/* One region, three writers: "Name saved." on a success, the arrival line (D5) while the
            answer the page arrived with is still the current one, or a refusal with nothing left to
            show. Not muted: that last one is the only sign that nothing was saved. */}
        <Announcer
          id={STATUS_ID}
          message={
            saved
              ? ATHLETE_FORM_COPY.saved
              : arrival.line || (nothingShown ? ATHLETE_FORM_COPY.notSavedTapAgain : '')
          }
          className="min-h-5 text-sm"
        />

        {/* The page-level refusal — no session, rate-limited, or no such athlete. Separate from the
            field error above: there is nothing in the form to correct, so it gets a way out rather
            than an `aria-invalid` on an input that is fine. */}
        {state.error ? (
          // `tabIndex={-1}` so the effect above can move focus here: the callout has unmounted by
          // now, so there is nothing else to return to and focus would otherwise sit on `<body>`.
          // Named only while it is the arrival's target: the add form's error wrapper says why.
          <div
            ref={errorRef}
            tabIndex={-1}
            autoFocus={autoFocusOn === 'error'}
            role={autoFocusOn === 'error' ? 'group' : undefined}
            aria-labelledby={autoFocusOn === 'error' ? errorMessageId : undefined}
            className={`${FOCUS_TARGET_CLASS} flex flex-col gap-1`}
          >
            <p id={errorMessageId} role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
            <Link href={fallbackPath} className={NAV_LINK_CLASS}>
              ← Back
            </Link>
          </div>
        ) : null}
      </div>
    </form>
  );
}
