import { AppShell } from '@/components/layout/app-shell';
import { LoadingStatus } from '@/components/layout/loading-announcer';
import { FrameForRoute } from '@/components/layout/nav-rail-memory';
import { Skeleton } from '@/components/ui/skeleton';

import AthleteLoading from './[profileId]/loading';

/**
 * Suspense fallback for **the picker** while it fetches from the DB (V0-10). Lives under `p/`
 * (OSS-2), not the root: at the root it would front the public landing, which awaits nothing.
 *
 * ⚠️ **No longer "the picker and Today".** `UI-5` gave the day subtree its own
 * `app/p/[profileId]/loading.tsx`, because the two routes reserve opposite frames at `lg` — `/p`
 * has no rail and a day page does. `nav={false}` here matches the page this actually fronts.
 *
 * 🔴 **But this file still fronts athlete routes sometimes, so on one it draws the athlete's
 * fallback.** Next streams this outer boundary, not `[profileId]/loading.tsx`, on some navigations
 * into an athlete: at `lg`, Household settings → Rename did in most runs, because the rail's
 * prefetches of the day pages tip the router to it (`FrameForRoute` in `nav-rail-memory.tsx` has
 * the probe). Anywhere under `/p` but `/p` itself it renders exactly what that file renders, rail
 * and shape by route, so on an athlete's route the frame is the same whichever file Next picks
 * (`/p/new` gets the rail and a header only, not its own file's form shape).
 */
export default function Loading() {
  return (
    <FrameForRoute
      athlete={<AthleteLoading />}
      picker={
        <AppShell busy nav={false}>
          <LoadingStatus />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-5 w-56" />
          </div>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </AppShell>
      }
    />
  );
}
