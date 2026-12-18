import { athletePath } from '@/lib/constants';

/**
 * **The page of one athlete's day** (chunk 3a L1-3): the bare path for today, `?d=` for any other
 * day, so a link to today opens on today tomorrow too. The day nav's arrows, week strip and Today
 * link (`app/p/[profileId]/day-nav.tsx`) and the moved workout's "Go to {day}" link all use it.
 */
export function dayHref(profilePublicId: string, day: string, today: string): string {
  return day === today ? athletePath(profilePublicId) : `${athletePath(profilePublicId)}?d=${day}`;
}
