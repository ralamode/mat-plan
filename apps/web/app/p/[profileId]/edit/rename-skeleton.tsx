import { Skeleton } from '@/components/ui/skeleton';

/**
 * Rename's loading shape, drawn by the athlete fallback (`../loading.tsx`) while Rename loads.
 *
 * 🔴 **It mirrors `page.tsx` and `rename-form.tsx`, measured, so a change to either moves it.** The
 * back link (44), the heading (36) and the kind line (20) at the header's `gap-2`; then, at the
 * page's `gap-8`, the form's Name label (20) and field (44) at `gap-2`, and Save (44) at the form's
 * `gap-6`. `e2e/athlete-skeleton.spec.ts` holds the navigation and checks every bar's top against
 * the landed element's, at 360 and 1280px.
 *
 * Not drawn: the status line under Save and the line saying where archive lives. They are last, so
 * nothing below them can move. A name of more than about 13 characters wraps the heading to two
 * lines at 360px and the form lands 36px lower; the skeleton cannot know the name, and the day
 * page's heading bar has the same limit.
 */
export function RenameSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-11 w-32" />
        <Skeleton className="h-9 w-56 max-w-full" />
        <Skeleton className="h-5 w-12" />
      </div>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-11 w-full" />
        </div>
        <Skeleton className="h-11 w-28" />
      </div>
    </>
  );
}
