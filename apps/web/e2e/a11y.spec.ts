import { SEED_PROFILE_PUBLIC_ID } from '@mat-plan/db';
import { expect, test, type Page } from '@playwright/test';

import {
  BODYWEIGHT_BOUNDS,
  BODYWEIGHT_UNITS,
  DEFAULT_BODYWEIGHT_UNIT,
  IMPLAUSIBLE_BODYWEIGHT_MESSAGE,
} from '@mat-plan/shared';

import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  ATHLETE_SWITCHER_LABEL,
  BODYWEIGHT_COPY,
  LOADING_LABEL,
  MAIN_CONTENT_ID,
  MIN_TAP_TARGET_PX,
  NAV_RAIL_COPY,
  PROGRAMS_LABEL,
  PRIVACY_PATH,
  SETTINGS_COPY,
  SETTINGS_MOVEMENTS_PATH,
  SETTINGS_PATH,
  SIGN_IN_COPY,
  SIGN_IN_PATH,
  TOKEN_SETS_PATH,
  athleteEditPath,
  athleteRoutinePath,
} from '../lib/constants';
import {
  bodyweightSection,
  isoDaysAgo,
  logBodyweight,
  SEED_PROFILE_2_ROUTE,
  SEED_PROFILE_ROUTE,
  loggedWeight,
  changePrefix,
  AMEND_WEIGHT_FIELD,
} from './steps';
import {
  DESKTOP_VIEWPORT,
  expectNoHorizontalOverflow,
  expectHydrated,
  holdNavigation,
  MOBILE_VIEWPORT,
  NARROW_VIEWPORT,
  navRail,
} from './contexts';
import {
  expectActuallyDark,
  expectLinkTargets,
  expectNoAxeViolations,
  expectNoOverflowWithin,
  expectTapTargets,
  seedStoredTheme,
} from './a11y-checks';

/**
 * V1-12 — the a11y bar, made executable.
 *
 * AGENTS.md states it as a RULE ("keyboard-usable, focus-visible, labeled controls, ≥44px tap targets,
 * numeric `inputmode`"), on an app "used primarily on phones and tablets — the kids log on the gym
 * floor". Until this spec it was enforced nowhere. Two independent checks, because neither covers the
 * other:
 *
 *  1. **axe** — the WCAG 2.0/2.1 A+AA rule set (labels, roles, contrast, landmarks, names).
 *  2. **A bespoke tap-target measurement** — axe genuinely CANNOT do this: its `target-size` rule is
 *     tagged `wcag22aa` (not in the sets scanned below) and its threshold is 24×24px, while this
 *     project's bar is 44. A green axe run alone would be false comfort.
 *
 * MOBILE ONLY (390px) by design: the axe rules that fire here are DOM/label/contrast rules that don't
 * vary with viewport width, and control HEIGHT doesn't either — so a tri-viewport matrix would triple
 * the runtime for near-zero marginal signal. Desktop is the secondary case (AGENTS.md).
 */

/** The routes the household actually uses. The PUBLIC routes (`/`, `/privacy`, `/sign-in`) are
 *  scanned separately below. ⚠️ Said "(`/`, `/gate`) … in a storage-state-free context: the project's
 *  cookie would redirect past both" — both the route and the mechanism are gone at `AUTH-1` 1d. */
const ROUTES = [
  { name: 'profile picker', path: APP_HOME_PATH },
  { name: 'Today', path: SEED_PROFILE_ROUTE },
  // ⚠️ KEPT after PROF-1 a-r unlinked it (criterion 11 / M30): the route still exists and still
  // renders, so dropping it from the scan would silently stop auditing a reachable page. It is
  // unlinked, not deleted — ACT-1 replaces it.
  { name: 'routine editor', path: athleteRoutinePath(SEED_PROFILE_PUBLIC_ID) },
  // PROF-1 a-r. The rename form is the first screen in the app whose only control WRITES a value a
  // person typed, so a label or focus defect here costs more than on a logging surface.
  { name: 'rename athlete', path: athleteEditPath(SEED_PROFILE_PUBLIC_ID) },
  // PROF-1 b. Household settings is the app's only administrative screen and the only one that
  // renders two lists of the same row shape, so an axe or heading-order defect here is the kind that
  // would be fixed in one section and missed in the other.
  { name: 'household settings', path: SETTINGS_PATH },
  { name: 'custom items', path: SETTINGS_MOVEMENTS_PATH },
  // PROF-1 a-1u. The add screen is the app's only RADIO GROUP and its only multi-field form, so it
  // is the one place a fieldset/legend or grouping defect can exist at all. It also carries the one
  // irreversible choice in the app, which is the worst place for a label a screen reader cannot
  // associate with its control.
  { name: 'add athlete', path: ADD_ATHLETE_PATH },
  // UI-6. The app's own 404 replaced Next's built-in one, which the CSP left unstyled. It is the page
  // a stale link or a mistyped id lands on, and it carries the footer, so its landmark count is
  // checked with the rest.
  // Its one control is a LINK, which the tap-target scan excludes (SC 2.5.8's inline exception), so
  // it opts out of the no-controls guard; `log-bodyweight.spec.ts` measures that CTA directly.
  { name: 'not found', path: `${APP_HOME_PATH}/does-not-exist`, expectControls: false },
  // UI-4: the token-set preview. It is in the scan because it is where the four CANDIDATE palettes
  // get their contrast audit — a bad candidate reddens CI before a human spends a review on it. It
  // leaves with the harness when UI-3 picks a set.
  { name: 'token sets', path: TOKEN_SETS_PATH },
] as const;

test.use({ viewport: MOBILE_VIEWPORT });

for (const route of ROUTES) {
  test(`${route.name} has no WCAG A/AA violations and meets the tap-target bar`, async ({
    page,
  }) => {
    await page.goto(route.path, { waitUntil: 'networkidle' });
    await expectNoAxeViolations(page, route.name);
    // Every route now has at least one real control: UI-4 put the theme switch on the picker, which
    // used to be the one page with only link-cards. Keeping the opt-out would have left the
    // "selector matched nothing" guard switched off on a page that can now trip it.
    await expectTapTargets(page, route.name, {
      expectControls: 'expectControls' in route ? route.expectControls : undefined,
    });
  });
}

/**
 * The same scan in DARK MODE (UI-4) — the dark palette's first real audit. It has been defined in
 * `globals.css` since the scaffold and, until this PR, unreachable: nothing set `.dark`, so axe has
 * only ever measured the light theme.
 *
 * AXE ONLY, no tap targets: control HEIGHT does not vary with the theme, which is the same argument
 * this file already makes for not running a tri-viewport matrix. Doubling the cheap half is worth it;
 * doubling the expensive half is not.
 *
 * ⚠️ The guard on the first line is the point. `colorScheme` emulation only matters while nothing is
 * STORED — a `mp_theme` value in the project's `storageState` would win, and the scan would audit
 * light while reporting green on "dark". This file has shipped that exact failure before (the
 * weekday-conditional scaffold check that was silently dead four days in seven), so the theme is
 * asserted before anything is measured.
 */
test.describe('dark theme', () => {
  test.use({ colorScheme: 'dark' });

  for (const route of ROUTES) {
    test(`${route.name} has no WCAG A/AA violations in dark mode`, async ({ page }) => {
      await seedStoredTheme(page, null);
      await page.goto(route.path, { waitUntil: 'networkidle' });
      await expectActuallyDark(page, route.name);
      await expectNoAxeViolations(page, `${route.name} (dark)`);
    });
  }
});

/**
 * UI-4 — the token preview at 360px, measured PER SET.
 *
 * The `ROUTES` loop above runs axe and tap targets only; `expectNoHorizontalOverflow` is opt-in per
 * test, so adding a route to that list buys no overflow coverage at all — and this is the one new
 * page whose whole purpose is to vary `--spacing` and `--radius`. Tatami is 1.12× density, and the
 * strength set row it renders budgets against ~294px of the 328px a 360px phone has, so overflow is
 * the plausible failure, not a theoretical one.
 *
 * Measured per `[data-tokens]` section rather than page-wide, because `documentElement.scrollWidth`
 * would tell UI-3 that "the page overflows" without naming which candidate is disqualified.
 */
test('the token preview does not overflow at 360px, in any set', async ({ page }) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.goto(TOKEN_SETS_PATH, { waitUntil: 'networkidle' });

  await expectNoHorizontalOverflow(page, 'token sets');

  const cells = await page.locator('[data-tokens]').all();
  // Not vacuous: the scoped sets must actually be on the page for this to measure anything.
  expect(cells.length, 'no [data-tokens] sections found — the selector is wrong').toBeGreaterThan(
    2,
  );
  const overflowing: string[] = [];
  for (const cell of cells) {
    const result = await cell.evaluate((el) => ({
      id: el.getAttribute('data-tokens') ?? '(control)',
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    // 1px of tolerance: sub-pixel layout rounding, not a layout defect.
    if (result.scrollWidth > result.clientWidth + 1) {
      overflowing.push(`${result.id} (${result.scrollWidth} > ${result.clientWidth})`);
    }
  }
  expect(overflowing, `token sets overflowing at ${NARROW_VIEWPORT.width}px`).toEqual([]);
});

/**
 * V1-24 PR 1a — the weigh-in in BOTH its states, deterministically.
 *
 * Athlete Two's YESTERDAY is this test's alone (the e2e rule in `global.setup.ts`): the warm-up owns their
 * today and no other spec writes to their yesterday, so on a first attempt the form is guaranteed and
 * the receipt is the one this test creates. Scanning Athlete One's Today instead would audit form OR receipt
 * depending on which spec ran first.
 *
 * Logs the WIDEST legal value, so the 360px check measures the receipt at its longest line. `500 lb`
 * is the plausibility bound's ceiling (`BODYWEIGHT_BOUNDS`), which the form accepts; the recovery
 * line below it is the longest copy and wraps by design.
 *
 * Between the two, on the first attempt, it also drives the form's REJECTED state (an implausible
 * value) and pins that what was typed — value and unit — survives it.
 */
test('the weigh-in is accessible as an empty form AND as a receipt, at 360px (V1-24)', async ({
  page,
}, testInfo) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.goto(`${SEED_PROFILE_2_ROUTE}?d=${isoDaysAgo(1)}`, { waitUntil: 'networkidle' });
  const section = bodyweightSection(page);
  const input = section.getByLabel(BODYWEIGHT_COPY.weightLabel, { exact: true });

  // A retry reuses the DB, so the first attempt's receipt is already there — only the first attempt
  // can (and therefore must) see the empty form.
  if (testInfo.retry === 0) {
    await expect(
      input,
      'Athlete Two’s yesterday should be empty before this test logs it',
    ).toBeVisible();
  }
  if ((await input.count()) > 0) {
    await expectNoAxeViolations(page, 'weigh-in (empty form)');
    await expectTapTargets(page, 'weigh-in (empty form)');
    await expectNoHorizontalOverflow(page, 'weigh-in (empty form, 360px)');

    // V1-24 3b-bw (plan W1): the field and the ✓ share ONE row at 360px, and the ✓ is a full 44px
    // wide. Neither gate above sees a ✓ wrapped onto its own line, or a width below the target
    // (`expectTapTargets` measures height).
    const tick = section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel });
    const [fieldBox, tickBox] = [await input.boundingBox(), await tick.boundingBox()];
    expect(tickBox!.width, 'the ✓ is at least 44px wide').toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
    expect(
      Math.abs(fieldBox!.y + fieldBox!.height - (tickBox!.y + tickBox!.height)),
      'the field and the ✓ sit on one row at 360px',
    ).toBeLessThanOrEqual(2);

    // An empty ✓ is refused in the browser, with the copy and focus on the field (plan W3).
    await tick.click();
    await expect(section.getByRole('alert')).toContainText(BODYWEIGHT_COPY.blankLog.split('✓')[0]!);
    await expect(input).toBeFocused();
    await expectNoAxeViolations(page, 'weigh-in (empty ✓ refused)');

    // THE REJECTED SAVE (round 2 on #180). Here, before the valid log, because a rejected save writes
    // nothing — so it cannot break the disjoint (profile, day) rule. A slipped decimal in the NON-default
    // unit: React 19 resets uncontrolled fields when a form action settles, even on `{ ok: false }`,
    // which emptied the input and snapped the unit back — so a kg user retyping `84.5` saved 84.5 lb.
    const unit = section.getByLabel(BODYWEIGHT_COPY.unitLabel, { exact: true });
    const otherUnit = BODYWEIGHT_UNITS.find((u) => u !== DEFAULT_BODYWEIGHT_UNIT)!;
    const slipped = '845'; // 84.5 with the decimal point dropped
    expect(Number(slipped)).toBeGreaterThan(BODYWEIGHT_BOUNDS[otherUnit].max);
    await unit.selectOption(otherUnit);
    await input.fill(slipped);
    await section.getByRole('button', { name: BODYWEIGHT_COPY.logLabel }).click();
    await expect(section.getByRole('alert')).toHaveText(IMPLAUSIBLE_BODYWEIGHT_MESSAGE);
    await expect(input, 'the rejected value must survive, so the kid can fix it').toHaveValue(
      slipped,
    );
    await expect(unit, 'the unit must not snap back to the default').toHaveValue(otherUnit);
    await expectNoAxeViolations(page, 'weigh-in (rejected value)');

    // Back to the default unit for the valid log below (`logBodyweight` logs in it).
    await unit.selectOption(DEFAULT_BODYWEIGHT_UNIT);
  }

  const widest = String(BODYWEIGHT_BOUNDS[DEFAULT_BODYWEIGHT_UNIT].max);
  await logBodyweight(page, widest); // asserts the logged value + focus on Change

  // The logged row is present — the widths below are measured WITH it.
  await expect(loggedWeight(page, widest)).toBeVisible();

  await expectNoAxeViolations(page, 'weigh-in (receipt)');
  await expectTapTargets(page, 'weigh-in (receipt)');
  await expectNoHorizontalOverflow(page, 'weigh-in (receipt, 360px, widest value)');

  // ── V1-24 PR 1b: the OPEN editor, at 360px with the widest value ─────────────────────────────
  // No test had ever opened an edit form before this. Measured here with `widest` already on screen,
  // because that is the worst case: the longest value the bound allows, plus the editor's controls.
  //
  // ⚠️ These gates are the FLOOR, not what makes the editor safe — a ✕ wrapped onto its own line
  // passes all three (the tap-target check measures height only), hence the same-line measurement
  // below. The width argument: `single-value-amend.tsx`.
  await section.getByRole('button', { name: changePrefix(BODYWEIGHT_COPY.changeSubject) }).click();
  await expect(section.getByLabel(AMEND_WEIGHT_FIELD)).toBeVisible();
  await expectNoAxeViolations(page, 'weigh-in (editing)');
  // Emptied, the ✓ is named Clear (same look; the hint says a blank clears; the row drops its tint
  // while editing).
  const editorField = section.getByLabel(AMEND_WEIGHT_FIELD);
  await editorField.fill('');
  const clear = section.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel, exact: true });
  await expect(clear).toBeVisible();
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // An infinite animation (decoration, e.g. falling snow) never finishes; wait for the rest.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
  await expectNoAxeViolations(page, 'weigh-in (editing, the ✓ named Clear)');
  // …and with a field error under it: the error text is the pair the done tint must never carry
  // (`app/done-tokens.test.ts`), which is why the row drops its tint while the editor is open.
  await editorField.fill('845');
  await section.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel, exact: true }).click();
  await expect(section.getByRole('alert')).toHaveText(IMPLAUSIBLE_BODYWEIGHT_MESSAGE);
  await expectNoAxeViolations(page, 'weigh-in (editing, a refused value)');
  await editorField.fill(widest);
  await expectTapTargets(page, 'weigh-in (editing)');
  await expectNoHorizontalOverflow(page, 'weigh-in (editing, 360px, widest value)');

  // The icon-only ✓ and ✕ share the FIELD's line at 360px, each a full 44px wide (maintainer,
  // 2026-11-16). None of the gates above sees a ✕ wrapped onto its own line (`single-value-amend.tsx`).
  const editorBox = (await editorField.boundingBox())!;
  for (const name of [BODYWEIGHT_COPY.saveLabel, BODYWEIGHT_COPY.cancelLabel]) {
    const box = (await section.getByRole('button', { name, exact: true }).boundingBox())!;
    expect(box.width, `${name} is at least 44px wide`).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
    expect(
      Math.abs(editorBox.y + editorBox.height / 2 - (box.y + box.height / 2)),
      `${name} sits on the field's line at 360px`,
    ).toBeLessThanOrEqual(2);
    expect(box.x, `${name} is right of the field`).toBeGreaterThan(editorBox.x + editorBox.width);
  }
});

test('profile tiles are large touch targets (the link-card exception to the inline-link rule)', async ({
  page,
}) => {
  // A profile tile is a CARD acting as a button, so it is opted back in explicitly.
  await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
  await expectLinkTargets(page.getByRole('main'), 'profile picker');
});

/**
 * ONB-0 — the picker at 360px.
 *
 * The `ROUTES` loop above runs axe + tap targets only, at 390px, and `expectNoHorizontalOverflow` is
 * opt-in per test (see the comment on the token-preview test) — so until this, the app's front door had
 * NO 360px coverage and no overflow coverage at all, seeded or empty. ONB-0's plan initially claimed it
 * did, which is the kind of gate-that-isn't this file exists to stop.
 *
 * ⚠️ This measures the SEEDED picker. The EMPTY picker — ONB-0's actual subject — cannot be reached from
 * any spec: `playwright.config.ts` is `fullyParallel: true` and the `a11y` and `chromium` projects share
 * one database, so hiding the seeded profiles here would break `selectProfile` in every other spec. Its
 * axe + overflow coverage comes from `/design/tokens`, where `PickerEmptyState` renders as an inventory
 * cell (both themes, per-cell 360px overflow); `--state no-profiles` renders it for screenshots.
 */
test('the profile picker does not overflow at 360px', async ({ page }) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
  await expectNoAxeViolations(page, 'profile picker (360px)');
  await expectNoHorizontalOverflow(page, 'profile picker (360px)');
});

/**
 * OSS-2 — the public routes. ⚠️ This said "scanned with NO gate cookie (with one, `/` and `/gate`
 * both redirect to the picker)"; `1c-3b` deleted that forward and `1d` the cookie, so there is no
 * cookie to withhold and `/` renders the landing for everyone. The landing's CTAs are LINKS, which `expectTapTargets` cannot see (`Button asChild` adds
 * no role), so they are counted and measured by `expectLinkTargets`.
 */
test.describe('public routes', () => {
  for (const viewport of [MOBILE_VIEWPORT, NARROW_VIEWPORT]) {
    test(`the landing at ${viewport.width}px: axe, no overflow, both CTA links ≥ the tap-target bar`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/', { waitUntil: 'networkidle' });
      await expectNoAxeViolations(page, `landing (${viewport.width}px)`);
      await expectNoHorizontalOverflow(page, `landing (${viewport.width}px)`);
      await expectLinkTargets(page.getByRole('main'), `landing (${viewport.width}px)`, 2);
    });

    /**
     * PRIV-2 — the privacy notice: ~200 lines of prose, two `<dl>`s and the app's first long-form
     * page, read on a phone.
     *
     * ⚠️ Neither tap-target helper is called here, deliberately. `expectTapTargets` would match
     * NOTHING (the page has no button, select, textarea or input at all) and fail its own
     * "selector is wrong" guard; `expectLinkTargets` measures every link in `<main>`, and the
     * notice's two prose links legitimately sit under WCAG 2.2 SC 2.5.8's inline-link exception —
     * the same exception `INTERACTIVE` above already encodes by excluding `<a>`. The FOOTER's two
     * links are measured directly in `privacy.spec.ts`, where they are also the subject.
     *
     * No separate dark-mode axe pass either: the renderer introduces no colour of its own, only
     * tokens the `dark theme` describe already audits, and contrast is a property of the token
     * pair. The two dark SCREENSHOTS are where a long-form page's palette is judged.
     */
    test(`the privacy notice at ${viewport.width}px: axe, no overflow`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(PRIVACY_PATH, { waitUntil: 'networkidle' });
      await expectNoAxeViolations(page, `privacy (${viewport.width}px)`);
      await expectNoHorizontalOverflow(page, `privacy (${viewport.width}px)`);
    });

    /**
     * AUTH-1 1a — the sign-in screen, the THIRD public route. This describe ENUMERATES routes, so a
     * new one joins no gate until somebody adds it; `app/pages-need-a-session.test.ts` globs, which is
     * why that half is easy to assume covers this one.
     *
     * ⚠️ **This measures the DARK state; the lit one is `e2e/signin.drift.ts`'s, weekly against
     * production (`signin-drift.yml`), not this PR suite's.** CI has no Clerk keys, so `/sign-in` renders the plain fallback panel here; the keys-present state is
     * Clerk's own CDN-shipped DOM, at a FLOATING MAJOR (`@clerk/clerk-js@6`, `@clerk/ui@1` —
     * `@clerk/shared/dist/versionSelector.mjs`), on a page this project cannot reach without an
     * instance. So no a11y property of Clerk's card is pinned by anything here
     * (`docs/tech-debt.md` carries the row). Naming that is the point: a test called "sign-in" that
     * reported green over a vendor card it never loaded would be the gate-that-isn't this file exists
     * to stop.
     *
     * ⚠️ `expectTapTargets` is NOT called, for the reason the notice above records: the fallback has
     * no button, select, textarea or input — its links are the mark (home) and the privacy notice —
     * so the selector would match nothing and fail its own "selector is wrong" guard.
     * `expectLinkTargets` is the right helper, and the count is exact: **TWO** links in `<main>`.
     *
     * 🔴 **It was ONE, and both halves of that comment are now false** _(AUTH-1 1d PR 0)_. The one
     * link used to be the way out to the gate, with `/` and `PRIVACY_PATH` "deliberately absent
     * because the footer already carries them". This screen no longer renders the footer at all
     * (`SiteFooter` returns null on the sign-in subtree), so it carries its own: the mark links home
     * above the card, the privacy notice sits below it. The count is still EXACT on purpose — a third
     * link appearing here should go red and be measured, not pass quietly.
     * ⚠️ CI has no Clerk keys, so this only ever measures the DARK state. Lit, Clerk's own
     * attribution adds a third link inside the card, which is vendor DOM and 48×14px — the known
     * exception on `docs/tech-debt.md`'s floating-major row.
     */
    test(`the sign-in screen at ${viewport.width}px: axe, no overflow, its two links`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto(SIGN_IN_PATH, { waitUntil: 'networkidle' });
      await expectNoAxeViolations(page, `sign-in, dark state (${viewport.width}px)`);
      await expectNoHorizontalOverflow(page, `sign-in, dark state (${viewport.width}px)`);
      await expectLinkTargets(
        page.getByRole('main'),
        `sign-in, dark state (${viewport.width}px)`,
        2,
      );

      // 🔴 **Positive content assertions, which the plan asked for and the first pass omitted.**
      // The three checks above would all pass on a page whose heading and copy had vanished — axe
      // does not require text, the overflow check wants less of it, and the link count is satisfied
      // by the two chrome links alone. On the app's only door that is not enough.
      await expect(
        page.getByRole('heading', { level: 1, name: SIGN_IN_COPY.heading, exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('main')).toContainText(SIGN_IN_COPY.notYet);

      // 🔴 **The footer's ABSENCE is why the count above is 2, so assert it rather than leave it
      // implicit.** Until now it was proved only as a side effect — a strict-mode collision in
      // `landing.spec.ts` when two links shared an accessible name. That is the exact bug #333
      // shipped and this PR fixed, so it gets a direct assertion.
      await expect(page.getByRole('contentinfo')).toHaveCount(0);
    });
  }
});

/**
 * U0 — the shared sheet, scanned OPEN.
 *
 * 🔴 **The cold `ROUTES` loop never opens it**, so without this the only modal surface in the app
 * would be audited exclusively in its closed state, which renders nothing.
 *
 * ⚠️ **This coverage is on borrowed time.** `app/design/tokens/page.tsx` says the UI-3 PR that picks
 * a token set deletes that directory — and this is the only mounted sheet until `PICK-1` PR 4 adds
 * the open picker. **UI-3 must not land before PICK-1 PR 4**, or the back gesture and the geometry
 * stop being proven by anything. `docs/roadmap.md` carries the ordering.
 */
test.describe('U0 — the sheet, open', () => {
  const openSheet = async (page: Page) => {
    await page.goto(TOKEN_SETS_PATH, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Open sheet' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    return page.getByRole('dialog');
  };

  test('passes axe and keeps its targets tappable at 360px', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT);
    const dialog = await openSheet(page);

    await expectNoAxeViolations(page, 'sheet (open)');

    // 🔴 **Measured on the DIALOG, not the document.** `expectNoHorizontalOverflow` compares
    // `documentElement.scrollWidth` to its `clientWidth`, and a `position: fixed` box contributes
    // nothing to that — `RemoveScroll` also sets `body { overflow: hidden }` while the sheet is
    // open. An overflowing sheet would sail through the helper every other screen uses.
    await expectNoOverflowWithin(dialog, 'the open sheet at 360px');

    for (const name of ['Close', 'Use as typed', 'Toggle the status message']) {
      const box = await dialog.getByRole('button', { name }).first().boundingBox();
      expect(box, `"${name}" is rendered`).not.toBeNull();
      expect(box!.height, `"${name}" clears the tap bar`).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);
    }
  });

  test('announces a change from inside itself — a page-level region would be aria-hidden', async ({
    page,
  }) => {
    const dialog = await openSheet(page);
    const status = dialog.getByRole('status');
    await expect(status).toHaveText('');
    await dialog.getByRole('button', { name: 'Toggle the status message' }).click();
    // Criterion 46: the region has to be a DESCENDANT, because Radix `aria-hidden`s every sibling
    // of the portal while the sheet is open.
    await expect(status).toHaveText('3 matches');
  });

  test('the portaled surface carries the cell’s palette', async ({ page }) => {
    await page.goto(TOKEN_SETS_PATH, { waitUntil: 'networkidle' });
    // `Dialog.Portal` mounts under `document.body`, outside every `[data-tokens]` cell — so without
    // forwarding, all four cells would demonstrate the CONTROL palette and this page would audit the
    // candidates zero times.
    await page.getByRole('button', { name: 'Open sheet' }).nth(1).click();
    await expect(page.locator('[role=dialog][data-tokens]')).toHaveCount(1);
  });

  /**
   * 🔴 The back gesture, and the only tier that can prove it. jsdom has no browser history chrome.
   */
  test('the system back button closes it, and a second press leaves the page', async ({ page }) => {
    await openSheet(page);
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Still on the same page — the first press spent the sheet's own entry, not the page's.
    expect(new URL(page.url()).pathname).toBe(TOKEN_SETS_PATH);
  });

  /**
   * 🔴 **The geometry, and the ONLY tier that can see it.** `--sheet-vvh` is written from
   * `window.visualViewport`, which jsdom does not have — so the component shipped with this hook
   * reading a null ref and never running, the sheet silently sized to the LAYOUT viewport (the
   * defect A2 exists to prevent) and every unit test still green. An empty value here means the
   * effect did not run; a value means it did.
   */
  test('anchors itself to the visual viewport, at both widths', async ({ page }) => {
    for (const viewport of [NARROW_VIEWPORT, { width: 820, height: 1180 }]) {
      await page.setViewportSize(viewport);
      const dialog = await openSheet(page);
      const vvh = await dialog.evaluate((d) => d.style.getPropertyValue('--sheet-vvh'));
      expect(vvh, `--sheet-vvh is set at ${viewport.width}px`).not.toBe('');
      // Sanity: it is the visual viewport's height, not an arbitrary string.
      const expected = await page.evaluate(() => `${window.visualViewport?.height}px`);
      expect(vvh).toBe(expected);
    }
  });

  /**
   * 🔴 **Compact — the keyboard-up layout, below 480px of visual viewport.** Nothing else opens a
   * sheet that short, so the compact branch was audited by no browser at all (review of #476).
   * Two shapes: a short phone with the keyboard up, and landscape. In each: axe, no sideways
   * overflow, and the footer action is reachable by scrolling the one scroller.
   */
  for (const viewport of [
    { width: 360, height: 400 },
    { width: 844, height: 390 },
  ]) {
    test(`compact at ${viewport.width}×${viewport.height}: axe, no overflow, footer reachable`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const dialog = await openSheet(page);
      await expectNoAxeViolations(page, `sheet (compact ${viewport.width}×${viewport.height})`);
      await expectNoOverflowWithin(dialog, 'the compact sheet');
      const action = dialog.getByRole('button', { name: 'Use as typed' });
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeInViewport();
    });
  }

  /**
   * 🔴 **A compact flip keeps the scroll offset and the footer element** (#476). The footer used to
   * re-mount on each flip (focus lost), and the first fix moved the scroller instead (offset lost).
   * One scroller, one footer: resizing across the 480px line must change neither.
   */
  test('a compact flip keeps the scroll offset and the same footer button', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const dialog = await openSheet(page);
    const scroller = dialog.locator('.overflow-y-auto').first();
    const action = dialog.getByRole('button', { name: 'Use as typed' });
    await action.evaluate((b) => b.setAttribute('data-probe', 'same'));
    await action.focus();
    const before = await scroller.evaluate((el) => {
      el.scrollTop = Math.min(40, el.scrollHeight - el.clientHeight);
      return el.scrollTop;
    });
    // Or the test passes trivially on a list too short to scroll.
    expect(before, 'the list scrolls at 360×640, so there is an offset to keep').toBeGreaterThan(0);
    await page.setViewportSize({ width: 360, height: 400 });
    await expect(dialog.locator('[data-probe=same]')).toHaveCount(1);
    await expect(action).toBeFocused();
    expect(await scroller.evaluate((el) => el.scrollTop), 'the offset survives the flip').toBe(
      before,
    );
  });

  /**
   * 🔴 **WCAG 2.2 SC 2.4.11 — focus never lands behind the sticky footer** (#476). The pinned
   * footer sits inside the scroller, so without `scroll-padding-bottom` the browser parks a tabbed
   * row under it. Tab through every focusable in the body and check each one's bottom edge.
   */
  test('a focused control in the body is never hidden behind the pinned footer', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    const dialog = await openSheet(page);
    const footerTop = async () =>
      dialog.getByRole('button', { name: 'Use as typed' }).evaluate((b) => {
        const footer = b.closest('.sticky');
        return footer ? footer.getBoundingClientRect().top : Infinity;
      });
    // ⚠️ The demo's own controls all sit ABOVE the fold, so focusing them can never reach the
    // footer — a first version of this test passed with the fix removed (probe: GREEN). A real
    // consumer's list (the item picker's rows) runs under it, so stand one in: 30 buttons, the
    // shape a long result list has.
    await dialog.locator('.grow').evaluate((body) => {
      for (let i = 0; i < 30; i += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `Row ${i}`;
        b.setAttribute('data-probe-row', '');
        b.style.display = 'block';
        b.style.minHeight = '44px';
        body.appendChild(b);
      }
    });
    const controls = dialog.locator('[data-probe-row]');
    const count = await controls.count();
    for (let i = 0; i < count; i += 1) {
      const control = controls.nth(i);
      // Tab, not `.focus()`: the browser's own focus-scroll is the behaviour under test.
      if (i === 0) await control.focus();
      else await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
      const bottom = await control.evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom, `control ${i} clears the footer`).toBeLessThanOrEqual(
        (await footerTop()) + 0.5,
      );
    }
  });

  /**
   * 🔴 **Above 1040px the dialog variant drifted right** — `inset-0` leaves `right: 0` set, so a
   * width plus `left: 1/2` plus `margin-inline: auto` is over-constrained with AUTO margins, and
   * CSS solves the margins inside the 50%→100% band instead of ignoring `right`. Centring is a
   * thing only a laid-out browser can measure.
   */
  test('the dialog variant stays centred on a wide viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.goto(TOKEN_SETS_PATH, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Open dialog' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    const centre = box.x + box.width / 2;
    expect(Math.abs(centre - 1360 / 2), 'the dialog is centred').toBeLessThanOrEqual(1);
  });

  /**
   * 🔴 The case an unconditional `history.back()` on close gets wrong: a route link inside the sheet
   * pushes a SECOND entry over ours, so popping on close would bounce the parent back with the sheet
   * shut — the tap appears to do nothing.
   *
   * ⚠️ **Both links are exercised, because the two restore paths are different mechanisms and each
   * is invisible to the other's test.** A same-route link keeps the component mounted, so only the
   * `popstate` listener can reopen the sheet; a cross-route link unmounts it, so only the mount-time
   * read of `history.state` can. The first version of this test used the same-route link alone and
   * claimed to prove "back restores the sheet" — but Next preserved the component's state across
   * that navigation, so the sheet never closed and the assertion held with the entire restore
   * mechanism deleted.
   */
  /**
   * ⚠️ **A same-route link does NOT close the sheet, and the first version of this test claimed it
   * did.** It navigated with a same-route link, pressed back and asserted the sheet was visible —
   * which held with the entire restore mechanism deleted, because Next preserves the component's
   * state across a same-route navigation and the sheet never closed in the first place. What is
   * actually worth pinning here is the opposite: that the `popstate` landing back on the sheet's own
   * entry does NOT spuriously close it.
   */
  test('a same-route link leaves the sheet open, and back onto its own entry keeps it open', async ({
    page,
  }) => {
    const dialog = await openSheet(page);
    await dialog.getByRole('link', { name: 'Go somewhere else (same route)' }).click();
    await expect(page).toHaveURL(/from=sheet/);
    // Nothing unmounted, so nothing had to be restored.
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.goBack();
    await expect(page.getByRole('dialog')).toBeVisible();

    // One more press spends the sheet's own entry and closes it.
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  /**
   * 🔴 **The cross-route case, which is the ONLY one that exercises the restore** — and A10's real
   * consumer (ASSIGN-1's "Create a program", criterion 36). Leaving the route unmounts the sheet, so
   * no `popstate` listener survives to hear the back press; the mount-time read of `history.state`
   * is the whole mechanism, and it was specified but not implemented.
   */
  test('a cross-route link unmounts the sheet, and back from there restores it', async ({
    page,
  }) => {
    const dialog = await openSheet(page);
    await dialog.getByRole('link', { name: 'Go somewhere else (another route)' }).click();
    await expect(page).toHaveURL(/\/privacy/);
    // Genuinely gone, or "it came back" proves nothing.
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.goBack();
    // The entry survived the close path AND the remount read it — the Android convention.
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  /**
   * 🔴 **A reload must NOT reopen it.** `history.state` outlives the document, so the restore is
   * gated on a per-document token: without it a refresh resurrects a modal the user never opened in
   * that document, emptied of whatever had been typed into it. This test is how that was found —
   * the second visit to the same URL came back with the sheet open and the trigger unclickable
   * behind it.
   */
  test('a reload does not resurrect it', async ({ page }) => {
    await openSheet(page);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

/**
 * **Household settings' header lands where its fallback drew it**, at the phone width the picker's
 * Settings row is tapped at (`app/settings/loading.tsx`). The navigation is held, so the skeleton's
 * header is measured while it is on screen, then the page's own `<header>` once it lands. Document
 * coordinates, because the navigation may scroll the window between the two reads.
 */
test('household settings lands where its loading skeleton drew the header', async ({ page }) => {
  // 🔴 **Prefetched first, as it is for a person.** The router prefetches a link once it scrolls into
  // view, and Playwright's click scrolls and taps at once: an unprefetched click would hold the
  // fallback back with the page, which no person who scrolled down to the link sees. How far down it
  // sits depends on how many athletes the shared e2e household holds by then (CI's holds more than
  // a lone local run's), so scroll, then wait. ⚠️ **The SECOND of two prefetch requests.** Next first
  // fetches the route tree (`next-router-segment-prefetch: /_tree`), then the loading boundary (no
  // segment header): only the second carries the fallback (`segment-cache/cache.js`), so waiting on
  // the first let the click race it.
  const prefetched = page.waitForResponse(
    (r) => {
      const headers = r.request().headers();
      return (
        new URL(r.url()).pathname === SETTINGS_PATH &&
        'next-router-prefetch' in headers &&
        !('next-router-segment-prefetch' in headers)
      );
    },
    { timeout: 20_000 }, // from before the goto, so it covers the load and the scroll too
  );
  await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
  const settings = page.getByRole('main').getByRole('link', { name: SETTINGS_COPY.navLink });
  await settings.scrollIntoViewIfNeeded();
  await prefetched;

  const { held, release } = await holdNavigation(page, SETTINGS_PATH);
  let skeletonBottom: number;
  try {
    await settings.click();
    await held;
    await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
      1,
    );
    // The skeleton's header stack: the element after its screen-reader "Loading…". Scoped to
    // `main`: the root layout's live region says "Loading…" too once the fallback is slow.
    skeletonBottom = await page
      .locator('main')
      .getByText(LOADING_LABEL, { exact: true })
      .evaluate((el) => el.nextElementSibling!.getBoundingClientRect().bottom + window.scrollY);
  } finally {
    release();
  }

  await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
  const headerBottom = await page
    .getByRole('main')
    .locator('header')
    .first()
    .evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
  expect(
    Math.abs(headerBottom - skeletonBottom),
    'the header lands where its skeleton ended',
  ).toBeLessThanOrEqual(1);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

/**
 * **A keyboard switch from the day page's switcher row keeps focus on the athlete opened** (below
 * `lg`, where the row stands in for the rail). Enter removes the focused pill with the page, and
 * Next leaves focus on `<body>`; the rail's memory restores it to the marked pill, in the fallback's
 * row and then in the landed one (`nav-rail-memory.tsx` → "The switcher row too"). Held, as the
 * rail's own test below is, so the fallback is asserted rather than raced. Against the module
 * before the fix it failed at the fallback's `toBeFocused`: focus was on `<body>` (2026-12-11).
 */
test("a keyboard switch from the day page's switcher row keeps focus on the athlete opened", async ({
  page,
}) => {
  await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

  const switcher = page.getByRole('navigation', { name: ATHLETE_SWITCHER_LABEL });
  const pills = switcher.getByRole('link');
  expect(await pills.count(), 'a switch needs a second athlete in the seed').toBeGreaterThan(1);
  const target = pills.and(page.locator(':not([aria-current])')).first();
  const href = await target.getAttribute('href');
  expect(href).not.toBeNull();
  const opened = () => switcher.locator(`a[href="${href}"]`);
  const focusVisible = () => opened().evaluate((el) => el.matches(':focus-visible'));

  const { held, release } = await holdNavigation(page, href!);
  try {
    // By keyboard from the top of the page: Tab to the pill, then Enter. Bounded, so a missing
    // pill fails here, not later.
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();
    await page.keyboard.press('Enter');
    await held;

    await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
      1,
    );
    await expect(opened(), 'the athlete being opened is marked').toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(opened(), "focus is on the fallback row's marked pill, not <body>").toBeFocused();
    expect(await focusVisible(), 'a keyboard switch: the ring shows').toBe(true);
  } finally {
    release();
  }

  await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
  await expect(opened()).toHaveAttribute('aria-current', 'page');
  // The landed row is the page's own `<nav>`: the shell's mount takes focus back from `<body>`.
  await expect(opened(), 'focus followed into the landed row').toBeFocused();
  expect(await focusVisible(), 'and the ring still shows').toBe(true);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

/**
 * **UI-5 — the shell at 1280px, the only width where the rail exists.**
 *
 * 🔴 **Why this block has to exist at all.** Every other test in this file runs at 390 or 360, and
 * the rail is `hidden lg:flex` — so at those widths it is not in the accessible tree and NOTHING in
 * the suite renders it. A rail with unlabelled links, a broken `aria-current`, 32px rows or a
 * contrast failure would ship green. This is the file's first desktop scan, and the comment at the
 * top ("MOBILE ONLY by design … desktop is the secondary case") still holds for the rest of it: the
 * justification here is not a wider matrix, it is **a component that only exists at this width**.
 *
 * ⚠️ `isMobile`/`hasTouch` off and `deviceScaleFactor` back to 1 — the `a11y` project turns all three
 * on for phone emulation, and phone emulation at a 1280px viewport is neither thing.
 */
test.describe('UI-5 · the app shell at 1280px', () => {
  test.use({ viewport: DESKTOP_VIEWPORT, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  const rail = navRail;

  test('the rail renders, is labelled, and clears the tap-target bar', async ({ page }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    await expect(rail(page)).toBeVisible();
    // `expected` is deliberately absent: the seed's athlete count is not this test's subject, and
    // pinning it would make a seed change look like a layout regression. The non-vacuity floor
    // inside the helper ("found no links") is what this call needs from it.
    await expectLinkTargets(rail(page), 'the nav rail at 1280px');
    await expect(rail(page).getByRole('link', { name: NAV_RAIL_COPY.settings })).toBeVisible();

    await expectNoAxeViolations(page, 'Today with the rail (1280px)');
    // The rail is a second column, so a width regression shows up as the page scrolling sideways.
    await expectNoHorizontalOverflow(page, 'Today with the rail (1280px)');
  });

  test('the open athlete is the one marked current', async ({ page }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    // One `aria-current` in the rail, and it points at the page we are on. `current` arrives as a
    // prop from the page rather than from `usePathname()`, which is what keeps the shell free of a
    // client boundary — and also what makes it possible to get wrong silently.
    const marked = rail(page).locator('[aria-current="page"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveAttribute('href', new RegExp(SEED_PROFILE_PUBLIC_ID));
  });

  /**
   * 🔴 **A switch between athletes keeps the rail** (`td-nav-rail-memory`, Acceptance 2). Before the
   * rail's memory, the switch streamed `[profileId]/loading.tsx` with an empty column where the
   * rail had been (226 ms unthrottled, ~2 s on a slow link), and Enter on a rail link dropped focus
   * to `<body>`. A timing race cannot prove either, so the navigation's RSC request is HELD: the
   * fallback is on screen for as long as the test wants, and everything below is asserted inside
   * it. A prefetch (`next-router-prefetch`) passes; only the navigation itself is held.
   */
  test('a switch between athletes keeps the rail, marked and focused, while the page loads', async ({
    page,
  }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    const athletes = rail(page)
      .getByRole('list', { name: NAV_RAIL_COPY.athletes })
      .getByRole('link');
    const hrefs = await athletes.evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    expect(hrefs.length, 'a switch needs a second athlete in the seed').toBeGreaterThan(1);
    const target = athletes.and(page.locator(':not([aria-current])')).first();
    const href = await target.getAttribute('href');
    expect(href).not.toBeNull();

    const { held, release } = await holdNavigation(page, href!);

    try {
      // By keyboard: Tab to the link, then Enter. Bounded, so a missing link fails here, not later.
      for (let i = 0; i <= hrefs.length + 2; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(target).toBeFocused();
      await page.keyboard.press('Enter');
      await held;

      const clicked = rail(page).locator(`a[href="${href}"]`);
      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      await expect(rail(page), 'one rail, drawn from memory').toHaveCount(1);
      await expect(athletes).toHaveCount(hrefs.length);
      expect(
        await athletes.evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
        'every athlete, as the page drew them',
      ).toEqual(hrefs);
      await expect(clicked, 'the athlete being opened is marked').toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(clicked, 'focus stayed in the rail, not on <body>').toBeFocused();
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(rail(page).locator(`a[href="${href}"]`)).toHaveAttribute('aria-current', 'page');
    // The landed rail is a new `<nav>`: its own mount takes focus back from `<body>`.
    await expect(
      rail(page).locator(`a[href="${href}"]`),
      'focus followed into the landed rail',
    ).toBeFocused();

    // Back: focus follows the athlete now open, not the one left.
    await page.goBack();
    const first = rail(page).locator(`a[href="${SEED_PROFILE_ROUTE}"]`);
    await expect(first).toHaveAttribute('aria-current', 'page');
    await expect(first, 'Back lands on the athlete now open').toBeFocused();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  /**
   * **Where focus goes when the person, or the screen, moves during the load.** Both start as the
   * switch above does: by keyboard, with the navigation held so the fallback stays on screen.
   */
  async function keyboardSwitch(page: Page) {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
    await expectHydrated(page);
    const target = rail(page)
      .getByRole('list', { name: NAV_RAIL_COPY.athletes })
      .getByRole('link')
      .and(page.locator(':not([aria-current])'))
      .first();
    const href = await target.getAttribute('href');
    expect(href).not.toBeNull();
    const { held, release } = await holdNavigation(page, href!);
    await target.focus();
    await page.keyboard.press('Enter');
    await held;
    const opened = rail(page).locator(`a[href="${href}"][aria-current="page"]`);
    return { href: href!, opened, release };
  }

  test('a Tab to another rail link while the page loads stays there when it lands', async ({
    page,
  }) => {
    const { opened, release } = await keyboardSwitch(page);
    const programs = rail(page).getByRole('link', { name: PROGRAMS_LABEL, exact: true });
    try {
      await expect(opened, "the fallback's rail took focus").toBeFocused();
      for (let i = 0; i < 40; i++) {
        if (await programs.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(programs).toBeFocused();
      await expect(page.locator('main[aria-busy="true"]'), 'still loading').toHaveCount(1);
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(opened).toHaveCount(1);
    await expect(programs, 'not pulled back to the athlete opened').toBeFocused();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('a window narrowed below lg while the page loads: the switcher row takes focus', async ({
    page,
  }) => {
    const { href, opened, release } = await keyboardSwitch(page);
    try {
      await expect(opened, "the fallback's rail took focus").toBeFocused();
      await page.setViewportSize({ width: 820, height: 1180 });
      await expect(rail(page), 'the rail is hidden').toHaveCount(0);
      // The browser drops focus from the hidden link: the state the landed page must recover from.
      await expect(page.locator('body')).toBeFocused();
      await expect(page.locator('main[aria-busy="true"]'), 'still loading').toHaveCount(1);
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    const pill = page
      .getByRole('navigation', { name: ATHLETE_SWITCHER_LABEL })
      .locator(`a[href="${href}"]`);
    await expect(pill).toHaveAttribute('aria-current', 'page');
    await expect(pill, 'focus is on the opened pill, not <body>').toBeFocused();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('household settings marks the settings row, not an athlete', async ({ page }) => {
    await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });

    const marked = rail(page).locator('[aria-current="page"]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText(NAV_RAIL_COPY.settings);
  });

  /**
   * **A click on Settings marks it at once** (`app/settings/loading.tsx`). Before that fallback, the
   * nearest boundary was the root's: the page the parent came from stayed on screen, its own row
   * still marked, until `/settings` rendered, and on a slow link they clicked again. The navigation
   * is held, so what the fallback shows is asserted rather than raced.
   */
  test('a click on Settings marks it in the rail while the page loads', async ({ page }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
    const settings = rail(page).getByRole('link', { name: NAV_RAIL_COPY.settings, exact: true });
    const marked = rail(page).locator('[aria-current="page"]');

    const { held, release } = await holdNavigation(page, SETTINGS_PATH);
    try {
      await settings.click();
      await held;
      await expect(page.locator('main[aria-busy="true"]'), 'the fallback is on screen').toHaveCount(
        1,
      );
      await expect(rail(page), 'one rail, drawn from memory').toHaveCount(1);
      await expect(marked, 'one row marked').toHaveCount(1);
      await expect(marked, 'and it is Settings, not the athlete left behind').toHaveText(
        NAV_RAIL_COPY.settings,
      );
    } finally {
      release();
    }

    await expect(page.locator('main[aria-busy="true"]')).toHaveCount(0);
    await expect(marked).toHaveText(NAV_RAIL_COPY.settings);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  /**
   * 🔴 **The skip link, which is the whole reason the rail needed one.** With navigation first in the
   * DOM, a keyboard user would otherwise tab every athlete before reaching the logging form on every
   * page. axe will never ask for this — `bypass` is satisfied by landmarks alone — so the only proof
   * it works is pressing Tab and following it.
   */
  test('the first Tab reaches a skip link that moves focus into <main>', async ({ page }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    await expect(focused).toHaveText(NAV_RAIL_COPY.skipToContent);

    // 🔴 **MEASURED, not `toBeVisible()` — which here was theatre.** Playwright calls an element
    // visible when it has a non-empty box, and an `sr-only` link is a 1×1 clipped box: the
    // assertion passed with `focus:not-sr-only` deleted entirely. A UX lens caught it. A skip link
    // a sighted keyboard user cannot see themselves land on is the one failure mode this feature
    // has, so the box is what gets asserted.
    const box = await focused.boundingBox();
    expect(box, 'the focused skip link has a box').not.toBeNull();
    expect(box!.width, 'wider than the 1px sr-only clip').toBeGreaterThan(50);
    expect(
      box!.height,
      'the skip link is a real target — `not-sr-only` resets padding to 0, so the focus state has ' +
        'to put it back',
    ).toBeGreaterThanOrEqual(MIN_TAP_TARGET_PX);

    await page.keyboard.press('Enter');
    // `<main tabIndex={-1}>` is what makes the jump move FOCUS rather than only the scroll position.
    // Without it the hash navigates and the next Tab returns to the rail.
    await expect(page.locator(`#${MAIN_CONTENT_ID}:focus`)).toHaveCount(1);
  });

  /**
   * 🔴 **`/p` at 1280: no rail, and STILL A CENTRED COLUMN.** This test exists because the first
   * implementation failed it. The shell's `lg:` classes — `lg:mx-0 lg:max-w-none lg:px-8` — turn a
   * centred column into the grid's second cell, and they were written unconditionally. On the one
   * page with no rail there is no grid for them to belong to, so they simply pinned the picker to
   * the left edge of a 1280px window with ~600px of nothing beside it. Every test passed; a desktop
   * screenshot is what showed it.
   *
   * The lesson is the general one for this shell: **a width-conditional class and a
   * presence-conditional region have to agree**, and only a measurement says whether they do.
   */
  test('the picker has no rail and keeps its centred column', async ({ page }) => {
    await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });

    await expect(
      rail(page),
      '/p IS the athlete switcher — a rail would link every athlete twice',
    ).toHaveCount(0);

    const box = await page.evaluate(() => {
      const r = document.querySelector('main')!.getBoundingClientRect();
      const f = document.querySelector('footer')!.getBoundingClientRect();
      return { x: Math.round(r.x), width: Math.round(r.width), footerX: Math.round(f.x) };
    });
    expect(box.width, 'main keeps max-w-2xl').toBe(672);
    expect(box.x, 'main is centred, not flattened against the left edge').toBe(
      Math.round((DESKTOP_VIEWPORT.width - 672) / 2),
    );
    // The footer follows the content, not the window: the same miss would have left it centred on
    // 1280 while the page sat at the left.
    expect(box.footerX, 'the footer is under the content').toBe(box.x);
  });

  /**
   * The public routes have no rail and no athletes — `AppShell` is not in their tree at all. Worth a
   * line because the shell replaced the ROOT LAYOUT's footer: `/` and `/privacy` render `SiteFooter`
   * themselves now, and the failure mode of that move is a route that renders two `contentinfo`
   * landmarks or none.
   */
  test('the public routes render no rail, and exactly one footer', async ({ page }) => {
    // UI-6: the 404, both as an unmatched URL and as `notFound()` from inside `/p`, renders outside
    // `AppShell` with its own footer.
    for (const path of [
      '/',
      PRIVACY_PATH,
      SIGN_IN_PATH,
      '/does-not-exist',
      `${APP_HOME_PATH}/does-not-exist`,
    ]) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(rail(page), `${path} has no nav rail`).toHaveCount(0);
      await expect(page.getByRole('main'), `${path} has one main`).toHaveCount(1);
      // ⚠️ `/sign-in` renders NO footer by design (it carries its own mark and privacy link), and
      // the sign-in block above already asserts that count directly — so this loop asserts the
      // footer only where there should be one, rather than restating the other case here.
      if (path !== SIGN_IN_PATH) {
        await expect(page.getByRole('contentinfo'), `${path} has one footer`).toHaveCount(1);
      }
    }
  });

  test('one main landmark and one contentinfo, with the footer outside main', async ({ page }) => {
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });

    // ⚠️ **axe cannot assert this** — `landmark-one-main`, `landmark-no-duplicate-main` and
    // `landmark-unique` are all tagged `best-practice`, and `expectNoAxeViolations` scans
    // `wcag2a`/`wcag2aa` only. The source scan in `app/pages-need-a-session.test.ts` proves no page
    // DECLARES a second one; this proves the rendered page has one.
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.locator('main footer')).toHaveCount(0);
  });
});
