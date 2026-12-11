import { randomUUID } from 'node:crypto';

import { TRACKING_TYPE } from '@mat-plan/shared';
import { familyProgram } from '@mat-plan/shared/program/fixtures';
import { expect, test } from '@playwright/test';

import {
  addedText,
  addItemsText,
  BUILDER_COPY,
  COPY_COPY,
  copiedText,
  copyTitle,
  copyToLabel,
  EDITOR_COPY,
  ITEM_PICKER_COPY,
  PUT_ON_COPY,
  renameLabel,
} from '../components/program-builder/builder-text';
import { newWorkoutPath, programPath, PROGRAMS_PATH, workoutPath } from '../lib/program-routes';
import { SHEET_COPY } from '../components/ui/sheet';
import { NOT_FOUND_COPY } from '../lib/constants';
import { expectNoOverflowWithin } from './a11y-checks';
import { NARROW_VIEWPORT } from './contexts';
import { createProgram, openPrograms } from './steps';

/**
 * FAM-1 7b-i and 7b-ii — the program builder's pages, end to end against the fixture world
 * (`SEED_FIXTURES=1`: "Family program" with "Heavy A", "Stretching", "Adult One’s program").
 *
 * - **It starts at `/p` and taps Programs**, as a parent does, so the Home row is proved too.
 * - 🔴 **Names are unique per run** (`Date.now()` in base 36, plus the worker): nothing can be
 *   deleted and CI retries once, so a fixed name would answer `name_taken` on the retry. What it
 *   creates stays in the e2e database, and no other spec reads these programs.
 * - **It never edits a fixture program**: it copies OUT of "Family program" into its own, so the
 *   preview walk and the day page specs see the fixture world unchanged.
 * - **Put on (FAM-1 15) uses only this run's program and this run's athlete**, never a fixture
 *   program or a seeded athlete (`seed-ids.ts`), so a retry and the day page specs see the world as
 *   seeded. The athlete is archived in `afterEach`; archiving does not free a slot, so each run
 *   spends one of `MAX_HOUSEHOLD_ATHLETES`' 25 on the throwaway database.
 * - At 360px, the width the app commits to, because the builder is used on a phone.
 */
test.use({ viewport: NARROW_VIEWPORT });

const FIXTURE_WORKOUT = 'Heavy A';

test('a parent creates and renames a program, then copies a workout into it', async ({
  page,
}, info) => {
  const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
  const name = `E2E ${stamp}`;
  const renamed = `E2E renamed ${stamp}`;

  await openPrograms(page);
  await createProgram(page, name);
  await expect(page).toHaveTitle(new RegExp(`^${BUILDER_COPY.programTitle}\\b`));
  // Put on is wired (step 15): a new program offers it.
  await expect(page.getByRole('button', { name: PUT_ON_COPY.open })).toBeVisible();

  await page.getByRole('button', { name: renameLabel(name) }).click();
  await page.getByLabel(BUILDER_COPY.programName, { exact: true }).fill(renamed);
  await page.getByRole('button', { name: BUILDER_COPY.save, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(renamed);
  const mine = page.url();

  // Copy a seeded workout out of the fixture program into this one.
  await page.getByRole('link', { name: BUILDER_COPY.backToPrograms }).click();
  await expect(page).toHaveURL(PROGRAMS_PATH);
  await expect(page.getByRole('link', { name: renamed })).toBeVisible();
  await page.getByRole('link', { name: familyProgram.name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(familyProgram.name);
  await page.getByRole('button', { name: copyToLabel(FIXTURE_WORKOUT) }).click();
  const dialog = page.getByRole('dialog', { name: copyTitle(FIXTURE_WORKOUT) });
  await expect(dialog).toBeVisible();
  // The open dialog's a11y bar is `program-builder.a11y.spec.ts`'s (axe needs that project's CSP
  // bypass). The sheet is fixed, so the document-level check cannot see inside it.
  await expectNoOverflowWithin(dialog, 'Copy dialog');
  await dialog.getByLabel(COPY_COPY.to, { exact: true }).selectOption({ label: renamed });
  await dialog.getByRole('button', { name: COPY_COPY.copy, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(copiedText(FIXTURE_WORKOUT, renamed, [], false)).first(),
  ).toBeAttached();

  await page.goto(mine);
  await expect(
    page
      .getByRole('region', { name: BUILDER_COPY.workouts })
      .getByRole('link', { name: new RegExp(`^${FIXTURE_WORKOUT}`) }),
  ).toBeVisible();
});

/** The id at the end of a builder URL. */
const lastId = (url: string) => new URL(url).pathname.split('/').at(-1)!;

test('a parent writes a new workout with two items, saves, and Back never reopens the editor', async ({
  page,
}, info) => {
  const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
  const program = `E2E workouts ${stamp}`;
  const workout = `E2E workout ${stamp}`;

  await openPrograms(page);
  await createProgram(page, program);
  const mine = page.url();
  const workouts = page.getByRole('region', { name: BUILDER_COPY.workouts });
  await workouts.getByRole('link', { name: BUILDER_COPY.newWorkout }).click();
  await expect(page).toHaveURL(newWorkoutPath(lastId(mine)));
  await expect(page).toHaveTitle(new RegExp(`^${EDITOR_COPY.newWorkout}\\b`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.newWorkout);
  // The back link names the program (the page passes `program`).
  await expect(page.getByRole('link', { name: new RegExp(program) })).toBeVisible();

  await page.getByLabel(EDITOR_COPY.workoutName, { exact: true }).fill(workout);
  await page.getByRole('button', { name: ITEM_PICKER_COPY.open }).click();
  const picker = page.getByRole('dialog', { name: ITEM_PICKER_COPY.title });
  await expect(picker).toBeVisible();
  for (const item of ['Chin-up', 'Squat jump']) {
    await picker.getByRole('searchbox').fill(item);
    // The row's name is "<item>, <its lines>" (movement-picker.tsx), so the item ends at the comma:
    // searching "Chin-up" also lists "Weighted chin-up", which this never matches. Chrome puts a space
    // between the row's stacked spans when it builds the name ("Squat jump , Reps"), hence `\s*`.
    // Test-library names since CAT-3 F1-i: a fixtures database holds no old built-in.
    await picker.getByRole('checkbox', { name: new RegExp(`^${item}\\s*,`) }).click();
    if (item === 'Chin-up') {
      // The narrowing is real: the longer name is listed too, and only the intended row is ticked.
      const longer = picker.getByRole('checkbox', { name: /^Weighted chin-up\s*,/ });
      await expect(longer).toBeVisible();
      await expect(longer).not.toBeChecked();
    }
  }
  // "2 items added." is said only once the picker is gone: jsdom closes the sheet before a frame,
  // so only a browser can show the order (guide invariant 16).
  await page.evaluate((said) => {
    const seen = window as unknown as { heardWithPickerOpen?: boolean };
    new MutationObserver(() => {
      if (seen.heardWithPickerOpen !== undefined) return;
      const live = document.querySelectorAll('[role="status"], [role="alert"], [aria-live]');
      if ([...live].some((node) => node.textContent?.includes(said))) {
        seen.heardWithPickerOpen = !!document.querySelector('[role="dialog"]');
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  }, addedText(2));
  await picker.getByRole('button', { name: addItemsText(2) }).click();
  await expect(picker).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { heardWithPickerOpen?: boolean }).heardWithPickerOpen,
      ),
    )
    .toBe(false);

  for (const item of ['Chin-up', 'Squat jump']) {
    await page
      .getByRole('group', { name: item, exact: true })
      .getByLabel(EDITOR_COPY.sets, { exact: true })
      .fill('3');
  }
  await page.getByRole('button', { name: EDITOR_COPY.save, exact: true }).click();
  await expect(page).toHaveURL(mine);
  await expect(workouts.getByRole('link', { name: new RegExp(`^${workout}`) })).toBeVisible();

  // 🔴 U1-1: Save REPLACED the editor's entry with the program page, so the first Back shows the
  // program page again (accepted: guide invariant 15), never `/workouts/new` or an editor holding
  // the draft from before the save, whose Save could overwrite it.
  await page.goBack();
  await expect(page).toHaveURL(mine);
  await page.reload();
  await expect(workouts.getByRole('link', { name: new RegExp(`^${workout}`) })).toHaveCount(1);

  // The saved workout opens in its editor, with its two items in order.
  await workouts.getByRole('link', { name: new RegExp(`^${workout}`) }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.editWorkout);
  await expect(page).toHaveTitle(new RegExp(`^${EDITOR_COPY.editWorkout}\\b`));
  await expect(
    page.getByRole('region', { name: EDITOR_COPY.items }).getByRole('heading', { level: 3 }),
  ).toHaveText(['Chin-up', 'Squat jump']);
});

test('a workout opened under another of the household’s programs is the builder’s 404', async ({
  page,
}) => {
  await openPrograms(page);
  await page.getByRole('link', { name: familyProgram.name }).click();
  await page
    .getByRole('region', { name: BUILDER_COPY.workouts })
    .getByRole('link', { name: new RegExp(`^${FIXTURE_WORKOUT}`) })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EDITOR_COPY.editWorkout);
  const heavyA = lastId(page.url());
  // Any other program of the household's: Adult One's, found by tapping, never by a typed id.
  await page.goto(PROGRAMS_PATH);
  await page.getByRole('link', { name: /^Adult One’s program/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adult One’s program');
  const adult = lastId(page.url());
  await page.goto(workoutPath(adult, heavyA));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND_COPY.heading);
  // And a random id under a real program is the same 404.
  await page.goto(workoutPath(adult, randomUUID()));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND_COPY.heading);
});

test('a program id the household does not have is the builder’s 404, with the way back', async ({
  page,
}) => {
  // The content, not the status: the app is force-dynamic, so Next has sent a 200 header before
  // `notFound()` throws (docs/lessons.md → "`notFound()` route returns HTTP 200").
  await page.goto(programPath(randomUUID()));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND_COPY.heading);
  await expect(page.getByRole('main')).toHaveCount(1);
  await page.getByRole('link', { name: BUILDER_COPY.backToPrograms }).click();
  await expect(page).toHaveURL(PROGRAMS_PATH);
});

/**
 * 🔴 **A server action while a sheet stays open must not strand its history entry** (2026-11-19).
 * "+ New item" saves through a Server Action that revalidates, and Next's router then rewrites the
 * current history entry without the sheet's key; the picker used to skip its pop on Close, so the
 * next Back press did nothing. One Back after Close must leave the editor.
 */
test('one Back after making an item in the open picker and closing it leaves the editor', async ({
  page,
}, info) => {
  const stamp = `${Date.now().toString(36)}${info.workerIndex}`;
  await openPrograms(page);
  await createProgram(page, `E2E back ${stamp}`);
  const programPage = page.url();
  await page
    .getByRole('region', { name: BUILDER_COPY.workouts })
    .getByRole('link', { name: BUILDER_COPY.newWorkout })
    .click();
  await page.waitForURL(/\/workouts\/new$/);
  const editor = page.url();
  await page.getByRole('button', { name: ITEM_PICKER_COPY.open }).click();
  const picker = page.getByRole('dialog', { name: ITEM_PICKER_COPY.title });
  await expect(picker).toBeVisible();
  await picker.getByRole('button', { name: ITEM_PICKER_COPY.newItem }).click();
  await picker.getByLabel(ITEM_PICKER_COPY.name, { exact: true }).fill(`E2E item ${stamp}`);
  await picker.getByLabel(ITEM_PICKER_COPY.tracks).selectOption(TRACKING_TYPE.reps);
  await picker.getByRole('button', { name: ITEM_PICKER_COPY.create, exact: true }).click();
  // Created and selected: the picker is still open, and the save has revalidated the page.
  await expect(
    picker.getByRole('checkbox', { name: new RegExp(`^E2E item ${stamp}\\s*,`) }),
  ).toBeChecked();
  // The footer's Close. The header has one too, and the footer always comes after it in the DOM
  // (`sheet.tsx`), so the last match is the footer's.
  await picker.getByRole('button', { name: SHEET_COPY.close, exact: true }).last().click();
  await expect(picker).toBeHidden();
  // Exactly one entry back: the program page, not the editor (a stranded entry) and not further
  // (a second pop).
  await page.goBack();
  await expect(page).toHaveURL(programPage);
  expect(editor).not.toBe(programPage);
});
