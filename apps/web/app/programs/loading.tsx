import { AppShell } from '@/components/layout/app-shell';
import { LoadingStatus } from '@/components/layout/loading-announcer';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * The Suspense fallback for the program builder's pages (FAM-1 7b-i), as `app/p/loading.tsx` is the
 * picker's: on a slow connection a tap on Programs, or on a program, shows a busy frame at once
 * instead of the page it came from. `busy` keeps `aria-busy` on `<main>` and reserves the rail's
 * column, which every program page shows at `lg`. That column draws the rail from this tab's memory
 * (`nav-rail-memory.tsx`), and `current="programs"` marks the row every program page marks.
 * `LoadingStatus` says "Loading…" to a screen reader once the frame has shown for a second
 * (`loading-announcer.tsx`); a plain `sr-only` span here was never read, since it mounts with its text.
 */
export default function Loading() {
  return (
    <AppShell busy current="programs">
      <LoadingStatus />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    </AppShell>
  );
}
