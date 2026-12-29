import { expect, test, type Locator, type Page } from '@playwright/test';

import { previewHref, type PreviewSelection } from '../app/design/program/preview-registry';
import { ONBOARDING_COPY } from '../components/onboarding/onboarding-copy';
import {
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
} from '../../../packages/shared/src/audience-statement';
import {
  expectActuallyDark,
  expectLinkTargets,
  expectNoAxeViolations,
  expectTapTargets,
  seedStoredTheme,
} from './a11y-checks';
import { expectHydrated, expectNoHorizontalOverflow, NARROW_VIEWPORT } from './contexts';

/**
 * **Lane O's a11y spec: the setup and starter screens on the preview route** (lane O's plan § O-6,
 * § O-8), for what the
 * preview route's own walk (`program-preview-a11y.spec.ts`) does not see: the states reached by a
 * tap (the name, the 13+ statement or both refused, the write that did not land), the dark palette, and 200% text.
 *
 * Per state: the axe scan, 44px tap targets (controls and links), and no sideways scroll at 360px.
 * The results that navigate away (a household made, a member, not linked, not found) leave the
 * screen, so there is nothing of it to scan; their routing is `setup-screen.test.tsx`'s. The
 * starter's first copy leaves too (`starter-screen.test.tsx`); what stays is scanned here: "You
 * already have a copy" with its link, the cap, and the copy that did not land.
 *
 * ⚠️ Relative imports only, as the other e2e files keep them.
 */
test.use({ viewport: NARROW_VIEWPORT });

const COPY = ONBOARDING_COPY.setup;
const RENDERED = { timeout: 5_000 };
const STATEMENT = AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text;

const SETUP: PreviewSelection = { screen: 'setup', fixture: 'setup-created', failNext: false };
const SETUP_FAILING: PreviewSelection = { ...SETUP, failNext: true };

/** The setup screen, on screen and hydrated: the server draws all of it, and a tap before then is lost. */
async function open(page: Page, selection: PreviewSelection) {
  await page.goto(previewHref(selection));
  await expect(page.getByRole('heading', { level: 1, name: COPY.heading })).toBeVisible(RENDERED);
  await expect(page.getByRole('button', { name: COPY.create })).toBeVisible(RENDERED);
  await expectHydrated(page);
}

/** `linkOnly`: the state whose one action is a link ("Open your copy"), so it has no control. */
async function check(page: Page, label: string, { linkOnly = false } = {}) {
  await expectNoAxeViolations(page, label);
  await expectTapTargets(page, label, { expectControls: !linkOnly });
  await expectLinkTargets(page.getByRole('main'), label);
  await expectNoHorizontalOverflow(page, label);
}

const statementBox = (page: Page) => page.getByRole('checkbox', { name: STATEMENT, exact: true });

/**
 * Create with the statement unticked: refused with no call, its error under the box, focus on the box.
 * `enter` sends it from the name field with the Enter key, which a phone labels "go"; jsdom has no
 * implicit submission, so only a browser shows that it is refused the same way.
 */
async function refuseUnticked(page: Page, { enter = false } = {}) {
  if (enter) await page.getByRole('textbox', { name: COPY.nameLabel }).press('Enter');
  else await page.getByRole('button', { name: COPY.create }).click();
  await expect(page.getByText(COPY.statementRequired, { exact: true })).toBeVisible();
  await expect(statementBox(page)).toBeFocused();
  await expect(page.getByRole('button', { name: COPY.create })).toBeVisible();
}

/** The name blanked with the box still unticked: both errors stay on screen together. */
async function refuseBoth(page: Page) {
  await refuseBlankName(page);
  await expect(page.getByText(COPY.statementRequired, { exact: true })).toBeVisible();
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

/** Where the Create button sits in the document, so a scroll does not count as a move. */
const createTop = (page: Page) =>
  page
    .getByRole('button', { name: COPY.create })
    .evaluate((button) => button.getBoundingClientRect().top + window.scrollY);

/** The fake's next write answers `retry`: the callout shows below the button and takes focus. */
async function failOnce(page: Page) {
  await statementBox(page).check();
  const before = await createTop(page);
  await page.getByRole('button', { name: COPY.create }).click();
  const callout = page.getByRole('group', { name: COPY.retry, exact: true });
  await expect(callout).toBeVisible(RENDERED);
  await expect(callout).toBeFocused();
  // The message must not push the button down. (What the page scrolls by is the next test's.)
  expect(Math.abs((await createTop(page)) - before)).toBeLessThan(1);
}

for (const theme of ['light', 'dark'] as const) {
  test(`setup, ${theme}: the first view, each refusal, and the retry callout`, async ({ page }) => {
    await seedStoredTheme(page, theme);

    await test.step('the first view', async () => {
      await open(page, SETUP);
      if (theme === 'dark') await expectActuallyDark(page, 'setup');
      await check(page, `setup · ${theme} · first view`);
    });

    await test.step('the statement refused, then both', async () => {
      await refuseUnticked(page);
      await check(page, `setup · ${theme} · statement refused`);
      await refuseBoth(page);
      await check(page, `setup · ${theme} · both refused`);
    });

    await test.step('the name refused', async () => {
      await statementBox(page).check();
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

/**
 * Before hydration a submit would be the browser's own POST, which reloads the form with the default
 * name and no tick. Create is served `disabled`, which stops a tap and Enter's implicit submit; jsdom
 * has no implicit submit, so only a browser shows the second. The chunks are aborted, so React never
 * mounts (`form-before-hydration.spec.ts`).
 */
test('setup before the page is ready: a tap on Create and Enter in the name lose nothing', async ({
  page,
}) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.isNavigationRequest()) posts.push(request.url());
  });
  await page.route('**/_next/static/chunks/**', (route) => route.abort());
  await page.goto(previewHref(SETUP));
  const name = page.getByRole('textbox', { name: COPY.nameLabel });
  const create = page.getByRole('button', { name: COPY.create });
  await statementBox(page).check();
  await name.fill('The Smiths');
  await expect(create).toBeDisabled();
  await create.click({ force: true });
  await name.press('Enter');
  // A submit would have started by the time a later round trip to the page is answered.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 250)));
  expect(posts).toEqual([]);
  await expect(name).toHaveValue('The Smiths');
  await expect(statementBox(page)).toBeChecked();
});

/** The note for a page that is not ready yet, its ten seconds skipped: no script of the app's runs. */
async function skipToLateNote(page: Page) {
  const reload = page.getByRole('link', { name: COPY.reload, exact: true });
  // The page may still be arriving: wait for Create, and for the stylesheet that hides the note.
  await expect(page.getByRole('button', { name: COPY.create })).toBeVisible(RENDERED);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((a) => (a as CSSAnimation).animationName === 'late-note').length,
        ),
      RENDERED,
    )
    .toBe(1);
  // A font that lands between the two measurements would move Create by itself.
  await page.evaluate(() => document.fonts.ready.then(() => null));
  // Until then nobody meets it: not seen, not in the accessibility tree, and it takes no room.
  await expect(reload).toHaveCount(0);
  const before = await createTop(page);
  const timing = await page.evaluate(() => {
    const late = document
      .getAnimations()
      .find((a) => (a as CSSAnimation).animationName === 'late-note');
    const effect = late!.effect as KeyframeEffect;
    const height = (effect.target as HTMLElement).offsetHeight;
    late!.finish();
    return { delay: effect.getTiming().delay, height };
  });
  expect(timing).toEqual({ delay: 10_000, height: 0 });
  await expect(page.getByText(COPY.notReady, { exact: true })).toBeVisible();
  await expect(reload).toBeVisible();
  expect(await createTop(page)).toBeCloseTo(before, 0);
  return reload;
}

/** The app's scripts and not its stylesheets, which the build writes to the same folder. */
const SCRIPTS = (url: URL) =>
  url.pathname.startsWith('/_next/static/chunks/') && url.pathname.endsWith('.js');

for (const text of ['100%', '200%']) {
  test(`setup whose scripts never come, at ${text} text: a note below Create, and Reload works without them`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(SCRIPTS, (route) => route.abort());
    await page.goto(previewHref(SETUP));
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size;
    }, text);
    const reload = await skipToLateNote(page);
    await expect(page.getByRole('button', { name: COPY.create })).toHaveAccessibleDescription(
      COPY.notReady,
    );
    await check(page, `setup · ${text} · not ready`);
    const load = page.waitForRequest((request) => request.isNavigationRequest());
    await reload.click();
    await load;
  });
}

test('setup whose scripts come late: the note goes, and nothing below it moves under a finger', async ({
  page,
}) => {
  let release = () => {};
  const released = new Promise<void>((done) => (release = done));
  await page.route(SCRIPTS, async (route) => {
    await released;
    await route.continue();
  });
  try {
    await page.goto(previewHref(SETUP), { waitUntil: 'commit' });
    const reload = await skipToLateNote(page);
    const height = () => page.evaluate(() => document.querySelector('main')!.offsetHeight);
    const before = await height();
    await reload.focus();
    release();
    const create = page.getByRole('button', { name: COPY.create });
    await expect(create).toBeEnabled(RENDERED);
    await expect(create).toBeFocused();
    await expect(reload).toHaveCount(0);
    expect(await height()).toBe(before);
  } finally {
    release();
  }
});

test('setup, Create at the bottom edge: the page scrolls only as far as the message and its scroll margin', async ({
  page,
}) => {
  await open(page, SETUP_FAILING);
  await statementBox(page).check();
  const create = page.getByRole('button', { name: COPY.create });
  const fromBottomEdge = (target: Locator) =>
    target.evaluate((el) => window.innerHeight - el.getBoundingClientRect().bottom);
  await create.evaluate((button) =>
    window.scrollBy(0, button.getBoundingClientRect().bottom - window.innerHeight),
  );
  expect(Math.abs(await fromBottomEdge(create)), 'Create starts at the bottom edge').toBeLessThan(
    2,
  );

  await create.click();
  const callout = page.getByRole('group', { name: COPY.retry, exact: true });
  await expect(callout).toBeFocused(RENDERED);
  // The message stops its scroll margin short of the edge, so its focus ring is not clipped: any
  // further and Create moved more than it had to. At least 5px: forced colours draw a 3px outline
  // at a 2px offset (`globals.css`), outside the 3px ring. A pointer tap draws neither, so this is
  // the geometry the keyboard path needs, measured on Chromium only.
  const margin = await callout.evaluate((el) =>
    parseFloat(getComputedStyle(el).scrollMarginBottom),
  );
  expect(margin).toBeGreaterThanOrEqual(5);
  await expect.poll(async () => Math.abs((await fromBottomEdge(callout)) - margin)).toBeLessThan(2);
  await expect(create).toBeInViewport({ ratio: 1 });
});

/**
 * Create, then the adult's next act, in one script step: the fake answers in a microtask, so this is
 * the only way to act while the save is in flight. A script click moves no focus.
 */
const createThen = (page: Page, next: 'untick' | 'type') =>
  page.evaluate((act) => {
    const form = document.querySelector('main form')!;
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    if (act === 'untick') {
      form.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
      return;
    }
    const name = form.querySelector<HTMLInputElement>('input[type="text"]')!;
    name.focus();
    // `insertText` is a real edit: React hears it, and the cursor moves as it does for a key.
    document.execCommand('insertText', false, 's');
  }, next);

test('setup, a failed save after the tick changed: the page scrolls to the message, focus stays', async ({
  page,
}) => {
  await open(page, SETUP_FAILING);
  await statementBox(page).check();
  const create = page.getByRole('button', { name: COPY.create });
  await create.evaluate((button) =>
    window.scrollBy(0, button.getBoundingClientRect().bottom - window.innerHeight),
  );
  await createThen(page, 'untick');
  const callout = page.getByRole('group', { name: COPY.retry, exact: true });
  await expect(callout).toBeInViewport({ ratio: 1, ...RENDERED });
  await expect(statementBox(page)).toBeFocused();
  await expect(statementBox(page)).toBeInViewport({ ratio: 1 });
  await expect(create).toBeInViewport({ ratio: 1 });
});

test('setup, a failed save while typing the name: a line under it, and a tap on Create still lands', async ({
  page,
}) => {
  await open(page, SETUP_FAILING);
  await statementBox(page).check();
  const field = page.getByRole('textbox', { name: COPY.nameLabel });
  const top = await field.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
    return el.getBoundingClientRect().top;
  });
  await createThen(page, 'type');
  const line = page.getByText(COPY.retryAtName, { exact: true });
  await expect(line).toBeInViewport({ ratio: 1, ...RENDERED });
  await expect(field).toBeFocused();
  expect(await field.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(top, 0);
  await check(page, 'setup · failed while typing');

  // The tap blurs the field first: a line that left on blur would move Create out from under it.
  const create = page.getByRole('button', { name: COPY.create });
  await create.scrollIntoViewIfNeeded();
  const at = (await create.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height - 4);
  await page.mouse.down();
  await expect(line).toBeVisible();
  expect((await create.boundingBox())!.y).toBeCloseTo(at.y, 0);
  await page.mouse.up();
  // The second save succeeds and leaves the page's screen, or reads "Creating…" until it does.
  await expect(create).toBeHidden(RENDERED);
});

test('setup at 200% text: the first view, each refusal, and the retry callout', async ({
  page,
}) => {
  const enlarge = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });

  await open(page, SETUP);
  await enlarge();
  await check(page, 'setup · 200% · first view');
  await refuseUnticked(page, { enter: true });
  await check(page, 'setup · 200% · statement refused');
  await refuseBoth(page);
  await check(page, 'setup · 200% · both refused');
  await statementBox(page).check();
  await refuseBlankName(page);
  await check(page, 'setup · 200% · name refused');

  await open(page, SETUP_FAILING);
  await enlarge();
  await failOnce(page);
  await check(page, 'setup · 200% · retry');

  await open(page, SETUP_FAILING);
  await enlarge();
  await statementBox(page).check();
  await createThen(page, 'type');
  await expect(page.getByText(COPY.retryAtName, { exact: true })).toBeVisible(RENDERED);
  await check(page, 'setup · 200% · failed while typing');
});

// ── The starter (§ O-8) ──────────────────────────────────────────────────────────────────────────

const STARTER = ONBOARDING_COPY.starter;
const STARTER_FIRST: PreviewSelection = {
  screen: 'starter',
  fixture: 'starter-first-copy',
  failNext: false,
};
const STARTER_EXISTED: PreviewSelection = { ...STARTER_FIRST, fixture: 'starter-existed' };
const STARTER_FULL: PreviewSelection = { ...STARTER_FIRST, fixture: 'starter-limit-reached' };
const STARTER_FAILING: PreviewSelection = { ...STARTER_FIRST, failNext: true };

/** As `open`, for the starter; the `<h1>` is the starter's name, which is the fixture's. */
async function openStarter(page: Page, selection: PreviewSelection) {
  await page.goto(previewHref(selection));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible(RENDERED);
  await expect(
    page.getByRole('button', { name: ONBOARDING_COPY.makeCopy, exact: true }),
  ).toBeVisible(RENDERED);
  await expectHydrated(page);
}

const copyTap = (page: Page) =>
  page.getByRole('button', { name: ONBOARDING_COPY.makeCopy, exact: true }).click();

/** The tapped states that stay on the screen, each scanned. */
async function starterStates(page: Page, label: string, after?: () => Promise<unknown>) {
  await openStarter(page, STARTER_EXISTED);
  await after?.();
  await copyTap(page);
  await expect(page.getByText(ONBOARDING_COPY.alreadyHave, { exact: true })).toBeVisible(RENDERED);
  // The line is part of the link's name, so focus on the link is what gets it heard.
  const open = page.getByRole('link', {
    name: `${ONBOARDING_COPY.alreadyHave} ${STARTER.openCopy}`,
    exact: true,
  });
  // Review round 1's P1: the way to the copy takes the button's place, focused and on screen.
  await expect(open).toBeFocused();
  await expect(open).toBeInViewport();
  await check(page, `${label} · already have a copy`, { linkOnly: true });

  await openStarter(page, STARTER_FULL);
  await after?.();
  await copyTap(page);
  // Filtered by text: Next's route announcer is also `role="alert"`.
  await expect(page.getByRole('alert').filter({ hasText: STARTER.full })).toBeVisible(RENDERED);
  await check(page, `${label} · household full`);

  await openStarter(page, STARTER_FAILING);
  await after?.();
  await copyTap(page);
  await expect(page.getByRole('alert').filter({ hasText: STARTER.failed })).toBeVisible(RENDERED);
  await check(page, `${label} · retry`);
}

for (const theme of ['light', 'dark'] as const) {
  test(`starter, ${theme}: the first view, already have a copy, the cap, and retry`, async ({
    page,
  }) => {
    await seedStoredTheme(page, theme);
    await openStarter(page, STARTER_FIRST);
    if (theme === 'dark') await expectActuallyDark(page, 'starter');
    await check(page, `starter · ${theme} · first view`);
    await starterStates(page, `starter · ${theme}`);
  });
}

test('starter at 200% text: the first view and the tapped states', async ({ page }) => {
  const enlarge = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  await openStarter(page, STARTER_FIRST);
  await enlarge();
  await check(page, 'starter · 200% · first view');
  await starterStates(page, 'starter · 200%', enlarge);
});
