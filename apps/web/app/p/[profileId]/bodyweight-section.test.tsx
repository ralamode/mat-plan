// @vitest-environment jsdom
import {
  BODYWEIGHT_BOUNDS,
  BODYWEIGHT_UNITS,
  DEFAULT_BODYWEIGHT_UNIT,
  excludedWordsIn,
  IMPLAUSIBLE_BODYWEIGHT_MESSAGE,
  QUANTITY_DECIMALS,
  SURE_GRACE_MS,
} from '@mat-plan/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StrictMode } from 'react';
import { compile } from 'tailwindcss';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The form imports the Server Action module ('use server'), which cannot be evaluated under jsdom
// (the precedent every component test that imports it follows). This file is about what the
// SECTION renders.
vi.mock('./actions', () => ({
  logBodyweightAction: vi.fn(async () => ({ ok: true, error: null })),
  editBodyweightAction: vi.fn(async () => ({ ok: true, error: null })),
}));

import {
  AMEND_COPY,
  AMEND_ERROR_COPY,
  BODYWEIGHT_COPY,
  changeLabel,
  CLOSED_DAY_NOTICE,
  LAST_TIME_PREFIX,
} from '@/lib/constants';
import type { LastBodyweightDTO } from '@/lib/dal/entries';
import type { LoggedBodyweight } from '@/lib/entries/activity-totals';
import { formatValueUnit } from '@/lib/entries/format-value-unit';
import { noteWhen } from '@/lib/entries/last-time';

import { DAY_COPY } from '@/components/day/day-copy';
import { openFolded } from '@/components/day/day-test-utils';
import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';

import { editBodyweightAction, logBodyweightAction } from './actions';
import { announceWeighIn } from './bodyweight-change';
import { BodyweightSection } from './bodyweight-section';

// COMPONENT TIER (RTL/jsdom). V1-24 PR 1a, and the prototype's row since 3b-bw (plan W1–W6). Every
// expected string comes from BODYWEIGHT_COPY, never re-typed.
afterEach(cleanup);
beforeEach(() => {
  vi.mocked(logBodyweightAction).mockClear();
  vi.mocked(editBodyweightAction).mockClear();
});

const DAY = '2026-09-30';
const NEXT_DAY = '2026-10-01';
const weight = (value: number, entryId = `bw-${value}`): LoggedBodyweight => ({
  entryId,
  value,
  unit: DEFAULT_BODYWEIGHT_UNIT,
});
const shown = (w: LoggedBodyweight) => formatValueUnit(w.value, w.unit);

type Props = Parameters<typeof BodyweightSection>[0];
const section = (overrides: Partial<Props> = {}) => (
  <BodyweightSection
    profileId="p1"
    day={DAY}
    writable
    amendable
    logged={[]}
    last={null}
    {...overrides}
  />
);

const statusText = () => screen.getByRole('status').textContent;
/** A ✓'s announcement for a first weigh-in (A-05, L2-1): the weight, then "First weigh-in". */
const announcedFirst = (value: string) =>
  WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(value), [WEIGH_IN_COPY.first]);
const clientId = () =>
  document.querySelector<HTMLInputElement>('input[name="clientId"]')?.value ?? null;
const logButton = () => screen.getByRole('button', { name: BODYWEIGHT_COPY.logLabel });
const field = () => screen.getByLabelText(BODYWEIGHT_COPY.weightLabel) as HTMLInputElement;

// Which of a class list's classes set padding or a border width, for the narrow: minimum width
// case below, as the repo's own Tailwind compiles them: a hand-written list of spellings falls
// behind Tailwind (`border-[thin]`, `border-[calc(…)]`, `[padding-inline:4px]` were all missed by
// one). Variants are dropped first, at the last `:` outside a `[…]` or `(…)`, so a typed value like
// px-[length:4px] stays whole and the app's own variants (narrow:) need no stylesheet. A child or
// placeholder variant (`*:px-2`, `placeholder:px-2`) is counted too: stricter, never looser. It
// compiles the app's own app/globals.css, its imports resolved as the build resolves them, so a
// class built from an app token (`bg-brand`) or an app @utility counts as core Tailwind's do.
const utility = (cls: string) => {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === '[' || cls[i] === '(') depth++;
    else if (cls[i] === ']' || cls[i] === ')') depth--;
    else if (cls[i] === ':' && depth === 0) start = i + 1;
  }
  return cls.slice(start);
};
const WEB = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const GLOBALS_CSS = join(WEB, 'app/globals.css');
const GLOBALS_SOURCE = readFileSync(GLOBALS_CSS, 'utf8');
/**
 * A package stylesheet `@import` (`tailwindcss`, `tw-animate-css`, `shadcn/tailwind.css`), from the
 * app's own node_modules (the versions that build its CSS), by the package's `exports` and its
 * `style` condition, as the build's resolver reads them. Read from the file, since a package's
 * `exports` may not list its package.json. A relative import resolves against its sheet.
 */
const stylesheetPath = (id: string, base: string) => {
  if (id.startsWith('.')) return join(base, id);
  const parts = id.split('/');
  const name = id.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
  const manifest = JSON.parse(
    readFileSync(join(WEB, 'node_modules', name, 'package.json'), 'utf8'),
  );
  const entry: string | { style: string } = manifest.exports[`.${id.slice(name.length)}`];
  return join(WEB, 'node_modules', name, typeof entry === 'string' ? entry : entry.style);
};
/**
 * The properties a class's utility sets, compiled with the app's globals.css (and `extra`, a test's
 * planted rule after it). A fresh compile per class: `build` accumulates.
 */
const propertiesOf = async (cls: string, extra = '') => {
  const tailwind = await compile(GLOBALS_SOURCE + extra, {
    base: dirname(GLOBALS_CSS),
    loadStylesheet: async (id, base) => {
      const path = stylesheetPath(id, base);
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
    },
  });
  // Only the utilities layer's block: preflight and globals.css's base layer above it, and its
  // unlayered rules after it, set padding and borders on elements no class names.
  const css = tailwind.build([utility(cls)]);
  const start = css.indexOf('@layer utilities {');
  let end = start;
  for (let depth = 0; start >= 0 && end < css.length; end++) {
    if (css[end] === '{') depth++;
    else if (css[end] === '}' && --depth === 0) break;
  }
  const utilities = start < 0 ? '' : css.slice(start, end);
  return [...utilities.matchAll(/^\s*([a-z-]+):/gm)].map((match) => match[1]);
};
const PADDING = /^padding/;
const BORDER_WIDTH = /^border(-(top|right|bottom|left|inline|block)(-(start|end))?)?(-width)?$/;
const setting = async (classes: string[], property: RegExp, extra = '') => {
  const sets = await Promise.all(
    classes.map(async (cls) =>
      (await propertiesOf(cls, extra)).some((name) => property.test(name)),
    ),
  );
  return classes.filter((_, i) => sets[i]);
};

describe('BodyweightSection — its states', () => {
  it('is headed "Bodyweight", and named so, in EVERY state (folded too)', () => {
    for (const props of [
      { logged: [] },
      { logged: [], writable: false },
      { logged: [weight(84.5)], writable: false },
    ]) {
      render(section(props));
      expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(BODYWEIGHT_COPY.heading);
      expect(screen.getByRole('region', { name: BODYWEIGHT_COPY.heading })).toBeTruthy();
      cleanup();
    }
    // Folded (one weight on a writable day): the heading holds the line, named by its parts; the
    // region keeps its bare name (12c-iii §3), which the e2e finds it by.
    render(section({ logged: [weight(84.5)] }));
    expect(
      screen.getByRole('heading', { level: 2 }).querySelector('button')!.getAttribute('aria-label'),
    ).toBe(`${BODYWEIGHT_COPY.heading}, ${shown(weight(84.5))}`);
    expect(screen.getByRole('region', { name: BODYWEIGHT_COPY.heading })).toBeTruthy();
  });

  it('writable + nothing logged → the ✓ row: a text field with a decimal keypad, and an outline ✓', () => {
    render(section());
    expect(field().type).toBe('text');
    expect(field().inputMode).toBe('decimal');
    expect(field().required).toBe(false);
    expect(logButton().getAttribute('data-variant')).toBe('outline');
    expect(screen.queryByText(new RegExp(`^${LAST_TIME_PREFIX}`))).toBeNull();
  });

  it('at narrow: the field keeps room for the widest weight: its digits in ch, plus the input’s padding and border', async () => {
    // The class types the widest weight's length and INPUT_CLASS's px-3 + border by hand (Tailwind
    // needs a literal). This ties both to the constants they come from, so a change to the bounds,
    // the decimals or the input's padding fails here instead of leaving a stale minimum (wider than
    // needed forces wraps nobody needs; narrower clips, which the e2e's WIDEST_WEIGHT also catches).
    const widestChars = Math.max(
      ...BODYWEIGHT_UNITS.map(
        (unit) => String(BODYWEIGHT_BOUNDS[unit].max).length + 1 + QUANTITY_DECIMALS,
      ),
    );
    expect(widestChars, '500.000').toBe(7);
    render(section());
    // The rendered input's classes, INPUT_CLASS plus whatever the field adds beside it. Every padding
    // and border-width class, at any variant (narrow:px-2 applies exactly where the minimum does),
    // so an override added beside px-3 or border cannot leave the sum stale.
    const inputClasses = field().className.split(' ');
    expect(
      await setting(inputClasses, PADDING),
      'px-3 is the 1.5rem (0.75rem each side), and no other padding class',
    ).toEqual(['px-3']);
    expect(
      await setting(inputClasses, BORDER_WIDTH),
      'border is the 2px (1px each side), and no other border width',
    ).toEqual(['border']);
    const wrapperClasses = field().parentElement!.className.split(' ');
    // `ch` is the wrapper's font, so the wrapper and the input must share a size for 7ch to be the input's.
    expect(inputClasses, 'the input is text-base').toContain('text-base');
    expect(wrapperClasses, 'the wrapper is text-base, as the input is').toContain('text-base');
    expect(wrapperClasses).toContain(`narrow:min-w-[calc(${widestChars}ch+1.5rem+2px)]`);
  });

  it('at narrow: Change’s minimum width counts its field’s padding and border in the units they are set in', async () => {
    // `single-value-amend.tsx`'s minimum is typed by hand: 5.875rem for the text, which only the
    // e2e's widths can check, plus 26px for the field's padding and border. This ties the 26px to them:
    // padding back in rem at narrow: (px-3 alone) would leave the minimum short at large text.
    render(section({ logged: [weight(84.5)] }));
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: /^Change/ }));
    const input = screen.getByLabelText(AMEND_COPY.valueLabel(DEFAULT_BODYWEIGHT_UNIT));
    const inputClasses = input.className.split(' ');
    expect(await setting(inputClasses, PADDING), '12px a side at narrow:').toEqual([
      'px-3',
      'narrow:px-[12px]',
    ]);
    expect(await setting(inputClasses, BORDER_WIDTH), '1px a side').toEqual(['border']);
    expect(input.parentElement!.className.split(' ')).toContain(
      `narrow:min-w-[min(100%,calc(5.875rem+${2 * 12 + 2 * 1}px))]`,
    );
  });

  it('the padding and border-width filter above sees what Tailwind compiles, variants dropped', async () => {
    // The case above is only as strict as its filter. One row per way it could go blind: a variant
    // left on (Tailwind alone does not know narrow:), a `:` inside brackets taken for a variant, the
    // important marker, a typed or arbitrary value, and a colour or text class taken for a width.
    const padding = [
      'narrow:px-2',
      'md:!px-2',
      'px-2!',
      'pe-1',
      'pbs-1',
      'narrow:px-[length:4px]',
      'supports-[display:grid]:py-1',
      '[&>*]:p-1',
      'narrow:[padding-inline:4px]',
    ];
    const borderWidth = [
      'narrow:border-0',
      'border-2!',
      'border-be',
      'border-[0.5rem]',
      'border-[thin]',
      'border-[calc(1px+1px)]',
      'narrow:border-[length:var(--w)]',
      'border-(line-width:--w)',
      '[border-width:2px]',
      'narrow:[border:3px_solid]',
    ];
    const neither = [
      'border-input',
      'border-[#fff]',
      'border-(--c)',
      'border-spacing-2',
      'placeholder:text-muted-foreground',
      'text-base',
    ];
    const all = [...padding, ...borderWidth, ...neither];
    expect(await setting(all, PADDING)).toEqual(padding);
    expect(await setting(all, BORDER_WIDTH)).toEqual(borderWidth);
  });

  it('the filter compiles the app’s own globals.css: an app token or @utility counts as core Tailwind’s do', async () => {
    // The compile is the app's stylesheet, not core Tailwind alone: `bg-brand` exists only through
    // globals.css's theme (--color-brand), and core Tailwind compiles it to nothing.
    expect(await propertiesOf('bg-brand')).toContain('background-color');
    // A spacing token and an @utility globals.css may add later, planted after it: each sets
    // padding or a border width, so the narrow: minimum above would count it.
    const planted = `
      @theme { --spacing-gutter: 1rem; }
      @utility field-edge { border-inline-width: 3px; }
      @utility field-room { padding-inline: 0.5rem; }`;
    const app = ['px-gutter', 'narrow:px-gutter', 'field-room', 'field-edge', 'border-brand'];
    expect(await setting(app, PADDING, planted)).toEqual([
      'px-gutter',
      'narrow:px-gutter',
      'field-room',
    ]);
    expect(await setting(app, BORDER_WIDTH, planted)).toEqual(['field-edge']);
  });

  it('the ✓ fills while a weight waits to be sent, and goes back to outline when emptied (3b-life-b B3)', () => {
    render(section());
    fireEvent.change(field(), { target: { value: '72' } });
    expect(logButton().getAttribute('data-variant')).toBe('default');
    expect(logButton().hasAttribute('data-ready')).toBe(true);
    fireEvent.change(field(), { target: { value: ' ' } });
    expect(logButton().getAttribute('data-variant')).toBe('outline');
  });

  it('"Last time" is its own muted line, never a placeholder, and describes the field', () => {
    render(section({ last: { value: 72.5, unit: 'lb', day: '2026-09-29' } }));
    const hint = screen.getByText(BODYWEIGHT_COPY.lastTime('72.5 lb', null));
    expect(field().placeholder).toBe('');
    expect(field().value).toBe('');
    expect(field().getAttribute('aria-describedby')).toContain(hint.id);
  });

  it('"Last time" names the day when it was not the day before', () => {
    render(section({ last: { value: 72.5, unit: 'lb', day: '2026-09-27' } }));
    expect(screen.getByText(BODYWEIGHT_COPY.lastTime('72.5 lb', 'Sun'))).toBeTruthy();
    cleanup();
    render(section({ last: { value: 72.5, unit: 'lb', day: '2026-09-02' } }));
    expect(screen.getByText(BODYWEIGHT_COPY.lastTime('72.5 lb', 'Sep 2'))).toBeTruthy();
  });

  it('the unit select starts on the last weigh-in’s unit', () => {
    render(section({ last: { value: 38, unit: 'kg', day: '2026-09-29' } }));
    expect((screen.getByLabelText(BODYWEIGHT_COPY.unitLabel) as HTMLSelectElement).value).toBe(
      'kg',
    );
  });

  it('one weight → ✓ 84.5 lb, read as "Logged 84.5 lb", and a Change control', () => {
    const w = weight(84.5);
    render(section({ logged: [w] }));
    openFolded();
    expect(screen.getByText(BODYWEIGHT_COPY.logged).className).toContain('sr-only');
    expect(screen.getByText(shown(w), { exact: false })).toBeTruthy();
    // THE half that stops the second submit: no create form.
    expect(screen.queryByLabelText(BODYWEIGHT_COPY.weightLabel)).toBeNull();
    expect(screen.queryByRole('button', { name: BODYWEIGHT_COPY.logLabel })).toBeNull();
    expect(
      screen.getByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) }),
    ).toBeTruthy();
  });

  it('several weights → all of them, never silently the newest', () => {
    const rows = [weight(84.5), weight(845)];
    render(section({ logged: rows }));
    expect(screen.getByText(BODYWEIGHT_COPY.several(rows.map(shown)))).toBeTruthy();
  });

  it('duplicates → one "ask a group admin" line, and NO Change control', () => {
    for (const writable of [true, false]) {
      for (const rows of [
        [weight(84.5, 'a'), weight(84.5, 'b')], // the double submit
        [weight(84.5, 'a'), weight(845, 'b')], // two different weights
        [weight(84.5, 'a'), weight(84.5, 'b'), weight(845, 'c')],
      ]) {
        render(section({ logged: rows, writable }));
        expect(screen.getByText(BODYWEIGHT_COPY.duplicates(rows.map(shown)))).toBeTruthy();
        // One row's control cannot serve N rows: it would edit an unstated one of them.
        expect(screen.queryByRole('button', { name: /^Change/ })).toBeNull();
        cleanup();
      }
    }
  });

  it('a read-only day shows the weight with NO Change, and does not repeat the page notice', () => {
    const w = weight(84.5);
    render(section({ logged: [w], writable: false, amendable: false }));
    expect(screen.getByText(shown(w), { exact: false })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Change/ })).toBeNull();
    expect(screen.queryByText(CLOSED_DAY_NOTICE)).toBeNull();
  });

  it('a read-only day with nothing → "Nothing logged.", not a bare heading', () => {
    render(section({ writable: false }));
    expect(screen.getByText(BODYWEIGHT_COPY.noneOnClosedDay)).toBeTruthy();
    expect(screen.queryByLabelText(BODYWEIGHT_COPY.weightLabel)).toBeNull();
  });
});

describe('BodyweightSection — the ✓ (plan W3, W6)', () => {
  it('an empty ✓ is refused before any request, with focus on the field', async () => {
    render(section());
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(logBodyweightAction).not.toHaveBeenCalled();
    const alert = screen.getByRole('alert');
    // The glyph is hidden; a screen reader hears the button's name in its place.
    expect(alert.textContent).toBe(
      BODYWEIGHT_COPY.blankLog.replace('✓', `✓${BODYWEIGHT_COPY.logLabel}`),
    );
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute('aria-describedby')).toContain(alert.id);
    // Typing clears it.
    fireEvent.change(field(), { target: { value: '8' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a log announces the weight it logged and hands focus to Change once the row arrives', async () => {
    const { rerender } = render(section());
    fireEvent.change(field(), { target: { value: '84.5' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(statusText()).toBe(announcedFirst('84.5 lb'));
    const w = weight(84.5);
    rerender(section({ logged: [w] }));
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) }),
    );
  });

  it('a refused log whose form is replaced (the day was taken) stays on screen as an alert', async () => {
    vi.mocked(logBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: BODYWEIGHT_COPY.dayTaken,
    });
    const { rerender } = render(section());
    fireEvent.change(field(), { target: { value: '84.5' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    rerender(section({ logged: [weight(85)] }));
    expect(screen.getByRole('alert').textContent).toBe(BODYWEIGHT_COPY.dayTaken);
    // Opening Change dismisses it: it was about a log, not the value now being changed.
    fireEvent.click(
      screen.getByRole('button', {
        name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(weight(85))),
      }),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does NOT announce when paging from an empty day to a logged one (not a save)', () => {
    const { rerender } = render(section());
    rerender(section({ day: NEXT_DAY, logged: [weight(84.5)] }));
    // The logged day arrives folded, so its region is behind the line.
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
    expect(document.activeElement).toBe(document.body);
  });

  /**
   * P1 on #180: without `key={day}` the form survives a client-side day change with its
   * `useState(newId)` key, so a key spent on one day is replayed for the next.
   */
  it('mints a fresh client id when the day changes, and keeps it while the day does not', () => {
    const { rerender } = render(section());
    const first = clientId();
    expect(first).toBeTruthy();
    rerender(section());
    expect(clientId(), 'a re-render of the SAME day must keep its key (idempotency)').toBe(first);
    rerender(section({ day: NEXT_DAY }));
    expect(clientId(), 'a new day must not inherit the previous day’s key').not.toBe(first);
  });
});

describe('BodyweightSection — the note before a far weigh-in (BETA1-G1 3a L2-2; L13, L16)', () => {
  /** The last weigh-in, the day before. */
  const LAST: LastBodyweightDTO = { value: 70.9, unit: 'lb', day: '2026-09-29' };
  const refLine = WEIGH_IN_COPY.refDay(noteWhen(DAY, LAST.day), formatValueUnit(70.9, 'lb'));
  const FAR = { typed: '77.9', shown: formatValueUnit(77.9, 'lb'), gap: formatValueUnit(7, 'lb') };
  const note = () => screen.queryByRole('group', { name: /^Check the number/ });
  const saveButton = () => screen.getByRole('button', { name: WEIGH_IN_COPY.saveValue(FAR.shown) });
  const fixButton = () => screen.getByRole('button', { name: WEIGH_IN_COPY.fixNumber });
  const unitSelect = () => screen.getByLabelText(BODYWEIGHT_COPY.unitLabel) as HTMLSelectElement;
  /** The clock the grace reads: set per tap, so the test says how far apart two taps are. */
  let now = 1_000_000;
  beforeEach(() => {
    now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    // A one-shot answer a failing test left unused must not reach the next test.
    vi.mocked(logBodyweightAction).mockReset();
  });

  const tick = async (value?: string) => {
    if (value !== undefined) fireEvent.change(field(), { target: { value } });
    await act(async () => {
      fireEvent.click(logButton());
    });
  };
  const sentValue = () =>
    (vi.mocked(logBodyweightAction).mock.calls[0]![1] as FormData).get('value');

  it('a far ✓ stores nothing and asks, naming the number, the difference and the reference', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    expect(logBodyweightAction).not.toHaveBeenCalled();
    const group = note()!;
    expect(group.textContent).toContain(WEIGH_IN_COPY.checkNumber(FAR.shown, FAR.gap, refLine));
    // A question, not an error: no alert, no aria-invalid, and the field is described by it.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().getAttribute('aria-invalid')).toBeNull();
    const textId = group.getAttribute('aria-labelledby')!;
    expect(field().getAttribute('aria-describedby')!.split(' ')).toContain(textId);
  });

  it('the note takes focus and the live region stays quiet (L16)', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    expect(document.activeElement).toBe(note());
    expect(note()!.getAttribute('tabindex')).toBe('-1');
    expect(statusText()).toBe('');
  });

  it('"Fix the number" comes first and cannot submit; "Save N lb" is the primary', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    const [fix, save] = within(note()!).getAllByRole('button');
    expect(fix).toBe(fixButton());
    expect(save).toBe(saveButton());
    expect(fix!.getAttribute('type')).toBe('button');
    expect(save!.getAttribute('type')).toBe('submit');
  });

  it('a ✓ within the grace is ignored; a ✓ on the same value after it stores (K8)', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    now += SURE_GRACE_MS - 1;
    await tick();
    expect(logBodyweightAction).not.toHaveBeenCalled();
    expect(note()).not.toBeNull();
    now += 1;
    await tick();
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe(FAR.typed);
  });

  it('"Save N lb" stores at once, inside the grace too (Q6), and focus goes to Change after', async () => {
    const { rerender } = render(section({ last: LAST }));
    await tick(FAR.typed);
    await act(async () => {
      fireEvent.click(saveButton());
    });
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe(FAR.typed);
    expect(note()).toBeNull();
    const w = weight(77.9);
    rerender(section({ last: LAST, logged: [w] }));
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) }),
    );
  });

  it('"Fix the number" saves nothing and puts the caret at the end of the field', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    // The caret away from the end first: jsdom leaves it there after typing, so only Fix can put it back.
    field().setSelectionRange(0, 0);
    fireEvent.click(fixButton());
    expect(logBodyweightAction).not.toHaveBeenCalled();
    expect(note()).toBeNull();
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(FAR.typed.length);
    expect(field().selectionEnd).toBe(FAR.typed.length);
    // Asked again on the next ✓: Fix is not an answer.
    now += SURE_GRACE_MS;
    await tick();
    expect(logBodyweightAction).not.toHaveBeenCalled();
    expect(note()).not.toBeNull();
  });

  it('is tied to its number: typing clears it, a near value stores at once, a far one asks again', async () => {
    render(section({ last: LAST }));
    await tick(FAR.typed);
    const textId = note()!.getAttribute('aria-labelledby')!;
    fireEvent.change(field(), { target: { value: '78' } });
    expect(note()).toBeNull();
    expect(field().getAttribute('aria-describedby')!.split(' ')).not.toContain(textId);
    await tick();
    expect(logBodyweightAction).not.toHaveBeenCalled();
    expect(note()!.textContent).toContain(formatValueUnit(78, 'lb'));
    now += SURE_GRACE_MS;
    await tick('72');
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe('72');
  });

  it('a unit change clears it, and the ✓ judges the value in the new unit', async () => {
    render(section({ last: LAST }));
    await tick('32.2');
    expect(note()).not.toBeNull();
    fireEvent.change(unitSelect(), { target: { value: 'kg' } });
    expect(note()).toBeNull();
    // 70.9 lb is about 32.16 kg: near, so it stores.
    await tick();
    expect(logBodyweightAction).toHaveBeenCalledOnce();
  });

  it('a number that fits the other unit adds "Did you mean kg?", naming the ✓ by its label', async () => {
    render(section({ last: LAST }));
    await tick('32.2');
    expect(note()!.textContent).toContain(
      WEIGH_IN_COPY.otherUnit('kg').replace('✓', `✓${BODYWEIGHT_COPY.logLabel}`),
    );
    // Near the reference in kg but above the kg bound (230): no "Did you mean kg?".
    cleanup();
    render(section({ last: { value: 225, unit: 'kg', day: LAST.day } }));
    fireEvent.change(unitSelect(), { target: { value: 'lb' } });
    await tick('235');
    expect(note()!.textContent).not.toContain(WEIGH_IN_COPY.otherUnit('kg').slice(0, 12));
    // A far number that fits no unit says no such thing.
    cleanup();
    render(section({ last: LAST }));
    await tick(FAR.typed);
    expect(note()!.textContent).not.toContain(WEIGH_IN_COPY.otherUnit('kg').slice(0, 12));
  });

  it('8% exactly is not far; with no last weigh-in, or a value the server refuses, nothing asks', async () => {
    // Exactly 8% each, up and down: "more than" is strict, so each stores at once. 80 → 86.4 and
    // 40 → 43.2 are the pairs a float puts a hair past 8%.
    for (const [ref, typed] of [
      [50, '54'],
      [80, '86.4'],
      [40, '43.2'],
      [80, '73.6'],
    ] as const) {
      render(section({ last: { ...LAST, value: ref } }));
      await tick(typed);
      expect(logBodyweightAction, `${ref} → ${typed}`).toHaveBeenCalledOnce();
      expect(note()).toBeNull();
      cleanup();
      vi.mocked(logBodyweightAction).mockClear();
    }
    // A hundredth past it asks.
    render(section({ last: { ...LAST, value: 80 } }));
    await tick('86.41');
    expect(note()).not.toBeNull();
    cleanup();
    vi.mocked(logBodyweightAction).mockClear();
    render(section({ last: null }));
    await tick(FAR.typed);
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    cleanup();
    vi.mocked(logBodyweightAction).mockClear();
    // Out of bounds: the server's own refusal answers it, never a note in front of it.
    render(section({ last: LAST }));
    await tick('845');
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(note()).toBeNull();
  });

  it('a held ✓ sets the last refusal aside: no red "check the decimal point" under the note', async () => {
    vi.mocked(logBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: null,
      fieldErrors: { value: [IMPLAUSIBLE_BODYWEIGHT_MESSAGE] },
    });
    render(section({ last: LAST }));
    await tick('779');
    expect(screen.getByRole('alert').textContent).toBe(IMPLAUSIBLE_BODYWEIGHT_MESSAGE);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    await tick(FAR.typed);
    expect(note()).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().getAttribute('aria-invalid')).toBeNull();
  });

  it('a held ✓ also drops a refusal the live region showed', async () => {
    vi.mocked(logBodyweightAction).mockResolvedValueOnce({ ok: false, error: 'Try again.' });
    render(section({ last: LAST }));
    await tick('71');
    expect(screen.getByRole('alert').textContent).toBe('Try again.');
    await tick(FAR.typed);
    expect(note()).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('"Save N lb" keeps the note, and focus on Save, until the save answers', async () => {
    let answer!: (r: { ok: true; error: null }) => void;
    vi.mocked(logBodyweightAction).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    render(section({ last: LAST }));
    await tick(FAR.typed);
    const save = saveButton();
    save.focus();
    await act(async () => {
      fireEvent.click(save);
    });
    try {
      expect(logBodyweightAction).toHaveBeenCalledOnce();
      expect(note()).not.toBeNull();
      expect(document.activeElement).toBe(save);
      // In flight, both are inert: Save is busy, a second Save sends nothing, Fix keeps the note.
      expect(save.getAttribute('aria-busy')).toBe('true');
      expect(fixButton().getAttribute('aria-disabled')).toBe('true');
      await act(async () => {
        fireEvent.click(save);
      });
      fireEvent.click(fixButton());
      expect(logBodyweightAction).toHaveBeenCalledOnce();
      expect(note()).not.toBeNull();
    } finally {
      // Never leave the save in flight: a pending action would reach the next test.
      await act(async () => answer({ ok: true, error: null }));
    }
    expect(note()).toBeNull();
  });

  it('a ✓ that retries a refused Save on the same number stores without asking again', async () => {
    vi.mocked(logBodyweightAction).mockResolvedValueOnce({ ok: false, error: 'Try again.' });
    render(section({ last: LAST }));
    await tick(FAR.typed);
    await act(async () => {
      fireEvent.click(saveButton());
    });
    expect(note()).toBeNull();
    now += SURE_GRACE_MS;
    await tick();
    expect(logBodyweightAction).toHaveBeenCalledTimes(2);
    expect(note()).toBeNull();
    // A new number is a new question.
    now += SURE_GRACE_MS;
    await tick('78.9');
    expect(note()).not.toBeNull();
  });

  it('the gap rounds as the change line after the save does: 54.85 against 60 is 5.2 lb', async () => {
    // 60 − 54.85 is 5.1499… in floating point; the line rounds the exact 5.15 to 5.2, so must this.
    render(section({ last: { value: 60, unit: 'lb', day: LAST.day } }));
    await tick('54.85');
    expect(note()!.textContent).toContain(
      WEIGH_IN_COPY.checkNumber(
        formatValueUnit(54.85, 'lb'),
        formatValueUnit(5.2, 'lb'),
        WEIGH_IN_COPY.refDay(noteWhen(DAY, LAST.day), formatValueUnit(60, 'lb')),
      ),
    );
  });

  it('a reference in kg is measured in the unit typed, and named as it was logged', async () => {
    const inKg: LastBodyweightDTO = { value: 32.2, unit: 'kg', day: LAST.day };
    render(section({ last: inKg }));
    fireEvent.change(unitSelect(), { target: { value: 'lb' } });
    // 32.2 kg is about 70.99 lb: 78 lb is 7 lb from it.
    await tick('78');
    expect(note()!.textContent).toContain(
      WEIGH_IN_COPY.checkNumber(
        formatValueUnit(78, 'lb'),
        formatValueUnit(7, 'lb'),
        WEIGH_IN_COPY.refDay(noteWhen(DAY, LAST.day), formatValueUnit(32.2, 'kg')),
      ),
    );
    fireEvent.change(field(), { target: { value: '71' } });
    await tick();
    expect(logBodyweightAction).toHaveBeenCalledOnce();
  });

  // The note has one wording for every profile kind (spec L17, § Delta 6: a selector on `kind` waits
  // for the first line that differs), so the section takes no kind: what renders here is what a
  // child's profile shows.
  describe('L17: the rendered note stays a plain difference, for a child', () => {
    /** Every figure in a line: a weight, a difference, or a date's day. */
    const figures = (line: string) => line.match(/\d+(?:[.,]\d+)?/g) ?? [];
    for (const [label, typed, unit, allowed] of [
      ['a loss', '64.9', 'lb', ['64.9', '6', '70.9']],
      ['a gain', FAR.typed, 'lb', ['77.9', '7', '70.9']],
      ['the other unit', '32.2', 'lb', ['32.2', '38.7', '70.9']],
      // 70.9 lb is about 32.16 kg: 35.5 kg is 3.3 kg from it.
      ['typed in kg', '35.5', 'kg', ['35.5', '3.3', '70.9']],
    ] as const) {
      it(`${label}: no excluded word, no percentage, no figure but the weight, its reference and their difference`, async () => {
        render(section({ last: LAST }));
        if (unit !== DEFAULT_BODYWEIGHT_UNIT)
          fireEvent.change(unitSelect(), { target: { value: unit } });
        await tick(typed);
        const text = note()!.textContent!;
        expect(excludedWordsIn(text)).toEqual([]);
        expect(text).not.toMatch(/%|percent/i);
        expect(figures(text).filter((f) => !(allowed as readonly string[]).includes(f))).toEqual(
          [],
        );
      });
    }
  });
});

describe('BodyweightSection — the change since the weigh-in before (BETA1-G1 3a L2-1; L12, L17)', () => {
  /** The day before `DAY` (a Wednesday): a Tuesday, which "Last time" leaves unsaid. */
  const PRIOR: LastBodyweightDTO = { value: 70.5, unit: 'lb', day: '2026-09-29' };
  const prior = (weighIn: LastBodyweightDTO | null = PRIOR) => ({ weighIn });
  const changeLine = () => document.getElementById('log-bw-change');

  it('reads "Since Tue: +0.4 lb (0.4 lb more)" under a gain, with its sign and in words', () => {
    render(section({ logged: [weight(70.9)], prior: prior(), writable: false }));
    // The prototype's example, pinned once: the short weekday for the day before, a "+" sign.
    expect(changeLine()?.textContent).toBe('Since Tue: +0.4 lb (0.4 lb more)');
  });

  it('a loss takes a true minus sign, and no change reads "the same" with no sign', () => {
    render(section({ logged: [weight(70.1)], prior: prior(), writable: false }));
    expect(changeLine()?.textContent).toBe(
      WEIGH_IN_COPY.since('Tue', '\u22120.4 lb', WEIGH_IN_COPY.less('0.4 lb')),
    );
    cleanup();
    render(section({ logged: [weight(70.5)], prior: prior(), writable: false }));
    expect(changeLine()?.textContent).toBe(WEIGH_IN_COPY.since('Tue', '0 lb', WEIGH_IN_COPY.same));
  });

  it('names the date from a week back', () => {
    render(
      section({
        logged: [weight(70.9)],
        prior: prior({ ...PRIOR, day: '2026-09-20' }),
        writable: false,
      }),
    );
    expect(changeLine()?.textContent).toBe(
      WEIGH_IN_COPY.since('Sep 20', '+0.4 lb', WEIGH_IN_COPY.more('0.4 lb')),
    );
  });

  it('"First weigh-in" only for a real none; nothing at all when the weigh-in before was not read', () => {
    render(section({ logged: [weight(70.9)], prior: prior(null), writable: false }));
    expect(changeLine()?.textContent).toBe(WEIGH_IN_COPY.first);
    cleanup();
    render(section({ logged: [weight(70.9)], writable: false }));
    expect(changeLine()).toBeNull();
    expect(screen.queryByText(WEIGH_IN_COPY.first)).toBeNull();
  });

  it('another unit shows the weigh-in before as logged, never converted or subtracted', () => {
    render(
      section({
        logged: [weight(70.9)],
        prior: prior({ value: 32, unit: 'kg', day: PRIOR.day }),
        writable: false,
      }),
    );
    expect(changeLine()?.textContent).toBe(WEIGH_IN_COPY.sinceOther('Tue', '32 kg'));
  });

  it('two weights on a day are a problem to resolve, not a change: no line', () => {
    render(section({ logged: [weight(70.9), weight(709)], prior: prior(), writable: false }));
    expect(changeLine()).toBeNull();
  });

  it("folded, the line is the section line's detail (3a L1-6); open, it describes Change", () => {
    render(section({ logged: [weight(70.9)], prior: prior() }));
    const line = WEIGH_IN_COPY.since('Tue', '+0.4 lb', WEIGH_IN_COPY.more('0.4 lb'));
    const folded = screen.getByRole('heading', { level: 2 }).querySelector('button')!;
    expect(folded.getAttribute('aria-label')).toBe(
      `${BODYWEIGHT_COPY.heading}, ${line}, ${shown(weight(70.9))}`,
    );
    // Shown as well as named: the folded line's visible text carries it (WCAG 2.5.3).
    expect(folded.textContent).toContain(line);
    openFolded();
    const change = screen.getByRole('button', {
      name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(weight(70.9))),
    });
    const by = change.getAttribute('aria-describedby')!;
    expect(by).toBe(changeLine()!.id);
    expect(document.getElementById(by)?.textContent).toBe(line);
  });

  it('folded with the weigh-in before not read, the line has no detail (never "First weigh-in")', () => {
    render(section({ logged: [weight(70.9)] }));
    const folded = screen.getByRole('heading', { level: 2 }).querySelector('button')!;
    expect(folded.getAttribute('aria-label')).toBe(
      `${BODYWEIGHT_COPY.heading}, ${shown(weight(70.9))}`,
    );
    expect(folded.textContent).not.toContain(WEIGH_IN_COPY.first);
  });

  it('the ✓ announces the weight and the difference the logged row then shows, once and in words (A-05)', async () => {
    const { rerender } = render(section({ last: PRIOR }));
    fireEvent.change(field(), { target: { value: '70.9' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    rerender(section({ logged: [weight(70.9)], prior: prior() }));
    const line = changeLine()!.textContent!;
    expect(line).toBe(WEIGH_IN_COPY.since('Tue', '+0.4 lb', WEIGH_IN_COPY.more('0.4 lb')));
    expect(statusText()).toBe('Bodyweight logged: 70.9 lb. Since Tuesday: 0.4 lb more');
  });

  it('typed in kg against an lb weigh-in, the ✓ says "another unit" too', async () => {
    render(section({ last: PRIOR }));
    fireEvent.change(screen.getByLabelText(BODYWEIGHT_COPY.unitLabel), {
      target: { value: 'kg' },
    });
    fireEvent.change(field(), { target: { value: '32' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(statusText()).toBe(
      WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged('32 kg'), [
        WEIGH_IN_COPY.saidOther('Tuesday', '70.5 lb'),
      ]),
    );
  });

  describe('a Change', () => {
    /** Change the logged 70.9 to `to`, and let the saved value arrive. */
    const changeTo = async (to: number, before?: ReturnType<typeof prior>) => {
      const { rerender } = render(section({ logged: [weight(70.9, 'entry-a')], prior: before }));
      openFolded();
      fireEvent.click(
        screen.getByRole('button', {
          name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(weight(70.9))),
        }),
      );
      fireEvent.change(screen.getByLabelText(AMEND_COPY.valueLabel('lb')), {
        target: { value: String(to) },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.saveLabel }));
      });
      rerender(section({ logged: [weight(to, 'entry-a')], prior: before }));
    };

    it('counts back from the logged day', async () => {
      await changeTo(70.1, prior({ ...PRIOR, day: '2026-09-20' }));
      expect(statusText()).toBe('Bodyweight changed to 70.1 lb. Since September 20: 0.4 lb less');
    });

    it('announces the new weight and its difference, as the ✓ does', async () => {
      await changeTo(70.1, prior());
      expect(statusText()).toBe('Bodyweight changed to 70.1 lb. Since Tuesday: 0.4 lb less');
      expect(changeLine()?.textContent).toBe('Since Tue: \u22120.4 lb (0.4 lb less)');
    });

    it('against another unit, names the earlier weigh-in and subtracts nothing', async () => {
      await changeTo(70.1, prior({ value: 32, unit: 'kg', day: PRIOR.day }));
      expect(statusText()).toBe(
        'Bodyweight changed to 70.1 lb. Weigh-in on Tuesday: 32 kg, another unit',
      );
    });

    it('says only the new weight with none before, or when it was not read', async () => {
      for (const before of [prior(null), undefined]) {
        await changeTo(70.1, before);
        expect(statusText()).toBe(BODYWEIGHT_COPY.announcedChanged('70.1 lb'));
        cleanup();
      }
    });
  });

  it('a stored ✓ on text the field cannot read says only "Bodyweight logged", no number or line', async () => {
    // Unreachable while the server parses as the form does (it refuses this); the mocked action
    // stores it anyway, so the bare announcement is what a parser drift would be heard as.
    render(section({ last: PRIOR }));
    fireEvent.change(field(), { target: { value: '70.1234' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(logBodyweightAction).toHaveBeenCalledOnce();
    expect(statusText()).toBe(BODYWEIGHT_COPY.announcedLogged);
  });

  // One wording for every profile kind (spec L17, § Delta 6), so the section takes no kind: what
  // renders here is what a child's profile shows.
  describe('L17: the rendered line stays a plain difference, for a child', () => {
    const figures = (line: string) => line.match(/\d+(?:[.,]\d+)?/g) ?? [];
    const rendered = (value: number) => {
      render(section({ logged: [weight(value)], prior: prior(), writable: false }));
      const el = changeLine()!;
      const out = { text: el.textContent!, className: el.className, children: el.children.length };
      cleanup();
      return out;
    };

    for (const [label, value, allowed] of [
      ['a loss', 68.5, ['68.5', '70.5', '2']],
      ['a gain', 72.5, ['72.5', '70.5', '2']],
    ] as const) {
      it(`${label}: no excluded word, no percentage, no figure but the weight, its reference and their difference`, () => {
        const { text } = rendered(value);
        expect(excludedWordsIn(text)).toEqual([]);
        expect(text).not.toMatch(/%|percent/i);
        expect(figures(text).filter((f) => !(allowed as readonly string[]).includes(f))).toEqual(
          [],
        );
      });
    }

    it('a loss and a gain look alike: one colour whichever way it went', () => {
      const [loss, gain] = [rendered(68.5), rendered(72.5)];
      expect(loss.className).toBe(gain.className);
      // Plain text, no element inside it: a coloured sign or word would be a child.
      expect([loss.children, gain.children]).toEqual([0, 0]);
    });
  });
});

describe('BodyweightSection — Change, Save and Clear (plan W5, W6)', () => {
  const W = weight(84.5, 'entry-a');
  const amendInput = () =>
    screen.queryByLabelText(AMEND_COPY.valueLabel(W.unit)) as HTMLInputElement | null;
  const changeButton = (w: LoggedBodyweight = W) =>
    screen.getByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) });
  /** Change, after opening the section: a logged weight on a writable day arrives as one line. */
  const open = (w: LoggedBodyweight = W) => {
    openFolded();
    fireEvent.click(changeButton(w));
  };
  const SAVE = BODYWEIGHT_COPY.saveLabel;
  const CANCEL = BODYWEIGHT_COPY.cancelLabel;

  it('opens with the saved value SELECTED, so the first digit replaces it', () => {
    render(section({ logged: [W] }));
    open();
    const input = amendInput()!;
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
    // The icon-only pair on the field's line: ✓ then ✕ (maintainer, 2026-11-16). The value stays
    // visible above the editor.
    const buttons = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(buttons).toEqual([SAVE, CANCEL]);
    // The line holds the pair (the field and its unit) and the ✓ ✕, so it is the field's grandparent.
    expect(
      input.parentElement!.parentElement!.contains(screen.getByRole('button', { name: CANCEL })),
    ).toBe(true);
    expect(screen.getByText(shown(W), { exact: false })).toBeTruthy();
  });

  it('the hint is there on opening, and the ✓ is named Clear while the field is empty', () => {
    render(section({ logged: [W] }));
    open();
    const hint = screen.getByText(BODYWEIGHT_COPY.clearHint);
    expect(amendInput()!.getAttribute('aria-describedby')).toContain(hint.id);
    fireEvent.change(amendInput()!, { target: { value: '  ' } });
    // Same ✓, same look (no red Clear); only its name follows the clear.
    const clear = screen.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel });
    expect(clear.getAttribute('data-variant')).toBe('default');
    fireEvent.change(amendInput()!, { target: { value: '8' } });
    expect(screen.getByRole('button', { name: SAVE })).toBe(clear);
  });

  it('an archived athlete: the ✓ keeps its save name, no hint, and a blank is refused before any request', async () => {
    render(section({ logged: [W], writable: false, amendable: true }));
    open();
    expect(screen.queryByText(BODYWEIGHT_COPY.clearHint)).toBeNull();
    fireEvent.change(amendInput()!, { target: { value: '' } });
    const save = screen.getByRole('button', { name: SAVE });
    // Move focus OFF the field first: the editor focused it on open, so asserting it after the tap
    // would pass with the refusal's own focus call deleted (docs/lessons.md, focus assertions).
    save.focus();
    expect(document.activeElement).toBe(save);
    await act(async () => {
      fireEvent.click(save);
    });
    expect(editBodyweightAction).not.toHaveBeenCalled();
    // The copy names the ✓; a screen reader hears its name in the glyph's place.
    expect(screen.getByRole('alert').textContent).toBe(
      BODYWEIGHT_COPY.blankSave.replace('✓', `✓${SAVE}`),
    );
    expect(document.activeElement).toBe(amendInput());
  });

  it('a save announces the new value and focuses Change', async () => {
    const { rerender } = render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '85.2' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    // The gap before the saved value arrives (tech debt rows 85/86): the editor holds, read-only,
    // its ✓ busy, and no Change names the old weight. Same entry id, so the row is not remounted.
    expect(amendInput()!.readOnly).toBe(true);
    expect(screen.getByRole('button', { name: SAVE }).getAttribute('aria-busy')).toBe('true');
    expect(
      screen.queryByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(W)) }),
    ).toBeNull();
    const after = weight(85.2, 'entry-a');
    rerender(section({ logged: [after] }));
    expect(amendInput()).toBeNull();
    expect(statusText()).toBe(BODYWEIGHT_COPY.announcedChanged(shown(after)));
    expect(document.activeElement).toBe(changeButton(after));
  });

  it('a clear shows "cleared, it was …" and puts focus on the field that replaces the row', async () => {
    const { rerender } = render(section({ logged: [W] }));
    open();
    const old = amendInput()!;
    const focused: EventTarget[] = [];
    const record = (e: FocusEvent) => focused.push(e.target!);
    document.addEventListener('focusin', record);
    fireEvent.change(old, { target: { value: '' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel }));
    });
    document.removeEventListener('focusin', record);
    // The gap before the new tree: no field to type into, no Change, and focus never visits the
    // field that is going away (tech debt "After Clear on the Life row…", the same editor).
    expect(amendInput()).toBeNull();
    expect(
      screen.queryByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(W)) }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: BODYWEIGHT_COPY.clearLabel })).toBeNull();
    expect(screen.getByText(AMEND_COPY.cleared)).not.toBeNull();
    expect(statusText()).toBe(BODYWEIGHT_COPY.announcedCleared(shown(W)));
    expect(focused).not.toContain(old);
    expect(document.activeElement).toBe(document.body);
    rerender(section({ logged: [] }));
    const status = screen.getByRole('status');
    expect(status.textContent).toBe(BODYWEIGHT_COPY.announcedCleared(shown(W)));
    expect(status.className).not.toContain('sr-only'); // shown, not only spoken
    expect(document.activeElement).toBe(field());
    // A field error does not replace it; a log does.
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(statusText()).toBe(BODYWEIGHT_COPY.announcedCleared(shown(W)));
    fireEvent.change(field(), { target: { value: '85' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    expect(statusText()).toBe(announcedFirst('85 lb'));
  });

  it('the field after a clear is described by the cleared line, so arriving focus reads it', async () => {
    const { rerender } = render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel }));
    });
    rerender(section({ logged: [] }));
    const statusId = screen.getByRole('status').id;
    expect(statusId).not.toBe('');
    expect(field().getAttribute('aria-describedby')?.split(' ')).toContain(statusId);
  });

  it('a spoken-only status never describes the field: not on load, not after a log cleared elsewhere', async () => {
    const { rerender } = render(section());
    const statusId = screen.getByRole('status').id;
    expect(field().getAttribute('aria-describedby')?.split(' ') ?? []).not.toContain(statusId);
    fireEvent.change(field(), { target: { value: '84.5' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    rerender(section({ logged: [weight(84.5)] }));
    rerender(section({ logged: [] })); // another phone cleared it
    expect(statusText()).toBe(announcedFirst('84.5 lb'));
    expect(field().getAttribute('aria-describedby')?.split(' ') ?? []).not.toContain(statusId);
  });

  it('a day change drops an open editor and its typed value', () => {
    const { rerender } = render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '85.2' } });
    const b = weight(70, 'entry-b');
    rerender(section({ day: NEXT_DAY, logged: [b] }));
    expect(amendInput()).toBeNull();
    // A new day is a new visit: it arrives folded (12c-iii §1).
    openFolded();
    expect(changeButton(b)).toBeTruthy();
  });

  /** P1-1 on 1b: after a refused stale save revalidates, the box must hold the value that WON. */
  it('a revalidated value replaces the typed one while the editor is open', () => {
    const { rerender } = render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '84.9' } });
    rerender(section({ logged: [weight(85.2, 'entry-a')] }));
    expect(amendInput()!.value).toBe('85.2');
    expect(statusText()).toBe('');
  });

  it('Escape cancels from the field and from the ✓, and returns focus to Change', () => {
    render(section({ logged: [W] }));
    open();
    fireEvent.keyDown(amendInput()!, { key: 'Escape' });
    expect(amendInput()).toBeNull();
    expect(document.activeElement).toBe(changeButton());
    open();
    fireEvent.keyDown(screen.getByRole('button', { name: SAVE }), { key: 'Escape' });
    expect(amendInput()).toBeNull();
    expect(document.activeElement).toBe(changeButton());
  });

  it('while a save is in flight, Escape and the ✕ do nothing, and the ✕ is hidden', async () => {
    let resolve!: (r: { ok: true }) => void;
    vi.mocked(editBodyweightAction).mockImplementationOnce(
      () => new Promise((r) => (resolve = r as typeof resolve)),
    );
    render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '85' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    expect(screen.getByRole('button', { name: SAVE }).getAttribute('aria-busy')).toBe('true');
    // jsdom loads no CSS, so the class is the only check that it is hidden (no e2e holds a save in
    // flight); the click below proves the guard does not rest on CSS.
    const x = screen.getByRole('button', { name: CANCEL });
    expect(x.className).toMatch(/\binvisible\b/);
    fireEvent.keyDown(amendInput()!, { key: 'Escape' });
    expect(amendInput()).not.toBeNull();
    fireEvent.click(x); // the ✕ is still painted for a moment in a real browser
    expect(amendInput()).not.toBeNull();
    await act(async () => resolve({ ok: true }));
  });

  it('Cancel returns focus to Change', () => {
    render(section({ logged: [W] }));
    open();
    fireEvent.click(screen.getByRole('button', { name: CANCEL }));
    expect(document.activeElement).toBe(changeButton());
  });

  it('a stale refusal is an alert, never announced as saved, and Cancel or a reopen drops it', async () => {
    vi.mocked(editBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: AMEND_ERROR_COPY.staleWrite,
    });
    render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '85' } });
    const save = screen.getByRole('button', { name: SAVE });
    save.focus(); // off the field, so the refusal's focus hand-off is what puts it back
    await act(async () => {
      fireEvent.click(save);
    });
    expect(screen.getByRole('alert').textContent).toBe(AMEND_ERROR_COPY.staleWrite);
    expect(statusText()).toBe('');
    expect(document.activeElement).toBe(amendInput());
    fireEvent.click(screen.getByRole('button', { name: CANCEL }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  /** A field error from one open must not reappear under a freshly re-seeded, correct value. */
  it('a reopened editor does not show the last open’s field error', async () => {
    vi.mocked(editBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: 'Please fix the errors below.',
      fieldErrors: { value: [IMPLAUSIBLE_BODYWEIGHT_MESSAGE] },
    });
    render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '845' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    expect(screen.getByRole('alert').textContent).toBe(IMPLAUSIBLE_BODYWEIGHT_MESSAGE);
    fireEvent.click(screen.getByRole('button', { name: CANCEL }));
    open();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // V1-24 3b-life-a: the shared editor's two new branches, on the bodyweight row.
  it('a refusal under the field hands focus back to it (the tap on Save had blurred it)', async () => {
    vi.mocked(editBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: 'Please fix the errors below.',
      fieldErrors: { value: [IMPLAUSIBLE_BODYWEIGHT_MESSAGE] },
    });
    render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '845' } });
    amendInput()!.blur(); // jsdom does not blur on click; a phone's tap does
    expect(document.activeElement).toBe(document.body);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    expect(document.activeElement).toBe(amendInput());
  });

  it('a refusal on a field the editor does not show reads as not found, never "fix the errors below"', async () => {
    vi.mocked(editBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: 'Please fix the errors below.',
      fieldErrors: { unit: ['Invalid option'] },
    });
    render(section({ logged: [W] }));
    open();
    fireEvent.change(amendInput()!, { target: { value: '85' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    expect(screen.getByRole('alert').textContent).toBe(
      AMEND_ERROR_COPY.notFound(BODYWEIGHT_COPY.noun),
    );
  });
});

describe('BodyweightSection — the far weigh-in note on Change (BETA1-G1 3a L2-3; L13, Q7, L16)', () => {
  /** The weigh-in before the day: the note's reference, never the row being changed. */
  const PRIOR: LastBodyweightDTO = { value: 70.9, unit: 'lb', day: '2026-09-29' };
  const W = weight(71, 'entry-a');
  const refLine = WEIGH_IN_COPY.refDay(noteWhen(DAY, PRIOR.day), formatValueUnit(70.9, 'lb'));
  const FAR = { typed: '77.9', shown: formatValueUnit(77.9, 'lb'), gap: formatValueUnit(7, 'lb') };
  const SAVE = BODYWEIGHT_COPY.saveLabel;
  const amendInput = () =>
    screen.queryByLabelText(AMEND_COPY.valueLabel(W.unit)) as HTMLInputElement | null;
  const changeButton = (w: LoggedBodyweight = W) =>
    screen.getByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) });
  const note = () => screen.queryByRole('group', { name: /^Check the number/ });
  /** The note's own text, without its buttons' names. */
  const noteText = () =>
    document.getElementById(note()!.getAttribute('aria-labelledby')!)!.textContent;
  const farSave = () => screen.getByRole('button', { name: WEIGH_IN_COPY.saveValue(FAR.shown) });
  const fixButton = () => screen.getByRole('button', { name: WEIGH_IN_COPY.fixNumber });
  const sentValue = () =>
    (vi.mocked(editBodyweightAction).mock.calls[0]![1] as FormData).get('value');
  /** The section as the page renders a logged weight: with the weigh-in before it (R4). */
  const changed = (logged: LoggedBodyweight = W, before: LastBodyweightDTO | null = PRIOR) =>
    section({ logged: [logged], prior: { weighIn: before } });
  const open = (w: LoggedBodyweight = W) => {
    openFolded();
    fireEvent.click(changeButton(w));
  };
  const tick = async (value?: string) => {
    if (value !== undefined) fireEvent.change(amendInput()!, { target: { value } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
  };
  let now = 1_000_000;
  beforeEach(() => {
    now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(editBodyweightAction).mockReset();
  });

  it('a far ✓ sends nothing and asks, measured from the weigh-in before the day', async () => {
    render(changed());
    open();
    await tick(FAR.typed);
    expect(editBodyweightAction).not.toHaveBeenCalled();
    const group = note()!;
    expect(noteText()).toBe(WEIGH_IN_COPY.checkNumber(FAR.shown, FAR.gap, refLine));
    // L16: the note takes focus, the live region stays quiet, and it is a question, not an error.
    expect(document.activeElement).toBe(group);
    expect(statusText()).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(amendInput()!.getAttribute('aria-describedby')!.split(' ')).toContain(
      group.getAttribute('aria-labelledby'),
    );
    const [fix, save] = within(group).getAllByRole('button');
    expect([fix, save]).toEqual([fixButton(), farSave()]);
    expect(fix!.getAttribute('type')).toBe('button');
  });

  it('takes the place of the clear hint while it stands, and gives it back', async () => {
    render(changed());
    open();
    const hint = () => screen.queryByText(BODYWEIGHT_COPY.clearHint);
    const describedIds = () => amendInput()!.getAttribute('aria-describedby')!.split(' ');
    const hintId = hint()!.id;
    await tick(FAR.typed);
    expect(note()).not.toBeNull();
    expect(hint()).toBeNull();
    expect(describedIds()).not.toContain(hintId);
    // Fix ends the question; so does emptying the field, before a blank ✓ could clear.
    fireEvent.click(fixButton());
    expect(describedIds()).toContain(hint()!.id);
    now += SURE_GRACE_MS;
    await tick(FAR.typed);
    expect(hint()).toBeNull();
    fireEvent.change(amendInput()!, { target: { value: '' } });
    expect(hint()).not.toBeNull();
  });

  it('never suggests the other unit: Change has no unit picker to switch', async () => {
    render(changed());
    open();
    // 32 lb is far from 70.9 lb, and near it in kg: the first log would add "Did you mean kg?".
    await tick('32');
    expect(noteText()).toBe(
      WEIGH_IN_COPY.checkNumber(formatValueUnit(32, 'lb'), formatValueUnit(38.9, 'lb'), refLine),
    );
  });

  it('a ✓ within the grace is ignored; a ✓ on the same value after it is sent', async () => {
    render(changed());
    open();
    await tick(FAR.typed);
    now += SURE_GRACE_MS - 1;
    await tick();
    expect(editBodyweightAction).not.toHaveBeenCalled();
    now += 1;
    await tick();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe(FAR.typed);
  });

  it('"Save N lb" is sent at once, keeps focus until the saved weight arrives, then focus goes to Change', async () => {
    let resolve!: (r: { ok: true; error: null }) => void;
    vi.mocked(editBodyweightAction).mockImplementationOnce(
      () => new Promise((r) => (resolve = r as typeof resolve)),
    );
    const { rerender } = render(changed());
    open();
    await tick(FAR.typed);
    // As a tap does: jsdom's click moves no focus.
    farSave().focus();
    await act(async () => {
      fireEvent.click(farSave());
    });
    expect(editBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe(FAR.typed);
    // In flight: a second tap sends nothing, and focus stays on Save.
    expect(farSave().getAttribute('aria-busy')).toBe('true');
    await act(async () => {
      fireEvent.click(farSave());
    });
    expect(editBodyweightAction).toHaveBeenCalledOnce();
    // Landed, waiting for the saved weight: the note stays, so focus never falls to <body>.
    await act(async () => resolve({ ok: true, error: null }));
    expect(document.activeElement).toBe(farSave());
    expect(document.activeElement).not.toBe(document.body);
    const after = weight(77.9, 'entry-a');
    rerender(changed(after));
    expect(note()).toBeNull();
    expect(amendInput()).toBeNull();
    expect(statusText()).toBe(
      announceWeighIn(BODYWEIGHT_COPY.announcedChanged(shown(after)), after, PRIOR, DAY),
    );
    expect(document.activeElement).toBe(changeButton(after));
  });

  it('a refusal hides the note, as on the first log, and a retry of the same number is not asked again', async () => {
    // One that does not revalidate (a rate limit, a lost session): the field keeps the number.
    vi.mocked(editBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: AMEND_ERROR_COPY.staleWrite,
    });
    render(changed());
    open();
    await tick(FAR.typed);
    await act(async () => {
      fireEvent.click(farSave());
    });
    expect(screen.getByRole('alert').textContent).toBe(AMEND_ERROR_COPY.staleWrite);
    expect(note()).toBeNull();
    expect(amendInput()!.value).toBe(FAR.typed);
    now += SURE_GRACE_MS;
    await tick();
    expect(editBodyweightAction).toHaveBeenCalledTimes(2);
    expect(note()).toBeNull();
  });

  it('a reopen after "Save N lb" landed shows no note, and focus is on the field', async () => {
    const { rerender } = render(changed());
    open();
    await tick(FAR.typed);
    await act(async () => {
      fireEvent.click(farSave());
    });
    const after = weight(77.9, 'entry-a');
    rerender(changed(after));
    fireEvent.click(changeButton(after));
    // The reopened field holds the saved 77.9, the very text the note was about.
    expect(amendInput()!.value).toBe(FAR.typed);
    expect(note()).toBeNull();
    expect(document.activeElement).toBe(amendInput());
  });

  it('"Fix the number" sends nothing and puts the caret at the end of the field', async () => {
    render(changed());
    open();
    await tick(FAR.typed);
    // The caret away from the end first, so only Fix can put it back there.
    amendInput()!.setSelectionRange(0, 0);
    fireEvent.click(fixButton());
    expect(editBodyweightAction).not.toHaveBeenCalled();
    expect(note()).toBeNull();
    expect(document.activeElement).toBe(amendInput());
    expect([amendInput()!.selectionStart, amendInput()!.selectionEnd]).toEqual([
      FAR.typed.length,
      FAR.typed.length,
    ]);
  });

  it('is tied to its number: typing clears it, and a near value is sent at once', async () => {
    render(changed());
    open();
    await tick(FAR.typed);
    fireEvent.change(amendInput()!, { target: { value: '71.4' } });
    expect(note()).toBeNull();
    await tick();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
    expect(sentValue()).toBe('71.4');
  });

  it('fixing a stored far weight to a near one is sent at once: the edited row is not the reference', async () => {
    const wrong = weight(97.9, 'entry-a');
    render(changed(wrong));
    open(wrong);
    await tick('71.2');
    expect(note()).toBeNull();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
  });

  it('the stored weight ✓’d unedited is never questioned, even when it is far', async () => {
    const stored = weight(77.9, 'entry-a');
    render(changed(stored));
    open(stored);
    await tick();
    expect(note()).toBeNull();
    // The editor's own rule: a save of the stored value closes at once.
    expect(amendInput()).toBeNull();
    expect(document.activeElement).toBe(changeButton(stored));
    // Nothing changed, so there is no difference to announce, though there is a weigh-in before.
    expect(statusText()).toBe(BODYWEIGHT_COPY.announcedChanged(shown(stored)));
  });

  it('Escape from the note cancels to Change, and a reopen does not bring it back', async () => {
    render(changed());
    open();
    await tick(FAR.typed);
    fireEvent.keyDown(note()!, { key: 'Escape' });
    expect(amendInput()).toBeNull();
    expect(document.activeElement).toBe(changeButton());
    fireEvent.click(changeButton());
    expect(note()).toBeNull();
    // Asked again: the earlier note was not an answer to this open.
    await tick(FAR.typed);
    expect(editBodyweightAction).not.toHaveBeenCalled();
    expect(note()).not.toBeNull();
  });

  it('a blank ✓ clears without being asked', async () => {
    render(changed());
    open();
    fireEvent.change(amendInput()!, { target: { value: '' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.clearLabel }));
    });
    expect(note()).toBeNull();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
  });

  it('with no weigh-in before the day, or none read, nothing asks', async () => {
    render(changed(W, null));
    open();
    await tick(FAR.typed);
    expect(note()).toBeNull();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
    cleanup();
    vi.mocked(editBodyweightAction).mockClear();
    render(section({ logged: [W] }));
    open();
    await tick(FAR.typed);
    expect(note()).toBeNull();
    expect(editBodyweightAction).toHaveBeenCalledOnce();
  });
});

describe('BodyweightSection — one weight folds to one line (FAM-1 12c-iii)', () => {
  const W = weight(84.5, 'entry-a');
  const line = () => screen.queryByRole('button', { expanded: false });
  const collapse = () =>
    screen.queryByRole('button', { name: DAY_COPY.collapseLabel(BODYWEIGHT_COPY.heading) });
  const change = (w: LoggedBodyweight = W) =>
    screen.queryByRole('button', { name: changeLabel(BODYWEIGHT_COPY.changeSubject, shown(w)) });
  const SAVE = BODYWEIGHT_COPY.saveLabel;

  it('a weight logged when the day opens arrives as "Bodyweight, 84.5 lb", its Change behind it', () => {
    render(section({ logged: [W] }));
    expect(line()!.getAttribute('aria-label')).toBe(`${BODYWEIGHT_COPY.heading}, ${shown(W)}`);
    expect(change()).toBeNull();
    expect(screen.getByRole('region', { name: BODYWEIGHT_COPY.heading })).toBeTruthy();
  });

  it('never folds: nothing logged, two weights, a read-only day or an archived athlete with one weight', () => {
    for (const props of [
      { logged: [] },
      { logged: [weight(84.5, 'a'), weight(845, 'b')] },
      { logged: [W], writable: false, amendable: false },
      { logged: [W], writable: false, amendable: true },
    ]) {
      render(section(props));
      expect(line()).toBeNull();
      expect(collapse()).toBeNull();
      cleanup();
    }
  });

  it('a weight logged during the visit stays open, with Collapse; a new day, an athlete, or back again folds', async () => {
    const { rerender } = render(section());
    fireEvent.change(field(), { target: { value: '84.5' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    rerender(section({ logged: [W] }));
    expect(line()).toBeNull();
    expect(collapse()).not.toBeNull();
    // Coming back is a new mount: the section is keyed on athlete and day.
    rerender(section({ day: NEXT_DAY, logged: [] }));
    rerender(section({ logged: [W] }));
    expect(line()).not.toBeNull();
    openFolded();
    rerender(section({ profileId: 'p2', logged: [W] }));
    expect(line()).not.toBeNull();
  });

  it('a tap opens it with focus on Collapse, Collapse folds it with focus on the line, and nothing is announced', () => {
    render(section({ logged: [W] }));
    fireEvent.click(line()!);
    expect(document.activeElement).toBe(collapse());
    expect(change()).not.toBeNull();
    fireEvent.click(collapse()!);
    expect(document.activeElement).toBe(line());
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
  });

  it('no Collapse while the editor is open; it returns on Cancel', () => {
    render(section({ logged: [W] }));
    openFolded();
    fireEvent.click(change()!);
    expect(collapse()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.cancelLabel }));
    expect(collapse()).not.toBeNull();
  });

  // `editing || pending` in the editor: a save is only ever in flight while the editor is open, so
  // `|| pending` is a safety net no test can isolate. This proves the two together.
  it('no Collapse while the editor is open and saving; it returns once the save lands', async () => {
    let resolve!: (r: { ok: true; error: null }) => void;
    vi.mocked(editBodyweightAction).mockImplementationOnce(
      () => new Promise((r) => (resolve = r as typeof resolve)),
    );
    const { rerender } = render(section({ logged: [W] }));
    openFolded();
    fireEvent.click(change()!);
    fireEvent.change(screen.getByLabelText(AMEND_COPY.valueLabel(W.unit)), {
      target: { value: '85' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: SAVE }));
    });
    expect(screen.getByRole('button', { name: SAVE }).getAttribute('aria-busy')).toBe('true');
    expect(collapse()).toBeNull();
    await act(async () => resolve({ ok: true, error: null }));
    rerender(section({ logged: [weight(85, 'entry-a')] }));
    expect(collapse()).not.toBeNull();
  });

  it('no Collapse while an alert shows; it returns once the alert goes', async () => {
    vi.mocked(logBodyweightAction).mockResolvedValueOnce({
      ok: false,
      error: BODYWEIGHT_COPY.dayTaken,
    });
    const { rerender } = render(section());
    fireEvent.change(field(), { target: { value: '84.5' } });
    await act(async () => {
      fireEvent.click(logButton());
    });
    const other = weight(85);
    rerender(section({ logged: [other] }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(collapse()).toBeNull();
    // Change drops it; Cancel closes the editor: nothing is left behind the line.
    fireEvent.click(change(other)!);
    fireEvent.click(screen.getByRole('button', { name: BODYWEIGHT_COPY.cancelLabel }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(collapse()).not.toBeNull();
  });

  it('under StrictMode a mount moves no focus, and a tap still focuses Collapse', () => {
    render(<StrictMode>{section({ logged: [W] })}</StrictMode>);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(line()!);
    expect(document.activeElement).toBe(collapse());
    fireEvent.click(collapse()!);
    expect(document.activeElement).toBe(line());
  });
});

// The one place the duplicates copy is typed out: a CONTRACT test pinning the const's branches (the
// AGENTS.md exception), because "twice" vs "N times" and "extra" vs "extras" is logic, not a literal.
describe('BODYWEIGHT_COPY.duplicates — its wording per case', () => {
  it('the same value repeated: "twice"/"N times", the extra(s) can’t be removed in the app yet', () => {
    expect(BODYWEIGHT_COPY.duplicates(['84.5 lb', '84.5 lb'])).toBe(
      'Logged twice — the extra can’t be removed in the app yet; ask a group admin, or write to us (Group settings → Help).',
    );
    expect(BODYWEIGHT_COPY.duplicates(['84.5 lb', '84.5 lb', '84.5 lb'])).toBe(
      'Logged 3 times — the extras can’t be removed in the app yet; ask a group admin, or write to us (Group settings → Help).',
    );
  });
  it('different values: asks which is right, never "remove the extra"', () => {
    const differ =
      'The weights differ — ask a group admin which is right, or write to us (Group settings → Help); it can’t be fixed in the app yet.';
    expect(BODYWEIGHT_COPY.duplicates(['84.5 lb', '845 lb'])).toBe(differ);
    expect(BODYWEIGHT_COPY.duplicates(['84.5 lb', '84.5 lb', '845 lb'])).toBe(differ);
  });
});
