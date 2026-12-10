'use client';
// pending-screen: setup

import type { SetupActions, SetupResult } from '@mat-plan/shared';
import {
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
  PRIVACY_PATH,
  SIGN_IN_COPY,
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
 * - `not_linked` is a navigation home: `/p` renders its no-household branch, with its `<h1>` and
 *   Sign out, and Next's route announcer reads the title.
 * - 🔴 **`not_found` is a full load** (`setup-shapes.ts`, `SETUP_PUBLIC_REFUSALS`): the `clientId` was
 *   another household's, so it must never be sent again. A soft navigation can keep this component
 *   mounted with the old id in its ref; a full load makes the server mint a new one. It is also the
 *   transport's no-session answer (ADR 0006), where the load sends a signed-out adult to sign in.
 * - An unknown word is `retry`: the result is typed, not parsed, so no zod reaches the client.
 */
export function setupOutcome(result: SetupResult): SetupOutcome {
  if (result.ok) return { kind: 'route', to: result.existed ? APP_HOME_PATH : ADD_ATHLETE_PATH };
  switch (result.reason) {
    case SETUP_PUBLIC_REFUSAL.not_linked:
      return { kind: 'route', to: APP_HOME_PATH };
    case SETUP_PUBLIC_REFUSAL.not_found:
      return { kind: 'reload', to: APP_HOME_PATH };
    case SETUP_PUBLIC_REFUSAL.invalid:
      return { kind: 'invalid' };
    default:
      return { kind: 'retry' };
  }
}

/**
 * **Household setup** (Beta 1 spec O1, K13; lane O's plan § O-6): the privacy notice and the
 * household name on one page, in the spec's order, then the existing Add an athlete page for the
 * first athlete. One screen, not a wizard: the notice is three lines.
 *
 * - **One `clientId` per mount**, from the composing page, held in a ref and reused on every retry,
 *   so a setup that did land answers its first result again rather than making a second household.
 * - **The form posts nowhere before hydration.** `method="post"` and no `action`: the write takes an
 *   object, not FormData, so a tap before hydration only reloads the page, and the name never lands
 *   in a URL (`e2e/form-before-hydration.spec.ts` is the risk's precedent).
 * - **One request per tap**: a ref, not state, guards the send, so a double tap in one frame sends
 *   once. The button stays pending after a success or a load, until the route changes.
 * - The name is prefilled with `HOUSEHOLD_DEFAULT_NAME`, so a parent who does not care submits with
 *   one tap and nobody is invited to type a surname (PRIV-3 RC D8). An empty name is refused here,
 *   with no call; the schema refuses the rest (`invalid`).
 *
 * Synchronous, with no server-only import: the preview's harness, a client component, imports it.
 */
export function SetupScreen({ clientId, actions }: SetupScreenProps) {
  const router = useRouter();
  const id = useId();
  const nameId = `${id}-name`;
  const privacyHeadingId = `${id}-privacy`;
  const sentId = useRef(clientId);
  const sending = useRef(false);
  const { begin, isCurrent } = useAttempt();
  const fieldRef = useRef<HTMLInputElement>(null);
  const retryRef = useRef<HTMLParagraphElement>(null);
  const [name, setName] = useState<string>(HOUSEHOLD_DEFAULT_NAME);
  const [error, setError] = useState<string | null>(null);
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

  const refuse = () => {
    setError(COPY.nameInvalid);
    focusField(fieldRef.current);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    const trimmed = name.trim();
    setFailed(false);
    if (!trimmed) return refuse();
    sending.current = true;
    setPending(true);
    const mine = begin();
    let result: SetupResult;
    try {
      result = await actions.setupHousehold({ clientId: sentId.current, name: trimmed });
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
        return refuse();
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
            {SIGN_IN_COPY.privacyLink}
          </Link>
        </p>
      </section>

      <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3">
        <NameField
          ref={fieldRef}
          id={nameId}
          label={COPY.nameLabel}
          hint={COPY.nameHint}
          value={name}
          max={HOUSEHOLD_NAME_MAX}
          autoCapitalize="words"
          onChange={(value) => {
            setName(value);
            setError(null);
          }}
          error={error}
        />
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
