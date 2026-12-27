import { PROFILE_KIND, PROFILE_KIND_LABELS, SEED_PROFILE_NAME } from '@mat-plan/shared';
import { expect, test } from '@playwright/test';

import {
  ADD_ATHLETE_PATH,
  ATHLETE_FORM_COPY,
  SETTINGS_COPY,
  SETTINGS_PATH,
} from '../lib/constants';
import { archiveAdded } from './steps';

/**
 * **A form tapped before the page hydrates still reaches its Server Action** (plan
 * td-form-before-hydration). The app's chunks are aborted, so React never mounts and the submit is
 * the browser's own POST. Under `Referrer-Policy: no-referrer` every browser sent it with
 * `Origin: null`, and Next's Server Action check answered 500 (`Invalid Server Actions request.`).
 *
 * ⚠️ **Its own file, not `athletes.spec.ts`, because of the household cap.** That file runs serial,
 * and a serial retry re-runs all of it: its nine adds plus this one would pass
 * `MAX_HOUSEHOLD_ATHLETES` (archiving frees no slot). Here a retry costs one slot.
 *
 * ⚠️ **The proof rests on the chunk glob.** If a Next upgrade moved the chunks off
 * `/_next/static/chunks/`, the page would hydrate and submit by `fetch`, so the test also asserts the
 * POST was a navigation without a `next-action` header, i.e. the native submit.
 */
const CHUNKS = '**/_next/static/chunks/**';
const added: string[] = [];

test.afterEach(async ({ page }) => {
  test.setTimeout(90_000);
  await page.unroute(CHUNKS);
  await archiveAdded(page, added.splice(0));
});

test('an add submitted before the page hydrates is saved and lands on the day page', async ({
  page,
}, testInfo) => {
  const name = `Unhydrated ${testInfo.workerIndex} r${testInfo.retry} ${Date.now().toString(36)}`;
  await page.route(CHUNKS, (route) => route.abort());
  await page.goto(ADD_ATHLETE_PATH);
  await page
    .getByRole('radio', { name: new RegExp(`^${PROFILE_KIND_LABELS[PROFILE_KIND.kid]}`) })
    .check();
  await page.getByLabel(ATHLETE_FORM_COPY.nameLabel).fill(name);
  added.push(name);

  const answered = page.waitForResponse(
    (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === ADD_ATHLETE_PATH,
  );
  await page.getByRole('button', { name: ATHLETE_FORM_COPY.add, exact: true }).click();
  const res = await answered;
  expect(res.request().isNavigationRequest(), 'the browser’s own submit, not a fetch').toBe(true);
  expect(res.request().headers()['next-action'], 'no next-action header: native').toBeUndefined();
  expect(res.status(), 'the action ran and redirected (main answered 500)').toBe(303);

  // Still unhydrated: the server-rendered day page names the athlete.
  await page.waitForURL(/\/p\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();

  await page.unroute(CHUNKS);
  await page.goto(SETTINGS_PATH, { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: SETTINGS_COPY.archiveFor(name), exact: true }),
  ).toHaveCount(1);
});

/**
 * **A refusal answered before hydration keeps what was typed, and shows itself** (plan
 * td-unhydrated-refusal, Proofs). The same blocked chunks, so the answer is the page re-rendered
 * from the browser's own POST: the field must hold the typed text (D3), the kind stay checked, and
 * the duplicate callout render and take focus by the native `autofocus` (D4), at a phone's size
 * where it could otherwise sit below the fold.
 *
 * The seeded athlete's name, in another case and with a trailing space, so the answer is a
 * duplicate and nothing is created: nothing is tracked or archived, and a retry costs no slot.
 *
 * ⚠️ **Streaming is the open question** (D4): both routes have a `loading.tsx`, so the form may
 * arrive in a hidden streamed segment that an inline script moves into place. The test records
 * whether it did (`<div hidden id="S:` in the answer) beside `toBeFocused()`, and `history.length`
 * before and after the native submit (D5's probe for rename's `back()`).
 */
test('a duplicate refused before the page hydrates keeps the typing and focuses the warning', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const typed = `${SEED_PROFILE_NAME.toLowerCase()} `;
  const kind = page.getByRole('radio', {
    name: new RegExp(`^${PROFILE_KIND_LABELS[PROFILE_KIND.adult]}`),
  });

  await page.route(CHUNKS, (route) => route.abort());
  await page.goto(ADD_ATHLETE_PATH);
  await kind.check();
  await page.getByLabel(ATHLETE_FORM_COPY.nameLabel).fill(typed);
  const historyBefore = await page.evaluate(() => window.history.length);

  const answered = page.waitForResponse(
    (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === ADD_ATHLETE_PATH,
  );
  await page.getByRole('button', { name: ATHLETE_FORM_COPY.add, exact: true }).click();
  const res = await answered;
  expect(res.request().isNavigationRequest(), 'the browser’s own submit, not a fetch').toBe(true);
  expect(res.request().headers()['next-action'], 'no next-action header: native').toBeUndefined();
  expect(res.status(), 'a refusal is the page re-rendered, not a redirect').toBe(200);
  const streamedSegments = ((await res.text()).match(/<div hidden id="S:/g) ?? []).length;

  // Still unhydrated, on the re-rendered form.
  const field = page.getByLabel(ATHLETE_FORM_COPY.nameLabel);
  await expect(field).toHaveValue(typed);
  await expect(kind).toBeChecked();
  // The seeded athlete is a kid, whatever kind was chosen here: the warning names the MATCH's kind.
  // Not `exact`: the group's name is its whole message, which goes on past this sentence.
  const callout = page.getByRole('group', {
    name: ATHLETE_FORM_COPY.duplicateLive(SEED_PROFILE_NAME, PROFILE_KIND_LABELS[PROFILE_KIND.kid]),
  });
  await expect(callout).toBeVisible();
  await expect(
    page.getByRole('button', { name: ATHLETE_FORM_COPY.addAnother(typed.trim()), exact: true }),
    'the acknowledgement is there before any script runs',
  ).toBeVisible();

  const historyAfter = await page.evaluate(() => window.history.length);
  testInfo.annotations.push(
    { type: 'history.length', description: `${historyBefore} before, ${historyAfter} after` },
    { type: 'streamed segments', description: String(streamedSegments) },
  );
  console.log(
    `[td-unhydrated-refusal] history.length ${historyBefore} -> ${historyAfter}; ` +
      `streamed segments (<div hidden id="S:) in the answer: ${streamedSegments}`,
  );

  // The native `autofocus` is the only thing that can move focus before scripts run, and focus is
  // what scrolls the callout into a 640px-tall view.
  await expect(callout).toBeFocused();
  await expect(callout).toBeInViewport();
});
