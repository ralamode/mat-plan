import { PROFILE_KIND, PROFILE_KIND_STANDALONE_LABELS, TRACKING_TYPE } from '@mat-plan/shared';
import { familyProgram, todayTwoPrograms } from '@mat-plan/shared/program/fixtures';
import { expect, test, type Page } from '@playwright/test';

import { PROGRAM_COPY } from '../components/day/day-copy';
import {
  BUILDER_COPY,
  keepLabel,
  NO_PROGRAM_YET_LINE,
  PUT_ON_COPY,
  takenOffText,
  takeOffLabel,
} from '../components/program-builder/builder-text';
import { APP_HOME_PATH, MIN_TAP_TARGET_PX, SETTINGS_COPY } from '../lib/constants';
import { lastDayText } from '../lib/date';
import { PROGRAMS_PATH } from '../lib/program-routes';
import { expectNoOverflowWithin } from './a11y-checks';
import { NARROW_VIEWPORT } from './contexts';
import {
  addAthlete,
  archiveAdded,
  copyOntoEveryWeekday,
  createProgram,
  isoDaysAgo,
  openPrograms,
  programRowTick,
  putOnFromToday,
  settled,
} from './steps';

/**
 * FAM-1 15 — the journey that crosses the program builder and the day page, end to end against the
 * fixture world (`SEED_FIXTURES=1`). Contract-owned since BETA1-G1 chunk 0 PR 13: it reads both the
 * builder's words and the day page's, so it sits in neither lane's spec (the milestone: "the
 * contract owner's real-only cases go in spec files of their own"), and neither lane's spec imports
 * the other's. Moved unchanged from `program-builder.spec.ts`; that file's rules hold here too: names
 * unique per run, never a fixture program edited, only this run's program and athlete, at 360px.
 */
test.use({ viewport: NARROW_VIEWPORT });

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// FAM-1 15 — a parent puts a new athlete on a program, and the athlete logs it.

/**
 * The fixture program's workout with a Check item, found from the contract's fixtures (as
 * `day-page.spec.ts` finds its rows), never by position: a ✓ on a Check logs in one tap.
 */
const familyProgramId = todayTwoPrograms.currentPrograms.find(
  (p) => p.name === familyProgram.name,
)!.programPublicId;
const CHECK_WORKOUT = todayTwoPrograms.workouts.find(
  (w) =>
    w.programPublicId === familyProgramId &&
    w.items.some((i) => i.trackingType === TRACKING_TYPE.check),
)!;
const CHECK_ITEM = CHECK_WORKOUT.items.find((i) => i.trackingType === TRACKING_TYPE.check)!.name;

/**
 * The day page's Programs link, inside "Not on a program." and after its "Put {name} on a
 * program" sentence: the app shell's own Programs link is elsewhere on the page.
 */
const programsLink = (page: Page, athlete: string) =>
  page
    .locator('p', { hasText: PROGRAM_COPY.notYetPutOn(athlete) })
    .getByRole('link', { name: PROGRAM_COPY.programs, exact: true });

/**
 * A kid's Home tile, by its accessible name: the name and kind only (`aria-labelledby`, 15 PR 3),
 * so the programs line, its description, never changes what the link is called.
 */
const homeTile = (page: Page, athlete: string) =>
  page
    .getByRole('list', { name: SETTINGS_COPY.athletes })
    .getByRole('link', { name: `${athlete} ${PROFILE_KIND_STANDALONE_LABELS.kid}`, exact: true });

/** This run's athletes, archived after each test so the picker does not fill with them. */
const added: string[] = [];

test.afterEach(async ({ page }) => {
  test.setTimeout(60_000);
  await archiveAdded(page, added.splice(0));
});

test('a parent puts a new athlete on a program, the athlete logs it, then off and back on', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
  const program = `E2E put on ${stamp}`;
  const athlete = `E2E athlete ${stamp}`;

  // 1. This run's program, with the fixture's Check workout on every day of the week, so the run
  //    passes whatever day it is.
  await openPrograms(page);
  await createProgram(page, program);
  const mine = page.url();
  await copyOntoEveryWeekday(page, {
    from: familyProgram.name,
    workout: CHECK_WORKOUT.name,
    to: program,
  });

  // 2. This run's athlete, added as a parent does. They land on their day page, which is on no
  //    program yet and links to Programs (15 PR 2); following it reaches the Programs page.
  await addAthlete(page, athlete, PROFILE_KIND.kid, added);
  await expect(page.getByRole('heading', { name: new RegExp(athlete), level: 1 })).toBeVisible();
  // At 360px: the link is a full tap target and the notice it sits in does not overflow.
  const link = programsLink(page, athlete);
  const box = await link.boundingBox();
  expect(box?.height ?? 0, 'the Programs link is a 44px tap target').toBeGreaterThanOrEqual(
    MIN_TAP_TARGET_PX,
  );
  expect(box?.width ?? 0, 'the Programs link is 44px wide').toBeGreaterThanOrEqual(
    MIN_TAP_TARGET_PX,
  );
  await expectNoOverflowWithin(
    page.locator('p', { hasText: PROGRAM_COPY.notYetPutOn(athlete) }),
    'not-on-a-program notice',
  );
  await link.click();
  await expect(page).toHaveURL(PROGRAMS_PATH);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BUILDER_COPY.programs);

  // Home's tile says they are on no program yet (15 PR 3).
  await page.goto(APP_HOME_PATH);
  await expect(homeTile(page, athlete)).toHaveAccessibleDescription(NO_PROGRAM_YET_LINE);

  // 3. Put them on from today. The dialog names who is starting.
  await page.goto(mine);
  const putOn = await putOnFromToday(page, program, athlete);

  // 3b. Home's tile now names the program, in the day page's words, with no overflow at 360px (15 PR 3).
  await page.goto(APP_HOME_PATH);
  await expect(homeTile(page, athlete)).toHaveAccessibleDescription(PROGRAM_COPY.line([program]));
  await expectNoOverflowWithin(homeTile(page, athlete), 'Home tile with its programs line');
  await page.goto(mine);

  // 4. Their name under "Who's on it" opens their day page, which shows the program's workout.
  const who = page.getByRole('region', { name: BUILDER_COPY.whosOnIt });
  await who.getByRole('link', { name: athlete, exact: true }).click();
  await expect(page.getByRole('heading', { name: new RegExp(athlete), level: 1 })).toBeVisible();
  const tick = programRowTick(page, CHECK_WORKOUT.name, CHECK_ITEM);
  await tick.click();
  await settled(tick, true);
  await page.reload();
  await expect(tick, 'the ✓ was saved').toHaveAttribute('aria-pressed', 'true');

  // 5. Take off: they had logged today, so they come off after today, and the line says so.
  await page.goto(mine);
  await who.getByRole('button', { name: takeOffLabel(athlete) }).click();
  await expect(page.getByText(takenOffText(athlete, program, true))).toBeAttached();
  await expect(who.getByRole('button', { name: takeOffLabel(athlete) })).toHaveCount(0);
  const lastDayToday = lastDayText(isoDaysAgo(0), isoDaysAgo(0));
  await expect(who.getByText(lastDayToday, { exact: false })).toBeVisible();
  // Home's tile says the same: the program is still named, with its last day (15 PR 3).
  await page.goto(APP_HOME_PATH);
  await expect(homeTile(page, athlete)).toHaveAccessibleDescription(
    PROGRAM_COPY.line([`${program} (${lastDayToday})`]),
  );
  await page.goto(mine);

  // 6. Put them back on before midnight: the same stretch, no last day, and Take off is back.
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  await expect(putOn).toBeVisible();
  await putOn.getByRole('checkbox', { name: athlete, exact: true }).check();
  await expect(putOn.getByText(PUT_ON_COPY.stayOnNoGap)).toBeVisible();
  await putOn.getByRole('button', { name: keepLabel(1, program) }).click();
  await expect(putOn).toBeHidden();
  await expect(who.getByRole('button', { name: takeOffLabel(athlete) })).toBeVisible();
  await expect(who.getByText(lastDayToday, { exact: false })).toHaveCount(0);
});
