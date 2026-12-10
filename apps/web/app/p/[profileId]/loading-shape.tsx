'use client';

import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { athleteEditPath, athletePath } from '@/lib/constants';

/**
 * Picks the athlete fallback's shape by the route being opened (`[profileId]/loading.tsx` →
 * "One fallback, three shapes").
 *
 * The day page's shape only on the day page's own path, and Rename's only on Rename's. Any other
 * route under the athlete (the unlinked routine editor today, a new child route tomorrow) gets
 * `other`, a header-only shape: content that arrives below a reserved header moves nothing already
 * on screen, so it is never worse than no fallback, where the day page's shape would jump.
 *
 * The param and the pathname carry the same raw segment (an upper-case id included), so the two
 * compare exactly. A server render (a typed URL) reads the request's path, so the shape is right
 * before hydration too.
 */
export function ShapeForRoute({
  day,
  rename,
  other,
}: {
  day: ReactNode;
  rename: ReactNode;
  other: ReactNode;
}) {
  const profileId = useParams<{ profileId?: string }>().profileId;
  const pathname = usePathname();
  if (profileId === undefined) return other;
  if (pathname === athletePath(profileId)) return day;
  if (pathname === athleteEditPath(profileId)) return rename;
  return other;
}
