// pending-screen: starter
import type { ProgramActions, ProgramView } from '@mat-plan/shared';

import { NAME_WRAP_CLASS } from '@/lib/constants';

export type StarterScreenProps = {
  program: ProgramView;
  clientId: string;
  copyStarter: NonNullable<ProgramActions['copyStarter']>;
  /**
   * Where the copy opens when the caller already knows it: the preview passes its own page for the
   * id its fake answers. The live page leaves it out, and the screen opens `programPath` of the
   * id the copy's result names (`lib/program-routes.ts`). A string, so it crosses from a Server
   * Component to O-8's client part.
   */
  copyHref?: string;
};

/**
 * **A stand-in for lane O's starter screen (O-8), with its props fixed now** (chunk 0 PR 13, P77).
 * O-8 replaces this body, and may add its client island in a file of its own (lane O's
 * `starter-copy.tsx`); the export, the props and the file stay, synchronous, with no `'use client'`.
 *
 * Synchronous, with no server-only import: the preview's harness, a client component, imports it.
 * It shows the program's name as the page's heading and its workouts' names, so the preview's a11y
 * walk has a real page to read; the copy action is O-8's.
 */
export function StarterScreen({ program }: StarterScreenProps) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className={`text-3xl font-semibold tracking-tight ${NAME_WRAP_CLASS}`}>{program.name}</h1>
      <ul className="flex flex-col gap-1">
        {program.workouts.map((workout) => (
          <li key={workout.workoutPublicId} className={NAME_WRAP_CLASS}>
            {workout.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
