'use client';

import type { CheckProgramWeight } from '@mat-plan/shared';
import Link from 'next/link';
import { useId } from 'react';

import { RESTORE_CHECK_COPY } from '@/components/weights-check/restore-check-text';
import type { useSureGrace } from '@/components/weights-check/sure-grace';
import {
  tooManyToKeep,
  WeightsCheckFooter,
  WeightsConfirm,
  WeightsToCheck,
} from '@/components/weights-check/weights-to-check';
import { INLINE_LINK_CLASS, NAME_WRAP_CLASS, PROGRAMS_LABEL } from '@/lib/constants';
import { PROGRAMS_PATH } from '@/lib/program-routes';
import { cn } from '@/lib/utils';

/** What the page asks of an answer, loaded with the lists. */
export { changedRows, summaryOf } from '@/components/weights-check/weights-to-check';

const NONE: ReadonlySet<string> = new Set();

/**
 * **The weights to check before this athlete is restored** (chunk 9 plan P10), under the heading in
 * their row: Put on's lists, box and buttons, with Restore's words. They are still archived while it
 * shows. ⚠️ Import it only through `load-restore-check.ts`: its code must not load with the page.
 */
export function RestoreCheck({
  weights,
  changed,
  name,
  confirmed,
  onConfirmed,
  pending,
  sending,
  grace,
  failureId,
  onKeep,
  onRestore,
}: {
  weights: readonly CheckProgramWeight[];
  /** Rows changed since the list before, on a second answer; `null` on the first. */
  changed: ReadonlySet<string> | null;
  name: string;
  confirmed: boolean;
  onConfirmed: (confirmed: boolean) => void;
  /** A send is on its way, this one's or another row's. */
  pending: boolean;
  /** This one's. */
  sending: boolean;
  grace: ReturnType<typeof useSureGrace>;
  failureId: string;
  onKeep: () => void;
  onRestore: () => void;
}) {
  const id = useId();
  const programs = new Set(weights.map((w) => w.programName));
  return (
    <>
      <WeightsToCheck weights={weights} changed={changed ?? NONE} heading="h4" namePrograms />
      <p className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>
        {RESTORE_CHECK_COPY.toChangeBefore(programs.size === 1 ? [...programs][0]! : null)}
        <Link href={PROGRAMS_PATH} className={cn(INLINE_LINK_CLASS, 'text-foreground')}>
          {PROGRAMS_LABEL}
        </Link>
        {RESTORE_CHECK_COPY.toChangeAfter}
      </p>
      {tooManyToKeep(weights) ? null : (
        <WeightsConfirm
          confirmed={confirmed}
          onConfirmed={onConfirmed}
          pending={pending}
          grace={grace}
        />
      )}
      <WeightsCheckFooter
        id={id}
        weights={weights}
        confirmed={confirmed}
        messageId={failureId}
        pending={pending}
        grace={grace}
        onBack={onKeep}
        onStart={onRestore}
        words={{
          tickFirst: RESTORE_CHECK_COPY.tickFirst,
          tooMany: RESTORE_CHECK_COPY.tooMany(name),
          goBack: RESTORE_CHECK_COPY.keepArchived,
          goBackName: RESTORE_CHECK_COPY.keepArchivedFor(name),
          start: RESTORE_CHECK_COPY.restoreWith,
          // Another row's send makes this one wait; only its own says it is restoring.
          startPending: sending ? RESTORE_CHECK_COPY.pending : RESTORE_CHECK_COPY.restoreWith,
          startName: sending
            ? RESTORE_CHECK_COPY.pendingFor(name)
            : RESTORE_CHECK_COPY.restoreWithFor(name),
        }}
      />
    </>
  );
}
