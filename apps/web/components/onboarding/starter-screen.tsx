// pending-screen: starter
import type { ProgramActions, ProgramView } from '@mat-plan/shared';
import { useId } from 'react';

import { workoutSummary } from '@/components/program-builder/builder-text';
import { NAME_WRAP_CLASS, NOTICE_CLASS } from '@/lib/constants';

import { ONBOARDING_COPY } from './onboarding-copy';
import { StarterCopy } from './starter-copy';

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
  /**
   * **The athlete whose not-on-a-program page opened the starter** (board ruling
   * `starter-athlete`), so the copy's program page can offer to put them on it. Declared here, at
   * O-8, and read once the contract owner's arrival note carries an athlete (crossing 2's fixture
   * step); until then nothing reads it. Never put in a URL: a query string would keep a child's id
   * in history and in copied links. The program page treats it as untrusted.
   */
  athletePublicId?: string;
};

/**
 * **The starter, read-only** (Beta 1 spec O2, K11; lane O's plan § O-8): the program's name as the
 * page's one `<h1>`, the lines that say who wrote it and what it never does, each workout as a
 * `<section>` with its `<h2>`, then the one action, "Make an editable copy" (`StarterCopy`, the
 * client island). No links and no inputs above the action.
 *
 * - **Both O2 lines, always** (`aiLine`, `noFailure`): the starter is confirmed (#873), and K11
 *   commits its constant only after confirmation, so there is no unconfirmed state to hide them in.
 * - **What a workout shows is what `ProgramView` holds:** its name, its item count and the weekdays
 *   it is on, in the program page's own words (`workoutSummary`). The plan's per-item lines (name,
 *   sets × reps) need the items, which the frozen read shape does not carry; this screen does not
 *   widen the contract to get them.
 *
 * Synchronous, with no `'use client'` and no server-only import: the preview's harness, a client
 * component, imports it, and a Server Component can compose it.
 *
 * ⚠️ **Its client part loads the `@mat-plan/shared` barrel, and so zod**, directly (`PROGRAM_REFUSAL`)
 * and through the builder's words (`builder-text.ts`), as every program route does. The route that mounts it is not one of
 * `client-routes-are-zod-free.test.ts`'s roots (`/p` is), which that guard would say.
 */
export function StarterScreen({ program, clientId, copyStarter, copyHref }: StarterScreenProps) {
  const id = useId();
  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className={`text-3xl font-semibold tracking-tight ${NAME_WRAP_CLASS}`}>
          {program.name}
        </h1>
        <p className={NOTICE_CLASS}>
          {ONBOARDING_COPY.aiLine} {ONBOARDING_COPY.starter.readOnly}
        </p>
        <p className="text-muted-foreground">{ONBOARDING_COPY.noFailure}</p>
        <p className="text-muted-foreground">{ONBOARDING_COPY.noLoads}</p>
      </header>

      {program.workouts.map((workout, i) => {
        const headingId = `${id}-w${i}`;
        return (
          <section
            key={workout.workoutPublicId}
            aria-labelledby={headingId}
            className="flex flex-col gap-1"
          >
            <h2 id={headingId} className={`text-xl font-semibold ${NAME_WRAP_CLASS}`}>
              {workout.name}
            </h2>
            <p className="text-muted-foreground">
              {workoutSummary(workout.itemCount, workout.usedOn)}
            </p>
          </section>
        );
      })}

      <StarterCopy
        clientId={clientId}
        copyStarter={copyStarter}
        copyHref={copyHref}
        programName={program.name}
      />
    </section>
  );
}
