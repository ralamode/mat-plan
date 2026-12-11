import { itemCountText } from '@/lib/constants';
import { weekdayName } from '@/lib/date';
import { APP_LOCALE } from '@/lib/i18n/locale';
import { formatList } from '@/lib/i18n/plural';

/**
 * **A starter workout's line** (lane O's plan § O-8): "6 items · Used Mon, Wed", or "… · Not on any
 * day yet". The programs page's own words (`workoutSummary`, `components/program-builder/
 * builder-text.ts`), written again because a lane may not import another lane's file
 * (`test/lane-imports.test.ts`); a change to one is a change to both, until a shared home holds it.
 *
 * In its own module, not `./onboarding-copy.ts`: `@/lib/date` loads the `@mat-plan/shared` barrel
 * (and zod), and the setup screen, bound for the zod-free `/p`, imports the copy module.
 */
export function starterWorkoutLine(itemCount: number, usedOn: readonly number[]): string {
  const days = usedOn.length
    ? `Used ${formatList(
        usedOn.map((k) => weekdayName(k, 'short')),
        APP_LOCALE,
        'unit',
      )}`
    : 'Not on any day yet';
  return `${itemCountText(itemCount)} · ${days}`;
}
