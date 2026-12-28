// @vitest-environment jsdom
import {
  foldName,
  PROFILE_KIND,
  PROFILE_KIND_LABELS,
  type ProfileKind,
  NAME_REQUIRED_MESSAGE,
} from '@mat-plan/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The form imports a `'use server'` module, which cannot be evaluated under jsdom. The action's own
// boundary tests live in `profile-actions.test.ts`; this file is about what the FORM does.
vi.mock('@/app/p/profile-actions', () => ({ renameAthleteAction: vi.fn() }));

const routerBack = vi.fn();
const routerReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: routerBack, replace: routerReplace, push: vi.fn(), refresh: vi.fn() }),
}));

// `useActionState` seeded with a FIRST state, as a page that arrived by a native POST is
// (td-unhydrated-refusal, Proofs). Every other test falls through to the real hook.
const arrived = await vi.hoisted(() => import('@/test/arrived-answer'));
vi.mock('react', (importOriginal) => arrived.reactWithFirstAnswers(importOriginal));

import { renameAthleteAction } from '@/app/p/profile-actions';
import {
  ATHLETE_FORM_COPY,
  NAME_ERROR_ID,
  NO_ATHLETE_SAVE,
  RATE_LIMITED,
  SAVING_LABEL,
} from '@/lib/constants';

import type { ActionState } from '../action-state';
import { RenameForm } from './rename-form';

afterEach(cleanup);
afterEach(arrived.reset);

const PROFILE_ID = '019826b4-0000-7000-8000-000000000001';
const nameField = () => screen.getByLabelText(ATHLETE_FORM_COPY.nameLabel) as HTMLInputElement;

const renderForm = (kind: ProfileKind = PROFILE_KIND.kid) =>
  render(
    <RenameForm profileId={PROFILE_ID} name="Ada" kind={kind} from={null} fallbackPath="/p/x" />,
  );

/**
 * COMPONENT TIER (RTL/jsdom) for the rename form.
 *
 * 🔴 **This file is NEW at PROF-1 a-1d-ren, and that is itself a finding.** The a-r refusal-focus
 * effect — "a refusal returns focus to the field that is wrong" — shipped in #350 and was pinned by
 * **nothing**: the e2e checks `aria-invalid` and the kept value, not focus. A UX lens caught it
 * while reviewing this chunk's plan, so the pre-existing behaviour gets its first test here.
 *
 * ⚠️ **What jsdom cannot do:** implicit submission. The hidden sentinel's REASON (Enter/Go activates
 * the form's default button) is unprovable here, so this file pins its STRUCTURE and
 * `e2e/athletes.spec.ts` drives the real key.
 */
const duplicateState = (
  over: Partial<{ archived: boolean; kind: ProfileKind; stored: string }> = {},
) =>
  ({
    ok: false,
    error: null,
    duplicate: {
      match: {
        publicId: 'p-match',
        name: over.stored ?? 'Bea',
        kind: over.kind ?? PROFILE_KIND.kid,
        archived: over.archived ?? false,
      },
      folded: foldName(over.stored ?? 'Bea'),
    },
  }) as Awaited<ReturnType<typeof renameAthleteAction>>;

/** Type a new name and submit into the given answer. */
async function submitWith(state: Awaited<ReturnType<typeof renameAthleteAction>>, typed = 'Bea') {
  renderForm();
  fireEvent.change(nameField(), { target: { value: typed } });
  vi.mocked(renameAthleteAction).mockResolvedValueOnce(state);
  await act(async () => {
    fireEvent.submit(nameField().closest('form')!);
  });
}

describe('RenameForm — the duplicate warning (PROF-1 a-1d-ren)', () => {
  it('shows the rename-specific sentence, not the add form’s, and takes focus', async () => {
    await submitWith(duplicateState());
    // 🔴 "…who is already on your list" under an <h1> reading "Rename Ada" is read as "yes, I know".
    const kidLabel = PROFILE_KIND_LABELS[PROFILE_KIND.kid];
    expect(screen.getByRole('group').textContent).toContain(
      ATHLETE_FORM_COPY.renameDuplicateLive('Bea', kidLabel),
    );
    expect(screen.getByRole('group').textContent).not.toContain(
      ATHLETE_FORM_COPY.duplicateLive('Bea', kidLabel),
    );
    // Focus IS the announcement — the Callout carries no `role="alert"` by design.
    expect(document.activeElement?.getAttribute('role')).toBe('group');
  });

  it('names the routes out, including what going back preserves', async () => {
    // The ARCHIVED case, where no disambiguation line renders — so the routes sentence carries both
    // halves. `initialName` is this athlete's own name ("Ada"), which is what going back preserves.
    await submitWith(duplicateState({ archived: true }));
    const text = screen.getByRole('group').textContent ?? '';
    // One button is only not-a-dead-end if the alternatives are stated.
    expect(text).toContain('Change the name');
    expect(text).toContain('Ada keeps their name');
    expect(screen.getByRole('button', { name: ATHLETE_FORM_COPY.saveAnyway })).toBeTruthy();
  });

  /**
   * 🔴 Found by reading the captured screenshot, not by a test. The disambiguation line ends
   * "…to tell them apart", and the routes sentence used to open "To tell them apart, change the
   * name" — the phrase twice in adjacent sentences, re-advising what had just been advised.
   */
  it('does not re-advise changing the name when the disambiguation line already did', async () => {
    // Exact spelling + equal kind → the advice renders, so the routes sentence drops its half.
    await submitWith(duplicateState());
    const text = screen.getByRole('group').textContent ?? '';
    expect(text).toContain('to tell them apart');
    expect(text).toContain('Ada keeps their name');
    expect(text).not.toContain('Change the name');
    // …and the phrase appears exactly once.
    expect(text.match(/tell them apart/g)).toHaveLength(1);
  });

  it('offers exactly ONE choice, and never Restore or Open', async () => {
    await submitWith(duplicateState({ archived: true }));
    // Restore is meaningless here: the match is somebody else, and restoring them would neither
    // finish nor abandon this rename.
    expect(screen.queryByRole('button', { name: /Restore/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Open/ })).toBeNull();
    expect(screen.getByRole('group').textContent).toContain('archived');
    expect(screen.getByRole('group').textContent).not.toContain('Restoring brings back');
  });

  it('ties the warning to the name field, and lets go when the typed name moves on', async () => {
    await submitWith(duplicateState());
    const messageId = screen.getByRole('group').getAttribute('aria-labelledby');
    expect(messageId).toBeTruthy();
    expect(nameField().getAttribute('aria-describedby')).toContain(messageId);

    fireEvent.change(nameField(), { target: { value: 'Cleo' } });
    // ⚠️ Asserted as ABSENT, not as "does not contain": with no error and no duplicate the composed
    // value is `undefined`, so React removes the attribute outright and `getAttribute` returns
    // `null` — on which `.not.toContain()` throws about its receiver instead of passing.
    expect(nameField().getAttribute('aria-describedby')).toBeNull();
    expect(document.getElementById(messageId!)).toBeNull();
  });

  it('the sentinel is the FIRST submit and carries no acknowledgement', async () => {
    await submitWith(duplicateState());
    const submits = Array.from(
      nameField().closest('form')!.querySelectorAll('button[type="submit"]'),
    ) as HTMLButtonElement[];
    // 🔴 The structural invariant. HTML activates the first submit in TREE ORDER on every implicit
    // submission, so if "Save anyway" were first, Enter would acknowledge.
    expect(submits[0]!.hidden).toBe(true);
    expect(submits[0]!.getAttribute('name')).toBeNull();
    expect(submits.some((b) => b.getAttribute('name') === 'acknowledgedDuplicate')).toBe(true);
  });

  it('the primary Save is hidden while the callout shows, and comes back when it clears', async () => {
    await submitWith(duplicateState());
    expect(screen.queryByRole('button', { name: ATHLETE_FORM_COPY.save })).toBeNull();
    fireEvent.change(nameField(), { target: { value: 'Cleo' } });
    expect(screen.getByRole('button', { name: ATHLETE_FORM_COPY.save })).toBeTruthy();
  });

  /**
   * 🔴 The failure this prevents is specific: the derived `duplicate` depends on TYPING, so an
   * effect that depended on it would re-fire when a parent backspaces back onto the match — yanking
   * focus out of the field mid-edit and, on a phone, dropping the keyboard under their thumb.
   */
  it('re-typing the matching name does NOT re-steal focus', async () => {
    await submitWith(duplicateState());
    fireEvent.change(nameField(), { target: { value: 'Bea B' } });
    nameField().focus();
    expect(document.activeElement).toBe(nameField());
    // Back onto the match: the callout returns, but focus must stay where the parent is typing.
    fireEvent.change(nameField(), { target: { value: 'Bea' } });
    expect(screen.getByRole('group')).toBeTruthy();
    expect(document.activeElement).toBe(nameField());
  });

  it('“both will show as” needs an exact spelling AND an equal kind', async () => {
    await submitWith(duplicateState());
    expect(screen.getByText(/Both will show as/)).toBeTruthy();
    cleanup();
    // Same spelling, different kind: the tiles differ, so the advice would be false.
    await submitWith(duplicateState({ kind: PROFILE_KIND.adult }));
    expect(screen.queryByText(/Both will show as/)).toBeNull();
  });
});

describe('RenameForm — a stale form (the stale-rename fix)', () => {
  const staleState = (current = 'Bea') =>
    ({ ok: false, error: null, stale: { current } }) as Awaited<
      ReturnType<typeof renameAthleteAction>
    >;
  const form = () => nameField().closest('form')!;
  const hiddenSeen = () =>
    form().querySelector<HTMLInputElement>('input[type="hidden"][name="seenName"]');
  const submits = () =>
    Array.from(form().querySelectorAll<HTMLButtonElement>('button[type="submit"]'));
  const submitAgain = async (state: Awaited<ReturnType<typeof renameAthleteAction>>) => {
    vi.mocked(renameAthleteAction).mockResolvedValueOnce(state);
    await act(async () => {
      fireEvent.submit(form());
    });
  };

  it('sends the shown name as seenName, and a server refresh of the prop does not advance it', () => {
    const { rerender } = renderForm();
    expect(hiddenSeen()?.value).toBe('Ada');
    // A refresh (the time-zone sync, a revalidate) hands down a newer stored name: the form keeps
    // comparing against what it SHOWED, so the next Save is refused rather than overwriting.
    rerender(
      <RenameForm
        profileId={PROFILE_ID}
        name="Zed"
        kind={PROFILE_KIND.kid}
        from={null}
        fallbackPath="/p/x"
      />,
    );
    expect(hiddenSeen()?.value).toBe('Ada');
  });

  it('refuses with the approved copy, keeps the typing, and takes focus', async () => {
    await submitWith(staleState('Bea'), 'Cleo');
    expect(screen.getByRole('group').textContent).toContain(ATHLETE_FORM_COPY.renameStale('Bea'));
    expect(document.activeElement?.getAttribute('role')).toBe('group');
    expect(nameField().value).toBe('Cleo');
    // The refusal is tied to the field for a screen reader returning to it.
    expect(nameField().getAttribute('aria-describedby')).toContain('-stale');
  });

  it('the overwrite is Save anyway, carrying the stored name; Enter posts an empty seen name', async () => {
    await submitWith(staleState('Bea'), 'Cleo');
    const all = submits();
    // The sentinel first (hidden), carrying an EMPTY seen name, which no stored name can equal…
    expect(all[0]!.hidden).toBe(true);
    expect([all[0]!.name, all[0]!.value]).toEqual(['seenName', '']);
    // …then Save anyway, the only visible submit, carrying the stored name.
    const visible = all.filter((b) => !b.hidden);
    expect(visible.map((b) => b.textContent)).toEqual([ATHLETE_FORM_COPY.saveAnyway]);
    expect([visible[0]!.name, visible[0]!.value]).toEqual(['seenName', 'Bea']);
    // No second seenName to collide with while it shows.
    expect(hiddenSeen()).toBeNull();
  });

  it('a second Enter while stale still cannot carry the stored name', async () => {
    await submitWith(staleState('Bea'), 'Cleo');
    await submitAgain(staleState('Bea')); // the answer to the first Enter
    const sentinel = submits()[0]!;
    expect(sentinel.hidden).toBe(true);
    expect(sentinel.value).not.toBe('Bea');
    expect(sentinel.value).toBe('');
  });

  it('the refusal survives a field error, so a plain Save cannot come back and overwrite', async () => {
    await submitWith(staleState('Bea'), 'Cleo');
    await submitAgain({
      ok: false,
      error: null,
      fieldErrors: { name: ['Enter a name.'] },
    } as Awaited<ReturnType<typeof renameAthleteAction>>);
    // Still the stale callout and its Save anyway; no plain Save, no hidden seen name.
    expect(screen.getByRole('group').textContent).toContain(ATHLETE_FORM_COPY.renameStale('Bea'));
    expect(
      submits()
        .filter((b) => !b.hidden)
        .map((b) => b.textContent),
    ).toEqual([ATHLETE_FORM_COPY.saveAnyway]);
    expect(hiddenSeen()).toBeNull();
  });

  it('stale, then a duplicate answer: the form still compares against the stored name', async () => {
    await submitWith(staleState('Bea'), 'Cleo');
    await submitAgain(duplicateState({ stored: 'Cleo' }));
    // The stale callout is gone and the duplicate one shows; seenName stayed advanced.
    expect(screen.getByRole('group').textContent).toContain(
      ATHLETE_FORM_COPY.renameDuplicateLive('Cleo', PROFILE_KIND_LABELS[PROFILE_KIND.kid]),
    );
    expect(hiddenSeen()?.value).toBe('Bea');
  });
});

describe('RenameForm — refusals (a-r, pinned here for the first time)', () => {
  it('a FIELD error returns focus to the input', async () => {
    renderForm();
    fireEvent.change(nameField(), { target: { value: '   ' } });
    vi.mocked(renameAthleteAction).mockResolvedValueOnce({
      ok: false,
      error: null,
      fieldErrors: { name: ['Enter a name.'] },
    } as Awaited<ReturnType<typeof renameAthleteAction>>);
    document.body.focus();
    await act(async () => {
      fireEvent.submit(nameField().closest('form')!);
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).toBe(nameField());
  });

  it('a name error goes once the name is corrected, and does not come back while retyping', async () => {
    const refused = {
      ok: false,
      error: null,
      fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
      typed: { name: '   ' },
    } as Awaited<ReturnType<typeof renameAthleteAction>>;
    await submitWith(refused, '   ');
    const type = (value: string) => fireEvent.change(nameField(), { target: { value } });
    const shown = () => [
      screen.queryByRole('alert')?.textContent ?? null,
      nameField().getAttribute('aria-invalid'),
    ];
    type('');
    expect(shown()).toEqual([NAME_REQUIRED_MESSAGE, 'true']);
    type('B');
    expect(shown()).toEqual([null, null]);
    expect(nameField().getAttribute('aria-describedby')).toBeNull();
    type('');
    expect(shown()).toEqual([null, null]);
  });

  it('a name corrected while the save is pending: focus is not moved, and no error shows', async () => {
    renderForm();
    fireEvent.change(nameField(), { target: { value: '   ' } });
    let arrive!: (state: ActionState) => void;
    vi.mocked(renameAthleteAction).mockReturnValueOnce(new Promise((r) => (arrive = r)));
    await act(async () => {
      fireEvent.submit(nameField().closest('form')!);
    });
    fireEvent.change(nameField(), { target: { value: 'Bea' } });
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    await act(async () =>
      arrive({
        ok: false,
        error: null,
        fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
        typed: { name: '   ' },
      }),
    );
    expect(document.activeElement).toBe(document.body);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a PAGE-level refusal moves focus to the error, not to <body>', async () => {
    renderForm();
    vi.mocked(renameAthleteAction).mockResolvedValueOnce({
      ok: false,
      error: 'Something went wrong.',
    } as Awaited<ReturnType<typeof renameAthleteAction>>);
    await act(async () => {
      fireEvent.submit(nameField().closest('form')!);
    });
    // The callout has unmounted by now, so the add form's "re-focus the callout" has nothing to
    // return to — this path needs its own target.
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(screen.getByRole('alert'))).toBe(true);
  });
});

/**
 * `td-unhydrated-refusal.md` — **a refusal that ARRIVES before hydration.** The answer is seeded as
 * `useActionState`'s FIRST state (`@/test/arrived-answer`), rendered with `renderToString` as the
 * native POST's answer is, and for the hydration cases `hydrateRoot` runs over that HTML.
 *
 * 🔴 The rename form's risk is not only lost typing: an echo of the NAME alone would show the typed
 * name while the compared `seenName` held a newer stored one, and a plain Save would overwrite it
 * with no refusal (D3). So every case here also says what a submit from this HTML would post.
 */
describe('RenameForm — an answer that arrives before hydration (td-unhydrated-refusal)', () => {
  /** The name the parent was SHOWN, and the newer one now stored (someone renamed meanwhile). */
  const SHOWN = 'Ada';
  const STORED = 'Cy';
  const TYPED = ' Bea ';
  const ui = (from: string | null = null) => (
    <RenameForm
      profileId={PROFILE_ID}
      name={STORED}
      kind={PROFILE_KIND.kid}
      from={from}
      fallbackPath="/p/x"
    />
  );
  const answer = (over: Partial<ActionState>): ActionState => ({ ok: false, error: null, ...over });
  const arriveWith = (first: ActionState, from: string | null = null) => {
    arrived.firstAnswers.set(renameAthleteAction, first);
    return arrived.serverRender(ui(from));
  };
  const inContainer = (c: HTMLElement) => ({
    nameField: () => c.querySelector<HTMLInputElement>('input[name="name"]')!,
    hiddenSeen: () => c.querySelector<HTMLInputElement>('input[type="hidden"][name="seenName"]'),
    submits: () => Array.from(c.querySelectorAll<HTMLButtonElement>('button[type="submit"]')),
    region: () => c.querySelector('[role="status"]')!,
    autofocused: () => Array.from(c.querySelectorAll('[autofocus]')),
  });
  /** Every `seenName` a submit from this HTML could post: the hidden field's, or a submitter's. */
  const postableSeenNames = (c: ReturnType<typeof inContainer>) => [
    ...(c.hiddenSeen() ? [c.hiddenSeen()!.value] : []),
    ...c
      .submits()
      .filter((b) => b.getAttribute('name') === 'seenName')
      .map((b) => b.value),
  ];

  const duplicateAnswer = answer({
    duplicate: {
      match: { publicId: 'p-match', name: 'Bea', kind: PROFILE_KIND.kid, archived: false },
      folded: foldName(TYPED),
    },
    typed: { name: TYPED, seenName: SHOWN },
  });
  const staleAnswer = answer({
    stale: { current: STORED },
    typed: { name: TYPED, seenName: SHOWN },
  });

  describe('the server render', () => {
    it('a DUPLICATE: the typed name, the callout, autofocus on it, and the SHOWN name compared', () => {
      const { html, container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      expect(c.nameField().value).toBe(TYPED);
      const warning = ATHLETE_FORM_COPY.renameDuplicateLive(
        'Bea',
        PROFILE_KIND_LABELS[PROFILE_KIND.kid],
      );
      // Named by its message, which opens with the shared sentence.
      const callout = within(container).getByRole('group', {
        name: (accessibleName) => accessibleName.startsWith(warning),
      });
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([callout]);
      // 🔴 The echo's `seenName`, never the stored prop: the plain Save the parent reaches after
      // editing past the match must still be refused as stale, not overwrite `Cy`.
      expect(c.hiddenSeen()?.value).toBe(SHOWN);
      expect(postableSeenNames(c)).not.toContain(STORED);
    });

    it('a NAME error: autofocus on the field, and the hidden seenName is the echoed one', () => {
      const { html, container } = arriveWith(
        answer({
          fieldErrors: { name: ['Enter a name.'] },
          typed: { name: '   ', seenName: SHOWN },
        }),
      );
      const c = inContainer(container);
      expect(c.nameField().value).toBe('   ');
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([c.nameField()]);
      expect(c.hiddenSeen()?.value).toBe(SHOWN);
    });

    it('STALE: the structure that keeps Enter safe before any script runs', () => {
      const { html, container } = arriveWith(staleAnswer);
      const c = inContainer(container);
      expect(c.nameField().value).toBe(TYPED);
      const callout = container.querySelector('[role="group"]')!;
      expect(callout.textContent).toContain(ATHLETE_FORM_COPY.renameStale(STORED));
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([callout]);
      const all = c.submits();
      // The FIRST submit (the one Enter / Go activates) is the sentinel, posting an EMPTY seenName.
      expect(all[0]!.hasAttribute('hidden')).toBe(true);
      expect([all[0]!.getAttribute('name'), all[0]!.getAttribute('value')]).toEqual([
        'seenName',
        '',
      ]);
      // No hidden seenName to collide with, and the only visible submit is Save anyway, carrying
      // the stored name: the deliberate overwrite.
      expect(c.hiddenSeen()).toBeNull();
      const visible = all.filter((b) => !b.hasAttribute('hidden'));
      expect(visible.map((b) => b.textContent)).toEqual([ATHLETE_FORM_COPY.saveAnyway]);
      expect([visible[0]!.name, visible[0]!.value]).toEqual(['seenName', STORED]);
    });

    it('stale, then a blank Go, as two native answers: no plain Save posts the stored name', () => {
      // The second answer is the first state here: a field error whose echo carries the sentinel's
      // EMPTY seenName (D3). No stored name is blank, so a plain Save is refused as stale again.
      const { container } = arriveWith(
        answer({ fieldErrors: { name: ['Enter a name.'] }, typed: { name: '', seenName: '' } }),
      );
      const c = inContainer(container);
      expect(c.hiddenSeen()?.value).toBe('');
      expect(postableSeenNames(c)).toEqual(['']);
      // The plain Save is back (the stale latch is not seeded from a field error), and it posts "".
      expect(c.submits().map((b) => b.textContent)).toEqual([ATHLETE_FORM_COPY.save]);
    });

    it('a PAGE-level refusal: autofocus on its wrapper, which can take focus', () => {
      const { html, container } = arriveWith({ ok: false, error: NO_ATHLETE_SAVE });
      const alert = container.querySelector('[role="alert"]')!;
      expect(alert.textContent).toBe(NO_ATHLETE_SAVE);
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(inContainer(container).autofocused()).toEqual([alert.parentElement]);
      expect(alert.parentElement?.getAttribute('tabindex')).toBe('-1');
      // Named by its refusal while it is the arrival's target (round 1, Codex P1-3).
      expect(within(container).getByRole('group', { name: NO_ATHLETE_SAVE })).toBe(
        alert.parentElement,
      );
      // Its own id, never the name field's error id: one id, one element (round 2 re-check).
      expect(alert.id).not.toBe(NAME_ERROR_ID);
    });
  });

  describe('hydration', () => {
    it('focus already in the field: it stays, and the status line says the form was not saved', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(document.activeElement).toBe(c.nameField());
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);
    });

    it('focus on <body>: focus lands on the callout, and the status line stays empty', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      expect(document.activeElement).toBe(document.body);
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(document.activeElement).toBe(container.querySelector('[role="group"]'));
      expect(c.region().textContent).toBe('');
    });

    it('a PAGE-level refusal with focus on <body>: the named wrapper takes focus; a later answer drops the name', async () => {
      const { container } = arriveWith({ ok: false, error: NO_ATHLETE_SAVE });
      const c = inContainer(container);
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(document.activeElement).toBe(
        within(container).getByRole('group', { name: NO_ATHLETE_SAVE }),
      );
      // A hydrated answer INSERTS its alert, which fires: named as well, it would be read twice.
      vi.mocked(renameAthleteAction).mockResolvedValue({
        ok: false,
        error: RATE_LIMITED,
      } as Awaited<ReturnType<typeof renameAthleteAction>>);
      await act(async () => {
        fireEvent.submit(c.nameField().form!);
      });
      vi.mocked(renameAthleteAction).mockReset();
      const alert = container.querySelector('[role="alert"]')!;
      expect(alert.textContent).toBe(RATE_LIMITED);
      expect(alert.parentElement?.hasAttribute('role')).toBe(false);
      expect(alert.parentElement?.hasAttribute('aria-labelledby')).toBe(false);
    });

    it('D7: text typed BEFORE hydration reaches state, so the callout follows it', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().value = 'Bea B';
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(c.nameField().value).toBe('Bea B');
      // The plain Save is back, still comparing against the SHOWN name.
      expect(c.hiddenSeen()?.value).toBe(SHOWN);
    });

    it('name edited past the duplicate and Save anyway focused, before load: the field takes focus, once the warning has gone', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().value = 'Bea B';
      container.querySelector<HTMLButtonElement>('[role="group"] button')!.focus();
      // What a screen reader hears on that focus: the field's description at the moment it moves.
      const describedAtFocus: (string | null)[] = [];
      c.nameField().addEventListener('focus', () =>
        describedAtFocus.push(c.nameField().getAttribute('aria-describedby')),
      );
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(document.activeElement).toBe(c.nameField());
      expect(describedAtFocus).toEqual([null]);
      // Nothing to point at: the line is never armed.
      expect(c.region().textContent).toBe('');
    });

    it('name edited past the duplicate, focus on <body>, before load: the warning is never focused', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().value = 'Bea B';
      let warningFocused = false;
      container
        .querySelector('[role="group"]')!
        .addEventListener('focus', () => (warningFocused = true));
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(warningFocused).toBe(false);
      expect(document.activeElement).toBe(document.body);
      expect(c.region().textContent).toBe('');
    });

    it('name edited past the duplicate with the warning box itself focused (a tap): focus is not moved to the field', async () => {
      // The box is tabIndex=-1, so only a tap focuses it, often to put a phone's keyboard away.
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().value = 'Bea B';
      container.querySelector<HTMLElement>('[role="group"]')!.focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(document.activeElement).not.toBe(c.nameField());
    });

    it('the visible line goes with the warning it points at, and does not come back with it', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);

      fireEvent.change(c.nameField(), { target: { value: 'Bea B' } });
      expect(container.querySelector('[role="group"]')).toBeNull();
      // Still mounted (a region that mounts with its text is never announced), and empty.
      expect(c.region().textContent).toBe('');

      fireEvent.change(c.nameField(), { target: { value: TYPED } });
      expect(container.querySelector('[role="group"]')).not.toBeNull();
      expect(c.region().textContent).toBe('');
    });

    // Each reason keeps the line up by itself (`reasonShown`). Without its term the line would go,
    // while the message it points at is still on the form.
    it.each([
      [
        'a STALE refusal',
        staleAnswer,
        arrived.expectOnlyJsdomAutofocusMismatch,
        (container: HTMLElement) =>
          expect(container.querySelector('[role="group"]')?.textContent).toContain(
            ATHLETE_FORM_COPY.renameStale(STORED),
          ),
      ],
      [
        'a PAGE-level refusal',
        answer({ error: NO_ATHLETE_SAVE }),
        arrived.expectOnlyJsdomAutofocusMismatch,
        (container: HTMLElement) =>
          expect(container.querySelector('[role="alert"]')?.textContent).toBe(NO_ATHLETE_SAVE),
      ],
    ])(
      '%s with focus in the field: the line shows, and stays through an edit, as its reason does',
      async (_what, first, expectErrors, expectReason) => {
        const { container } = arriveWith(first);
        const c = inContainer(container);
        c.nameField().focus();
        expectErrors(await arrived.hydrate(container, ui()));
        expect(document.activeElement).toBe(c.nameField());
        expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);

        fireEvent.change(c.nameField(), { target: { value: 'Bea B' } });
        expectReason(container);
        expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);
      },
    );

    it('a NAME error with focus in the field: the line and the error stay until the name is corrected, and go together', async () => {
      const { container } = arriveWith(
        answer({
          fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
          typed: { name: '   ', seenName: SHOWN },
        }),
      );
      const c = inContainer(container);
      c.nameField().focus();
      expect(await arrived.hydrate(container, ui())).toEqual([]);
      const shown = () => [
        container.querySelector('[role="alert"]')?.textContent ?? '',
        c.region().textContent,
      ];
      const both = [NAME_REQUIRED_MESSAGE, ATHLETE_FORM_COPY.notSavedCheckMessage];
      expect(shown()).toEqual(both);
      fireEvent.change(c.nameField(), { target: { value: '' } });
      expect(shown()).toEqual(both);
      fireEvent.change(c.nameField(), { target: { value: 'Bea B' } });
      expect(shown()).toEqual(['', '']);
    });

    it('a NAME error corrected before load, nothing focused: focus is not moved, and nothing is said', async () => {
      const { container } = arriveWith(
        answer({
          fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
          typed: { name: '   ', seenName: SHOWN },
        }),
      );
      const c = inContainer(container);
      c.nameField().value = 'Bea';
      const focused: EventTarget[] = [];
      container.addEventListener('focusin', (e) => focused.push(e.target!));
      expect(await arrived.hydrate(container, ui())).toEqual([]);
      expect(focused).toEqual([]);
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(c.region().textContent).toBe('');
    });

    it('arrived STALE, then Save anyway answered duplicate: the form compares against the STORED name', async () => {
      // The `seenName` initializer takes the stale answer's stored name before the echo's. Seeded
      // from the echo instead (SHOWN), the plain Save after this duplicate would post the old shown
      // name, be refused as stale again, and loop: stale, Save anyway, duplicate, Save anyway…
      const { container } = arriveWith(staleAnswer);
      const c = inContainer(container);
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(c.hiddenSeen()).toBeNull();
      vi.mocked(renameAthleteAction).mockResolvedValueOnce(duplicateAnswer);
      const saveAnyway = c.submits().find((b) => !b.hidden)!;
      expect([saveAnyway.textContent, saveAnyway.value]).toEqual([
        ATHLETE_FORM_COPY.saveAnyway,
        STORED,
      ]);
      await act(async () => {
        fireEvent.click(saveAnyway);
      });
      expect(renameAthleteAction).toHaveBeenCalledTimes(1);
      // The stale callout is gone, the duplicate one shows, and the hidden field carries STORED.
      expect(container.querySelector('[role="group"]')?.textContent).toContain(
        ATHLETE_FORM_COPY.renameDuplicateLive('Bea', PROFILE_KIND_LABELS[PROFILE_KIND.kid]),
      );
      expect(c.hiddenSeen()?.value).toBe(STORED);
    });

    it('a save that arrived by POST navigates by replace, never back() onto the same form', async () => {
      // D5: the browser's own submit pushed the answer as a history entry, so `back()` would land on
      // this form again. `from` is set and the tab has history, the two conditions for `back()`.
      routerBack.mockClear();
      routerReplace.mockClear();
      window.history.pushState({}, '', window.location.href);
      expect(window.history.length).toBeGreaterThan(1);
      const { container } = arriveWith({ ok: true, error: null }, '/p/from');
      const errors = await arrived.hydrate(container, ui('/p/from'));
      expect(errors).toEqual([]);
      expect(routerBack).not.toHaveBeenCalled();
      expect(routerReplace).toHaveBeenCalledWith('/p/from');
    });
  });
});

describe('RenameForm — the name is locked while a save is on its way', () => {
  const submitHeld = async () => {
    let resolve!: (state: ActionState) => void;
    vi.mocked(renameAthleteAction).mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await act(async () => {
      fireEvent.submit(nameField().form!);
    });
    return (state: ActionState) => act(async () => resolve(state));
  };
  const save = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

  it.each<[string, ActionState]>([
    ['a name error', { ok: false, error: null, fieldErrors: { name: [NAME_REQUIRED_MESSAGE] } }],
    ['a duplicate', duplicateState({ stored: 'Ada' })],
    ['a stale name', { ok: false, error: null, stale: { current: 'Cy' } }],
    ['a page-level refusal', { ok: false, error: RATE_LIMITED }],
  ])('read-only from the tap on Save, never disabled; %s unlocks it', async (_which, refusal) => {
    renderForm();
    expect(nameField().readOnly).toBe(false);
    const answer = await submitHeld();
    expect(nameField().readOnly).toBe(true);
    expect(nameField().disabled).toBe(false);
    await answer(refusal);
    expect(nameField().readOnly).toBe(false);
  });

  it('after a save the lock holds, and Save stays off, until the page changes', async () => {
    renderForm();
    const answer = await submitHeld();
    expect(save(SAVING_LABEL).disabled).toBe(true);
    await answer({ ok: true, error: null });
    expect(routerReplace).toHaveBeenCalledWith('/p/x');
    expect(nameField().readOnly).toBe(true);
    // Enter in a read-only field still submits, so the button has to be off too.
    expect(save(ATHLETE_FORM_COPY.save).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe(ATHLETE_FORM_COPY.saved);
  });

  it('a save the page ARRIVED with is not locked: without scripts nothing navigates, and it would be stuck', () => {
    arrived.firstAnswers.set(renameAthleteAction, { ok: true, error: null });
    renderForm();
    expect(nameField().readOnly).toBe(false);
    expect(save(ATHLETE_FORM_COPY.save).disabled).toBe(false);
  });
});

// The name is locked by then, so only a keyboard's late composition can still correct it.
describe('RenameForm — everything wrong is corrected while the answer is on its way', () => {
  const region = () => screen.getByRole('status');
  const type = (value: string) => fireEvent.change(nameField(), { target: { value } });
  const nameRefused: ActionState = {
    ok: false,
    error: null,
    fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
    typed: { name: ' ' },
  };
  const staleAnswer: ActionState = { ok: false, error: null, stale: { current: 'Cy' } };

  const saveAnswered = async (state: ActionState, meanwhile?: string) => {
    let resolve!: (state: ActionState) => void;
    vi.mocked(renameAthleteAction).mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await act(async () => {
      fireEvent.submit(nameField().form!);
    });
    if (meanwhile !== undefined) type(meanwhile);
    expect(region().textContent).toBe('');
    await act(async () => resolve(state));
  };

  it('a name error: says it was not saved, and describes Save name with it', async () => {
    renderForm();
    type(' ');
    await saveAnswered(nameRefused, 'Bea');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(region().textContent).toBe('Not saved. Tap Save name again.');
    expect(
      screen.getByRole('button', { name: ATHLETE_FORM_COPY.save }).getAttribute('aria-describedby'),
    ).toBe(region().id);
  });

  it('while the stale warning still shows: no line, because Save name is not there to tap', async () => {
    renderForm();
    type(' ');
    await saveAnswered(staleAnswer);
    await saveAnswered(nameRefused, 'Bea');
    expect(screen.getByRole('group').textContent).toContain(ATHLETE_FORM_COPY.renameStale('Cy'));
    expect(region().textContent).toBe('');
  });

  it('stale, then a duplicate edited past in flight: both warnings are gone, so the line shows', async () => {
    renderForm();
    type('Bea');
    await saveAnswered(staleAnswer);
    await saveAnswered(duplicateState(), 'Beatrix');
    expect(screen.queryByRole('group')).toBeNull();
    expect(region().textContent).toBe(ATHLETE_FORM_COPY.notSavedTapAgain);
  });

  it('a duplicate seen, then edited past: no line', async () => {
    renderForm();
    type('Bea');
    await saveAnswered(duplicateState());
    type('Beatrix');
    expect(screen.queryByRole('group')).toBeNull();
    expect(region().textContent).toBe('');
  });
});
