'use client';

import { PROGRAM_REFUSAL, type CopyStarterResult, type ProgramActions } from '@mat-plan/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { COPY_COPY } from '@/components/program-builder/builder-text';
import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { useAttempt } from '@/components/ui/use-attempt';
import { noteArrival } from '@/lib/arrival';
import { CTA_CLASS, INLINE_LINK_CLASS } from '@/lib/constants';
import { programPath } from '@/lib/program-routes';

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
 *   is the builder's "Couldn't copy it". The result is typed, not parsed, so no zod reaches here.
 */
export function starterOutcome(result: CopyStarterResult): StarterOutcome {
  if (result.ok) {
    const { programPublicId } = result;
    return result.existed ? { kind: 'have', programPublicId } : { kind: 'open', programPublicId };
  }
  return {
    kind: 'refused',
    text: result.reason === PROGRAM_REFUSAL.limit_reached ? COPY.full : COPY_COPY.failed,
  };
}

/**
 * **"Make an editable copy"** (O2; lane O's plan § O-8): the starter screen's one write.
 *
 * - **One `clientId` per mount**, minted by the composing page and held in a ref, so a retry after
 *   a lost response answers the first result rather than making a second copy.
 * - **One request per tap**: a ref guards the send. While pending the button is `aria-disabled`,
 *   not `disabled`, so focus stays on it; after a first copy it stays pending until the page changes.
 * - **"You already have a copy"** is read by an `Announcer` mounted from the start, and is the
 *   button's description too (`aria-describedby`), with "Open your copy" beside it.
 * - **A refusal** is a `role="alert"` line beside the button, mounted from the start so its text is
 *   read when it arrives.
 * - Both ways to the copy note the arrival (`lib/arrival.ts`), so the program page says what
 *   happened and moves focus; the athlete joins that note in crossing 2 (board ruling
 *   `starter-athlete`).
 */
export function StarterCopy({ clientId, copyStarter, copyHref, programName }: StarterCopyProps) {
  const router = useRouter();
  const id = useId();
  const hintId = `${id}-hint`;
  const haveId = `${id}-have`;
  const sentId = useRef(clientId);
  const sending = useRef(false);
  const { begin, isCurrent } = useAttempt();
  const [pending, setPending] = useState(false);
  const [have, setHave] = useState<string | null>(null);
  const [haveKey, setHaveKey] = useState(0);
  const [refusal, setRefusal] = useState('');

  const hrefOf = (programPublicId: string) => copyHref ?? programPath(programPublicId);
  const arrive = (programPublicId: string) =>
    noteArrival(programPublicId, COPY.copied(programName));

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
      arrive(outcome.programPublicId);
      return router.push(hrefOf(outcome.programPublicId));
    }
    sending.current = false;
    setPending(false);
    if (outcome.kind === 'have') {
      setHave(outcome.programPublicId);
      setHaveKey((key) => key + 1);
    } else {
      setRefusal(outcome.text);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <p id={hintId} className="text-muted-foreground text-sm">
        {COPY.copyHint}
      </p>
      {/* `aria-disabled`, not `disabled`: a disabled button drops focus to <body> mid-copy. */}
      <Button
        type="button"
        onClick={onCopy}
        aria-disabled={pending || undefined}
        aria-describedby={have ? `${hintId} ${haveId}` : hintId}
        className={CTA_CLASS}
      >
        {pending ? COPY.copying : ONBOARDING_COPY.makeCopy}
      </Button>
      <p role="alert" className="text-destructive text-sm">
        {refusal}
      </p>
      <Announcer
        id={haveId}
        className="text-sm"
        message={have ? ONBOARDING_COPY.alreadyHave : ''}
        messageKey={haveKey}
      />
      {have ? (
        <p>
          <Link href={hrefOf(have)} onClick={() => arrive(have)} className={INLINE_LINK_CLASS}>
            {COPY.openCopy}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
