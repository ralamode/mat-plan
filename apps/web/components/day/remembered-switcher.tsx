'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { useRememberedAthletes } from '@/components/layout/nav-rail-memory';
import { athletePath } from '@/lib/constants';

import { AthleteSwitcherLinks } from './athlete-switcher';

/**
 * The day page's athlete switcher row, drawn from the rail's memory while `[profileId]/loading.tsx`
 * stands in for the page, or `placeholder` (the 44px guess) when it cannot be.
 *
 * Before this, the skeleton reserved one 44px bar for the row: at 390px the day nav jumped 52px on
 * every switch, down where the pills wrap to two rows and up for a household of one (no row at all).
 * The memory already holds the household's athletes for the rail, so the row is drawn from the same
 * rows, through the same trust rule (`useRememberedAthletes()`), with the same component the page
 * renders (`AthleteSwitcherLinks`): the pills, their wrapping and `aria-current` on the athlete being
 * opened match the page that lands. A tap on that marked pill does nothing while the page loads
 * (`inertCurrent`): it would only start the same request again.
 *
 * 🔴 **Only on the day page itself.** That `loading.tsx` is also the fallback for `/edit` and
 * `/routine`, which have no switcher row, so the row is drawn only when the pathname is the
 * athlete's day page; anywhere else it is the placeholder, as before. Off the `[profileId]` segment
 * there is no athlete to mark, so that is the placeholder too.
 *
 * A sibling of `nav-rail-memory.tsx` rather than an export of it: the rail's module is on every
 * shell route, and this one is only in the day subtree's fallback. The server snapshot is `null`, so
 * a server render (a hard load) is always the placeholder.
 */
export function RememberedSwitcher({ placeholder }: { placeholder: ReactNode }) {
  const memory = useRememberedAthletes();
  const pathname = usePathname();
  if (memory?.profileId === undefined || pathname !== athletePath(memory.profileId)) {
    return placeholder;
  }
  return (
    <AthleteSwitcherLinks
      athletes={memory.athletes.map((a) => ({ profilePublicId: a.id, name: a.name }))}
      currentId={memory.profileId}
      hrefFor={athletePath}
      className="lg:hidden"
      inertCurrent
    />
  );
}
