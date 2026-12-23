'use client';

import type { SetupActions, SetupResult } from '@mat-plan/shared';
import {
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_DEFAULT_NAME,
  HOUSEHOLD_NAME_MAX,
  SETUP_PUBLIC_REFUSAL,
} from '@mat-plan/shared/values';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { NameField } from '@/components/ui/name-field';
import { focusField, useAttempt } from '@/components/ui/use-attempt';
import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  CTA_CLASS,
  INLINE_LINK_CLASS,
  NOTICE_CLASS,
  PRIVACY_LINK_LABEL,
  PRIVACY_PATH,
} from '@/lib/constants';

import { fullLoad } from './full-load';
import { ONBOARDING_COPY } from './onboarding-copy';

const COPY = ONBOARDING_COPY.setup;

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
 * **Household setup** (Beta 1 spec O1, K13; lane O's plan § O-6): the privacy notice, the
 * household name and the adult's 13+ statement on one page, in the spec's order, then the existing Add an athlete page for the
 * first athlete. One screen, not a wizard: the notice is three lines.
 *
 * - **One `clientId` per mount**, from the composing page, held in a ref and reused on every retry,
 *   so a setup that did land answers its first result again rather than making a second household.
 * - **The form posts nowhere before hydration.** `method="post"` and no `action`: the write takes an
 *   object, not FormData, so a tap before hydration only reloads the page, and the name never lands
 *   in a URL (`e2e/form-before-hydration.spec.ts` is the risk's precedent).
 * - **One request per tap**: a ref, not state, guards the send, so a double tap in one frame sends
 *   once. The button stays pending after a success or a load, until the route changes.
 * - The name is prefilled with `HOUSEHOLD_DEFAULT_NAME`, so a parent who does not care types nothing
 *   and nobody is invited to type a surname (PRIV-3 RC D8). An empty name is refused here, with no
 *   call; the schema refuses the rest (`invalid`).
 * - **The 13+ statement is ticked, never assumed**: unticked on every mount, and Create without it
 *   makes no call and says why. That tick is the one tap setup asks for beyond Create, on purpose: a
 *   record of "tapped Create" would not be a tick. The wording beside the box and the version sent
 *   are read by the same const, so the record names what was on screen; the text is never sent. Its
 *   error has no `role`: focus lands on the box, which reads it, and the name's is the one alert.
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
  const sentId = useRef(clientId);
  const sending = useRef(false);
  const { begin, isCurrent } = useAttempt();
  const fieldRef = useRef<HTMLInputElement>(null);
  const statementRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLParagraphElement>(null);
  const [name, setName] = useState<string>(HOUSEHOLD_DEFAULT_NAME);
  const [error, setError] = useState<string | null>(null);
  const [ticked, setTicked] = useState(false);
  // Its own state: only the box clears it, so typing a name never hides why Create refused.
  const [statementError, setStatementError] = useState(false);
  const [failed, setFailed] = useState(false);
  // Counts retry answers; the effect below focuses the callout after the render that adds it. A
  // frame callback could run before that render, find no callout and focus nothing (it did, under
  // CI load). A counter rather than `failed`, so focus on a repeat retry does not rely on onSubmit
  // clearing `failed` first.
  const [retries, setRetries] = useState(0);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (retries > 0) retryRef.current?.focus();
  }, [retries]);

  const refuseName = () => {
    setError(COPY.nameInvalid);
    focusField(fieldRef.current);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    const trimmed = name.trim();
    setFailed(false);
    setStatementError(!ticked);
    // Both missing: both errors show, and focus goes to the first field.
    if (!trimmed) return refuseName();
    if (!ticked) return focusField(statementRef.current);
    sending.current = true;
    setPending(true);
    const mine = begin();
    let result: SetupResult;
    try {
      result = await actions.setupHousehold({
        clientId: sentId.current,
        name: trimmed,
        audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
      });
    } catch {
      // A lost response is a `retry`: the same `clientId` answers the first result if it landed.
      result = { ok: false, reason: SETUP_PUBLIC_REFUSAL.retry };
    }
    if (!isCurrent(mine)) return;
    const outcome = setupOutcome(result);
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
      case 'retry':
        sending.current = false;
        setPending(false);
        setFailed(true);
        setRetries((count) => count + 1);
        return;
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
        {COPY.privacy.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p>
          <Link href={PRIVACY_PATH} className={INLINE_LINK_CLASS}>
            {PRIVACY_LINK_LABEL}
          </Link>
        </p>
      </section>

      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-5">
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
            setName(value);
            setError(null);
          }}
          error={error}
        />
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-base">
            <input
              ref={statementRef}
              type="checkbox"
              checked={ticked}
              onChange={(event) => {
                setTicked(event.target.checked);
                setStatementError(false);
              }}
              aria-required="true"
              aria-invalid={statementError || undefined}
              aria-describedby={
                statementError ? `${statementHintId} ${statementErrorId}` : statementHintId
              }
              className="mt-0.5 size-6 shrink-0 accent-current"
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
        {failed ? (
          <p ref={retryRef} tabIndex={-1} className={`${NOTICE_CLASS} outline-none`}>
            {COPY.retry}
          </p>
        ) : null}
        {/* `aria-disabled`, not `disabled`: a disabled button drops focus to <body> mid-save. */}
        <Button type="submit" aria-disabled={pending || undefined} className={CTA_CLASS}>
          {pending ? COPY.creating : COPY.create}
        </Button>
      </form>
    </section>
  );
}
