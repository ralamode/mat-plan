import type { Metadata } from 'next';
import Link from 'next/link';

import { newId, type SetupActions } from '@mat-plan/shared';

import { AppShell } from '@/components/layout/app-shell';
import { toNavRailAthletes } from '@/components/layout/nav-rail';
import { RememberRail } from '@/components/layout/nav-rail-memory';
import { NoHouseholdState } from '@/components/onboarding/no-household-state';
import { SetupScreen } from '@/components/onboarding/setup-screen';
import { SignedInAs } from '@/components/onboarding/signed-in-as';
import {
  SIGNED_IN_AS_EXAMPLE,
  SIGNED_IN_AS_ID,
  SignedInAsLine,
} from '@/components/onboarding/signed-in-as-line';
import { PickerEmptyState } from '@/components/onboarding/picker-empty-state';
import { BUILDER_COPY } from '@/components/program-builder/builder-text';
import { PROGRAMS_PATH } from '@/lib/program-routes';

import { AddAthleteTile } from './add-athlete-tile';
import { ProfileTile } from '@/components/profiles/profile-tile';
import {
  SIGN_OUT_CONSEQUENCE_ID,
  SignOutButton,
  SignOutPlaceholder,
} from '@/components/profiles/sign-out';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { requireSession } from '@/lib/dal/session';
import { getActiveLocalDay } from '@/lib/active-timezone';
import { clerkIsConfigured } from '@/lib/clerk';
import {
  NAV_ROW_CLASS,
  PICKER_COPY,
  PICKER_EMPTY_COPY,
  SETTINGS_COPY,
  SETTINGS_PATH,
} from '@/lib/constants';
import {
  NO_HOUSEHOLD_COPY,
  ONBOARDING_COPY,
  signOutConsequence,
} from '@/components/onboarding/onboarding-copy';
import { HOUSEHOLD_STATE, householdState } from '@/lib/dal/household';
import { getSetupEligibility } from '@/lib/dal/setup/setup';
import { setupHouseholdAction } from '@/app/setup-actions';
import { getProgramsByAthlete } from '@/lib/dal/program/reads';
import { listHouseholdAthletes, listProfiles } from '@/lib/dal/profiles';

// Route-segment config must be a static inline literal (Next can't follow an
// imported const), so 'nodejs' stays here. pg → Node runtime, not Edge.
export const runtime = 'nodejs';

/**
 * Household setup's one action (chunk 2w PR 2w3, slice 2). A Server Action reference is
 * serialisable, so the client screen takes it as a prop and never imports the action module;
 * `test/program-imports.test.ts` pins this page as that module's one importer.
 */
const SETUP_ACTIONS: SetupActions = { setupHousehold: setupHouseholdAction };

/**
 * Whether this render shows household setup: a signed-in adult with no group who holds an
 * eligible invitation (`getSetupEligibility`, `cache()`d, so the metadata and the page share one
 * Clerk read). A member never reaches that read, because the resolver asks for a membership first;
 * any signed-in adult with no group makes one per page load.
 */
async function showsSetup(noHousehold: boolean): Promise<boolean> {
  return noHousehold && (await getSetupEligibility()).eligible;
}

/**
 * The profile picker (V1-3), at `APP_HOME_PATH` since OSS-2 made `/` the public landing. A tile
 * links to that profile's scoped Today at `/p/[profileId]`. Profile tiles are a
 * UX switch, not a security boundary — the destination re-validates the id.
 *
 * UI-4 puts the THEME SWITCH here, and only here, after the panel priced the alternative. In the root
 * layout it would cost ~52px at the top of every screen — and on Today that is the screen with ~300px
 * of header before the first logging surface, on a phone, in the evening. A theme is a settings-grade
 * preference set once per device; the picker is the app's front door past the gate (every "← All
 * profiles" tap returns here), it is not a task screen, so a mis-tap costs nothing, and at the bottom
 * of a short page it takes no attention from "who's logging today?". The provider still lives in the
 * root layout, so the choice applies everywhere and the gate and the landing still follow the device.
 */
/**
 * A plain title, the page's own `<h1>` (Next's route announcer reads it on arrival): "Who's logging
 * today?" above "No group for this account" would be false. `householdState` is `cache()`d.
 */
export async function generateMetadata(): Promise<Metadata> {
  await requireSession();
  const { state } = await householdState();
  const noHousehold = state === HOUSEHOLD_STATE.none;
  return {
    title: (await showsSetup(noHousehold))
      ? ONBOARDING_COPY.setup.heading
      : noHousehold
        ? NO_HOUSEHOLD_COPY.heading
        : PICKER_COPY.heading,
  };
}

export default async function ProfilePickerPage() {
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
  const profiles = await listProfiles();
  // AUTH-1 1c-2: THREE states, not two. `listProfiles` returns `[]` for "no household" AND for "a
  // household with no athletes yet", so without this the first lands on `PICKER_EMPTY_COPY` — which
  // tells the reader to change this deployment's seed data. `householdState()` is the discriminator
  // and returns NO scope, so the capability never leaves the DAL (`write-path.md` invariant 2).
  const { state } = await householdState();
  const noHousehold = state === HOUSEHOLD_STATE.none;
  // Slice 2 (2w3): an invited adult with no group sees setup in place of the no-group state. The
  // screen brings its own `<h1>`, so the page's header steps aside; Sign out stays below it.
  const setup = await showsSetup(noHousehold);
  const accountLineId = noHousehold ? SIGNED_IN_AS_ID : undefined;
  const accountLine = clerkIsConfigured() ? (
    <SignedInAs />
  ) : (
    <SignedInAsLine id={SIGNED_IN_AS_ID} address={SIGNED_IN_AS_EXAMPLE} />
  );
  const empty = !noHousehold && profiles.length === 0;
  // PROF-1 b. The count, not the list: this page shows an archived athlete's EXISTENCE so the way in
  // is findable, and nothing else — the athletes themselves live on `/settings` (criterion 8 keeps
  // every archive control off the picker). `listProfiles` has already dropped them, so the subtraction
  // is what tells us there are any.
  const archivedCount = noHousehold ? 0 : (await listHouseholdAthletes()).length - profiles.length;
  // FAM-1 15 PR 3: each tile names its athlete's programs, from ONE DAL call for the whole page
  // (never one per tile), as of the household's today, which only a route resolves (AGENTS.md →
  // Time). That call is one query for the athletes plus one per athlete (`athletesOnPrograms`),
  // capped by `MAX_HOUSEHOLD_ATHLETES` (25); batching it is in docs/tech-debt.md.
  const today = await getActiveLocalDay();
  const programsByAthlete = noHousehold || empty ? null : await getProgramsByAthlete(today);

  return (
    /*
      ⚠️ **`nav={false}` — `/p` is the ONLY authenticated page with no rail, in all three of its
      states.** `UI-5`'s rail IS the athlete switcher, and this page is the athlete switcher; a rail
      here renders a second link to every athlete, with the same accessible name and the same
      `href`, beside the tile it duplicates. That is the collision class the plan anticipated for
      the Settings label and did not count for the athletes themselves — `e2e/steps.ts:64`
      (`selectProfile`, a regex on the name) found it on the first run at the setup project's
      1280px, where the rail is visible.

      The plan's stated purpose survives intact: "switch kid without a round trip through `/p`"
      wants no rail on `/p`. The no-household branch was already excluded for the adjacent reason —
      a rail pointing at the page you are on.
    */
    <AppShell nav={false} leavingLosesTyping={setup}>
      {/* No rail here, but the rail's MEMORY is written (`nav-rail-memory.tsx`): a sign-in
          lands on this page by default, so a switch after it draws this household's athletes.
          (A deep link skips it; the sign-in page's `ForgetRail` is what covers that.) All three states write, `[]` included. Renders nothing. */}
      <RememberRail athletes={toNavRailAthletes(profiles)} />
      {setup ? (
        /* One `clientId` per render: the screen holds it for every retry, and a full load (its
           `not_found` answer) mints a new one here. */
        <SetupScreen clientId={newId()} actions={SETUP_ACTIONS} />
      ) : (
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight">
            {noHousehold ? NO_HOUSEHOLD_COPY.heading : PICKER_COPY.heading}
          </h1>
          {/* ONB-0: the subhead BRANCHES. `PICKER_COPY.subhead` ("Tap your name to start logging.") is an
            imperative with no object when the list is empty — it tells the reader to pick from nothing,
            40px above the block that says there is nothing to pick, and a screen reader hears both with
            nothing to supersede the false one.
            🔴 **AUTH-1 1c-2: the `<h1>` BRANCHES.** It used to be pinned because the deleted
            `e2e/login.ts` helper asserted the picker's heading on every login, and "Who's logging
            today?" above "No group for this account" is simply false. What forced the change was
            the screenshot harness: the helper ran BEFORE navigating, so `--state no-household` could
            not be captured at all while it demanded that heading. The picker assertion did not
            disappear — it moved to `e2e/global.setup.ts`, the one consumer that needs it, so a deploy
            where household resolution silently breaks still fails loudly at setup instead of as a
            missing tile. ⚠️ `1d` deleted the helper itself; the assertion's new home is unaffected. */}
          <p className="text-muted-foreground">
            {noHousehold
              ? NO_HOUSEHOLD_COPY.subhead
              : empty
                ? PICKER_EMPTY_COPY.subhead
                : PICKER_COPY.subhead}
          </p>
          {/* Which account "this account" is. Without Clerk keys (the harnesses) there is no session to
            read, so a fixed example stands in, as `SignOutPlaceholder` does below. */}
          {noHousehold ? accountLine : null}
        </header>
      )}

      {setup ? null : noHousehold ? (
        <NoHouseholdState />
      ) : (
        /* 🔴 **PROF-1 a-1u: the `<ul>` now renders in BOTH resolved states**, with the empty state
           ABOVE it rather than instead of it. Before this chunk the list was the non-empty branch
           only, because there was nothing to put in it when there were no athletes — and the empty
           state's job was to explain that adding one took a change to the deployment's seed data.
           Now the add tile is the list's final `<li>` in every resolved state, so the one control a
           first-run household needs is in the same place it will be forever, rather than moving once
           they have an athlete. `PickerEmptyState` keeps the explanation and loses the detour. */
        <>
          {empty ? <PickerEmptyState /> : null}
          {/* Named, so the athletes' list is found as itself, never as "the last list in main":
              the Household nav below is a list too (FAM-1 7b-i). */}
          <ul aria-label={SETTINGS_COPY.athletes} className="flex flex-col gap-3">
            {profiles.map((profile) => (
              <li key={profile.id}>
                <ProfileTile
                  profile={profile}
                  programs={programsByAthlete?.get(profile.id)}
                  today={today}
                />
              </li>
            ))}
            {/* Last, always. A create affordance above the things it creates would put an
                administrative act in front of a kid opening the app to log. */}
            <li>
              <AddAthleteTile />
            </li>
          </ul>
        </>
      )}

      {/* PROF-1 b: the way into Group settings. ⚠️ **Below the tiles, never beside a name** —
          criterion 8 keeps archive off this screen, and a kid opening the app to log should not meet
          an administrative verb next to their own tile. A `<nav>` landmark with its own label,
          because it is navigation rather than a setting, and a full-width row so the whole thing is
          the target (NAV_LINK_CLASS's `w-fit` is for a one-word arrow link, not a row). */}
      {noHousehold ? null : (
        <nav aria-label="Programs and settings">
          {/* `NAV_ROW_CLASS`: this row's classes and the rail's are the same row, and were the
              same string written twice until `UI-5` named it. FAM-1 7b-i: Programs first, the
              page a parent opens most; stacked, as the tiles are. */}
          <ul className="flex flex-col gap-2">
            <li>
              <Link href={PROGRAMS_PATH} className={NAV_ROW_CLASS}>
                <span className="text-sm font-medium">{BUILDER_COPY.programsNavLink}</span>
              </Link>
            </li>
            <li>
              <Link href={SETTINGS_PATH} className={NAV_ROW_CLASS}>
                <span className="text-sm font-medium">{SETTINGS_COPY.navLink}</span>
                {archivedCount > 0 ? (
                  <span className="text-muted-foreground text-sm">
                    {SETTINGS_COPY.archivedCount(archivedCount)}
                  </span>
                ) : null}
              </Link>
            </li>
          </ul>
        </nav>
      )}

      {/* `mt-auto`: the block sits at the BOTTOM of the page, below the thing the screen is for.
          🔴 **`gap-6` and a `border-t`, not a bare stack — AUTH-1 1c-3b.** `ThemeToggle`'s committed
          argument for living here is that "a mis-tap costs nothing". That stops being true for the
          BLOCK the moment sign-out joins it: on a two-profile household the page is short, so
          `mt-auto` puts this in the fat part of the thumb zone. The rule separates them and the
          order puts the consequential control last, in reading order.
          **Stacked, never a row:** at 200% text the theme group alone is ~356px against a 328px
          budget at 360px, and survives only by `flex-wrap` INSIDE a child — the "width math, not
          wrap luck" trap. Stacking makes no arithmetic load-bearing. */}
      <div className="mt-auto flex flex-col gap-6">
        <ThemeToggle />
        <div className="flex flex-col items-start gap-2 border-t pt-6">
          {/* On setup the header that carries it is the screen's, so the account line sits with
              Sign out: which account the group will belong to, read before signing out of it. */}
          {setup ? accountLine : null}
          {/* `clerkIsConfigured()` gates the live control because `ClerkRoot` (`p/layout.tsx`) renders no
              `<ClerkProvider>` without keys, and `useClerk()` would throw. Both harnesses blank the
              keys on purpose, so the placeholder is what they capture and axe measures — see
              `components/profiles/sign-out.tsx`. */}
          {clerkIsConfigured() ? (
            <SignOutButton accountLineId={accountLineId} />
          ) : (
            <SignOutPlaceholder accountLineId={accountLineId} />
          )}
          <p id={SIGN_OUT_CONSEQUENCE_ID} className="text-foreground max-w-prose text-sm">
            {/* The no-group state has no group to name: its own line (`signOutConsequence`). */}
            {signOutConsequence(noHousehold)}
          </p>
        </div>
      </div>
    </AppShell>
  );
}
