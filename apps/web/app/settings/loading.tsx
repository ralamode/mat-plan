import { AppShell } from '@/components/layout/app-shell';
import { Skeleton } from '@/components/ui/skeleton';
import { LOADING_LABEL } from '@/lib/constants';

/**
 * Household settings' Suspense fallback, as `app/programs/loading.tsx` is the builder's.
 *
 * Without it the nearest boundary was the root's, so a click on the rail's Settings row left the page
 * it came from on screen, unmarked, until `/settings` rendered, and on a slow link a parent tapped
 * again. Athletes and Programs already move the rail's outline at the click; this makes Settings do
 * the same. `busy` keeps `aria-busy` on `<main>` and reserves the rail's column, drawn from this
 * tab's memory (`nav-rail-memory.tsx`) with `current="settings"` marking the row the page marks.
 *
 * ⚠️ **The frame matches the common state**, as `p/new/loading.tsx`'s does: a household with at
 * least one live athlete. With every athlete archived, or no household, the page renders no rail, so
 * at `lg` the content moves left when it lands. Both are rare, and reserving no column would move
 * the common case instead.
 *
 * **The bars are measured from `page.tsx` and `athlete-list.tsx`, not guessed.** The header is the
 * back link (`min-h-11`, 44) + `gap-2` + the `h1` at `text-3xl` (36): 88px, so the header does not
 * jump on a phone (`e2e/a11y.spec.ts` holds the request and measures it at 390px). Then the
 * Athletes section: its `h2`, the help line that is always rendered (about three 20px lines at
 * 360px), and two rows, each a bordered card of the name line over a 44px button row
 * (2 + 24 + 24 + 8 + 44 = 102px).
 */
export default function Loading() {
  return (
    <AppShell busy current="settings">
      <span className="sr-only">{LOADING_LABEL}</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-11 w-16" />
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-24" />
        <div className="flex flex-col">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-[6.375rem] w-full rounded-lg" />
          <Skeleton className="h-[6.375rem] w-full rounded-lg" />
        </div>
      </div>
    </AppShell>
  );
}
