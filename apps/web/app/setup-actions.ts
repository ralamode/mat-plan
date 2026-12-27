'use server';

import { revalidatePath } from 'next/cache';

import * as Sentry from '@sentry/nextjs';

import {
  isSetupRefusal,
  publicSetupRefusal,
  SETUP_PUBLIC_REFUSAL,
  TRANSPORT_REFUSALS,
  type SetupResult,
} from '@mat-plan/shared';
import { setupHouseholdSchema, setupResultSchema } from '@mat-plan/shared/program/writes';

import { enterMutation } from '@/app/p/mutation-entry';
import { setupHouseholdForCaller } from '@/lib/dal/setup/setup';

/**
 * **Household setup's Server Action** (Beta 1 G1, chunk 2w PR 2w1; spec K13, O1): the one member
 * of `SetupActions`. FAM-1's pattern (`app/programs/actions.ts`), and a PUBLIC endpoint, so it
 * re-checks the boundary itself (AGENTS.md → Server conventions):
 *
 * 1. Sentry's wrapper, with NO options: no header and no body reaches a captured event.
 * 2. `enterMutation(TRANSPORT_REFUSALS)`: the session, then the shared limiter, refused as
 *    `not_found` and `retry`.
 * 3. `setupHouseholdSchema`: exactly a `clientId`, a name and the version of the 13+ statement the
 *    adult ticked. No email and no household id: the email is read from Clerk by the DAL, never
 *    from the request. A value that fails is `invalid`, a missing or unlisted version included. An
 *    unknown key is dropped by the parse, so an email or household id in the body is never read.
 * 4. One DAL call (`lib/dal/setup/setup.ts`), which answers a member or a replay with no Clerk
 *    call and reads the verified primary address for everyone else.
 * 5. A writer word (`SETUP_REFUSALS`) leaves as its public word (`publicSetupRefusal`: every
 *    admission state is `not_linked`, so a caller cannot learn which one holds); `not_found`,
 *    `statement_outdated` and `retry` are public already and pass as themselves.
 * 6. On success only, everything under the root layout is revalidated: setup happens once per
 *    family and changes what every page shows. The answer is validated against
 *    `setupResultSchema` and built field by field, so nothing a writer adds later reaches a client.
 *
 * Its one importer is the landing, `app/p/page.tsx` (2w3), which hands it to the setup screen as a
 * prop; `test/program-imports.test.ts` pins that importer set.
 */

const INVALID = { ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid } as const;

export async function setupHouseholdAction(input: unknown): Promise<SetupResult> {
  return await Sentry.withServerActionInstrumentation(
    'setupHouseholdAction',
    async (): Promise<SetupResult> => {
      const entry = await enterMutation(TRANSPORT_REFUSALS);
      if (!entry.ok) return entry;
      const parsed = setupHouseholdSchema.safeParse(input);
      if (!parsed.success) return INVALID;
      const result = await setupHouseholdForCaller(parsed.data);
      if (!result.ok) {
        const reason = isSetupRefusal(result.reason)
          ? publicSetupRefusal(result.reason)
          : result.reason;
        return setupResultSchema.parse({ ok: false, reason });
      }
      revalidatePath('/', 'layout');
      return setupResultSchema.parse({ ok: true, existed: result.existed });
    },
  );
}
