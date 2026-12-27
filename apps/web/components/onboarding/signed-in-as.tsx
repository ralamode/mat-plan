'use client';

import { useUser } from '@clerk/nextjs';

import { SIGNED_IN_AS_ID, SignedInAsLine } from './signed-in-as-line';

/**
 * The live "Signed in as …" line. The address comes from Clerk's own session in this browser, which
 * `/p` already loads for Sign out: our server neither reads nor sends it for this line, and nothing
 * here stores or logs it. The PRIMARY address, because that is the one an invitation is compared with
 * (`lib/dal/setup/setup.ts`).
 *
 * `useUser()` throws without a `<ClerkProvider>`, so the page renders this only when
 * `clerkIsConfigured()`, as it does Sign out.
 */
export function SignedInAs() {
  const { user } = useUser();
  return (
    <SignedInAsLine
      id={SIGNED_IN_AS_ID}
      address={user?.primaryEmailAddress?.emailAddress ?? null}
    />
  );
}
