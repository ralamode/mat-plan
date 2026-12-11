import {
  DayNavTodayRowSkeleton,
  RememberedSwitcher,
  ShapeForRoute,
} from '@/components/layout/nav-rail-memory';
import { AppShell } from '@/components/layout/app-shell';
import { LoadingStatus } from '@/components/layout/loading-announcer';
import { Skeleton } from '@/components/ui/skeleton';

import { RenameSkeleton } from './edit/rename-skeleton';

/**
 * The day subtree's Suspense fallback (`UI-5`).
 *
 * 🔴 **It exists because `app/p/loading.tsx` serves two routes with opposite frames.** That file is
 * the fallback for everything under `p/`, and `/p` itself renders no rail while `/p/[profileId]`
 * renders one. A single fallback has to be wrong for one of them, and at `lg` "wrong" means the
 * content column jumps 32px when the page resolves — on the very interaction the rail adds, since
 * clicking an athlete in the rail unmounts it and streams this. Next USUALLY streams the nearest
 * `loading.tsx`, so a second one here lets each route reserve its own frame; when it streams the
 * outer one instead, that file renders this one (`FrameForRoute` in `nav-rail-memory.tsx`).
 *
 * ⚠️ **`busy` with no `athletes`**, deliberately: a Suspense fallback cannot await the household.
 * Since 2026-11-30 the reserved column draws the rail from this tab's memory
 * (`nav-rail-memory.tsx`), with the `profileId` param's athlete marked, so a switch between athletes
 * keeps its links on screen; it is the empty placeholder only when the tab remembers nothing usable
 * (a first load, or an athlete the memory does not hold). No `current` here: the param supplies it.
 *
 * **The switcher row below `lg` is drawn from the same memory** (`RememberedSwitcher`), on the day
 * page only. A single 44px bar was right for no household: at 390px the day nav jumped 52px on a
 * switch, down where the pills wrap to two rows and up for a household of one, which has no row.
 * The bar stays as the placeholder when the memory does not hold the athlete being opened (a hard
 * load, an archived athlete, one just added on another device, or one just restored in this tab,
 * which `add-athlete-form.tsx` opens with `router.replace`). ⚠️ **Memory that holds that athlete
 * is trusted even when it is stale elsewhere:** another athlete added, archived or renamed on
 * another phone still draws the row as this tab last saw it, so the page can move on landing. From
 * four athletes to three, where the pills stop wrapping, it moves 52px up where the old 44px bar
 * happened to match. 🔴 **Gated on the pathname:** this fallback also serves `/edit` and
 * `/routine`, which have no switcher row. `ShapeForRoute` (below) now draws the day shape on the
 * day page's path only, so the switcher's own gate is a second line of defence.
 *
 * **One fallback, three shapes** (`ShapeForRoute` in `nav-rail-memory.tsx`). Next streams this file, not a nearer one,
 * when a navigation enters an athlete from outside it at phone and tablet widths: Settings → Rename
 * streams it (measured on a production build with the navigation held, 2026-12-10; at 1280px Next
 * streams `app/p/loading.tsx` instead, which renders this file on any path under `/p` but `/p`
 * itself: `FrameForRoute` in `nav-rail-memory.tsx`). Until then it always drew the day page, so Rename replaced a
 * switcher bar, two day-nav bars, a notice and two sections with a kind line, a field and Save,
 * each at a different height. It now draws the day page's shape on the day page's path, Rename's
 * (`edit/rename-skeleton.tsx`) on Rename's, and a header (back link and heading) on any other path.
 * ⚠️ **Not a `loading.tsx` per route** while this file exists: a nested one never showed, because
 * Next stops at this outer boundary. Moving the day page into a route group `(day)/` lets a nested
 * one show (probed); that moves the day page's own files, so it is a separate change.
 */
export default function Loading() {
  return (
    <AppShell busy>
      <LoadingStatus />
      {/*
        🔴 **These bars mirror the day page's HEADER, measured, not the picker's.** This file was
        first written by copying `app/p/loading.tsx`'s picker skeleton, which is the shape it exists
        to stop reserving. Since FAM-1 12c the real header is the back link (44) + `h1` (36) + the
        athlete switcher's row below `lg` (drawn from memory, else a 44 guess) + `DayNav`'s arrow
        row and day strip (44 + 44), and its Today row (44) on a URL that names a day
        (`DayNavTodayRowSkeleton`, beside the switcher's); the export link moved to the foot. The `h-16` bar after the
        header is a guess at a notice or the program line (FAM-1 step 15 is done, so most
        athletes are on a program and show no notice): it sits below `DayNav`, so being wrong moves
        nothing under a finger. Then the sections. A frame that reserves the wrong shape buys
        nothing over reserving none.
      */}
      <ShapeForRoute
        day={
          <>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-11 w-32" />
              <Skeleton className="h-9 w-48" />
              <RememberedSwitcher placeholder={<Skeleton className="h-11 w-48 lg:hidden" />} />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <DayNavTodayRowSkeleton />
            </div>
            <Skeleton className="h-16 w-full" />
            <div className="flex flex-col gap-3">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          </>
        }
        rename={<RenameSkeleton />}
        other={
          <div className="flex flex-col gap-2">
            <Skeleton className="h-11 w-32" />
            <Skeleton className="h-9 w-48" />
          </div>
        }
      />
    </AppShell>
  );
}
