import { expect, test, type Locator, type Page } from '@playwright/test';

import { PROGRAMS_PATH } from '../components/program-builder/routes';
import {
  ADD_ATHLETE_PATH,
  APP_HOME_PATH,
  ATHLETE_FORM_COPY,
  NAV_RAIL_COPY,
  SETTINGS_COPY,
  THEME_COPY,
} from '../lib/constants';

import { SEED_PROFILE_ROUTE } from './steps';

/**
 * Focus is visible under forced colours (tech debt: "No focus indicator under forced colours,
 * app-wide"). Forced colours drop box-shadows, and the app draws most focus as a `ring-*` shadow, so
 * `globals.css` gives every `:focus-visible` a real outline there, offset by `--forced-focus-offset`.
 * One control of each focus treatment, then the same two with forced colours off: the rule must not
 * change the normal look. The athlete tiles on Home lose their `ring-1` edge and their avatar's fill
 * the same way, so they get a 1px border there (tech debt: "Profile tiles have no edge under forced
 * colours"); the off test checks that border is absent too.
 */
test.use({ viewport: { width: 1280, height: 900 } });

/**
 * Keyboard modality first, so a programmatic focus matches `:focus-visible` as a Tab would. `of`
 * reads the outline of the control's nearest ancestor matching it instead: an `sr-only` input's own
 * outline is clipped away, so its label draws it.
 */
async function focusOf(page: Page, control: Locator, of?: string) {
  await page.keyboard.press('Tab');
  await control.focus();
  // The Button base is `transition-all`, which animates the outline's offset too: read the settled
  // value, not a frame of the transition.
  return control.evaluate(async (input, of) => {
    const el = (of && input.closest(of)) || input;
    await Promise.all(el.getAnimations().map((a) => a.finished));
    const cs = getComputedStyle(el);
    return {
      focusVisible: input.matches(':focus-visible'),
      style: cs.outlineStyle,
      width: cs.outlineWidth,
      offset: cs.outlineOffset,
    };
  }, of);
}

const OUTLINED = { focusVisible: true, style: 'solid', width: '3px' };

/** The first athlete's tile on Home: a link in the athletes' list (the add tile is the last). */
const athleteTile = (page: Page) =>
  page.getByRole('list', { name: SETTINGS_COPY.athletes }).getByRole('link').first();

/**
 * The top border width of the tile and of its avatar (the tile's first `span`). Only the width:
 * Preflight's `border: 0 solid` makes every style solid, and the system picks the colour.
 */
const edgesOf = (tile: Locator) =>
  tile.evaluate((el) => {
    const width = (e: Element) => getComputedStyle(e).borderTopWidth;
    return { tile: width(el), avatar: width(el.querySelector(':scope > span')!) };
  });

test.describe('forced colours', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
  });

  test('every focus treatment draws an outline, offset where its container would clip it', async ({
    page,
  }) => {
    await page.goto(ADD_ATHLETE_PATH, { waitUntil: 'networkidle' });
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    // FOCUS_TARGET_CLASS on a field, and the Button base: ring-only before this rule.
    const name = page.getByLabel(ATHLETE_FORM_COPY.nameLabel, { exact: true });
    expect(await focusOf(page, name)).toEqual({ ...OUTLINED, offset: '2px' });
    const add = page.getByRole('button', { name: ATHLETE_FORM_COPY.add, exact: true });
    expect(await focusOf(page, add)).toEqual({ ...OUTLINED, offset: '2px' });

    // A program row (GroupRowLink, NAV_ROW_CLASS) in a list with clipped corners.
    await page.goto(PROGRAMS_PATH, { waitUntil: 'networkidle' });
    const programRow = page.getByRole('main').getByRole('list').first().getByRole('link').first();
    expect(await focusOf(page, programRow)).toEqual({ ...OUTLINED, offset: '-3px' });

    // TICK_FOCUS_CLASS (the day nav's arrow) already drew an outline; the rule keeps its geometry.
    await page.goto(SEED_PROFILE_ROUTE, { waitUntil: 'networkidle' });
    const previous = page.getByRole('link', { name: /^Previous day/ });
    expect(await focusOf(page, previous)).toEqual({ ...OUTLINED, offset: '2px' });

    // A rail row (NAV_ROW_CLASS, the day page's rail from `lg`) sits in a scrolling list: its outline
    // goes inside.
    const railRow = page
      .getByRole('navigation', { name: NAV_RAIL_COPY.label })
      .getByRole('link')
      .first();
    expect(await focusOf(page, railRow)).toEqual({ ...OUTLINED, offset: '-3px' });

    // The theme toggle (on the profile picker) has an `sr-only` radio, clipped with its own
    // outline: the label draws it.
    await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
    const light = page.getByRole('radio', { name: THEME_COPY.option('light'), exact: true });
    expect(await focusOf(page, light, 'label')).toEqual({ ...OUTLINED, offset: '2px' });
  });

  test("an athlete's tile and its avatar keep an edge (their ring and fill are dropped)", async ({
    page,
  }) => {
    await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
    expect(await edgesOf(athleteTile(page))).toEqual({ tile: '1px', avatar: '1px' });
  });
});

test('outside forced colours nothing changes: no outline on ring-only controls, no tile border', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'none' });
  await page.goto(ADD_ATHLETE_PATH, { waitUntil: 'networkidle' });
  expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(false);
  const name = page.getByLabel(ATHLETE_FORM_COPY.nameLabel, { exact: true });
  expect((await focusOf(page, name)).style).toBe('none');
  const add = page.getByRole('button', { name: ATHLETE_FORM_COPY.add, exact: true });
  expect((await focusOf(page, add)).style).toBe('none');
  await page.goto(APP_HOME_PATH, { waitUntil: 'networkidle' });
  const light = page.getByRole('radio', { name: THEME_COPY.option('light'), exact: true });
  expect((await focusOf(page, light, 'label')).style).toBe('none');
  // Nor the tiles' forced-colours edge: the ring draws the tile, and the fill the avatar.
  expect(await edgesOf(athleteTile(page))).toEqual({ tile: '0px', avatar: '0px' });
});
