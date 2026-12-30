import { SEED_PROFILE_2_PUBLIC_ID, SEED_PROFILE_PUBLIC_ID } from '@mat-plan/db';
import {
  addDays,
  DEFAULT_BODYWEIGHT_UNIT,
  PRACTICE_UNIT,
  PROFILE_KIND,
  PROFILE_KIND_LABELS,
  TRACKING_TYPE,
  WEEKDAYS,
  type ProfileKind,
} from '@mat-plan/shared';
import { expect, type Locator, type Page } from '@playwright/test';

import { DAY_COPY } from '../components/day/day-copy';
import { WEIGH_IN_COPY } from '../components/day/weigh-in-copy';
import {
  BUILDER_COPY,
  COPY_COPY,
  copyTitle,
  copyToLabel,
  ITEM_PICKER_COPY,
  PUT_ON_COPY,
  putOnTitle,
  startingNamesText,
  startLabel,
  WEEK_COPY,
} from '../components/program-builder/builder-text';
import { weekdayName } from '../lib/date';
import { PROGRAMS_PATH } from '../lib/program-routes';
import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  AMEND_COPY,
  ATHLETE_FORM_COPY,
  BODYWEIGHT_COPY,
  changeLabel,
  DAY_NAV_LABEL,
  DEFAULT_TIME_ZONE,
  LIFE_COPY,
  PRACTICE_COPY,
  SETTINGS_COPY,
  SETTINGS_PATH,
  TICK_DOUBLE_TAP_MS,
} from '../lib/constants';
import { localDayIso } from '../lib/date';
import { formatValueUnit } from '../lib/entries/format-value-unit';
import { noteWhen } from '../lib/entries/last-time';

/**
 * The seeded profile's Today route. Single-sourced here (V1-12) because three callers need it — the
 * smoke, the a11y spec, and the screenshot script — and it is derived from the seed's stable public id
 * rather than a re-typed UUID (AGENTS.md constants rule).
 */
export const SEED_PROFILE_ROUTE = `/p/${SEED_PROFILE_PUBLIC_ID}`;

/**
 * The SECOND seeded profile's Today (Athlete Two). `global.setup.ts` warms the bodyweight write path on
 * their TODAY, so that day always holds `WARMUP_BODYWEIGHT` by the time any spec runs — the one
 * deterministic fixture for the "already logged" read state (V1-24 PR 1a). Her YESTERDAY belongs to
 * `a11y.spec.ts`.
 */
export const SEED_PROFILE_2_ROUTE = `/p/${SEED_PROFILE_2_PUBLIC_ID}`;

/**
 * The warm-up's weigh-in on Athlete Two's today. Inside the plausibility bound (it was `0.5`, which the
 * bound now rejects) and a decimal, so the receipt spec can assert the exact value it renders.
 */
export const WARMUP_BODYWEIGHT = '61.5';

/**
 * `export-full-day.spec.ts`'s weigh-in on Athlete One's YESTERDAY, which that spec owns. A DECIMAL on
 * purpose: `formatNumeric` must keep `84.5` a string end to end. Shared because
 * `log-bodyweight.spec.ts`'s far-weight note on Athlete One's today is measured from it.
 */
export const EXPORT_PROBE_BODYWEIGHT = '84.5';

/**
 * An ISO day `n` days before today **in the app's zone** (`DEFAULT_TIME_ZONE`). Shared by the
 * day-navigation specs (V1-15, V1-28) and the V1-24 bodyweight specs.
 *
 * ⚠️ It used to be UTC (`toISOString().slice(0, 10)`) with a comment claiming that was safe because
 * LA is behind UTC. It is the other way round: from 5 PM PT (00:00 UTC) UTC-yesterday IS LA-today, so
 * every `?d=${isoDaysAgo(1)}` spec resolved to today every evening (P1 on #180). The app computes its
 * day with `localDayIso` in the browser's zone, which `playwright.config.ts` pins to
 * `DEFAULT_TIME_ZONE` — so this uses the SAME function and constant, then
 * steps whole calendar days with `addDays` (no 24h-in-ms arithmetic, which is off by a day across a
 * 23-hour DST day).
 *
 * Probe (not a unit test — `e2e/` is outside Vitest): at `2026-10-01T01:00:00Z`,
 * `localDayIso('America/Los_Angeles', that)` is `2026-09-30`, so `isoDaysAgo(1)` is `2026-09-29`;
 * the old helper returned `2026-09-30`, LA-today.
 */
export const isoDaysAgo = (n: number) => addDays(localDayIso(DEFAULT_TIME_ZONE), -n);

/**
 * From the profile picker (`APP_HOME_PATH`), tap a profile tile and land on its scoped Today
 * (`/p/[profileId]`). Asserts the scoped Today shows the profile's name as the
 * page heading. Shared by the smoke test and the one-time warmup (DRY).
 */
export async function selectProfile(page: Page, name: string): Promise<void> {
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.waitForURL(/\/p\//);
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

/**
 * The weigh-in section, by the region's own name, `Bodyweight` in every state (V1-24 PR 1a). Not by
 * its heading: folded (12c-iii PR 2), the heading holds the line and is named with the weight.
 */
export const bodyweightSection = (page: Page) =>
  page.getByRole('region', { name: BODYWEIGHT_COPY.heading, exact: true });

/** The Life section, by its heading (V1-24 3b-page). */
export const lifeSection = (page: Page) =>
  page.getByRole('region', { name: LIFE_COPY.heading, exact: true });

/** The logged row's value (`✓ 84.5 lb`), by the value's own element (V1-24 3b-bw). */
export const loggedWeight = (page: Page, value: string) =>
  bodyweightSection(page).getByText(shownWeight(value), { exact: true });

/**
 * A Change button for `subject`, whatever value it names: `changeLabel`'s own prefix, escaped, never
 * re-typed (`Change weight — `), so a renamed subject moves every locator with it.
 */
export function changePrefix(subject: string): RegExp {
  return new RegExp(`^${changeLabel(subject, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
}

/** The logged row's Change, named with its value. */
export const changeWeight = (page: Page, value: string) =>
  bodyweightSection(page).getByRole('button', {
    name: changeLabel(BODYWEIGHT_COPY.changeSubject, shownWeight(value)),
    exact: true,
  });

/** How the app displays a weight the specs log in the default unit (`84.5` → `84.5 lb`). */
export const shownWeight = (value: string) =>
  formatValueUnit(Number(value), DEFAULT_BODYWEIGHT_UNIT);

/**
 * **Log `value` as the day's bodyweight, retry-safely**, and assert the day holds exactly that value.
 *
 * On an empty day: fill + submit, then assert the receipt and that focus landed on it rather than
 * dropping to `<body>` when the form unmounted (V1-24 PR 1a, acceptance 6).
 *
 * On a day that already has a weight the form is gone (the receipt replaced it), so this asserts the
 * receipt shows **the value this caller logs**. That is what a Playwright retry sees — it reuses the
 * DB, so the first attempt's write is already there — and it is NOT a tolerance for another spec
 * having logged the same day: that is prevented by construction (the e2e rule under the plan's 1a
 * table — no two specs log bodyweight for the same `(profile, day)`), and if it ever happened this
 * fails, because the receipt would show the other spec's value.
 * ⚠️ The split holds only within one LA calendar day: a run that crosses LA midnight shifts "today"
 * mid-run, so a later spec's yesterday can be an earlier spec's today. Rerun; nothing guards this.
 *
 * **A far weight's note fails the step, unless the caller opts in** (BETA1-G1 3a, R6; spec L13). A ✓
 * on a weight more than `BODYWEIGHT_SOFT_CHANGE` from the athlete's last weigh-in stores nothing and
 * asks first ("Save N lb"). After the ✓ this waits for the receipt OR that Save, then:
 * - **By default the note must not show**: every caller's weight is within 8% of any earlier one, or
 *   has none before it, so a note there is a bug (a far-weight check that fires on a normal weight)
 *   and fails here, by name, rather than being answered and passing unnoticed.
 * - **`farNote: { from, on }`** names the one weigh-in the note may be measured from: the weight
 *   `from`, logged on the ISO day `on`. When the note shows, the step first asserts it is exactly that
 *   one (`farNoteName`: this weight, the difference, `on`'s day and `from`), then taps its Save: it
 *   stores at once, where a second ✓ would be ignored inside the note's grace. A note measured from
 *   any other weigh-in (another athlete's, a wrong day) fails here, by name. Only
 *   `log-bodyweight.spec.ts` passes it. Its Athlete One today (72.5 lb) meets the note only when
 *   `export-full-day` has logged their `EXPORT_PROBE_BODYWEIGHT` yesterday first (today's is then 14%
 *   below it; under `fullyParallel` either can land first), and the reverse order meets none (the
 *   note measures from an earlier day only). So the opt-in tolerates the note; it does not require it.
 *   The name it expects has no "Did you mean kg?" line: a caller whose value fits the other unit
 *   widens the match first (`bodyweight-receipt.spec.ts` builds that name with a regex).
 *
 * Assumes the page is already authenticated and on a profile-scoped Today (`/p/[profileId]`).
 * `timeout` is only overridden for the cold warmup; the real coverage uses the default.
 */
export async function logBodyweight(
  page: Page,
  value: string,
  { timeout, farNote }: { timeout?: number; farNote?: { from: string; on: string } } = {},
): Promise<void> {
  const opts = { timeout };
  const section = bodyweightSection(page);
  // A retry, or a day an earlier spec logged, arrives with the weight folded to one line (12c-iii).
  await openIfCollapsed(section, BODYWEIGHT_COPY.heading);
  const saved = loggedWeight(page, value);
  const input = section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true });

  if ((await input.count()) > 0) {
    await input.fill(value);
    await section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel }).click();
    const confirm = section.getByRole('button', {
      name: WEIGH_IN_COPY.saveValue(shownWeight(value)),
      exact: true,
    });
    await expect(saved.or(confirm)).toBeVisible(opts);
    if (farNote) {
      if (await confirm.isVisible()) {
        // The note is named by its whole sentence, so this finds it only when it measured this
        // weight from the expected weigh-in; the Save tapped is that note's own.
        const note = section.getByRole('group', {
          name: farNoteName(value, farNote.from, noteWhen(isoDaysAgo(0), farNote.on)),
          exact: true,
        });
        await expect(
          note,
          `the far-weight note on ${shownWeight(value)} should measure it from ${farNote.on}'s ${shownWeight(farNote.from)}`,
        ).toBeVisible();
        await note
          .getByRole('button', { name: WEIGH_IN_COPY.saveValue(shownWeight(value)), exact: true })
          .click();
      }
    } else {
      // The note never leaves on its own (nothing stores until a tap), so a Save here is still there.
      await expect(
        confirm,
        `a far-weight note asked about ${shownWeight(value)}; pass { farNote: { from, on } } only where one is expected`,
      ).toHaveCount(0);
    }
    await expect(saved).toBeVisible(opts);
    // The ✓ that held focus has unmounted; the section's live island hands focus to Change
    // (V1-24 3b-bw, plan W6) rather than letting it drop to `<body>`.
    await expect(changeWeight(page, value)).toBeFocused();
  }

  await expect(saved).toBeVisible(opts);
}

/**
 * A difference to a tenth, as the change line and the far note show it: in whole thousandths (a
 * weight's three places), a half away from zero. Written here, never imported from the app.
 */
export const tenth = (n: number) =>
  (Math.sign(n) * Math.round(Math.abs(Math.round(n * 1000)) / 100)) / 10;

/**
 * The far weigh-in note's name (L13): `value` set against `reference`, the weigh-in logged on
 * `when` (as `noteWhen` says it). The difference is unsigned and to a tenth, as the note words it;
 * built from the copy and the numbers, never from the app's `judgeWeighIn`.
 */
export function farNoteName(value: string, reference: string, when: string): string {
  return WEIGH_IN_COPY.checkNumber(
    shownWeight(value),
    formatValueUnit(tenth(Math.abs(Number(value) - Number(reference))), DEFAULT_BODYWEIGHT_UNIT),
    WEIGH_IN_COPY.refDay(when, shownWeight(reference)),
  );
}

/** The minutes the specs log (a typical session; the app has no default since 3b-life-b). */
export const PRACTICE_MINUTES = 90;
export const PRACTICE_SHOWN = formatValueUnit(PRACTICE_MINUTES, PRACTICE_UNIT);

/** The logged practice's Change, named by `changeLabel` as the app names it (3b-life A1). */
export function practiceChange(page: Page, value: string = PRACTICE_SHOWN) {
  return lifeSection(page).getByRole('button', {
    name: changeLabel(PRACTICE_COPY.changeSubject, value),
    exact: true,
  });
}

/** The logged practice's Change at any value (`changeLabel`'s own prefix). */
export const anyPracticeChange = (page: Page) =>
  lifeSection(page).getByRole('button', { name: changePrefix(PRACTICE_COPY.changeSubject) });

/** The unlogged practice row's minutes field and its ✓ (V1-24 3b-life-b). */
export function practiceLogField(page: Page) {
  return lifeSection(page).getByLabel(PRACTICE_COPY.fieldLabel, { exact: true });
}

/** That row's ✓, the one control only the unlogged row has (the editor's ✓ is Save or Clear). */
export const practiceLogTick = (page: Page) =>
  lifeSection(page).getByRole('button', { name: PRACTICE_COPY.logLabel, exact: true });

/**
 * Type the practice minutes, tap ✓, and assert the Life section's logged row: the label and its
 * minutes, and its Change (V1-24 3b-page; Change since 3b-life-a; typed since 3b-life-b). Retry-safe:
 * a logged practice has no field (the row replaced it), so a Playwright retry on the reused DB skips
 * the log and asserts the end state.
 *
 * On a fresh log it also asserts focus moved to the row's Change: the ✓ that had focus has unmounted,
 * and the section's island hands focus on rather than letting it drop to `<body>`.
 */
export async function logPractice(page: Page): Promise<void> {
  const life = lifeSection(page);
  await openIfCollapsed(life, LIFE_COPY.heading);
  const button = practiceLogTick(page);
  const change = practiceChange(page);
  // Wait for the row to settle into one of its two states before the counts read it: an editor still
  // open (a clear whose tree has not landed) has neither, and the counts would skip the log unseen.
  await expect(button.or(anyPracticeChange(page))).toBeVisible();
  // A retry after a failed change left another value on the row: clear it, so the log below runs.
  if ((await button.count()) === 0 && (await change.count()) === 0) await clearAnyPractice(page);
  if ((await button.count()) > 0) {
    await practiceLogField(page).fill(String(PRACTICE_MINUTES));
    await button.click();
    await expect(change).toBeVisible({ timeout: 15_000 });
    await expect(change).toBeFocused();
  }
  await expect(life.getByText(PRACTICE_SHOWN, { exact: true })).toHaveCount(1);
  await expect(change).toHaveCount(1);
}

/** Change the logged practice from `from` (as shown, `90 min`) to `minutes`, asserting the announcement
 * and that focus returns to the row's Change (V1-24 3b-life-a A4). */
export async function changePractice(page: Page, from: string, minutes: string): Promise<void> {
  const life = lifeSection(page);
  await practiceChange(page, from).click();
  const field = life.getByLabel(PRACTICE_COPY.fieldLabel, { exact: true });
  await field.fill(minutes);
  await life.getByRole('button', { name: PRACTICE_COPY.saveLabel, exact: true }).click();
  const to = formatValueUnit(Number(minutes), PRACTICE_UNIT);
  await expect(practiceChange(page, to)).toBeFocused({ timeout: 15_000 });
  await expect(life.getByRole('status')).toHaveText(PRACTICE_COPY.announcedChanged(to));
}

/**
 * Clear the logged practice shown as `from`: empty the field, the ✓ is named Clear; the cleared line is
 * shown and focus lands on the empty minutes field that comes back (V1-24 3b-life A3, A4).
 *
 * ⚠️ Waits for the form's own ✓ first. The island reports the clear from the action's RESULT, which
 * can land before the revalidated tree does (`single-value-live.tsx`); in that gap the row shows a
 * non-interactive "Cleared" (`single-value-amend.tsx`), and focus waits for the form's field.
 */
export async function clearPractice(page: Page, from: string): Promise<void> {
  const life = lifeSection(page);
  await practiceChange(page, from).click();
  await life.getByLabel(PRACTICE_COPY.fieldLabel, { exact: true }).fill('');
  await life.getByRole('button', { name: PRACTICE_COPY.clearLabel, exact: true }).click();
  await expect(practiceLogTick(page)).toBeVisible({ timeout: 15_000 });
  await expect(practiceLogField(page)).toBeFocused();
  await expect(life.getByRole('status')).toHaveText(PRACTICE_COPY.announcedCleared(from));
}

/**
 * Clear whatever practice the row shows, at any value, so a Playwright retry (which reuses the DB) can
 * start from the empty field. A no-op when the field is already there.
 */
export async function clearAnyPractice(page: Page): Promise<void> {
  const life = lifeSection(page);
  // Folded, its Change is hidden, and this would return as if nothing were logged.
  await openIfCollapsed(life, LIFE_COPY.heading);
  const prefix = changeLabel(PRACTICE_COPY.changeSubject, '');
  const anyChange = anyPracticeChange(page);
  if ((await anyChange.count()) === 0) return;
  const shown = (await anyChange.getAttribute('aria-label'))!.slice(prefix.length);
  await clearPractice(page, shown);
}

/**
 * A program row on the day page: the item's card in its workout's region, and its ✓. Lifted from
 * `day-page.spec.ts` at FAM-1 15, when the builder's journey (now `program-day-journey.spec.ts`) became the second spec to tick one.
 */
export const programRowCard = (page: Page, workout: string, item: string) =>
  page
    .getByRole('region', { name: workout })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 4, name: item, exact: true }) });
export const programRowTick = (page: Page, workout: string, item: string) =>
  programRowCard(page, workout, item).getByRole('button', { name: DAY_COPY.logLabel(item) });

/**
 * A ✓ has settled: pressed or not, and no longer saving. It then waits out the double-tap window
 * (`TICK_DOUBLE_TAP_MS`, PERF-3 PR 3): a ✓ ignores a tap that soon after the one before it even
 * once its save has landed, and a local save can land inside it, so the next tap on this ✓ would
 * otherwise be dropped as a double tap.
 */
export async function settled(button: Locator, pressed: boolean) {
  await expect(button).toHaveAttribute('aria-pressed', String(pressed));
  await expect(button).not.toHaveAttribute('aria-busy', 'true');
  await button.page().waitForTimeout(TICK_DOUBLE_TAP_MS);
}

/** Text for a `RegExp`, with its special characters escaped (a name can hold `(`, `+`, `.`). */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * **The weigh-in editor's field, whatever unit it names**: `AMEND_COPY.valueLabel`'s own text before
 * the unit, escaped, never re-typed (`Weight (`), so a reworded label moves every locator with it.
 */
export const AMEND_WEIGHT_FIELD = (() => {
  const prefix = AMEND_COPY.valueLabel('\u0000').split('\u0000')[0]!;
  // An empty prefix would be `/^/`, which matches every labelled field.
  if (!prefix) throw new Error('AMEND_COPY.valueLabel no longer starts with fixed text');
  return new RegExp(`^${escapeRegExp(prefix)}`);
})();

/**
 * Adds an athlete through `/p/new`, as a parent does (PROF-1 a-1u); they land on their day page.
 * `track` collects the name BEFORE the add, so `archiveAdded` cleans up even if the add's answer
 * is lost. Lifted from `athletes.spec.ts` at FAM-1 15, when the builder's spec became the second.
 *
 * ⚠️ **The athlete budget is shared.** Archiving does not free a slot, and a fresh e2e run spends
 * about 22 slots across every spec that adds one (counted 2026-11-20: 4 seeded, about 10 in
 * `athletes.spec.ts`, one each in eight more, the day page's Bodyweight and Life journey included
 * since FAM-1 12c-iii PR 2; Beta 1 L1-e's copied-reps journey adds one more, not recounted).
 * **The e2e household's cap is `E2E_HOUSEHOLD_ATHLETES` (100), not production's 25**: the harness
 * arms the test session bypass, which raises it (`docs/plans/td-e2e-athlete-slots.md`), so retries
 * have room. This is the one place the e2e budget is counted; the older "25" notes in single
 * specs predate it. A new spec that adds athletes counts itself here first.
 */
export async function addAthlete(
  page: Page,
  name: string,
  // `ProfileKind`, not a `'Child' | 'Adult'` union: the radio's label IS `PROFILE_KIND_LABELS`, so a
  // second spelling of it here is a second place to update when the wording changes. The twin helper
  // in `scripts/screenshot-ephemeral.ts` reads the same constant.
  kind: ProfileKind = PROFILE_KIND.kid,
  track?: string[],
): Promise<void> {
  await page.goto(ADD_ATHLETE_PATH, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: new RegExp(`^${PROFILE_KIND_LABELS[kind]}`) }).check();
  await page.getByLabel(ATHLETE_FORM_COPY.nameLabel).fill(name);
  track?.push(name);
  await page.getByRole('button', { name: ATHLETE_FORM_COPY.add }).click();
}

/**
 * Archives every athlete named, from Household settings: the specs' `afterEach` cleanup. Best
 * effort: a test that failed before the add leaves nothing to clean, and a missing row must not mask
 * the real failure. ⚠️ Archiving does not free a slot of `MAX_HOUSEHOLD_ATHLETES`.
 */
export async function archiveAdded(page: Page, names: readonly string[]): Promise<void> {
  for (const name of names) {
    try {
      await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });
      const archive = () => page.getByRole('button', { name: SETTINGS_COPY.archiveFor(name) });

      // 🔴 **A LOOP, because a-1d made two athletes under ONE name a real fixture.** This was
      // `if (await control.count()) await control.click()`, and on the duplicate tests — the only
      // ones that create two rows with the same name — `count()` was 2, so `click()` threw
      // Playwright's strict-mode violation straight into the `catch` below. Neither athlete was
      // archived, on every run and every retry, and the swallow meant this cleanup reported nothing
      // while doing nothing. A cleanup that cannot fail out loud has to be correct by construction.
      //
      // ⚠️ **Counting the controls DOWN is the wait, and the first fix got this wrong.** It waited on
      // the Undo button, which is already visible from the PREVIOUS archive — so the loop re-queried
      // while the row was still detaching, `click()` retried the stale handle for the whole 30s
      // action timeout, and the passes burned the hook's budget instead. `toHaveCount` polls, so it
      // is both the "the Server Action landed" signal the Undo assertion used to be and the loop's
      // own termination condition.
      for (let remaining = await archive().count(); remaining > 0; remaining -= 1) {
        await archive().first().click();
        await expect(archive()).toHaveCount(remaining - 1, { timeout: 15_000 });
      }
    } catch {
      // Swallowed on purpose — cleanup must never turn a green test red or hide a red one. ⚠️ Which
      // is exactly why the loop above must not depend on it: see the comment there.
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// The program builder, as a parent uses it. Lifted from `program-builder.spec.ts` at FAM-1 15c, when
// `day-page.spec.ts` became the second spec to build its own programs and put an athlete on them.

/** Home → Programs, by the home page's programs-and-settings nav. */
export async function openPrograms(page: Page): Promise<void> {
  await page.goto(APP_HOME_PATH);
  await page
    .getByRole('navigation', { name: 'Programs and settings' })
    .getByRole('link', { name: BUILDER_COPY.programsNavLink })
    .click();
  await expect(page).toHaveURL(PROGRAMS_PATH);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BUILDER_COPY.programs);
}

/** "+ Create a program", named `name`; lands on its page. */
export async function createProgram(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: BUILDER_COPY.createProgram }).click();
  await page.getByLabel(BUILDER_COPY.programName, { exact: true }).fill(name);
  await page.getByRole('button', { name: BUILDER_COPY.create, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

/**
 * Copies `workout` out of the program named `from` into the program named `to`, onto every day of
 * the week, so a run passes whatever day it is. Starts from the Programs list; ends on `from`'s page.
 */
export async function copyOntoEveryWeekday(
  page: Page,
  {
    from,
    workout,
    to,
    label,
  }: {
    from: string;
    workout: string;
    to: string;
    /** The slot label the copy gets on every weekday ("Shown above the workout on those days"). */
    label?: string;
  },
): Promise<void> {
  await page.goto(PROGRAMS_PATH);
  // The list row's name starts with the program's and goes on (its workouts and athletes), so it is
  // anchored at the start rather than exact.
  await page.getByRole('link', { name: new RegExp(`^${escapeRegExp(from)}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(from);
  await page.getByRole('button', { name: copyToLabel(workout) }).click();
  const copy = page.getByRole('dialog', { name: copyTitle(workout) });
  await copy.getByLabel(COPY_COPY.to, { exact: true }).selectOption({ label: to });
  for (const day of WEEKDAYS) {
    await copy.getByRole('checkbox', { name: weekdayName(day), exact: true }).check();
  }
  if (label !== undefined) {
    // Named "Label (optional)": anchored at the start rather than exact.
    await copy
      .getByRole('textbox', { name: new RegExp(`^${escapeRegExp(WEEK_COPY.label)}\\b`) })
      .fill(label);
  }
  await copy.getByRole('button', { name: COPY_COPY.copy, exact: true }).click();
  await expect(copy).toBeHidden();
}

/**
 * Puts `athlete` on `program` from today, from the program's page (Put on's default start). The
 * dialog names who is starting. Answers the dialog's locator, for a caller that opens it again.
 */
export async function putOnFromToday(page: Page, program: string, athlete: string) {
  await page.getByRole('button', { name: PUT_ON_COPY.open }).click();
  const putOn = page.getByRole('dialog', { name: putOnTitle(program) });
  await putOn.getByRole('checkbox', { name: athlete, exact: true }).check();
  await expect(putOn.getByText(startingNamesText([athlete]))).toBeVisible();
  await putOn.getByRole('button', { name: startLabel(1, program) }).click();
  await expect(putOn).toBeHidden();
  return putOn;
}

/**
 * FAM-1 12c-iii: a part that arrived finished shows as one line, a button inside its heading. Strict:
 * it asserts the line is there, then taps it, and focus lands on "Collapse". For a test that acts on
 * what the line hides.
 */
export async function openCollapsed(region: Locator, name: string): Promise<void> {
  const line = region.getByRole('heading').getByRole('button', { expanded: false });
  const collapse = region.getByRole('button', { name: DAY_COPY.collapseLabel(name) });
  await expect(line, `${name} arrives as one line`).toBeVisible();
  // A tap before the page has hydrated does nothing: tap again while the line is still there.
  await expect(async () => {
    if (await line.isVisible()) await line.click();
    await expect(collapse).toBeFocused({ timeout: 1_000 });
  }).toPass();
}

/**
 * FAM-1 12c-iii PR 2: open `region` if it arrived as one line, else nothing. Only where the state
 * depends on earlier steps or a retry (the logging helpers, an order-dependent spec); a test that
 * expects the line uses the strict `openCollapsed`. ⚠️ `count()` does not wait, so the region,
 * there in both states, is awaited first.
 */
export async function openIfCollapsed(region: Locator, name: string): Promise<void> {
  await expect(region).toBeVisible();
  const line = region.getByRole('heading').getByRole('button', { expanded: false });
  if ((await line.count()) > 0) await openCollapsed(region, name);
}

/** The day page's day arrows and date line. */
export const dayNav = (page: Page) => page.getByRole('navigation', { name: DAY_NAV_LABEL });

/**
 * The date line ("Today · …"), inside the day nav. Not `page.getByText`: Next's route announcer says
 * the page's title, which is the same day, and Playwright reads its shadow root too.
 */
export const dayLineText = (page: Page, text: RegExp) => dayNav(page).getByText(text);

/** From the open item picker: "+ New item", counted in reps. Leaves the picker open, the item ticked. */
export async function makeNewItem(picker: Locator, name: string): Promise<void> {
  await picker.getByRole('button', { name: ITEM_PICKER_COPY.newItem }).click();
  await picker.getByLabel(ITEM_PICKER_COPY.name, { exact: true }).fill(name);
  await picker.getByLabel(ITEM_PICKER_COPY.tracks).selectOption(TRACKING_TYPE.reps);
  await picker.getByRole('button', { name: ITEM_PICKER_COPY.create, exact: true }).click();
  await expect(
    picker.getByRole('checkbox', { name: new RegExp(`^${escapeRegExp(name)}\\s*,`) }),
  ).toBeChecked();
}
