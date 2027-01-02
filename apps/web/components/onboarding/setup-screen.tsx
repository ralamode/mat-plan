'use client';

import type { SetupActions, SetupResult } from '@mat-plan/shared';
import {
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_DEFAULT_NAME,
  HOUSEHOLD_NAME_MAX,
  SETUP_PUBLIC_REFUSAL,
} from '@mat-plan/shared/values';
import { unstable_isUnrecognizedActionError, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { NameField } from '@/components/ui/name-field';
import { focusField, isSameTap, useAttempt } from '@/components/ui/use-attempt';
import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  CHOICE_INPUT_CLASS,
  CTA_CLASS,
  INLINE_LINK_CLASS,
  MAIN_CONTENT_ID,
  NAME_WRAP_CLASS,
  PRIVACY_PATH,
} from '@/lib/constants';

import { fullLoad } from './full-load';
import { ONBOARDING_COPY } from './onboarding-copy';

const COPY = ONBOARDING_COPY.setup;

/**
 * Create's transition: the Button base's `transition-all` without `opacity`. Create is served
 * `disabled` (50%) and enabled at hydration; faded, it spent about 150 ms near half opacity, where
 * its text measured 4.36:1 against the 4.5:1 bar, and the preview's accessibility walk caught it
 * there now and then. Without opacity it steps from the dimmed served state straight to full, and to
 * 60% and back around a save. Its colours, focus ring and press nudge ease as on every other button.
 */
export const CREATE_TRANSITION =
  'transition-[color,background-color,border-color,outline-color,box-shadow,translate]';

export type SetupScreenProps = { clientId: string; actions: SetupActions };

/** Where a result sends the adult, or what the screen shows instead (§ O-6's results table). */
export type SetupOutcome =
  | { kind: 'route'; to: string }
  | { kind: 'reload'; to: string }
  | { kind: 'invalid' }
  | { kind: 'retry' };

/**
 * **What one `SetupResult` does** (lane O's plan, § O-6, by K13's table). Exported for the test.
 *
 * - Any `ok: true` routes by `existed` alone: a new household goes on to its first athlete; a member
 *   calling again (a second device) goes home, never to Add an athlete, so no duplicate is added.
 *   § Delta 4's reserved `joined` arrives later without a change here (and is routed as `existed`
 *   says until `INVITE-1` changes it, as `setupResultSchema`'s docblock records).
 * - `not_linked` is a full load home: `/p` renders its no-household branch, with its `<h1>` and
 *   Sign out. A soft navigation to the page already open can render this screen again, still
 *   mounted and still reading "Creating…", when the page finds the adult eligible once more.
 * - 🔴 **`not_found` is a full load** (`setup-shapes.ts`, `SETUP_PUBLIC_REFUSALS`): the `clientId` was
 *   another household's, so it must never be sent again. A soft navigation can keep this component
 *   mounted with the old id in its ref; a full load makes the server mint a new one. It is also the
 *   transport's no-session answer (ADR 0006), where the load sends a signed-out adult to sign in.
 * - `statement_outdated` is a full load too: this page has the old wording in its bundle, and only a
 *   load shows the new one, with the box unticked.
 * - An unknown word is `retry`: the result is typed, not parsed, so no zod reaches the client.
 */
export function setupOutcome(result: SetupResult): SetupOutcome {
  if (result.ok) return { kind: 'route', to: result.existed ? APP_HOME_PATH : ADD_ATHLETE_PATH };
  switch (result.reason) {
    case SETUP_PUBLIC_REFUSAL.not_linked:
    case SETUP_PUBLIC_REFUSAL.not_found:
    case SETUP_PUBLIC_REFUSAL.statement_outdated:
      return { kind: 'reload', to: APP_HOME_PATH };
    case SETUP_PUBLIC_REFUSAL.invalid:
      return { kind: 'invalid' };
    default:
      return { kind: 'retry' };
  }
}

/**
 * Failures in a row: the count changes the message's words each time. `atName`: one of them found the
 * adult typing in the name, so it shows under that field too, until the failure clears.
 * `outOfDate`: a deploy replaced this page's build, so no retry from it can land; only a load helps.
 */
type Failure = { tries: number; atName: boolean; outOfDate: boolean };

/** What the polite region says, keyed by one rising count so each new line is a new node. */
type Spoken = { key: number; text: string };

/**
 * Whether focus is still where the send left it, so moving it interrupts nobody. `from` is what had
 * focus at the send, which need not be the button (Safari does not focus a tapped one). `<body>` and
 * the shell's `<main>` count as nowhere: closing a phone's keyboard or tapping blank page lands there.
 */
function focusStayed(from: Element | null): boolean {
  const at = document.activeElement;
  return at === null || at === document.body || at === from || at.id === MAIN_CONTENT_ID;
}

/** Whether all of what has focus is on screen, give or take a pixel: layout lands on fractions. */
function focusOnScreen(): boolean {
  const at = document.activeElement?.getBoundingClientRect();
  return at !== undefined && at.top >= -1 && at.bottom <= window.innerHeight + 1;
}

/**
 * Shows the message to an adult who has moved on, without moving focus. Only while Create is on
 * screen: someone who scrolled away to read is not pulled back. What has focus is scrolled to last,
 * so at large text it stays in view when both do not fit, but only if all of it was in view before
 * the message was there (`keepFocus`): scrolling back to something already off screen, or half off
 * it, can take the page away from the message. So a control half in view may end up out of it.
 */
function revealMessage(
  message: HTMLElement | null,
  create: HTMLElement | null,
  keepFocus: boolean,
) {
  const at = create?.getBoundingClientRect();
  if (!at || at.bottom <= 0 || at.top >= window.innerHeight) return;
  message?.scrollIntoView?.({ block: 'nearest' });
  if (!keepFocus) return;
  const active = document.activeElement;
  if (active && active !== document.body && active !== message && active.id !== MAIN_CONTENT_ID) {
    active.scrollIntoView?.({ block: 'nearest' });
  }
}

/**
 * **Household setup** (Beta 1 spec O1, K13; lane O's plan § O-6): the privacy notice, the
 * household name and the adult's 13+ statement on one page, in the spec's order, then the existing Add an athlete page for the
 * first athlete. One screen, not a wizard: the notice is a few lines.
 *
 * - **One `clientId` per mount**, from the composing page, held in a ref and reused on every retry,
 *   so a setup that did land answers its first result again rather than making a second household.
 * - **The form posts nowhere before hydration.** `method="post"` and no `action`: the write takes an
 *   object, not FormData, so a tap before hydration only reloads the page, and the name never lands
 *   in a URL (`e2e/form-before-hydration.spec.ts` is the risk's precedent).
 * - **Create is served `disabled`, and enabled at hydration**, because that reload would put the
 *   default name back and clear the tick with nothing said. The native attribute, not
 *   `aria-disabled`: only it also stops Enter in the name field from submitting. It is enabled in the
 *   mount effect below, in one batch with what was typed, so Create never sends the default name in
 *   its place. `autoComplete="off"` on it, because Firefox restores a button's
 *   disabled state on a reload.
 * - **If the page is still not ready after ten seconds, a note below Create says so**, with a Reload
 *   that is a plain link: the scripts may never come, so the server's HTML holds it and CSS alone
 *   shows it (`late-note`, `globals.css`). Until then it has no height and is not on screen; a
 *   screen reader meets its sentence only as Create's description, from the start. 🔴 If it was
 *   showing when the page became ready, it turns invisible but keeps its height until the first
 *   send, or the links below it would move up under a finger reaching for Reload; focus on Reload
 *   goes to Create.
 * - **One request per tap**: a ref, not state, guards the send, so a double tap in one frame sends
 *   once. The button stays pending after a success or a load, until the route changes.
 * - The name is prefilled with `HOUSEHOLD_DEFAULT_NAME`, so a parent who does not care types nothing
 *   and nobody is invited to type a surname (PRIV-3 RC D8). An empty name is refused here, with no
 *   call; the schema refuses the rest (`invalid`).
 * - **The 13+ statement is ticked, never assumed**: served unticked, and Create without it makes no
 *   call and says why. That tick is the one tap setup asks for beyond Create, on purpose: a record of
 *   "tapped Create" would not be a tick. The wording beside the box and the version sent are read by
 *   the same const, so the record names what was on screen; the text is never sent.
 * - **What was typed or ticked before hydration is kept.** React keeps the DOM's value and `checked`
 *   when it hydrates while state starts from the defaults, so a mount effect copies them in (the add
 *   form's idiom, `td-unhydrated-refusal.md` D7); otherwise Create refuses a tick that is on screen,
 *   and the next render puts the default name back. 🔴 The box carries `autoComplete="off"`, which is
 *   load-bearing: without it Chromium and WebKit restore its tick on Back, and the mount effect would
 *   record a tick nobody made on this page. A page restored whole from the back-forward cache keeps
 *   its tick, which is the person's own, on this wording; a newer wording answers `statement_outdated`.
 * - **The box's refusal is on the page before focus reaches it**, so it is read with the box, the
 *   error before the hint. It has no `role`: the name's is the one alert. When the box already has
 *   focus (a phone does not move focus to a tapped button), focusing it reads nothing, so the polite
 *   region speaks the error instead.
 * - **A failed save says so below the button**, so that message never pushes the button down. Focus
 *   goes to it only if the adult has not moved on (`focusStayed`, and no edit since the send), and the
 *   page scrolls only as far as it takes to show it and its scroll margin (`Callout`'s, so its focus
 *   ring is not clipped). Otherwise focus stays put and a live region speaks the same words, never
 *   both. The message stays up while a retry is pending, and a repeat failure counts the tries, so
 *   its words change each time.
 * - **Someone who moved on still sees it.** Not typing: the page scrolls to the message if Create is
 *   on screen (`revealMessage`). Typing in the name: nothing scrolls, and a line under the field says
 *   it too, about the group, because a phone's keyboard can cover the message. 🔴 That line lasts
 *   as long as the failure, never only while the field has focus: tapping Create blurs the field, and
 *   a line that left then would move Create out from under the tap (its arrival moves Create down
 *   once). It has no role and the field is not marked invalid: the live region speaks, and the name
 *   is not what failed.
 * - **After a lost answer the group may exist**, so from then on no message says it was not created,
 *   a later typed `retry`'s included (one lost while the page is out of date is not counted).
 * - **It may exist under the name that was sent**, and a retry replays that
 *   first result, whatever name it sends. So the name stays editable, and while it differs from one
 *   sent with no answer, the message below Create says the group may keep that one. The replay takes
 *   whichever send landed, so every unanswered name but the one in the box is listed. The line under
 *   the field points to it for as long as it is there, whoever is typing: a phone's keyboard can
 *   cover the message, and Enter sends without passing it. Read out once after each failure, by the
 *   edit that brings it up. A typed `retry` made no group and says nothing about an earlier send, so
 *   it neither adds a name nor clears one. A refusal here clears the failure but not this, because the
 *   risk outlives it.
 * - **A tab left open across a deploy** sends an action id the new build does not know, so every
 *   retry fails the same way. Next names that error, and the message then says the page is out of
 *   date, with a Reload. Never a load by itself: it clears the name and the tick, so the message says
 *   so first and the person presses it. Reload ignores a tap in the moment it appears, because the
 *   scroll to the message can put it where Create was.
 *
 * Synchronous, with no server-only import: the preview's harness, a client component, imports it.
 */
export function SetupScreen({ clientId, actions }: SetupScreenProps) {
  const router = useRouter();
  const id = useId();
  const nameId = `${id}-name`;
  const statementHintId = `${id}-statement-hint`;
  const statementErrorId = `${id}-statement-error`;
  const privacyHeadingId = `${id}-privacy`;
  const failureId = `${id}-failure`;
  const notReadyId = `${id}-not-ready`;
  const sentId = useRef(clientId);
  const sending = useRef(false);
  const { begin, isCurrent } = useAttempt();
  const fieldRef = useRef<HTMLInputElement>(null);
  const statementRef = useRef<HTMLInputElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  // Whether the name or the tick changed since the send: `onSubmit` closes over the old values.
  const edited = useRef(false);
  // Whether the note about an earlier name was read out since the last failure (docblock).
  const noteSaid = useRef(false);
  // When the last failure was shown.
  const failedAt = useRef<number | undefined>(undefined);
  // False until hydration: Create is not usable before then (docblock).
  const [ready, setReady] = useState(false);
  // Whether the "not finished loading" note was on screen when the page became ready (docblock).
  const [noteHeld, setNoteHeld] = useState(false);
  const noteRef = useRef<HTMLDivElement>(null);
  const reloadHadFocus = useRef(false);
  const [name, setName] = useState<string>(HOUSEHOLD_DEFAULT_NAME);
  const [error, setError] = useState<string | null>(null);
  const [ticked, setTicked] = useState(false);
  // Its own state: only the box clears it, so typing a name never hides why Create refused.
  const [statementError, setStatementError] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [spoken, setSpoken] = useState<Spoken | null>(null);
  const [pending, setPending] = useState(false);
  // Names sent whose answer never came: any one of them may be the group's name already.
  const [unanswered, setUnanswered] = useState<readonly string[]>([]);

  useEffect(() => {
    // Before hydration, the DOM took what was typed or ticked and state did not (docblock).
    const typed = fieldRef.current?.value;
    if (typed !== undefined) setName((current) => (typed === current ? current : typed));
    const tickedBefore = statementRef.current?.checked;
    if (tickedBefore) setTicked(true);
    const note = noteRef.current;
    setNoteHeld(note !== null && note.offsetHeight > 0);
    reloadHadFocus.current = note?.contains(document.activeElement) ?? false;
    setReady(true);
  }, []);
  // Once Create is enabled, or it could not take the focus its hidden Reload is losing.
  useEffect(() => {
    if (ready && reloadHadFocus.current) createRef.current?.focus({ preventScroll: true });
  }, [ready]);

  // A refusal here is the problem now, not the last save. An out-of-date page still is one, and its
  // Reload is the only way on, so that failure stays.
  const clearFailure = () => setFailure((last) => (last?.outOfDate ? last : null));

  const say = (text: string) => setSpoken((last) => ({ key: (last?.key ?? 0) + 1, text }));

  /** The unanswered names that are not the name now in the box. */
  const otherNames = (names: readonly string[], inBox: string) =>
    names.filter((sent) => sent !== inBox.trim());
  const mayKeep = otherNames(unanswered, name);
  // `sent`: every unanswered name, passed in because the send that adds one speaks before state has it.
  const textFor = (failed: Failure | null, sent: readonly string[], inBox: string) => {
    if (failed?.outOfDate) return COPY.outOfDate;
    const others = otherNames(sent, inBox);
    if (others.length > 0) return COPY.mayExist(others, failed?.tries ?? 0);
    if (!failed) return '';
    if (sent.length > 0) return COPY.unsure(failed.tries);
    return failed.tries === 1 ? COPY.retry : COPY.retryAgain(failed.tries);
  };
  const messageText = textFor(failure, unanswered, name);
  const textAtName = () => {
    if (mayKeep.length > 0) return COPY.seeMessage;
    if (!failure?.atName) return null;
    if (failure.outOfDate) return COPY.seeMessage;
    if (unanswered.length > 0) return COPY.unsureAtName(failure.tries);
    return failure.tries === 1 ? COPY.retryAtName : COPY.retryAgainAtName(failure.tries);
  };
  const atNameText = textAtName();

  // Focus first, then the alert renders and is heard: no flush, so focus never cuts it off.
  const refuseName = () => {
    setError(COPY.nameInvalid);
    focusField(fieldRef.current);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    const trimmed = name.trim();
    // Both missing: both errors show, and focus goes to the first field.
    if (!trimmed) {
      setStatementError(!ticked);
      clearFailure();
      setSpoken(null);
      return refuseName();
    }
    if (!ticked) {
      const box = statementRef.current;
      const onBox = box !== null && document.activeElement === box;
      // Rendered before focus moves, so the box is read with its error (docblock).
      flushSync(() => {
        setStatementError(true);
        clearFailure();
        if (onBox) say(COPY.statementRequired);
        else setSpoken(null);
      });
      // Already focused, this moves nothing, but it still scrolls the box into view.
      return focusField(box);
    }
    setStatementError(false);
    setSpoken(null);
    sending.current = true;
    edited.current = false;
    const from = document.activeElement;
    setPending(true);
    setNoteHeld(false);
    const mine = begin();
    let result: SetupResult;
    let outOfDate = false;
    let names = unanswered;
    try {
      result = await actions.setupHousehold({
        clientId: sentId.current,
        name: trimmed,
        audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
      });
    } catch (error) {
      // Out of date until the server answers: a send lost meanwhile is taken as not run. After a
      // rollback it may have, which leaves out the note and says
      // "couldn't save" of a later typed `retry`.
      outOfDate = failure?.outOfDate || unstable_isUnrecognizedActionError(error);
      // An unknown action never ran; any other lost answer may have made the group with this name.
      if (!outOfDate && !names.includes(trimmed)) names = [...names, trimmed];
      // A lost response is a `retry`: the same `clientId` answers the first result if it landed.
      result = { ok: false, reason: SETUP_PUBLIC_REFUSAL.retry };
    }
    if (!isCurrent(mine)) return;
    const outcome = setupOutcome(result);
    if (outcome.kind !== 'retry') setFailure(null);
    switch (outcome.kind) {
      case 'route':
        // Still sending: the button reads pending until the page changes.
        return router.replace(outcome.to);
      case 'reload':
        return fullLoad(outcome.to);
      case 'invalid':
        sending.current = false;
        setPending(false);
        return refuseName();
      case 'retry': {
        sending.current = false;
        // Focusing the callout when it already has focus reads nothing out, so that is spoken too.
        const onCallout =
          calloutRef.current !== null && document.activeElement === calloutRef.current;
        const speak = edited.current || onCallout || !focusStayed(from);
        // Unchanged since the tap: a send is refused while one is in flight, and typing keeps it.
        const tries = (failure?.tries ?? 0) + 1;
        const typing = speak && document.activeElement === fieldRef.current;
        const atName = typing || (failure?.atName ?? false);
        const failed: Failure = { tries, atName, outOfDate };
        // The field's own value: the person may have typed since the send.
        const inBox = fieldRef.current?.value ?? trimmed;
        noteSaid.current = outOfDate || otherNames(names, inBox).length > 0;
        // Before the render: the message moves everything below Create down.
        const keepFocus = focusOnScreen();
        // Rendered at once, so the callout exists to focus and no keystroke lands between the
        // decision and the focus move. A frame callback ran before the render under CI load.
        flushSync(() => {
          setPending(false);
          setFailure(failed);
          setUnanswered(names);
          if (speak) say(textFor(failed, names, inBox));
        });
        failedAt.current = performance.now();
        if (!speak) {
          // Not a plain `focus()`: that may scroll further than showing the message needs, which
          // moves the button the adult is about to tap.
          calloutRef.current?.focus({ preventScroll: true });
          calloutRef.current?.scrollIntoView?.({ block: 'nearest' });
        } else if (!typing) {
          revealMessage(calloutRef.current, createRef.current, keepFocus);
        }
        return;
      }
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{COPY.heading}</h1>
        <p className="text-muted-foreground">{COPY.next}</p>
      </header>

      <section aria-labelledby={privacyHeadingId} className="flex flex-col gap-2">
        <h2 id={privacyHeadingId} className="text-xl font-semibold">
          {COPY.privacyHeading}
        </h2>
        {/* A list, so four facts are heard as four. `pl-5` keeps each bullet's lines aligned: at
            360px that leaves 308px of text, about one line more than plain paragraphs. */}
        <ul className="flex list-disc flex-col gap-2 pl-5">
          {COPY.privacy.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p>
          {/* A new tab: leaving this one would drop the typed name and the tick. */}
          <a href={PRIVACY_PATH} target="_blank" rel="noopener" className={INLINE_LINK_CLASS}>
            {COPY.privacyLink}
          </a>
        </p>
      </section>

      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-5">
        {/* Always here: a wrapper added on failure would remount the field and drop the cursor. */}
        <div className="flex flex-col gap-1">
          <NameField
            ref={fieldRef}
            id={nameId}
            label={COPY.nameLabel}
            hint={COPY.nameHint}
            value={name}
            max={HOUSEHOLD_NAME_MAX}
            autoCapitalize="words"
            enterKeyHint="go"
            onChange={(value) => {
              edited.current = true;
              setName(value);
              setError(null);
              const others = otherNames(unanswered, value);
              if (others.length > 0 && !noteSaid.current) {
                noteSaid.current = true;
                say(COPY.mayExist(others, 0));
              }
            }}
            error={error}
          />
          {atNameText ? (
            <p className="flex gap-1.5 text-sm">
              <span aria-hidden="true">⚠</span>
              <span>{atNameText}</span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base">
            <input
              ref={statementRef}
              type="checkbox"
              // Load-bearing: no browser restores a tick the person did not make here (docblock).
              autoComplete="off"
              checked={ticked}
              onChange={(event) => {
                edited.current = true;
                setTicked(event.target.checked);
                setStatementError(false);
                setSpoken(null);
              }}
              aria-required="true"
              aria-invalid={statementError || undefined}
              aria-describedby={
                statementError ? `${statementErrorId} ${statementHintId}` : statementHintId
              }
              className={`mt-0.5 ${CHOICE_INPUT_CLASS}`}
            />
            {AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text}
          </label>
          {/* Outside the label, so the box's name is the statement alone. */}
          <p id={statementHintId} className="text-muted-foreground ml-9 text-sm">
            {COPY.statementHint}
          </p>
          {statementError ? (
            <p id={statementErrorId} className="text-destructive ml-9 text-sm">
              {COPY.statementRequired}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col">
          {/* `aria-disabled`, not `disabled`: a disabled button drops focus to <body> mid-save. */}
          <Button
            ref={createRef}
            type="submit"
            disabled={!ready}
            // Spread: React passes it on, but its types know it on inputs only (docblock: Firefox).
            {...{ autoComplete: 'off' }}
            aria-disabled={pending || undefined}
            aria-describedby={!ready ? notReadyId : messageText && !pending ? failureId : undefined}
            className={`${CTA_CLASS} ${CREATE_TRANSITION}`}
          >
            {pending ? COPY.creating : COPY.create}
          </Button>
          {!ready || noteHeld ? (
            <div ref={noteRef} className={ready ? 'invisible' : 'late-note'}>
              <p id={notReadyId} className="pt-3 text-sm">
                {COPY.notReady}
              </p>
              {/* Not `next/link`: this is for a page whose scripts have not run. */}
              <a href={APP_HOME_PATH} className={INLINE_LINK_CLASS}>
                {COPY.reload}
              </a>
            </div>
          ) : null}
        </div>
        {messageText ? (
          <Callout
            ref={calloutRef}
            messageId={failureId}
            message={<span className={NAME_WRAP_CLASS}>{messageText}</span>}
          >
            {failure?.outOfDate ? (
              <Button
                type="button"
                variant="outline"
                className={CTA_CLASS}
                onClick={() => {
                  if (!isSameTap(failedAt.current, performance.now())) fullLoad(APP_HOME_PATH);
                }}
              >
                {COPY.reload}
              </Button>
            ) : null}
          </Callout>
        ) : null}
        <Announcer message={spoken?.text ?? ''} messageKey={spoken?.key} />
      </form>
    </section>
  );
}
