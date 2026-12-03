'use client';

import { useParams, usePathname, useSearchParams } from 'next/navigation';

import { Skeleton } from '@/components/ui/skeleton';
import { athletePath } from '@/lib/constants';

/**
 * The Today row's place in the day skeleton (`loading.tsx`), for a URL that names a day.
 *
 * The page draws the Today link on its own row (L14, `day-nav.tsx`) whenever the day shown is not
 * today: 44px and its 8px gap. The skeleton drew today's shape, so a hard load of `?d=` (a reload, a
 * shared or bookmarked link) landed 52px taller than its fallback. A page turn never shows this
 * fallback (Next keeps the old day until the new one is ready), so the URL the skeleton serves is
 * the one the page lands on.
 *
 * ⚠️ **A guess from the URL alone, made the way `page.tsx`'s `viewedDayParam` reads it:** exactly
 * one `d`. Not validated as a date: `isoDaySchema` is zod, and a client route stays zod-free
 * (`test/client-routes-are-zod-free.test.ts`). It cannot know today either: that needs the tz
 * cookie, which only routes and actions read. So a `?d=` that resolves to today (today's own date,
 * a malformed value, a day past the look-ahead horizon, a future day off a program) lands 52px
 * SHORTER than this skeleton. The app's own links never write one; only a stale or hand-typed URL
 * does, and the page then moves up into reserved space, never down past a finger.
 *
 * 🔴 **Gated on the pathname**, as `RememberedSwitcher` is: the same fallback serves `/edit` and
 * `/routine`, which have no day nav.
 *
 * Sizes in rem, as the link's are, so the bar follows a larger root text size with it.
 */
export function DayNavTodayRowSkeleton() {
  const params = useParams<{ profileId?: string }>();
  const pathname = usePathname();
  const search = useSearchParams();
  if (params.profileId === undefined || pathname !== athletePath(params.profileId)) return null;
  if (search.getAll('d').length !== 1) return null;
  return (
    <div className="flex justify-end">
      <Skeleton className="h-11 w-16" />
    </div>
  );
}
