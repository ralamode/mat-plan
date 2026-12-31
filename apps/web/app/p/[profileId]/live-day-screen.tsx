'use client';

import { useState } from 'react';

import type { MovementPickerProps } from '@/components/movements/movement-picker';

import { DayScreen, type DayScreenProps } from '@/components/day/day-screen';

export type LiveDayScreenProps = { shown: boolean } & Omit<DayScreenProps, 'loadItems' | 'howTo'>;

/**
 * **The day screen as the live page mounts it** (BETA1-G1 2w8): `DayScreen` with the two reads "Add
 * an extra" needs, which are functions, so a Server Component cannot hand them in. Each read's code
 * loads with its first call, so the parsers stay out of the day's first load. It sits beside the page,
 * not in `components/day`, because it joins two lanes' parts (`test/lane-imports.test.ts`).
 *
 * **`shown`** is `dayPageView`'s `screen`. Once shown, the screen stays for the visit: Remove on a
 * day's only extra, for an athlete on no program, re-reads a day with nothing to show, and taking
 * the screen away would take the extra's Undo with it. The page keys this by athlete and day.
 */
export function LiveDayScreen({ shown, ...props }: LiveDayScreenProps) {
  const [seen, setSeen] = useState(shown);
  if (shown && !seen) setSeen(true);
  if (!shown && !seen) return null;
  return <DayScreen {...props} loadItems={loadItems} howTo={howTo} />;
}

const loadItems: DayScreenProps['loadItems'] = async (signal) =>
  (await import('@/components/day/items-loader')).loadListedItems(signal);

const howTo: MovementPickerProps['howTo'] = async (optionId) =>
  (await import('@/components/program-builder/how-to-loader')).howToLoader(optionId);
