import { createClerkClient } from '@clerk/backend';

import { clerkInvitationsPortOver, type ClerkInvitationsPort } from '../../src/admit/clerk-port';

/**
 * **The admit correction's Clerk client** (Beta 1 G1 chunk 2w plan D7, "Where the Clerk call lives").
 * The port itself, its five calls and its failure type live in `src/admit/clerk-port.ts` since the
 * operator Admit screen plan's PR 1 (D2), so the app can run the same port over its own client. This
 * file is what stays the correction's: building the SDK client from the operator's key.
 *
 * `@clerk/backend` is a `packages/db` devDependency at the version `@clerk/nextjs` resolves
 * (`clerk-invitations.test.ts` pins the two equal). The secret is the caller's, already checked
 * against the target (`admit.ts`, `clerkKeyIssue`); it is never printed. `makeClient` is the SDK's
 * own factory; `verify/admit.ts` passes a recording stand-in to prove the calls the port makes.
 */
export function clerkInvitationsPort(
  secretKey: string,
  makeClient: typeof createClerkClient = createClerkClient,
): ClerkInvitationsPort {
  // Telemetry off: the SDK's usage events would be a call to Clerk this correction does not name.
  return clerkInvitationsPortOver(makeClient({ secretKey, telemetry: { disabled: true } }));
}
