import type { Metadata } from 'next';
import Link from 'next/link';

import { NOTICE_CONTACT_ID } from '@/app/privacy/notice-article';
import { AppShell } from '@/components/layout/app-shell';
import { NoHouseholdPage } from '@/components/onboarding/no-household-page';
import { INLINE_LINK_CLASS, NAV_LINK_CLASS, PRIVACY_PATH, SETTINGS_PATH } from '@/lib/constants';
import { listProfiles } from '@/lib/dal/profiles';
import { listOwnItems } from '@/lib/dal/program/own-items';
import { requireSession } from '@/lib/dal/session';

import { renameMovementAction } from './actions';
import { ItemList } from './item-list';
import { RENAME_COPY } from './rename-copy';

export const metadata: Metadata = { title: RENAME_COPY.heading };

/**
 * **Where a group renames an exercise it added** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.6). Any member,
 * as any member can add one. It lists every item the group made, the ones the picker leaves out
 * because the app's list has the same name included: this is the only place to find those.
 */
export default async function MovementsPage() {
  await requireSession();

  const [athletes, items] = await Promise.all([listProfiles(), listOwnItems()]);
  if (!items) {
    return (
      <AppShell athletes={athletes} current="settings">
        <NoHouseholdPage />
      </AppShell>
    );
  }

  return (
    <AppShell athletes={athletes} current="settings">
      <header className="flex flex-col gap-2">
        <Link href={SETTINGS_PATH} className={NAV_LINK_CLASS}>
          {RENAME_COPY.back}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{RENAME_COPY.heading}</h1>
      </header>
      {/* A plain `<a>`, as Group settings' Help link is: a full load moves focus to the section. */}
      <p>
        {RENAME_COPY.keptNameBefore}
        <a href={`${PRIVACY_PATH}#${NOTICE_CONTACT_ID}`} className={INLINE_LINK_CLASS}>
          {RENAME_COPY.keptNameLink}
        </a>
        {RENAME_COPY.keptNameAfter}
      </p>
      <ItemList items={items} rename={renameMovementAction} />
    </AppShell>
  );
}
