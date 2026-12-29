import {
  BODYWEIGHT_BOUNDS,
  BODYWEIGHT_UNITS,
  DEFAULT_BODYWEIGHT_UNIT,
  PRACTICE_MINUTES_MAX,
  QUANTITY_DECIMALS,
  SURE_GRACE_MS,
} from '@mat-plan/shared';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

import { WEIGH_IN_COPY } from '../components/day/weigh-in-copy';
import {
  AMEND_COPY,
  athleteRoutinePath,
  BODYWEIGHT_COPY,
  changeLabel,
  LAST_TIME_PREFIX,
  MIN_TAP_TARGET_PX,
  PRACTICE_COPY,
  ROUTINE_COPY,
} from '../lib/constants';
import { formatValueUnit } from '../lib/entries/format-value-unit';
import { noteWhen, saidWhen, sinceWhen } from '../lib/entries/last-time';
import { LIFE_ACTIVITIES } from '../lib/life/life-activities';

import { expectNoAxeViolations, expectNoOverflowWithin, expectTapTargets } from './a11y-checks';
import { expectDoubleText, setDoubleText, setTextSize, SMALLEST_VIEWPORT } from './contexts';
import {
  addAthlete,
  bodyweightSection,
  changeWeight,
  escapeRegExp,
  farNoteName,
  isoDaysAgo,
  lifeSection,
  logBodyweight,
  loggedWeight,
  logPractice,
  openCollapsed,
  practiceChange,
  shownWeight,
  tenth,
} from './steps';

/**
 * **V1-24 3b-bw — the bodyweight row, end to end: ✓, Change, a blank ✓ that clears, re-entry.**
 *
 * 🔴 **On an athlete this test CREATES, never a seeded one.** A clear hides a weigh-in, and nothing in
 * the app restores it; Athlete Two's history is what `export-csv.spec.ts` reads. A new athlete also
 * makes a retry start clean: the name carries the attempt, so a retry gets a fresh, empty athlete
 * instead of reading what the first attempt left. (`MAX_HOUSEHOLD_ATHLETES` bounds the household; the
 * e2e database is fresh per run, so one athlete per run is this file's cost per test.)
 *
 * With L12's change line on each logged weight (BETA1-G1 3a, L2-1): "First weigh-in" with none before,
 * else the change since yesterday's, on the row, in the ✓'s announcement and describing Change; and
 * "First weigh-in" again once yesterday's is cleared, since a cleared weigh-in is no "one before". Not
 * in the folded line yet (board `lane/day-page-2/folded-detail-held`).
 *
 * Covered elsewhere: every copy state, the archived refusal and the island's focus rules
 * (`bodyweight-section.test.tsx`, `single-value-live.test.tsx`); 360px and axe (`a11y.spec.ts`).
 */
test('log with ✓, change, clear with a blank ✓, then re-enter, with focus at each step', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const route = await addKid(page, '3B-BW', testInfo);

  const section = bodyweightSection(page);
  const field = section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true });
  const status = section.getByRole('status');

  // ── Yesterday first, so today has a "Last time" (a new athlete can view yesterday) ──────────
  const YESTERDAY = '70.5';
  await page.goto(`${route}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });
  await expect(section.getByText(new RegExp(`^${LAST_TIME_PREFIX}`))).toHaveCount(0); // nothing before it
  await logBodyweight(page, YESTERDAY);
  // L12 with none before: "First weigh-in", under the row and after the weight it announces.
  await expect(status).toHaveText(
    WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(shownWeight(YESTERDAY)), [WEIGH_IN_COPY.first]),
  );
  await expect(section.getByText(WEIGH_IN_COPY.first, { exact: true })).toBeVisible();

  // ── Today: "Last time" with no day suffix, then ✓ ──────────────────────────────────────────
  await page.goto(route, { waitUntil: 'networkidle' });
  await expect(
    section.getByText(BODYWEIGHT_COPY.lastTime(shownWeight(YESTERDAY), null), { exact: true }),
  ).toBeVisible();
  const FIRST = '71.2';
  await logBodyweight(page, FIRST); // asserts the logged row and focus on Change
  // L12 with one before: the change since yesterday's, announced with the weight and describing
  // the Change that now holds focus.
  const sinceFirst = gainSince(FIRST, YESTERDAY, isoDaysAgo(1));
  await expect(status).toHaveText(announcedLog(FIRST, YESTERDAY, isoDaysAgo(1)));
  await expectDescribesChange(page, FIRST, sinceFirst);

  // ── Change: opens selected, so one digit replaces the value; ✕ and Escape hand focus back ────
  await changeWeight(page, FIRST).click();
  const editor = section.getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), {
    exact: true,
  });
  await expect(editor).toBeFocused();
  await editor.press('9'); // replaces the selection
  await expect(editor).toHaveValue('9');
  await section.getByRole('button', { name: BODYWEIGHT_COPY.cancelLabel, exact: true }).click();
  await expect(changeWeight(page, FIRST)).toBeFocused();
  // Escape cancels too, from the field and from the ✓ (a keyboard user's Cancel).
  await changeWeight(page, FIRST).click();
  await editor.press('Escape');
  await expect(changeWeight(page, FIRST)).toBeFocused();
  await changeWeight(page, FIRST).click();
  await section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(changeWeight(page, FIRST)).toBeFocused();

  // ── Save a correction ───────────────────────────────────────────────────────────────────────
  const CORRECTED = '71.8';
  await changeWeight(page, FIRST).click();
  await editor.fill(CORRECTED);
  await section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true }).click();
  await expect(loggedWeight(page, CORRECTED)).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText(announcedChange(CORRECTED, YESTERDAY, isoDaysAgo(1)));
  await expect(changeWeight(page, CORRECTED)).toBeFocused();
  // The line follows the corrected weight: it is read from the row, not kept from the ✓.
  await expectDescribesChange(page, CORRECTED, gainSince(CORRECTED, YESTERDAY, isoDaysAgo(1)));

  // ── Clear: the ✓ is named Clear while the field is empty, and the line says what happened ───────
  await changeWeight(page, CORRECTED).click();
  await expect(section.getByText(BODYWEIGHT_COPY.clearHint, { exact: true })).toBeVisible();
  await editor.fill('');
  await section.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel, exact: true }).click();
  await expect(status).toHaveText(BODYWEIGHT_COPY.announcedCleared(shownWeight(CORRECTED)), {
    timeout: 15_000,
  });
  await expect(status).toBeVisible();
  await expect(field).toBeFocused();
  // The field returns, empty, with "Last time" still yesterday's: a cleared row is no hint.
  await expect(field).toHaveValue('');
  await expect(loggedWeight(page, CORRECTED)).toHaveCount(0);

  // ── Re-enter: a fresh client id, so the cleared row's is never replayed ─────────────────────
  const AGAIN = '72';
  await logBodyweight(page, AGAIN);
  const sinceAgain = gainSince(AGAIN, YESTERDAY, isoDaysAgo(1));
  await expect(status).toHaveText(announcedLog(AGAIN, YESTERDAY, isoDaysAgo(1)));
  // A fresh server render agrees: the writes reached the rows, not only the client. Coming back to
  // a logged day, the weight is one line that shows it (FAM-1 12c-iii), with its change line as the
  // line's detail (L12; 3a L1-6 lays it out at 320px with 200% text, the test below).
  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    section.getByRole('heading').getByRole('button', { expanded: false }),
  ).toHaveAccessibleName(`${BODYWEIGHT_COPY.heading}, ${sinceAgain}, ${shownWeight(AGAIN)}`);
  // Opened, the fresh render's change line is still the one since yesterday's.
  await openCollapsed(section, BODYWEIGHT_COPY.heading);
  await expectDescribesChange(page, AGAIN, sinceAgain);

  // ── Yesterday: clear it, and its re-entry shows no hint (nothing before it) ────────────────
  await page.goto(`${route}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });
  await openCollapsed(section, BODYWEIGHT_COPY.heading);
  await clearFrom(page, YESTERDAY);
  await expect(field).toBeFocused();
  await expect(section.getByText(new RegExp(`^${LAST_TIME_PREFIX}`))).toHaveCount(0);

  // ── Today again: with yesterday's cleared, today's weigh-in is the first ───────────────────
  // A cleared weigh-in is no "one before": the line says so on the row and describes Change.
  await page.goto(route, { waitUntil: 'networkidle' });
  await openCollapsed(section, BODYWEIGHT_COPY.heading);
  await expectDescribesChange(page, AGAIN, WEIGH_IN_COPY.first);
  await expect(section.getByText(sinceAgain, { exact: true })).toHaveCount(0);
});

async function clearFrom(page: Page, value: string): Promise<void> {
  const section = bodyweightSection(page);
  await changeWeight(page, value).click();
  await section
    .getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), { exact: true })
    .fill('');
  await section.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel, exact: true }).click();
  await expect(section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true })).toBeVisible({
    timeout: 15_000,
  });
}

/**
 * **BETA1-G1 3a, L2-e — the note before a far weigh-in, live, and at 320px with 200% text** (spec
 * L13, and L16 on the weigh-in). The note's rules are unit-tested beside `bodyweight-far-note.tsx`;
 * this is the live page's proof: the action is never called for a held ✓, focus and the live region
 * do what L16 says, and the open note fits the narrowest width at the largest text.
 *
 * **200% text is the browser's own font-size setting**, as the 3a plan says, so the form's
 * `max-width: 20rem` wrap is reached the way a person's setting reaches it (`contexts.ts`,
 * `setDoubleText`).
 *
 * On an athlete it creates, as the test above: the reference must be the one weigh-in it logged.
 * Once saved, L12's change line (L2-1) is measured at the same width and text size. Then L2-3: the
 * same note on Change, fitting inside the logged row's editor, and a fix back to a near weight stored
 * at once (the reference is the weigh-in before the day, never the row being changed). Each field's
 * width is checked with `WIDEST_WEIGHT` typed in it, not with the shorter weights the flow saves.
 */
test('a far weigh-in asks first, and its note fits 320px at 200% text', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const route = await addKid(page, 'L2-E', testInfo);
  const section = bodyweightSection(page);
  const field = section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true });
  const tick = section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel, exact: true });
  const status = section.getByRole('status');

  // ── The reference: yesterday's weigh-in ────────────────────────────────────────────────────
  const REFERENCE = '70';
  const yesterday = isoDaysAgo(1);
  await page.goto(`${route}?d=${yesterday}`, { waitUntil: 'networkidle' });
  await logBodyweight(page, REFERENCE);

  // ── Today, at 320px with the browser's text at 200% ───────────────────────────────────────
  await openAtDoubleText(page, route);

  const when = noteWhen(isoDaysAgo(0), yesterday);
  const fix = section.getByRole('button', { name: WEIGH_IN_COPY.fixNumber, exact: true });

  // ── A number that fits only the other unit: 32 lb is far from 70 lb, and 32 kg is not ──────
  const IN_KG = '32';
  await field.fill(IN_KG);
  // The caret away from the end, so only Fix can put it back there (a script focus restores it).
  await field.evaluate((el: HTMLInputElement) => el.setSelectionRange(0, 0));
  await tick.click();
  // What a screen reader hears: the ✓ glyph is hidden and the button's own name read in its place.
  // Chromium's name joins the screen-reader-only span with a space before the closing period.
  const [beforeTick, afterTick] = WEIGH_IN_COPY.otherUnit(OTHER_UNIT).split('✓');
  const kgNote = section.getByRole('group', {
    name: new RegExp(
      `^${escapeRegExp(`${farNoteName(IN_KG, REFERENCE, when)} ${beforeTick}${BODYWEIGHT_COPY.logLabel}`)}\\s?` +
        `${escapeRegExp(afterTick!)}$`,
    ),
  });
  await expect(kgNote).toBeFocused();
  await expect(section.getByRole('alert')).toHaveCount(0);
  // Fix: back to the field, the caret after the number, nothing saved.
  await fix.click();
  await expect(kgNote).toHaveCount(0);
  await expect(field).toBeFocused();
  expect(
    await field.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]),
    'the caret sits after the number',
  ).toEqual([IN_KG.length, IN_KG.length]);

  // ── A far number in the unit picked: the ✓ stores nothing and the note takes focus ────────
  const FAR = '77.9';
  await field.fill(FAR);
  await tick.click();
  const note = section.getByRole('group', { name: farNoteName(FAR, REFERENCE, when), exact: true });
  await expect(note).toBeFocused();
  await expect(section.getByRole('alert')).toHaveCount(0);
  // L16: a soft note takes focus and the region stays quiet; the field is described by the note.
  await expect(status).toHaveText('');
  expect(
    (await field.getAttribute('aria-describedby'))?.split(' '),
    'the field is described by the note',
  ).toContain(await note.getAttribute('aria-labelledby'));
  await expect(loggedWeight(page, FAR)).toHaveCount(0);

  // L16's layout, with the note open: nothing in the section spills past its box or the screen.
  await expectSectionFits(
    page,
    bodyweightSection(page),
    'the weigh-in with its note at 320px, 200% text',
  );
  // The two answers: Fix first, Save second, stacked, each inside the note and at least 44px tall.
  const save = section.getByRole('button', {
    name: WEIGH_IN_COPY.saveValue(shownWeight(FAR)),
    exact: true,
  });
  const [noteBox, fixBox, saveBox] = await Promise.all(
    [note, fix, save].map(async (l) => (await l.boundingBox())!),
  );
  for (const [label, box] of [
    ['Fix', fixBox],
    ['Save', saveBox],
  ] as const) {
    expect(box.height, `${label} is at least 44px tall`).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
    expect(box.x, `${label} starts inside the note`).toBeGreaterThanOrEqual(noteBox.x);
    expect(box.x + box.width, `${label} ends inside the note`).toBeLessThanOrEqual(
      noteBox.x + noteBox.width + 1,
    );
  }
  expect(saveBox.y, 'Save sits below Fix').toBeGreaterThanOrEqual(fixBox.y + fixBox.height);
  await expectNoAxeViolations(page, 'the far weigh-in note at 320px, 200% text');

  // ── Typing clears the note: it was about that number. The widest weight fits the field ────
  await field.fill(WIDEST_WEIGHT);
  await expect(note).toHaveCount(0);
  await expectSectionFits(page, section, 'the weigh-in with the widest weight at 320px, 200% text');
  expect(
    await field.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth),
    `320px: the widest weight (${WIDEST_WEIGHT}) fits its field`,
  ).toBe(true);
  // Where the row wraps (bodyweight-form.tsx's docblock): at 320px the field takes the line, and
  // the unit and the ✓ wrap beneath it, side by side.
  await expectWeighInWrap(page, '320px, 200% text', { unitBeneath: true });
  // At 390px the three once shared a line and the field held ~70px of text: the commonest phone.
  await page.setViewportSize({ width: 390, height: SMALLEST_VIEWPORT.height });
  await expectSectionFits(page, section, 'the weigh-in with the widest weight at 390px, 200% text');
  expect(
    await field.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth),
    `390px: the widest weight (${WIDEST_WEIGHT}) fits its field`,
  ).toBe(true);
  // At 390px the unit stays beside the field and the ✓ wraps beneath them, alone.
  await expectWeighInWrap(page, '390px, 200% text', { unitBeneath: false });
  await page.setViewportSize(SMALLEST_VIEWPORT);
  await field.fill(FAR);
  await tick.click();
  await expect(note).toBeFocused();

  // ── "Save 77.9 lb" stores at once, says so, and hands focus to Change ─────────────────────
  await save.click();
  await expect(loggedWeight(page, FAR)).toBeVisible({ timeout: 15_000 });
  const sinceFar = gainSince(FAR, REFERENCE, yesterday);
  await expect(status).toHaveText(announcedLog(FAR, REFERENCE, yesterday));
  await expect(changeWeight(page, FAR)).toBeFocused();
  await expect(note).toHaveCount(0);

  // ── L12's change line, at 320px with 200% text: on the row, describing Change, and fitting ──
  await expectDescribesChange(page, FAR, sinceFar);
  await expectSectionFits(
    page,
    bodyweightSection(page),
    'the logged weigh-in and its change line at 320px, 200% text',
  );
  // The logged row's Change (and every other control) stays a 44px target at this size.
  await expectTapTargets(page, 'the logged weigh-in at 320px, 200% text');
  await expectNoAxeViolations(page, 'the logged weigh-in and its change line at 320px, 200% text');

  // ── L2-3: the same note on Change, measured from yesterday's, never from the row being changed ─
  const editor = section.getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), {
    exact: true,
  });
  const amendTick = section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true });
  const FARTHER = '90';
  await changeWeight(page, FAR).click();
  // The editor's field is narrower than the first log's, and holds the widest weight all the same.
  await editor.fill(WIDEST_WEIGHT);
  await expectChangeLineFits(page, `320px, 200% text, ${WIDEST_WEIGHT} typed`, weighInChange(page));
  await editor.fill(FARTHER);
  await amendTick.click();
  const changeNote = section.getByRole('group', {
    name: farNoteName(FARTHER, REFERENCE, when),
    exact: true,
  });
  await expect(changeNote).toBeFocused();
  await expect(section.getByRole('alert')).toHaveCount(0);
  // The clear hint gives way to the question, so the number it asks about stays on screen with both
  // answers: with the hint there too, the focus scroll left the field above the top of this screen.
  await expect(section.getByText(BODYWEIGHT_COPY.clearHint, { exact: true })).toHaveCount(0);
  await expect(editor, 'the number asked about is on screen').toBeInViewport({ ratio: 1 });
  await expect(
    changeNote.getByRole('button', { name: WEIGH_IN_COPY.saveValue(shownWeight(FARTHER)) }),
    'and so is Save',
  ).toBeInViewport({ ratio: 1 });
  await expect(loggedWeight(page, FAR)).toBeVisible();
  // Inside Change's editor, which sits in the logged row's padding: narrower than the first log's.
  await expectChangeLineFits(page, '320px, 200% text', weighInChange(page));
  const changeSave = section.getByRole('button', {
    name: WEIGH_IN_COPY.saveValue(shownWeight(FARTHER)),
    exact: true,
  });
  const [changeNoteBox, changeFixBox, changeSaveBox] = await Promise.all(
    [changeNote, fix, changeSave].map(async (l) => (await l.boundingBox())!),
  );
  for (const [label, box] of [
    ['Fix', changeFixBox],
    ['Save', changeSaveBox],
  ] as const) {
    expect(box.height, `${label} on Change is at least 44px tall`).toBeGreaterThanOrEqual(
      MIN_TAP_TARGET_PX,
    );
    expect(box.x, `${label} on Change starts inside the note`).toBeGreaterThanOrEqual(
      changeNoteBox.x,
    );
    expect(box.x + box.width, `${label} on Change ends inside the note`).toBeLessThanOrEqual(
      changeNoteBox.x + changeNoteBox.width + 1,
    );
  }
  expect(changeSaveBox.y, 'Save on Change sits below Fix').toBeGreaterThanOrEqual(
    changeFixBox.y + changeFixBox.height,
  );
  await expectNoAxeViolations(page, 'Change with its note at 320px, 200% text');
  // The commonest phone width at the same text size: one line would leave the field ~41px there.
  await page.setViewportSize({ width: 390, height: SMALLEST_VIEWPORT.height });
  await expectChangeLineFits(page, '390px, 200% text', weighInChange(page));
  await editor.fill(WIDEST_WEIGHT);
  await expect(changeNote).toHaveCount(0);
  await expectChangeLineFits(page, `390px, 200% text, ${WIDEST_WEIGHT} typed`, weighInChange(page));

  // Fixing the far 77.9 back to a near weight is stored at once: yesterday's 70 is the reference.
  const FIXED = '70.4';
  await editor.fill(FIXED);
  await amendTick.click();
  await expect(loggedWeight(page, FIXED)).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText(announcedChange(FIXED, REFERENCE, yesterday));
  await expect(changeWeight(page, FIXED)).toBeFocused();

  // ── 3a L1-6: coming back, the weigh-in is one folded line, its change line the detail ───────
  // At 320px with 200% text the line stacks (`collapsed-line.tsx`): "Bodyweight" whole on the
  // tick's line, the change line under it, then the weight. Nothing spills, at 320px or 390px.
  const sinceFixed = gainSince(FIXED, REFERENCE, yesterday);
  const folded = section.getByRole('heading').getByRole('button', { expanded: false });
  for (const width of [SMALLEST_VIEWPORT.width, 390]) {
    await page.setViewportSize({ width, height: SMALLEST_VIEWPORT.height });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(folded).toHaveAccessibleName(
      `${BODYWEIGHT_COPY.heading}, ${sinceFixed}, ${shownWeight(FIXED)}`,
    );
    const label = `the folded weigh-in with its change line at ${width}px, 200% text`;
    await expectSectionFits(page, section, label);
    // The name on one line: a word broken a letter at a time (#1010's 35px column) is many lines.
    const name = folded.getByText(BODYWEIGHT_COPY.heading, { exact: true });
    const [height, lineHeight] = await name.evaluate((el) => [
      el.getBoundingClientRect().height,
      parseFloat(getComputedStyle(el).lineHeight),
    ]);
    expect(height, `${label}: "${BODYWEIGHT_COPY.heading}" is one line`).toBeLessThan(
      lineHeight * 1.5,
    );
    await expectTapTargets(page, label);
  }
});

/**
 * **L13's two ✓ timing rules, live: a ✓ inside the grace is ignored, and a ✓ after it stores** (spec
 * K8; `SURE_GRACE_MS`). A double tap on ✓ is not an answer to the note, so it must save nothing; a
 * later ✓ on the same number is one, so it must save it. Both on the first log (`bodyweight-form.tsx`)
 * and on Change (`bodyweight-amend.tsx` through the shared editor), which ask through two call sites
 * of the same hook. The fake-clock unit tests in `bodyweight-section.test.tsx` hold the boundary to
 * the millisecond; this holds the wiring: what reaches the server.
 *
 * **What it counts:** every Server Action POST from today's page. The held ✓ sends nothing (the count
 * is unchanged after the double tap), and the ✓ after the grace sends exactly one.
 *
 * **The clock:** Playwright's, installed before the page loads and left running at real speed, so the
 * page behaves as usual. For the double tap the page's `Date.now()` is stopped (`setFixedTime`; its
 * timers keep running), so the note and the second ✓ read the same instant however slow the runner
 * is: real-time taps "straight after" flake on a busy machine (docs/lessons.md). `setSystemTime` then
 * restarts it exactly `SURE_GRACE_MS` later, the first instant the grace lets a ✓ through, without a
 * real one-second wait and without firing the page's timers early.
 *
 * At the default viewport: 320px at 200% text is the test above's. On an athlete it creates, as the
 * tests above.
 */
test('a second ✓ inside the grace saves nothing, and a ✓ after it saves, on the first log and on Change', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await page.clock.install();
  const route = await addKid(page, 'L13-GRACE', testInfo);
  const section = bodyweightSection(page);
  const field = section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true });
  const tick = section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel, exact: true });
  const status = section.getByRole('status');

  // ── The reference: yesterday's weigh-in ────────────────────────────────────────────────────
  const REFERENCE = '70';
  const yesterday = isoDaysAgo(1);
  await page.goto(`${route}?d=${yesterday}`, { waitUntil: 'networkidle' });
  await logBodyweight(page, REFERENCE);

  // ── Today: from here on, every Server Action the page sends is counted ─────────────────────
  await page.goto(route, { waitUntil: 'networkidle' });
  let sent = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.headers()['next-action']) sent += 1;
  });
  const when = noteWhen(isoDaysAgo(0), yesterday);
  const noteFor = (value: string) =>
    section.getByRole('group', { name: farNoteName(value, REFERENCE, when), exact: true });
  /**
   * Tap `button` twice with the page's clock stopped, and check the note stays after the second.
   * Returns the instant the clock is stopped at, which is the note's.
   */
  const doubleTap = async (button: Locator, note: Locator, label: string): Promise<number> => {
    const at = await page.evaluate(() => Date.now());
    await page.clock.setFixedTime(at);
    await button.click();
    await expect(note).toBeFocused();
    await button.click();
    await expect(note, `${label}: the note stays after the second ✓`).toBeVisible();
    return at;
  };

  // ── The first log: a ✓ and a second ✓ at once store nothing ───────────────────────────────
  const FAR = '77.9';
  await field.fill(FAR);
  const firstNoteAt = await doubleTap(tick, noteFor(FAR), 'the first log');
  expect(sent, 'the first log: the held ✓ sent nothing').toBe(0);
  await expect(loggedWeight(page, FAR)).toHaveCount(0);
  await expect(field).toHaveValue(FAR);

  // ── …and a ✓ after the grace, on the same number, stores it ───────────────────────────────
  await page.clock.setSystemTime(firstNoteAt + SURE_GRACE_MS);
  await tick.click();
  await expect(loggedWeight(page, FAR)).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText(announcedLog(FAR, REFERENCE, yesterday));
  await expect(noteFor(FAR)).toHaveCount(0);
  expect(sent, 'the first log: one save, from the ✓ after the grace').toBe(1);

  // ── Change: the same two rules, through the shared editor ─────────────────────────────────
  const editor = section.getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), {
    exact: true,
  });
  const amendTick = section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true });
  const FARTHER = '90';
  await changeWeight(page, FAR).click();
  await editor.fill(FARTHER);
  const changeNoteAt = await doubleTap(amendTick, noteFor(FARTHER), 'Change');
  expect(sent, 'Change: the held ✓ sent nothing').toBe(1);
  await expect(loggedWeight(page, FAR)).toBeVisible();
  await expect(editor).toHaveValue(FARTHER);

  await page.clock.setSystemTime(changeNoteAt + SURE_GRACE_MS);
  await amendTick.click();
  await expect(loggedWeight(page, FARTHER)).toBeVisible({ timeout: 15_000 });
  await expect(status).toHaveText(announcedChange(FARTHER, REFERENCE, yesterday));
  await expect(changeWeight(page, FARTHER)).toBeFocused();
  expect(sent, 'Change: one more save, from the ✓ after the grace').toBe(2);
});

/**
 * **The practice row's Change at 320px, 390px and 430px with 200% text** (BETA1-G1 3a L16, R7c). Change is
 * the weigh-in's shared editor (`single-value-amend.tsx`), so its `narrow:` line is the same one the
 * test above holds; but practice's unit (`min`) is wider than `lb` and its row sits in the Life
 * section, so that measurement does not cover it. Change is opened, then given the largest legal
 * minutes. It lives in this file because seat 2's e2e files are this one and `log-bodyweight.spec.ts`,
 * and this one holds the 200% setup and the line checks it shares.
 *
 * On an athlete it creates, as the tests above. A new athlete's routine is strength only
 * (`NEUTRAL_DEFAULT_KEYS`), so it adds Wrestling practice first, or the page has no Life section.
 */
test("the practice row's Change fits 320px, 390px and 430px at 200% text", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const route = await addKid(page, 'PRACTICE-320', testInfo);
  const athleteId = route.split('/')[2]!;
  await page.goto(athleteRoutinePath(athleteId), { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `+ ${LIFE_ACTIVITIES[0].label}`, exact: true }).click();
  await page.getByRole('button', { name: ROUTINE_COPY.save, exact: true }).click();
  await expect(page.locator('form').getByRole('status')).toHaveText(ROUTINE_COPY.saved);

  await openAtDoubleText(page, route);
  await logPractice(page); // asserts the logged row
  const life = lifeSection(page);
  await practiceChange(page).click();
  const change: ChangeEditor = {
    name: "practice's Change",
    section: life,
    field: life.getByLabel(PRACTICE_COPY.fieldLabel, { exact: true }),
    save: life.getByRole('button', { name: PRACTICE_COPY.saveLabel, exact: true }),
    cancel: life.getByRole('button', { name: PRACTICE_COPY.cancelLabel, exact: true }),
  };
  await expect(change.field).toBeFocused();
  await change.field.fill(String(PRACTICE_MINUTES_MAX));
  await expectChangeLineFits(page, '320px, 200% text', change);
  await expectTapTargets(page, "practice's Change at 320px, 200% text");
  await expectNoAxeViolations(page, "practice's Change at 320px, 200% text");
  await page.setViewportSize({ width: 390, height: SMALLEST_VIEWPORT.height });
  await expectChangeLineFits(page, '390px, 200% text', change);
  // A large phone: the ✓ ✕ once came back to the field's line here and left it ~3px for the number.
  await page.setViewportSize({ width: 430, height: SMALLEST_VIEWPORT.height });
  await expectChangeLineFits(page, '430px, 200% text', change);

  // The ✕ the layout keeps outermost works at this size: nothing saved, focus back on Change.
  await change.cancel.click();
  await expect(change.field).toHaveCount(0);
  await expect(practiceChange(page)).toBeFocused();
});

/**
 * **Change holds the widest weight up to 200% text, on phones from 320px** (`single-value-amend.tsx`).
 * In kg, the wider unit, so the field has the least room. The ✓ ✕ either sit beneath the field or
 * leave it room on its own line, never in between: at 412 and 430px with 200% text they once shared
 * the line and left the number 4 to 22px. 150% is where the minimum width is tightest, and 260px is
 * a 390px phone zoomed to 150%. 393px sits just under the width
 * where the ✓ ✕ come back to the line at 150%, so a smaller minimum clips there first.
 */
test('Change holds the widest weight in kg at up to 200% text on every phone width', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await addKid(page, 'KG-WIDTHS', testInfo);
  const section = bodyweightSection(page);
  await section.getByLabel(BODYWEIGHT_COPY.unitLabel, { exact: true }).selectOption(OTHER_UNIT);
  await section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true }).fill('70');
  await section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel, exact: true }).click();
  await section
    .getByRole('button', {
      name: changeLabel(BODYWEIGHT_COPY.changeSubject, formatValueUnit(70, OTHER_UNIT)),
      exact: true,
    })
    .click({ timeout: 15_000 });
  const change: ChangeEditor = {
    ...weighInChange(page),
    name: 'Change in kg',
    field: section.getByLabel(AMEND_COPY.valueLabel(OTHER_UNIT), { exact: true }),
  };
  await change.field.fill(WIDEST_WEIGHT_KG);
  for (const { text, width, line } of [
    { text: 100, width: 260, line: 'beneath' },
    { text: 100, width: 320, line: 'shared' },
    { text: 150, width: 390, line: 'beneath' },
    { text: 150, width: 393, line: 'beneath' },
    { text: 150, width: 430, line: 'shared' },
    { text: 200, width: 320, line: 'beneath' },
    { text: 200, width: 390, line: 'beneath' },
    { text: 200, width: 412, line: 'beneath' },
    { text: 200, width: 430, line: 'beneath' },
    { text: 200, width: 540, line: 'shared' },
  ] as const) {
    const px = (text / 100) * 16;
    await setTextSize(page, px);
    await page.setViewportSize({ width, height: SMALLEST_VIEWPORT.height });
    await expect(page.locator('html'), `the text setting is at ${text}%`).toHaveCSS(
      'font-size',
      `${px}px`,
    );
    await expectChangeLineFits(page, `${width}px, ${text}% text`, change, line);
  }
});

/**
 * The change line L12 shows for a gain (each one this file logs): "Since Wed: +0.7 lb (0.7 lb
 * more)". Built from the copy and the numbers, never from the app's `weighInChange`, so a wrong
 * sign or rounding there fails here (the day's name is `sinceWhen`'s, pinned in `last-time.test.ts`).
 */
function gainSince(value: string, before: string, beforeDay: string): string {
  const diff = tenth(Number(value) - Number(before));
  expect(diff, 'this helper only spells a gain').toBeGreaterThan(0);
  const amount = formatValueUnit(diff, DEFAULT_BODYWEIGHT_UNIT);
  return WEIGH_IN_COPY.since(
    sinceWhen(isoDaysAgo(0), beforeDay),
    `+${amount}`,
    WEIGH_IN_COPY.more(amount),
  );
}

/** The same gain as an announcement says it: "Since Wednesday: 0.7 lb more". */
function gainSaid(value: string, before: string, beforeDay: string): string {
  const diff = tenth(Number(value) - Number(before));
  expect(diff, 'this helper only spells a gain').toBeGreaterThan(0);
  return WEIGH_IN_COPY.saidSince(
    saidWhen(isoDaysAgo(0), beforeDay),
    WEIGH_IN_COPY.more(formatValueUnit(diff, DEFAULT_BODYWEIGHT_UNIT)),
  );
}

/** What a ✓ announces (A-05): the weight logged, then its change since `before`. */
const announcedLog = (value: string, before: string, beforeDay: string) =>
  WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(shownWeight(value)), [
    gainSaid(value, before, beforeDay),
  ]);

/** What a Change announces: the new weight, then the same. */
const announcedChange = (value: string, before: string, beforeDay: string) =>
  WEIGH_IN_COPY.announce(BODYWEIGHT_COPY.announcedChanged(shownWeight(value)), [
    gainSaid(value, before, beforeDay),
  ]);

/** The change line is on the row, visible, and it is what describes `value`'s Change. */
async function expectDescribesChange(page: Page, value: string, line: string): Promise<void> {
  const shownLine = bodyweightSection(page).getByText(line, { exact: true });
  await expect(shownLine).toBeVisible();
  const lineId = await shownLine.getAttribute('id');
  expect(lineId, 'the change line has an id to be described by').toBeTruthy();
  expect(
    (await changeWeight(page, value).getAttribute('aria-describedby'))?.split(' '),
    'Change is described by the change line',
  ).toContain(lineId);
}

/** An open Change editor (`single-value-amend.tsx`), as `expectChangeLineFits` measures it. */
type ChangeEditor = {
  /** How a failure names it. */
  name: string;
  /** The day page's section the row sits in, measured for spills. */
  section: Locator;
  field: Locator;
  save: Locator;
  cancel: Locator;
};

/** The logged weigh-in's Change, open. */
function weighInChange(page: Page): ChangeEditor {
  const section = bodyweightSection(page);
  return {
    name: 'Change with its note',
    section,
    field: section.getByLabel(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT), { exact: true }),
    save: section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true }),
    cancel: section.getByRole('button', { name: BODYWEIGHT_COPY.cancelLabel, exact: true }),
  };
}

/**
 * Change's field line at `narrow:` (BETA1-G1 3a R7c, `single-value-amend.tsx`): nothing spills, the
 * typed number fits its field, the unit stays beside the number, and the ✓ ✕ wrap beneath it (or,
 * with `shared`, sit on its line) with the ✕ at the outer edge, so a thumb that misses the edge
 * cancels rather than saves.
 */
async function expectChangeLineFits(
  page: Page,
  size: string,
  change: ChangeEditor,
  line: 'beneath' | 'shared' = 'beneath',
): Promise<void> {
  await expectSectionFits(page, change.section, `${change.name} at ${size}`);
  expect(
    await change.field.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth),
    `${size}: the typed number fits the field (${change.name})`,
  ).toBe(true);
  const [field, unit, tick, cancel] = await Promise.all(
    [
      change.field,
      change.field.locator('xpath=following-sibling::span[1]'),
      change.save,
      change.cancel,
    ].map(async (l) => (await l.boundingBox())!),
  );
  const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(
    Math.abs(middle(field) - middle(unit)),
    `${size}: the unit sits beside the number`,
  ).toBeLessThanOrEqual(2);
  if (line === 'shared') {
    expect(
      Math.abs(middle(field) - middle(tick)),
      `${size}: the ✓ is on the field's line`,
    ).toBeLessThanOrEqual(2);
  } else {
    expect(tick.y, `${size}: the ✓ wraps beneath the field`).toBeGreaterThanOrEqual(
      field.y + field.height,
    );
  }
  expect(cancel.x, `${size}: the ✕ is outermost`).toBeGreaterThan(tick.x);
  expect(
    cancel.x + cancel.width,
    `${size}: the ✕ ends at the field's right edge`,
  ).toBeGreaterThanOrEqual(unit.x + unit.width - 1);
}

/**
 * Load `route` at 320px with the browser's own text setting at 200%, and assert the setting took.
 */
async function openAtDoubleText(page: Page, route: string): Promise<void> {
  await page.setViewportSize(SMALLEST_VIEWPORT);
  await setDoubleText(page);
  await page.goto(route, { waitUntil: 'networkidle' });
  await expectDoubleText(page);
}

/** L16: nothing in `section` spills past its box or the screen's right edge. */
async function expectSectionFits(page: Page, section: Locator, label: string): Promise<void> {
  // Every running animation settled: a cancelled one (a transition a re-render replaced) rejects
  // `finished` with an AbortError, and has settled all the same.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // An infinite animation (decoration, e.g. falling snow) never finishes; wait for the rest.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) =>
          a.finished.catch(() => {
            /* A cancelled animation rejects with AbortError, and has settled all the same. */
          }),
        ),
    ),
  );
  await expectNoOverflowWithin(section, label);
  const spills = await section.evaluate((root) => {
    const right = Math.min(root.getBoundingClientRect().right, window.innerWidth);
    // A screen-reader-only element (the live status) is clipped to 1px: its text's box can run past
    // the edge while nothing shows, so it is no spill.
    return [...root.querySelectorAll('*')]
      .filter((el) => !el.closest('.sr-only'))
      .filter((el) => el.getBoundingClientRect().right > right + 1)
      .map((el) => `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 40)}"`);
  });
  expect(spills, `${label}: past the right edge`).toEqual([]);
}

/**
 * Where the unlogged weigh-in row's controls land once it wraps at large text: the ✓ always on a
 * line below the field, and the unit select either beside the field or beneath it with the ✓. A
 * field just wide enough to put the ✓ back on its line still fits the widest weight, so the fit
 * checks alone would not notice the layout bodyweight-form.tsx describes going stale.
 */
async function expectWeighInWrap(
  page: Page,
  label: string,
  { unitBeneath }: { unitBeneath: boolean },
) {
  const section = bodyweightSection(page);
  const [fieldBox, unitBox, tickBox] = await Promise.all(
    [
      section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true }),
      section.getByLabel(BODYWEIGHT_COPY.unitLabel, { exact: true }),
      section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel, exact: true }),
    ].map(async (l) => (await l.boundingBox())!),
  );
  const fieldBottom = fieldBox.y + fieldBox.height;
  expect(tickBox.y, `${label}: the ✓ wraps beneath the field`).toBeGreaterThanOrEqual(fieldBottom);
  if (unitBeneath) {
    expect(unitBox.y, `${label}: the unit wraps beneath the field`).toBeGreaterThanOrEqual(
      fieldBottom,
    );
    expect(tickBox.y, `${label}: the ✓ sits on the unit's line`).toBeLessThan(
      unitBox.y + unitBox.height,
    );
  } else {
    expect(unitBox.y, `${label}: the unit stays on the field's line`).toBeLessThan(fieldBottom);
  }
}

/**
 * The widest weight a weight field takes in its default unit: the bound's ceiling with every decimal
 * place a weight may carry (`QUANTITY_DECIMALS`), so `500.000`. Geist's digits are proportional and
 * `0` is the widest, so this is wider than `499.999`. A field width checked with a shorter weight (the
 * flow's `77.9`) passes on a field too narrow for a weight the form would save (WCAG 1.4.4; the 3a
 * plan's rule for L1-7, the widest value each field takes). Leading zeros aside, which `PLAIN_DECIMAL`
 * allows and nobody types, no weight is wider.
 */
const WIDEST_WEIGHT = `${BODYWEIGHT_BOUNDS[DEFAULT_BODYWEIGHT_UNIT].max}.${'0'.repeat(QUANTITY_DECIMALS)}`;
/** The unit a weigh-in is not logged in by default (kg), which "Did you mean kg?" names. */
const OTHER_UNIT = BODYWEIGHT_UNITS.find((u) => u !== DEFAULT_BODYWEIGHT_UNIT)!;
/** The same in kg: the most hundreds its bound allows, then `0`, the widest digit, so `200.000`. */
const WIDEST_WEIGHT_KG = `${Math.floor(BODYWEIGHT_BOUNDS[OTHER_UNIT].max / 100) * 100}.${'0'.repeat(QUANTITY_DECIMALS)}`;

/**
 * Add a kid athlete named for the test and the attempt, and return its day page's path. A retry
 * gets a fresh, empty athlete instead of reading what the first attempt left.
 */
async function addKid(page: Page, prefix: string, testInfo: TestInfo): Promise<string> {
  const name = `${prefix} ${testInfo.workerIndex}-${testInfo.retry} ${Date.now().toString(36)}`;
  await addAthlete(page, name);
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  return new URL(page.url()).pathname;
}
