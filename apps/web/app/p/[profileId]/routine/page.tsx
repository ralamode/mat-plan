import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AppShell } from '@/components/layout/app-shell';
import { NAME_WRAP_CLASS, NAV_LINK_CLASS, ROUTINE_COPY, athletePath } from '@/lib/constants';
import { requireSession } from '@/lib/dal/session';
import { getProfileByPublicId, listProfiles } from '@/lib/dal/profiles';
import { routineCatalogItems } from '@/lib/routine/catalog';

import { RoutineEditor } from './routine-editor';

// Route-segment config must be a static inline literal (Next can't follow an imported const), so
// 'nodejs' stays here. pg → Node runtime, not Edge. Mirrors the sibling Today route.
export const runtime = 'nodejs';

/** A plain title, never the athlete's name (D8); Next's route announcer reads it on arrival. */
export const metadata: Metadata = { title: ROUTINE_COPY.heading };

/**
 * V1-18 PR 2: the routine editor. Any member of the household may edit any athlete's routine there,
 * by design (docs/specs/crud-1-fix-it-yourself.md → "Who may do what in a household"). Since FAM-1 12f
 * PR 5 it lists one item, Wrestling practice. **Linked from nowhere since PROF-1 a-r** (reached by URL
 * only; `e2e/athletes.spec.ts` fails if the day page links here again). The profile is re-resolved
 * server-side in the caller's household; its routine is already resolved by the DAL, so the editor
 * seeds from a real order. A second open editor's save overwrites this one's, accepted until ACT-1:
 * docs/tech-debt.md → "The routine editor: a second open editor overwrites a save".
 *
 * ⚠️ Keep this comment in step with the links. #157 added a day-page link and left it saying "URL
 * only", which cost ONB-0's plan a false scope exclusion and a wasted panel question; PROF-1 a-r took
 * the link out again. `docs/features/programming.md` is the guide that tracks it.
 */
export default async function RoutineEditorPage({
  params,
}: {
  params: Promise<{ profileId: string }>;
}) {
  // 🔴 **BOTH, in-process. The gate is deleted at 1d, and 1c-4 is what made that safe.**
  // 🔴 **The session IS the boundary (AUTH-1 1d).** `getHouseholdScope()` resolves the signed-in
  // principal's `household_members` row, so a session proves WHOSE data this is rather than only
  // that the caller is someone this Clerk instance admits — the obligation 1d was blocked on, and
  // the reason the gate could not simply be deleted before `1c-4`.
  // Re-checked HERE rather than inherited from the proxy: SECURITY.md refuses to call a
  // matcher-driven layer a boundary (CVE-2025-29927), and SEC-1's own scar was a prefetch header
  // skipping the matcher entirely. `app/pages-need-a-session.test.ts` is what keeps this call here
  // (PR C renames that file to `pages-need-a-session.test.ts`; its contents already moved here).
  await requireSession();
  const { profileId } = await params;
  const profile = await getProfileByPublicId(profileId);
  if (!profile) notFound();

  return (
    <AppShell athletes={await listProfiles()} current={{ athlete: profile.id }}>
      {/* ⚠️ `profile.id`, **not** the `profileId` URL segment. The segment is checked, never parsed, so it
          accepts upper-case hex, and the `uuid` column matches case-insensitively — so
          `/p/AAAAAAAA-…` renders this page while `athlete.id === currentAthlete` finds nothing and
          the rail marks no row. The DTO carries the canonical id; identity is not re-derived from
          the request. */}
      <header className="flex flex-col gap-2">
        {/* ⚠️ `NAV_LINK_CLASS` (so `min-h-11`) and `NAME_WRAP_CLASS` arrived at PROF-1 a-r. This page
            is UNLINKED since criterion 11, but it still renders and `e2e/a11y.spec.ts` still scans
            it — and the a-r changelog claimed the wrap rule landed on "every renderer that shows a
            name", which was false by this one page until a review lens found it. An unlinked page is
            not an exempt page. */}
        <Link href={athletePath(profile.id)} className={`${NAV_LINK_CLASS} ${NAME_WRAP_CLASS}`}>
          ← Back to {profile.name}
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{ROUTINE_COPY.heading}</h1>
        <p className={`text-muted-foreground ${NAME_WRAP_CLASS}`}>
          Choose {profile.name}&rsquo;s activities and the order they log them in.
        </p>
      </header>

      <RoutineEditor
        profileId={profile.id}
        initialOrder={profile.routine.order}
        catalog={routineCatalogItems()}
      />
    </AppShell>
  );
}
