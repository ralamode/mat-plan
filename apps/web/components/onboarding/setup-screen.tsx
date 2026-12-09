// pending-screen: setup
import type { SetupActions } from '@mat-plan/shared';

import { ONBOARDING_COPY } from './onboarding-copy';

export type SetupScreenProps = { clientId: string; actions: SetupActions };

/**
 * **A stand-in for lane O's setup screen (O-6), with its props fixed now** (chunk 0 PR 13, P77).
 * The composing page and the preview both hand it `{ clientId, actions }`; O-6 replaces this body
 * and keeps the export, the props and the file.
 *
 * Synchronous, with no server-only import: the preview's harness, a client component, imports it.
 * It shows the one heading O-6 keeps, so the preview's a11y walk has its `<h1>`; the form is O-6's.
 */
export function SetupScreen(_props: SetupScreenProps) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">{ONBOARDING_COPY.setup.heading}</h1>
    </section>
  );
}
