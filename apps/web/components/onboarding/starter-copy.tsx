'use client';

import { PROGRAM_REFUSAL, type CopyStarterResult, type ProgramActions } from '@mat-plan/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { useAttempt } from '@/components/ui/use-attempt';
import { noteArrival } from '@/lib/arrival';
import { CTA_CLASS } from '@/lib/constants';
import { programPath } from '@/lib/program-routes';
import { cn } from '@/lib/utils';

import { ONBOARDING_COPY } from './onboarding-copy';

const COPY = ONBOARDING_COPY.starter;

export type StarterCopyProps = {
  clientId: string;
  copyStarter: NonNullable<ProgramActions['copyStarter']>;
  copyHref?: string;
  /** The starter's name, for the program page's arrival message. */
  programName: string;
};

/** What one `CopyStarterResult` does (lane O's plan § O-8's results table). Exported for the test. */
export type StarterOutcome =
  | { kind: 'open'; programPublicId: string }
  | { kind: 'have'; programPublicId: string }
  | { kind: 'refused'; text: string };

/**
 * - A first copy opens it: the program page takes the arrival message and focuses its Workouts
 *   heading (`program-screen.tsx`).
 * - `existed: true` is not a refusal (K11): the household has its copy already, made by another
 *   tap or device, and `programPublicId` is that copy.
 * - `limit_reached` names the household's programs; every other word, a lost response included,
 *   is "Couldn't copy it". The result is typed, not parsed, so no zod reaches here.
 */
export function starterOutcome(result: CopyStarterResult): StarterOutcome {
  if (result.ok) {
    const { programPublicId } = result;
    return result.existed ? { kind: 'have', programPublicId } : { kind: 'open', programPublicId };
  }
  return {
    kind: 'refused',
    text: result.reason === PROGRAM_REFUSAL.limit_reached ? COPY.full : COPY.failed,
  };
}

/**
 * **"Make an editable copy"** (O2; lane O's plan § O-8): the starter screen's one write.
 *
 * - **One `clientId` per mount**, minted by the composing page and held in a ref, so a retry after
 *   a lost response answers the first result rather than making a second copy.
 * - **One request per tap**: a ref guards the send. While pending the button is `aria-disabled`,
 *   not `disabled`, so focus stays on it; after a first copy it stays pending until the page changes.
 * - **Once the household is known to have a copy, "Open your copy" replaces the button in place**
 *   (the review's P1): a copy button that can only answer "you have one" is not an action. "You
 *   already have a copy" sits above it, as in the prototype, and focus moves to it, since the button
 *   it replaces is gone. ⚠️ **The line is part of the link's name, and is not a live region**: the
 *   focus move is what gets it heard, once. A live region beside it would say it a second time, and
 *   a description can go unheard (iOS VoiceOver reads one late, and a person can turn it off). This
 *   holds only while focus moves to the link in the render that shows the line.
 * - **A refusal** is a `role="alert"` line under the button, mounted from the start so its text is
 *   read when it arrives, and named by the button's `aria-describedby` while it shows. It takes its
 *   margin only when it has text; never hide it while empty, which would silence it.
 * - Both ways to the copy note the arrival (`lib/arrival.ts`) in their own words, so the program
 *   page says what happened and moves focus; the athlete joins that note in crossing 2 (board
 *   ruling `starter-athlete`).
 * - ⚠️ **A first copy's note is written as this screen leaves**, not before the push: the note lasts
 *   `ARRIVAL_MS`, and a slow connection can spend all of it before the page changes. An unmount's
 *   effect cleanups run before the next page's effects, so the program page still finds it. It is
 *   written however the screen is left, another page included, and only the copy's page takes it.
 *   Time spent on the route's loading frame, after this screen has gone, still counts.
 */
export function StarterCopy({ clientId, copyStarter, copyHref, programName }: StarterCopyProps) {
  const router = useRouter();
  const id = useId();
  const hintId = `${id}-hint`;
  const haveId = `${id}-have`;
  const openId = `${id}-open`;
  const refusalId = `${id}-refusal`;
  const sentId = useRef(clientId);
  const sending = useRef(false);
  const openRef = useRef<HTMLAnchorElement>(null);
  /** The first copy's arrival, held until this screen leaves. */
  const arrival = useRef<Parameters<typeof noteArrival> | null>(null);
  const { begin, isCurrent } = useAttempt();
  const [pending, setPending] = useState(false);
  const [have, setHave] = useState<string | null>(null);
  const [refusal, setRefusal] = useState('');

  const hrefOf = (programPublicId: string) => copyHref ?? programPath(programPublicId);

  useEffect(() => {
    if (have) openRef.current?.focus();
  }, [have]);

  useEffect(
    () => () => {
      if (arrival.current) noteArrival(...arrival.current);
    },
    [],
  );

  const onCopy = async () => {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setRefusal('');
    const mine = begin();
    let result: CopyStarterResult;
    try {
      result = await copyStarter({ clientId: sentId.current });
    } catch {
      // A lost response: the same `clientId` answers the first result if the copy landed.
      result = { ok: false, reason: PROGRAM_REFUSAL.retry };
    }
    if (!isCurrent(mine)) return;
    const outcome = starterOutcome(result);
    if (outcome.kind === 'open') {
      // Still sending: the button reads pending until the page changes.
      arrival.current = [outcome.programPublicId, COPY.copied(programName)];
      return router.push(hrefOf(outcome.programPublicId));
    }
    sending.current = false;
    setPending(false);
    if (outcome.kind === 'have') setHave(outcome.programPublicId);
    else setRefusal(outcome.text);
  };

  return (
    <div className="flex flex-col">
      <p id={hintId} className="text-muted-foreground text-sm">
        {COPY.copyHint}
      </p>
      {have ? (
        <>
          <p id={haveId} className="mt-2 text-sm">
            {ONBOARDING_COPY.alreadyHave}
          </p>
          <Button asChild className={cn(CTA_CLASS, 'mt-2')}>
            <Link
              ref={openRef}
              href={hrefOf(have)}
              onClick={() => noteArrival(have, COPY.opened)}
              aria-labelledby={`${haveId} ${openId}`}
            >
              <span id={openId}>{COPY.openCopy}</span>
            </Link>
          </Button>
        </>
      ) : (
        // `aria-disabled`, not `disabled`: a disabled button drops focus to <body> mid-copy.
        <Button
          type="button"
          onClick={onCopy}
          aria-disabled={pending || undefined}
          aria-describedby={refusal ? `${hintId} ${refusalId}` : hintId}
          className={cn(CTA_CLASS, 'mt-2')}
        >
          {pending ? COPY.copying : ONBOARDING_COPY.makeCopy}
        </Button>
      )}
      <p id={refusalId} role="alert" className="text-destructive text-sm not-empty:mt-2">
        {refusal}
      </p>
    </div>
  );
}
