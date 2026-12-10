import { expect, test, type Page } from '@playwright/test';

import { previewHref, type PreviewSelection } from '../app/design/program/preview-registry';
import { ONBOARDING_COPY } from '../components/onboarding/onboarding-copy';
import {
  expectActuallyDark,
  expectLinkTargets,
  expectNoAxeViolations,
  expectTapTargets,
  seedStoredTheme,
} from './a11y-checks';
import { expectNoHorizontalOverflow, NARROW_VIEWPORT } from './contexts';

/**
 * **Lane O's a11y spec: the setup screen on the preview route** (lane O's plan § O-6), for what the
 * preview route's own walk (`program-preview-a11y.spec.ts`) does not see: the states reached by a
 * tap (the name refused, the write that did not land), the dark palette, and 200% text.
 *
 * Per state: the axe scan, 44px tap targets (controls and links), and no sideways scroll at 360px.
 * The results that navigate away (a household made, a member, not linked, not found) leave the
 * screen, so there is nothing of it to scan; their routing is `setup-screen.test.tsx`'s.
 *
 * ⚠️ Relative imports only, as the other e2e files keep them.
 */
test.use({ viewport: NARROW_VIEWPORT });

const COPY = ONBOARDING_COPY.setup;
const RENDERED = { timeout: 5_000 };

const SETUP: PreviewSelection = { screen: 'setup', fixture: 'setup-created', failNext: false };
const SETUP_FAILING: PreviewSelection = { ...SETUP, failNext: true };

/** The screen is hydrated once the field holds its prefill and the button reads ready. */
async function open(page: Page, selection: PreviewSelection) {
  await page.goto(previewHref(selection));
  await expect(page.getByRole('heading', { level: 1, name: COPY.heading })).toBeVisible(RENDERED);
  await expect(page.getByRole('button', { name: COPY.create })).toBeVisible(RENDERED);
}

async function check(page: Page, label: string) {
  await expectNoAxeViolations(page, label);
  await expectTapTargets(page, label);
  await expectLinkTargets(page.getByRole('main'), label);
  await expectNoHorizontalOverflow(page, label);
}

/** A blank name: refused on the screen with no call, its alert under the field, focus on the field. */
async function refuseBlankName(page: Page) {
  const field = page.getByRole('textbox', { name: COPY.nameLabel });
  await field.fill('   ');
  await page.getByRole('button', { name: COPY.create }).click();
  // Filtered by text: Next's route announcer is also `role="alert"`, so a bare `getByRole` is ambiguous.
  await expect(page.getByRole('alert').filter({ hasText: COPY.nameInvalid })).toBeVisible();
  await expect(field).toBeFocused();
}

/** The fake's next write answers `retry`: the callout shows and takes focus. */
async function failOnce(page: Page) {
  await page.getByRole('button', { name: COPY.create }).click();
  const callout = page.getByText(COPY.retry, { exact: true });
  await expect(callout).toBeVisible(RENDERED);
  await expect(callout).toBeFocused();
}

for (const theme of ['light', 'dark'] as const) {
  test(`setup, ${theme}: the first view, the name refused, and the retry callout`, async ({
    page,
  }) => {
    await seedStoredTheme(page, theme);

    await test.step('the first view', async () => {
      await open(page, SETUP);
      if (theme === 'dark') await expectActuallyDark(page, 'setup');
      await check(page, `setup · ${theme} · first view`);
    });

    await test.step('the name refused', async () => {
      await refuseBlankName(page);
      await check(page, `setup · ${theme} · name refused`);
    });

    await test.step('the write that did not land', async () => {
      await open(page, SETUP_FAILING);
      await failOnce(page);
      await check(page, `setup · ${theme} · retry`);
    });
  });
}

test('setup at 200% text: the first view, the name refused, and the retry callout', async ({
  page,
}) => {
  const enlarge = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });

  await open(page, SETUP);
  await enlarge();
  await check(page, 'setup · 200% · first view');
  await refuseBlankName(page);
  await check(page, 'setup · 200% · name refused');

  await open(page, SETUP_FAILING);
  await enlarge();
  await failOnce(page);
  await check(page, 'setup · 200% · retry');
});
