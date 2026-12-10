import { athletePath } from '@/lib/constants';

/**
 * **The page of one athlete's day** (chunk 3a L1-3): the bare path for today, `?d=` for any other
 * day, so a link to today opens on today tomorrow too. The day nav builds the same URL inline
 * (`app/p/[profileId]/day-nav.tsx`, seat 2's file); it moves to this helper in its own PR.
 */
export function dayHref(profilePublicId: string, day: string, today: string): string {
  return day === today ? athletePath(profilePublicId) : `${athletePath(profilePublicId)}?d=${day}`;
}
