import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { NOTICE_CONTACT_ID } from '@/app/privacy/notice-article';
import { AthleteList } from '@/app/settings/athlete-list';
import { RENAME_COPY } from '@/app/settings/movements/rename-copy';
import { NoHouseholdPage } from '@/components/onboarding/no-household-page';
import { ONBOARDING_COPY } from '@/components/onboarding/onboarding-copy';
import {
  APP_HOME_PATH,
  HOME_LINK,
  INLINE_LINK_CLASS,
  NAV_LINK_CLASS,
  NAV_ROW_CLASS,
  PRIVACY_PATH,
  SETTINGS_COPY,
  SETTINGS_MOVEMENTS_PATH,
  SETTINGS_PATH,
} from '@/lib/constants';
import { HOUSEHOLD_STATE, householdState } from '@/lib/dal/household';
import { listHouseholdAthletes, listProfiles } from '@/lib/dal/profiles';
import { requireSession } from '@/lib/dal/session';

export const metadata: Metadata = { title: SETTINGS_COPY.heading };

const HELP = ONBOARDING_COPY.help;

/**
 * **Household settings** (PROF-1 b) — the one screen that lists an archived athlete.
 *
 * ## Why this page exists rather than an archive control on the picker
 *
 * Acceptance criterion 8: the picker never carries an archive control. `/p` is the screen a kid opens
 * to start logging, and a destructive-looking verb beside their own name on that screen is the wrong
 * thing to put under a thumb. Archiving is a parent's administrative act, so it lives on an
 * administrative screen.
 *
 * ## `requireSession()` first, in the page body
 *
 * The middleware matcher is **not** the boundary (CVE-2025-29927; SEC-1's own scar was a prefetch
 * header that skipped the matcher entirely), so every page re-checks. `app/pages-need-a-session.test.ts`
 * globs every `page.tsx` and fails the build on a page that does not, which is what keeps this call here.
 *
 * ## The split with the island
 *
 * This component owns the data and the headings; `athlete-list.tsx` owns the forms, the one live
 * region and focus. Keeping the fetch here is what lets `revalidatePath(SETTINGS_PATH)` after an
 * archive re-render the list from the server rather than the island maintaining a second copy of it.
 */
export default async function SettingsPage() {
  await requireSession(SETTINGS_PATH);

  const { state, canArchiveAthletes, canExportAthletes } = await householdState();
  // A signed-in account with no membership reaches this page too (AUTH-1 state C). It must render the
  // same cause-free screen the picker does, not an empty settings page implying the household is
  // there but has nobody in it.
  if (state === HOUSEHOLD_STATE.none) {
    return (
      <AppShell athletes={await listProfiles()} current={'settings'}>
        <NoHouseholdPage />
      </AppShell>
    );
  }

  const athletes = await listHouseholdAthletes();

  return (
    <AppShell athletes={await listProfiles()} current={'settings'}>
      {/* Visible at every width, as the day page's way back is (its comment says why): the rail never
          lists `/p`, the only home of sign out, the theme toggle and Add an athlete. */}
      <header className="flex flex-col gap-2">
        <Link href={APP_HOME_PATH} className={NAV_LINK_CLASS}>
          {HOME_LINK}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{SETTINGS_COPY.heading}</h1>
      </header>
      <AthleteList
        athletes={athletes}
        canArchive={canArchiveAthletes}
        canExport={canExportAthletes}
      />
      <section aria-labelledby="settings-exercises" className="flex flex-col gap-3">
        <h2 id="settings-exercises" className="text-lg font-semibold">
          {RENAME_COPY.settingsHeading}
        </h2>
        <Link href={SETTINGS_MOVEMENTS_PATH} className={NAV_ROW_CLASS}>
          <span className="font-medium">{RENAME_COPY.settingsLink}</span>
          <span className="text-muted-foreground text-sm">{RENAME_COPY.settingsLinkHint}</span>
        </Link>
      </section>
      {/* O5's way to reach the maintainer: prose pointing at the notice's address, never a copy.
          A plain `<a>`, not `<Link>`: a full load to the fragment moves the browser's focus start
          to "Asking for anything", so the next Tab or swipe begins there. Next's soft navigation
          scrolls but leaves focus at the top of the page (layout-router's scroll handler). A full
          load runs clerkMiddleware, so a stale session goes through Clerk's Frontend API with
          `redirect_url=/privacy` (no id): an edge data-inventory.md already lists, no change there. */}
      <section aria-labelledby="settings-help" className="flex flex-col gap-3">
        <h2 id="settings-help" className="text-lg font-semibold">
          {HELP.heading}
        </h2>
        <p>
          {HELP.feedbackBefore}
          <a href={`${PRIVACY_PATH}#${NOTICE_CONTACT_ID}`} className={INLINE_LINK_CLASS}>
            {HELP.feedbackLink}
          </a>
          {HELP.feedbackAfter}
        </p>
      </section>
    </AppShell>
  );
}
