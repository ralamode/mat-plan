import { NO_HOUSEHOLD_COPY } from './onboarding-copy';

/** `/p`'s one line, so Sign out can name it in its description. Not in the `'use client'` file: a
 *  Server Component importing a constant from there gets a reference, not the string. */
export const SIGNED_IN_AS_ID = 'signed-in-as';

/**
 * What the line shows where Clerk has no keys, so the screenshot harness can capture it. No real
 * person sees it: without keys `requireSession()` redirects, unless the test session bypass is armed,
 * and `lib/env.ts` refuses that outside a local throwaway database.
 */
export const SIGNED_IN_AS_EXAMPLE = 'parent.one@example.com';

/**
 * "Signed in as …" on the no-group screen, so someone who picked the wrong Google account can see
 * that they did. Presentational: `signed-in-as.tsx` supplies the live address.
 *
 * - **The paragraph never unmounts.** The address arrives with clerk-js, after the first paint; the
 *   empty line holds its place, so the text below does not move (an address that wraps still adds a
 *   line).
 * - **`wrap-anywhere`, never truncated**: the end of an address is what tells two accounts apart.
 * - **No live region.** `/p` passes the id to Sign out's description instead, which a screen reader
 *   reads at the control the line is about.
 * - **The id is the caller's.** `/design/tokens` renders this once per token set, without one.
 */
export function SignedInAsLine({ id, address }: { id?: string; address: string | null }) {
  return (
    <p id={id} className="text-foreground min-h-6 wrap-anywhere">
      {address ? (
        <>
          {NO_HOUSEHOLD_COPY.signedInAs} <span className="font-medium">{address}</span>
        </>
      ) : null}
    </p>
  );
}
