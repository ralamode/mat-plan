import { AppShell } from '@/components/layout/app-shell';
import { LoadingStatus } from '@/components/layout/loading-announcer';
import { Skeleton } from '@/components/ui/skeleton';

/** The rename screen's fallback: its header where the page draws it, and two cards. */
export default function Loading() {
  return (
    <AppShell busy current="settings">
      <LoadingStatus />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-11 w-32" />
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>
      <Skeleton className="h-20 w-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    </AppShell>
  );
}
