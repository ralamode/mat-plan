// @vitest-environment jsdom
import {
  CHOOSE_KIND_MESSAGE,
  foldName,
  NAME_REQUIRED_MESSAGE,
  PROFILE_KIND,
  PROFILE_KIND_LABELS,
  PROFILE_NAME_MAX,
  type ProfileKind,
} from '@mat-plan/shared';
import type { CheckProgramWeight } from '@mat-plan/shared';
import { RESTORE_CHECK_WEIGHTS } from '@mat-plan/shared/program/fixtures/pending';
import {
  KEPT_WEIGHTS_FIELD,
  keptWeightsFromForm,
} from '@mat-plan/shared/program/kept-weights-form';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The form imports a `'use server'` module, which cannot be evaluated under jsdom. Mocked here —
// this file is about what the FORM does; the action's own boundary tests live in
// `profile-actions.test.ts` and the household matrix in `[profileId]/actions.test.ts`.
vi.mock('@/app/p/profile-actions', () => ({
  addAthleteAction: vi.fn(),
  restoreAthleteAction: vi.fn(),
}));

// The form calls `useRouter()` to open an athlete after a Restore (PROF-1 a-1d). jsdom mounts no
// app router, so without this every test in the file dies at render with "invariant expected app
// router to be mounted" — a missing test seam, not a defect in the component.
const routerReplace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: routerReplace, push: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}));

// `useActionState` seeded BY ACTION, so a test can make a refusal the FIRST state, as a page that
// arrived by a native POST does (td-unhydrated-refusal, Proofs). Every other test falls through to
// the real hook with its own initial state.
const arrived = await vi.hoisted(() => import('@/test/arrived-answer'));
vi.mock('react', (importOriginal) => arrived.reactWithFirstAnswers(importOriginal));

import { BUILDER_COPY } from '@/components/program-builder/builder-text';
import { RESTORE_CHECK_COPY } from '@/components/weights-check/restore-check-text';
import {
  athletePath,
  ATHLETE_FORM_COPY,
  HOUSEHOLD_FULL,
  RATE_LIMITED,
  RESTORING_LABEL,
  SETTINGS_COPY,
  SETTINGS_PATH,
} from '@/lib/constants';

import { addAthleteAction, restoreAthleteAction } from '@/app/p/profile-actions';

import type { ActionState } from '../[profileId]/action-state';
import { AddAthleteForm } from './add-athlete-form';

afterEach(cleanup);
afterEach(arrived.reset);

const CLIENT_ID = '019826b4-0000-7000-8000-0000000000c1';

const renderForm = () => render(<AddAthleteForm clientId={CLIENT_ID} />);

const radios = () => screen.getAllByRole('radio') as HTMLInputElement[];
const nameField = () => screen.getByLabelText(ATHLETE_FORM_COPY.nameLabel) as HTMLInputElement;

/**
 * COMPONENT TIER (RTL/jsdom). This file exists for the decisions a reader cannot verify anywhere
 * else: the ones the UX panel made about this screen, which live in markup rather than in logic.
 *
 * ⚠️ **An earlier version of this docblock claimed the refusal path "cannot be injected" here. That
 * was false**, and it mattered: it excused the file from covering the one defect this chunk exists
 * to have fixed. The mocked action can simply RESOLVE a refusal, and `submitExpecting` below drives
 * it. A reviewer found the excuse before a reader did.
 *
 * **What it genuinely cannot see:** 200% text and the 360px geometry — nothing in the suite zooms,
 * so those are a hand check plus `e2e`'s overflow assertions.
 */
describe('AddAthleteForm (PROF-1 a-1u)', () => {
  it('pre-checks NOTHING — kind is set once and a default would be invisible state', () => {
    renderForm();
    // 🔴 The decision this asserts: `kind` cannot be changed after the add _(maintainer,
    // 2026-11-07)_, so a default radio would create an athlete of whichever kind we guessed for a
    // parent who never looked at the fieldset. The form refuses instead.
    expect(radios()).toHaveLength(2);
    expect(radios().some((r) => r.checked)).toBe(false);
  });

  it('puts the kind fieldset BEFORE the name field in the document', () => {
    renderForm();
    // The interaction reason: `enterKeyHint="go"` means the return key submits, so with the radios
    // after the name a parent's first experience of this screen would be the refusal. Asserted on
    // DOCUMENT ORDER, which is what both a screen reader and the tab sequence follow.
    const position = radios()[0]!.compareDocumentPosition(nameField());
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('states the permanence BEFORE the choice, and leaves the recovery to the page', () => {
    renderForm();
    const hint = screen.getByText(ATHLETE_FORM_COPY.kindPermanence);
    // Before, not after: a one-way door explained underneath the control is explained too late.
    expect(
      hint.compareDocumentPosition(radios()[0]!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // 🔴 **The recovery is NOT in this sentence, and this assertion is the INVERSE of what it was.**
    // It read "…If it's wrong, archive them in Household settings and add them again" — which a
    // MEMBER saw on a page that says two inches lower that only the owner can archive. The recovery
    // is now role-branched on the page, so the form must not carry an unbranched copy of it.
    expect(ATHLETE_FORM_COPY.kindPermanence).not.toMatch(/archiv/i);
    expect(screen.queryByText(/archiv/i)).toBeNull();
  });

  it('the radio group carries the ARIA, not the individual radios', () => {
    renderForm();
    // `aria-invalid` is not supported on `role="radio"` — a single radio is not individually
    // invalid, the group is. The first draft of this form put it on both the input and the label,
    // and `jsx-a11y/role-supports-aria-props` caught it.
    const group = screen.getByRole('radiogroup');
    // `jest-dom` is not wired in this project, so the accessible name is read the way the DOM
    // computes it for a fieldset: its `<legend>`.
    expect(group.querySelector('legend')?.textContent).toBe(ATHLETE_FORM_COPY.legend);
    for (const r of radios()) expect(r.hasAttribute('aria-invalid')).toBe(false);
  });

  it('names both options so a parent reads a word, never the stored value', () => {
    renderForm();
    // `kid` is the schema's word. It must not reach a screen — the maintainer's instruction on aD3.
    const labels = radios().map((r) => r.closest('label')!.textContent ?? '');
    expect(labels[0]).toContain(PROFILE_KIND_LABELS.kid);
    expect(labels[1]).toContain(PROFILE_KIND_LABELS.adult);
    expect(labels.join(' ')).not.toMatch(/\bkid\b/);
    // …while the SUBMITTED values are the stored ones, from the shared const.
    expect(radios().map((r) => r.value)).toEqual([PROFILE_KIND.kid, PROFILE_KIND.adult]);
  });

  it('says once, for both kinds, that a new athlete starts with no program (FAM-1 15)', () => {
    renderForm();
    // v12's line, built from the Programs page's own name. One line, OUTSIDE the radio labels: a
    // program is no longer something the kind decides, so neither option carries a consequence.
    const line = screen.getByText(ATHLETE_FORM_COPY.startsWithNoProgram(BUILDER_COPY.programs));
    expect(line.tagName).toBe('P');
    expect(line.closest('label')).toBeNull();
    // Read with the group, beside the permanence, by `aria-describedby`.
    const describedBy = (screen.getByRole('radiogroup').getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean);
    const hint = screen.getByText(ATHLETE_FORM_COPY.kindPermanence);
    expect(describedBy.slice(0, 2)).toEqual([hint.id, line.id]);

    // No per-kind line: each option's label is its word and nothing more.
    expect(radios().map((r) => r.closest('label')!.textContent)).toEqual(
      [PROFILE_KIND.kid, PROFILE_KIND.adult].map((k) => PROFILE_KIND_LABELS[k]),
    );
    // The permanence is kept, unchanged (roadmap thread, N3, 2026-11-19).
    expect(hint.textContent).toBe(ATHLETE_FORM_COPY.kindPermanence);
  });

  it('carries the server-minted clientId as a hidden field, unmodified', () => {
    renderForm();
    const hidden = document.querySelector<HTMLInputElement>('input[name="clientId"]');
    // Minted by the PAGE, once per render. Minting it in the client would re-mint on every remount,
    // and a resubmit after a remount would create a second athlete instead of replaying onto one.
    expect(hidden?.value).toBe(CLIENT_ID);
    expect(hidden?.type).toBe('hidden');
  });

  /** Drive a real submit whose action RESOLVES the given refusal, then let React commit the settle. */
  async function submitExpecting(refusal: {
    error?: string | null;
    fieldErrors?: { name?: string[]; kind?: string[] };
    typed?: ActionState['typed'];
  }) {
    vi.mocked(addAthleteAction).mockResolvedValueOnce({
      ok: false,
      error: refusal.error ?? null,
      ...(refusal.fieldErrors ? { fieldErrors: refusal.fieldErrors } : {}),
      ...(refusal.typed ? { typed: refusal.typed } : {}),
    } as Awaited<ReturnType<typeof addAthleteAction>>);
    await act(async () => {
      fireEvent.submit(screen.getByRole('button').closest('form')!);
    });
  }

  it('a NAME-only refusal leaves the chosen kind checked', async () => {
    renderForm();
    fireEvent.click(radios()[1]!);
    await submitExpecting({ fieldErrors: { name: ['Enter a name.'] } });

    // 🔴 **This is the defect the chunk exists to have fixed, and the test that could not fail
    // before.** React 19 resets fields in a `<form action>` when the action settles, including on a
    // refusal — and it freezes a controlled radio's `defaultChecked` at mount, so `checked` alone is
    // wiped. A parent who chose Adult and left the name blank got the name error AND a cleared kind,
    // then a SECOND refusal about the kind if they did not notice.
    //
    // ⚠️ The version of this test it replaces asserted `expect(radio).toHaveProperty('onchange')`,
    // which is true of every DOM input, and three clicks that pass for plain uncontrolled radios.
    // Nothing in it would have failed if the fix were deleted. This one does.
    expect(radios()[1]!.checked).toBe(true);
    expect(radios()[0]!.checked).toBe(false);
  });

  it('…and the typed name survives a KIND-only refusal', async () => {
    renderForm();
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    await submitExpecting({ fieldErrors: { kind: [CHOOSE_KIND_MESSAGE] } });
    expect(nameField().value).toBe('Ada');
  });

  it('a kind refusal marks the GROUP invalid, and choosing a kind clears it', async () => {
    renderForm();
    await submitExpecting({ fieldErrors: { kind: [CHOOSE_KIND_MESSAGE] } });

    const group = screen.getByRole('radiogroup');
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);

    // The error clears the moment the parent fixes it. Derived purely from `state`, the alert and the
    // red border would persist while they looked at a choice they had already made.
    fireEvent.click(radios()[0]!);
    expect(group.getAttribute('aria-invalid')).toBeNull();
  });

  it('each field gets its OWN alert — one shared region cross-wired aria-describedby', async () => {
    renderForm();
    await submitExpecting({
      fieldErrors: { kind: [CHOOSE_KIND_MESSAGE], name: ['Enter a name.'] },
    });

    // The action returns BOTH when both are invalid (`profile-actions.ts`), which is why the first
    // version's comment — "at most one field's errors per submit in practice" — was wrong. With one
    // shared region, the name input's `aria-describedby` also pointed at the kind's message.
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(2);
    const nameDescribedBy = nameField().getAttribute('aria-describedby') ?? '';
    const kindMessageId = alerts.find((a) => a.textContent?.includes(CHOOSE_KIND_MESSAGE))!.id;
    const nameMessageId = alerts.find((a) => a.textContent?.includes('Enter a name'))!.id;
    // BOTH directions. Asserting only that the name is not wired to the kind's message would pass
    // with the name's own `aria-describedby` entry deleted — which is the louder defect of the two.
    expect(nameDescribedBy).not.toContain(kindMessageId);
    expect(nameDescribedBy).toContain(nameMessageId);
    expect(screen.getByRole('radiogroup').getAttribute('aria-describedby') ?? '').toContain(
      kindMessageId,
    );
  });

  /**
   * 🔴 **Focus had NO unit coverage**, which a review found by replacing the whole effect with a
   * no-op and watching all sixteen tests pass. Only e2e touched it, and only the single-field cases.
   * The both-invalid case below is a defect this file would never have seen.
   */
  it('a refusal moves focus to the field that is wrong — kind first when both are', async () => {
    renderForm();
    await submitExpecting({ fieldErrors: { name: ['Enter a name.'] } });
    expect(document.activeElement).toBe(nameField());

    cleanup();
    renderForm();
    await submitExpecting({
      fieldErrors: { kind: [CHOOSE_KIND_MESSAGE], name: ['Enter a name.'] },
    });
    // The field above, and the one a parent is likelier to have skipped.
    expect(document.activeElement).toBe(radios()[0]);
  });

  it('choosing a kind does NOT steal focus away from the radio group', async () => {
    renderForm();
    await submitExpecting({
      fieldErrors: { kind: [CHOOSE_KIND_MESSAGE], name: ['Enter a name.'] },
    });
    expect(document.activeElement).toBe(radios()[0]);

    // 🔴 The bug this pins: the effect used to depend on the DERIVED `kindInvalid`, so picking a
    // radio flipped it false, re-ran the effect, and focused the name — throwing a keyboard user out
    // of the group on their first arrow key, while the name error was still showing. A refusal is an
    // event, not a condition, so the effect depends on `state` alone.
    fireEvent.click(radios()[1]!);
    expect(document.activeElement).not.toBe(nameField());
  });

  describe('a name error', () => {
    const refuseBlank = async () => {
      fireEvent.change(nameField(), { target: { value: '   ' } });
      await submitExpecting({
        fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
        typed: { name: '   ', kind: PROFILE_KIND.kid },
      });
    };
    const type = (value: string) => fireEvent.change(nameField(), { target: { value } });
    const shown = () => [
      screen.queryByRole('alert')?.textContent ?? null,
      nameField().getAttribute('aria-invalid'),
    ];
    const SHOWN = [NAME_REQUIRED_MESSAGE, 'true'];
    const GONE = [null, null];

    it('stays while there is still no name, goes when there is one, and shows again only on a new answer', async () => {
      renderForm();
      fireEvent.click(radios()[0]!);
      await refuseBlank();
      expect(shown()).toEqual(SHOWN);
      // Deleting the spaces, or pasting a character nobody can see, is an edit and not a name.
      for (const stillNoName of ['', ' ', '\u200b']) {
        type(stillNoName);
        expect(shown()).toEqual(SHOWN);
      }
      type('S');
      expect(shown()).toEqual(GONE);
      expect(nameField().getAttribute('aria-describedby')).not.toContain('name-error');
      // Cleared to retype: the alert is not inserted, and so not read out, a second time.
      for (const retyping of ['', '   ']) {
        type(retyping);
        expect(shown()).toEqual(GONE);
      }
      await refuseBlank();
      expect(shown()).toEqual(SHOWN);
    });

    it('a name this page would accept but the server refused still shows its error, until it changes', async () => {
      renderForm();
      type('Ada');
      await submitExpecting({ fieldErrors: { name: ['No.'] }, typed: { name: 'Ada' } });
      expect(shown()).toEqual(['No.', 'true']);
      type('Ada B');
      expect(shown()).toEqual(GONE);
    });

    it('a refusal that does not echo the name is shown, and stays', async () => {
      renderForm();
      type('Ada');
      await submitExpecting({ fieldErrors: { name: ['No.'] } });
      expect(shown()).toEqual(['No.', 'true']);
      expect(document.activeElement).toBe(nameField());
      type('Ada B');
      expect(shown()).toEqual(['No.', 'true']);
    });
  });

  /**
   * What a tap, or a keyboard's late composition, does before the refusal lands. A browser drops focus to `<body>` when the
   * pending submit is disabled and jsdom does not, so each case puts focus where it means it to be.
   */
  describe('a refusal answered while the submit is pending', () => {
    const KIND = [CHOOSE_KIND_MESSAGE];
    const NAME = [NAME_REQUIRED_MESSAGE];
    /** Submit, do `meanwhile` while the answer is held, then let it arrive. Returns what took focus. */
    const refuse = async (
      typed: string,
      fieldErrors: { name?: string[]; kind?: string[] },
      meanwhile: () => void,
      kind?: number,
    ) => {
      renderForm();
      if (kind !== undefined) fireEvent.click(radios()[kind]!);
      fireEvent.change(nameField(), { target: { value: typed } });
      let arrive!: (state: ActionState) => void;
      vi.mocked(addAthleteAction).mockReturnValueOnce(new Promise((r) => (arrive = r)));
      await act(async () => {
        fireEvent.submit(nameField().closest('form')!);
      });
      expect(screen.getByRole('button').textContent).toBe(ATHLETE_FORM_COPY.adding);
      (document.activeElement as HTMLElement | null)?.blur();
      expect(document.activeElement).toBe(document.body);
      meanwhile();
      const focused: EventTarget[] = [];
      const record = (e: FocusEvent) => focused.push(e.target!);
      document.addEventListener('focusin', record);
      await act(async () =>
        arrive({ ok: false, error: null, fieldErrors, typed: { name: typed } }),
      );
      document.removeEventListener('focusin', record);
      expect(screen.getByRole('button').textContent).toBe(ATHLETE_FORM_COPY.add);
      return focused;
    };
    /** A real tap: `click()` does nothing on a disabled radio, where `fireEvent.click` still checks it. */
    const tapAdult = () => radios()[1]!.click();
    const alerts = () => screen.queryAllByRole('alert').map((a) => a.textContent);

    it('nothing chosen: a tap on Adult does nothing, then the first radio is enabled and takes focus', async () => {
      const focused = await refuse('Ada', { kind: KIND }, () => {
        expect(radios().map((r) => r.disabled)).toEqual([true, true]);
        tapAdult();
      });
      expect(radios().map((r) => [r.checked, r.disabled])).toEqual([
        [false, false],
        [false, false],
      ]);
      expect(focused).toEqual([radios()[0]]);
      expect(alerts()).toEqual(KIND);
    });

    it('Kid chosen: a tap on Adult does nothing, Kid stays enabled, and the refusal unlocks both fields', async () => {
      const focused = await refuse(
        '   ',
        { name: NAME },
        () => {
          expect(radios().map((r) => r.disabled)).toEqual([false, true]);
          expect(nameField().readOnly).toBe(true);
          // Never disabled: that would drop focus and grey out the name that was sent.
          expect(nameField().disabled).toBe(false);
          tapAdult();
        },
        0,
      );
      expect(radios().map((r) => [r.checked, r.disabled])).toEqual([
        [true, false],
        [false, false],
      ]);
      expect(nameField().readOnly).toBe(false);
      expect(focused).toEqual([nameField()]);
      expect(alerts()).toEqual(NAME);
    });

    // The name is locked by then, but a keyboard's late composition can still land.
    it('only the name was wrong and it is corrected: focus is not moved, and no error shows', async () => {
      const focused = await refuse('   ', { name: NAME }, () =>
        fireEvent.change(nameField(), { target: { value: 'Sam' } }),
      );
      expect(focused).toEqual([]);
      expect(alerts()).toEqual([]);
    });
  });

  it('name is CONTROLLED, and bounded by the shared max', () => {
    renderForm();
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    // React 19 resets an UNcontrolled field when a form action settles, including on `{ ok: false }`
    // (`write-path.md` → Traps, the uncontrolled-fields bullet) — so a kind-only refusal would empty a name the parent had
    // just typed. The rename form carries the same decision for the same reason.
    expect(nameField().value).toBe('Ada');
    expect(nameField().maxLength).toBe(PROFILE_NAME_MAX);
  });

  it('gives the name field the phone-keyboard attributes a name needs', () => {
    renderForm();
    const f = nameField();
    // Each one is a defect if absent: sentence-case capitalises only the first word of "Mary Ann";
    // autocomplete offers the DEVICE OWNER's name on a shared family phone; a dictionary marks every
    // name as a misspelling; and "done" reads as "dismiss the keyboard" on a key that submits.
    expect(f.getAttribute('autocapitalize')).toBe('words');
    expect(f.getAttribute('autocomplete')).toBe('off');
    expect(f.getAttribute('spellcheck')).toBe('false');
    expect(f.getAttribute('enterkeyhint')).toBe('go');
  });

  it('submits "Add athlete", not "Save name"', () => {
    renderForm();
    // This screen CREATES. `ATHLETE_FORM_COPY.save` is the rename form's and stays there.
    expect(screen.getByRole('button').textContent).toBe(ATHLETE_FORM_COPY.add);
    expect(ATHLETE_FORM_COPY.add).not.toBe(ATHLETE_FORM_COPY.save);
  });

  /**
   * PROF-1 a-1d — the duplicate callout.
   *
   * 🔴 **These exist because two documents claimed they already did.** The e2e docblock and
   * `docs/tech-debt.md` both said "the unit suite proves the Restore button renders and that the
   * kinds-differ copy appears" while this file contained nothing but two `vi.mock` lines. A review
   * lens found it. Writing the tests was the fix; weakening the claim was not.
   */
  const duplicateState = (
    over: Partial<{
      archived: boolean;
      kind: ProfileKind;
      atCap: boolean;
      storedName: string;
      /** Only feeds `folded` below — the server's fold is derived from the name it parsed. */
      typed: string;
    }> = {},
  ) =>
    ({
      ok: false,
      error: null,
      duplicate: {
        match: {
          publicId: 'p-match',
          name: over.storedName ?? 'Ada',
          kind: over.kind ?? PROFILE_KIND.kid,
          archived: over.archived ?? false,
        },
        atCap: over.atCap ?? false,
        // 🔴 Derived with the REAL `foldName`, not the literal `'ada'` this used to hard-code. The
        // form only shows a callout while `foldName(typed) === folded`, so a hand-written fold is a
        // fixture that can disagree with the function the component calls — and a case using any
        // other name would then render nothing and assert nothing.
        folded: foldName(over.typed ?? 'Ada'),
      },
    }) as Awaited<ReturnType<typeof addAthleteAction>>;

  /** Choose a kind, type `Ada`, and submit into the given duplicate answer. */
  async function warnWith(state: Awaited<ReturnType<typeof addAthleteAction>>, kindIndex = 0) {
    renderForm();
    fireEvent.click(radios()[kindIndex]!);
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    vi.mocked(addAthleteAction).mockResolvedValueOnce(state);
    await act(async () => {
      fireEvent.submit(screen.getByRole('button').closest('form')!);
    });
  }

  it('a LIVE match offers Open and Add another, and takes focus', async () => {
    await warnWith(duplicateState());
    expect(screen.getByRole('link', { name: /Open Ada/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add another Ada/ })).toBeTruthy();
    // Focus IS the announcement — `aria-describedby` is read on focus, and the submit has blurred.
    expect(document.activeElement?.getAttribute('role')).toBe('group');
  });

  it('an ARCHIVED match offers Restore, and never Open', async () => {
    await warnWith(duplicateState({ archived: true }));
    expect(screen.getByRole('button', { name: /Restore Ada/ })).toBeTruthy();
    // The archived day page is read-only, so "Open" would send them somewhere they cannot act.
    expect(screen.queryByRole('link', { name: /Open Ada/ })).toBeNull();
  });

  it('an archived match whose KIND differs says so, and promotes neither choice', async () => {
    // 🔴 The collision: this screen tells a parent who picked the wrong kind to archive and add
    // again. They return with the corrected kind — and Restore would hand back the WRONG kind,
    // permanently. Chosen = Child (index 0), archived match = Adult.
    await warnWith(duplicateState({ archived: true, kind: PROFILE_KIND.adult }), 0);
    expect(screen.getByText(/can’t be changed/)).toBeTruthy();
    // 🔴 The half that names the parent's OWN choice — without it, swapping the two kind arguments
    // in the copy call would still pass, and that swap is the whole point of the sentence.
    expect(screen.getByText(/You chose 13–17/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add a new Ada \(13–17\) instead/ })).toBeTruthy();
  });

  /**
   * 🔴 **The warning has to be TIED to the field, not merely rendered near it.** The plan accepted
   * this at C6 and it was not shipped: `duplicateMessageId` reached the Callout and nothing else,
   * while the plan, the component docblock and `callout.test.tsx` all described a wiring no element
   * had. A screen-reader user hears the callout once, on the focus move; the moment they Shift+Tab
   * back to the field to change the spelling — which is what the disambiguation advice asks of them
   * — the association is the only thing that still speaks.
   */
  it('ties the warning to the NAME field via aria-describedby, and lets go when it clears', async () => {
    await warnWith(duplicateState());

    const messageId = screen.getByRole('group').getAttribute('aria-labelledby');
    expect(messageId).toBeTruthy();
    expect(nameField().getAttribute('aria-describedby')).toContain(messageId);
    // The hint must survive alongside it — appended, not replaced.
    expect(nameField().getAttribute('aria-describedby')!.split(' ').length).toBeGreaterThan(1);

    // Editing past the match dismisses the callout, so the association must go with it rather than
    // pointing `aria-describedby` at an id no longer in the document.
    fireEvent.change(nameField(), { target: { value: 'Bea' } });
    expect(nameField().getAttribute('aria-describedby')).not.toContain(messageId);
    expect(document.getElementById(messageId!)).toBeNull();
  });

  it('ties it to the RADIOGROUP too, but only when the kinds differ', async () => {
    // Kinds agree: the message is about the name, so repeating it on the kind control would be noise.
    await warnWith(duplicateState({ archived: true }));
    const sameKindMessageId = screen.getByRole('group').getAttribute('aria-labelledby');
    expect(screen.getByRole('radiogroup').getAttribute('aria-describedby')).not.toContain(
      sameKindMessageId,
    );
    cleanup();

    // Kinds differ: the message reads "…saved as Adult … You chose Child" — it IS about this
    // control, and switching the radio rewrites the sentence with no announcement of its own.
    await warnWith(duplicateState({ archived: true, kind: PROFILE_KIND.adult }), 0);
    const messageId = screen.getByRole('group').getAttribute('aria-labelledby');
    expect(screen.getByRole('radiogroup').getAttribute('aria-describedby')).toContain(messageId);
  });

  /**
   * 🔴 A failed Restore dropped keyboard focus to `<body>`. `disabled={restorePending}` blurs the
   * button the moment it is clicked — the same mechanism this form documents for its primary submit
   * — so the `role="alert"` was heard while the keyboard position was gone, and the next Tab started
   * above the page header.
   */
  it('returns focus to the callout when a Restore FAILS', async () => {
    await warnWith(duplicateState({ archived: true }));
    const restore = screen.getByRole('button', { name: /Restore Ada/ });

    // ⚠️ `mockResolvedValue`, NOT `…Once`: the click on a `type="submit"` button already dispatches
    // one submit, so a single-shot mock is spent before the explicit dispatch below and the second
    // call resolves `undefined` — which is how the second version of this test failed.
    vi.mocked(restoreAthleteAction).mockResolvedValue({
      ok: false,
      error: 'nope',
    } as Awaited<ReturnType<typeof restoreAthleteAction>>);
    fireEvent.click(restore);
    // 🔴 **Move focus OFF the callout first, or this proof cannot fail.** The add-submit already
    // focused the group, and jsdom does not move focus on a click, so the naive version of this test
    // passed with the fix deleted — it was re-asserting focus the previous effect had set. In a real
    // browser `disabled={restorePending}` blurs the clicked button to `<body>`; the name field
    // stands in for "focus is anywhere but the group", and the assertion is that it comes BACK.
    nameField().focus();
    expect(document.activeElement).toBe(nameField());

    await act(async () => {
      // ⚠️ **NOT `restore.closest('form')`.** The button sits inside the add form but belongs to the
      // hidden sibling via `form={restoreFormId}`, so `closest` finds the wrong one — and submitting
      // the add form with no mocked answer sets its state to `undefined`, which is how the first
      // version of this test failed.
      fireEvent.submit(document.getElementById(restore.getAttribute('form')!)!);
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement?.getAttribute('role')).toBe('group');

    // ⚠️ **Reset it here.** This file has no `beforeEach` and the config sets no `clearMocks`, so a
    // persistent `mockResolvedValue` would hand a stale failure to every later test that touches
    // Restore — including the wiring test below.
    vi.mocked(restoreAthleteAction).mockReset();
  });

  /**
   * 🔴 At the cap the choice simply vanished. `addAnotherButton` returns `null`, and the action
   * answers this path with `error: null` — it is a duplicate envelope, not a refusal — so
   * `HOUSEHOLD_FULL` rendered nowhere. A parent of two genuinely different Adas saw one button and
   * was given no reason and no route.
   */
  it('at the cap, the message SAYS why there is no "Add another" — and drops advice about adding', async () => {
    await warnWith(duplicateState({ atCap: true }));
    expect(screen.getByRole('group').textContent).toContain(HOUSEHOLD_FULL);
    // 🔴 **And the disambiguation advice goes.** "Add an initial … to tell them apart" is
    // instructions for an add the quota refuses, and the two sentences landed in one paragraph.
    // Found by reading the captured screenshot, not the code.
    expect(screen.getByRole('group').textContent).not.toMatch(/Add an initial/);
    cleanup();
    // Not at the cap: the reason must not appear, or it reads as a limit they have hit.
    await warnWith(duplicateState());
    expect(screen.getByRole('group').textContent).not.toContain(HOUSEHOLD_FULL);
  });

  /**
   * 🔴 The composed kinds-differ message sold Restore in the sentence before the one warning that
   * Restore is permanent and wrong. The plan's C7 asks that neither option be given primacy, and a
   * benefit stated first is primacy.
   */
  it('omits the "Restoring brings back everything" line when the kinds DIFFER', async () => {
    await warnWith(duplicateState({ archived: true, kind: PROFILE_KIND.adult }), 0);
    expect(screen.getByRole('group').textContent).not.toContain(
      ATHLETE_FORM_COPY.duplicateArchivedRestoreNote,
    );
    cleanup();
    // …and keeps it when they agree, where it is the reason Restore is the better choice.
    await warnWith(duplicateState({ archived: true }));
    expect(screen.getByRole('group').textContent).toContain(
      ATHLETE_FORM_COPY.duplicateArchivedRestoreNote,
    );
  });

  /**
   * ⚠️ `athleteNameSchema` stores the name COLLAPSED as well as trimmed, so a typed "Ada  B" and a
   * stored "Ada B" are the same record and really would render two identical tiles. A bare `trim()`
   * read them as different spellings and dropped advice that is true.
   */
  it('the disambiguation advice survives interior double spaces, which the schema collapses', async () => {
    renderForm();
    fireEvent.click(radios()[0]!);
    fireEvent.change(nameField(), { target: { value: 'Ada  B' } });
    // The server stores — and echoes — the COLLAPSED name, so its fold matches the double-spaced
    // text in the field and the callout really does appear. The advice is what went missing.
    vi.mocked(addAthleteAction).mockResolvedValueOnce(
      duplicateState({ storedName: 'Ada B', typed: 'Ada B' }),
    );
    await act(async () => {
      fireEvent.submit(screen.getByRole('button').closest('form')!);
    });
    expect(screen.getByText(/Both will show as/)).toBeTruthy();
  });

  it('🔴 at the cap, NEITHER branch offers "Add another" — the endpoint would refuse it', async () => {
    await warnWith(duplicateState({ atCap: true }));
    // A positive assertion FIRST: without it a callout that never rendered would pass the queryBy.
    expect(screen.getByRole('link', { name: /Open Ada/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add another/ })).toBeNull();
    cleanup();
    // The archived branch had no guard at all until a review found it: one shared button now.
    await warnWith(duplicateState({ archived: true, atCap: true }));
    expect(screen.queryByRole('button', { name: /Add a new|Add another/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Restore Ada/ })).toBeTruthy();
  });

  /**
   * 🔴 **`showDisambiguation` had no test at any tier** — the whole gate could be replaced with
   * `false` and all 26 tests passed. Found by probing rather than reading, which is how the other
   * three empty proofs in this chunk surfaced too.
   *
   * Its four conjuncts each exist for a reason, so each gets a case: the advice is only TRUE when
   * the two athletes would be indistinguishable on a tile, and a tile shows name **and** kind.
   */
  it('the "both will show as" advice appears only when the tiles really would be identical', async () => {
    // Exact spelling, same kind, live → the one case where the advice is true.
    await warnWith(duplicateState());
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    expect(screen.getByText(/Both will show as/)).toBeTruthy();
  });

  it('…and NOT when the fold matched but the spellings differ', async () => {
    // 🔴 The false-positive case the hedging exists for: `foldName` is lossy, so a typed "Jose"
    // matches a stored "José" — which render as two DIFFERENT tiles. Telling a parent they will look
    // the same would be false, and would nudge them into disambiguating names that already differ.
    await warnWith(duplicateState());
    fireEvent.change(nameField(), { target: { value: 'ada' } });
    expect(screen.queryByText(/Both will show as/)).toBeNull();
  });

  it('…and NOT when the kinds differ, because a tile shows the kind too', async () => {
    await warnWith(duplicateState({ kind: PROFILE_KIND.adult }), 0);
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    expect(screen.queryByText(/Both will show as/)).toBeNull();
  });

  it('…and NOT for an archived match, who is not on the picker at all', async () => {
    await warnWith(duplicateState({ archived: true }));
    fireEvent.change(nameField(), { target: { value: 'Ada' } });
    expect(screen.queryByText(/Both will show as/)).toBeNull();
  });

  /**
   * 🔴 **The Restore WIRING had no test at any tier.** `routerReplace` was declared in this file's
   * mock and never asserted; `restoreAthleteAction` was mocked and never invoked. Dropping
   * `form={restoreFormId}` makes the button submit the ADD form instead — so Restore silently does
   * nothing — and everything stayed green. The tech-debt note said "nothing proves the click",
   * which was only half true: the cheap jsdom half was unproven too.
   */
  it('Restore is wired to the sibling form, carrying the match id', async () => {
    await warnWith(duplicateState({ archived: true }));
    const restore = screen.getByRole('button', { name: /Restore Ada/ }) as HTMLButtonElement;

    // A `<form>` cannot nest, so the button reaches its own form by `form=`. Without this attribute
    // it belongs to the add form and posts the wrong action.
    const owner = restore.getAttribute('form');
    expect(owner).toBeTruthy();
    const restoreForm = document.getElementById(owner!) as HTMLFormElement;
    expect(restoreForm?.tagName).toBe('FORM');
    const profileId = restoreForm.querySelector<HTMLInputElement>('input[name="profileId"]');
    expect(profileId?.value).toBe('p-match');
    // …and it is NOT the add form, which would post the add action with no acknowledgement.
    expect(restoreForm).not.toBe(screen.getByRole('group').closest('form'));
  });

  it('Restore asks for the weight check: its first request sends the empty kept list', async () => {
    await warnWith(duplicateState({ archived: true }));
    const restore = screen.getByRole('button', { name: /Restore Ada/ });
    const form = document.getElementById(restore.getAttribute('form')!) as HTMLFormElement;
    expect(keptWeightsFromForm(new FormData(form).get(KEPT_WEIGHTS_FIELD))).toEqual([]);
  });

  /** Restore the archived match and have it answered with weights to check, for `who` (the match). */
  const answeredWithWeights = async (state: ActionState, who = state.duplicate!.match) => {
    await warnWith(state);
    const checkWeights: CheckProgramWeight[] = RESTORE_CHECK_WEIGHTS.map((w) => ({
      ...w,
      athletes: w.athletes.map((a) => ({ ...a, name: who.name, profilePublicId: who.publicId })),
    }));
    vi.mocked(restoreAthleteAction).mockResolvedValue({ ok: false, error: null, checkWeights });
    const restore = screen.getByRole('button', { name: /Restore Ada/ });
    restore.focus();
    await act(async () => {
      fireEvent.submit(document.getElementById(restore.getAttribute('form')!) as HTMLFormElement);
    });
    vi.mocked(restoreAthleteAction).mockReset();
  };

  it('weights to check: the callout says they are still archived and takes focus; Restore is a link', async () => {
    const state = duplicateState({ archived: true });
    await answeredWithWeights(state);
    const callout = screen.getByRole('group', { name: RESTORE_CHECK_COPY.stillArchived('Ada') });
    expect(document.activeElement).toBe(callout);
    expect(screen.queryByRole('button', { name: /Restore Ada/ })).toBeNull();
    const link = within(callout).getByRole('link', {
      name: RESTORE_CHECK_COPY.checkInSettings('Ada', SETTINGS_COPY.heading),
    });
    expect(link.getAttribute('href')).toBe(
      `${SETTINGS_PATH}#athlete-${state.duplicate!.match.publicId}`,
    );
    expect(routerReplace).not.toHaveBeenCalled();
  });

  it('weights to check keep the warning’s other reasons: the full group', async () => {
    const state = duplicateState({ archived: true });
    await answeredWithWeights({ ...state, duplicate: { ...state.duplicate!, atCap: true } });
    const callout = screen.getByRole('group', { name: /Ada is still archived/ });
    expect(callout.textContent).toContain(HOUSEHOLD_FULL);
    expect(within(callout).queryByRole('button')).toBeNull();
  });

  it('weights to check keep the warning’s other reasons: the other kind', async () => {
    const state = duplicateState({ archived: true, kind: PROFILE_KIND.adult });
    await answeredWithWeights(state);
    expect(screen.getByRole('group', { name: /Ada is still archived/ }).textContent).toContain(
      ATHLETE_FORM_COPY.duplicateArchivedOtherKind(
        'Ada',
        PROFILE_KIND_LABELS.adult,
        PROFILE_KIND_LABELS.kid,
      ),
    );
  });

  it('weights to check, then restored elsewhere: a live match is not called archived', async () => {
    await answeredWithWeights(duplicateState({ archived: true }));
    vi.mocked(addAthleteAction).mockResolvedValue(duplicateState({ archived: false }));
    await act(async () => {
      fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    });
    expect(screen.getByRole('link', { name: /Open Ada/ })).toBeTruthy();
    expect(screen.queryByText(/still archived/)).toBeNull();
  });

  it('weights to check for somebody else leave this match its Restore button', async () => {
    const state = duplicateState({ archived: true });
    await answeredWithWeights(state, { ...state.duplicate!.match, publicId: 'p-other' });
    expect(screen.getByRole('button', { name: /Restore Ada/ })).toBeTruthy();
  });

  it('a successful Restore opens the athlete rather than adding a second', async () => {
    await warnWith(duplicateState({ archived: true }));
    vi.mocked(restoreAthleteAction).mockResolvedValue({
      ok: true,
      error: null,
      savedId: 'p-match',
    } as Awaited<ReturnType<typeof restoreAthleteAction>>);
    const restore = screen.getByRole('button', { name: /Restore Ada/ });
    await act(async () => {
      fireEvent.click(restore);
      fireEvent.submit(document.getElementById(restore.getAttribute('form')!) as HTMLFormElement);
    });
    // `restoreAthleteAction` returns an envelope and does NOT redirect, so the navigation is ours.
    expect(routerReplace).toHaveBeenCalledWith(athletePath('p-match'));
  });

  it('a FAILED Restore says so in add-screen words, not "No athlete found to save."', async () => {
    await warnWith(duplicateState({ archived: true }));
    // `mockResolvedValue`, not `…Once`: the click may itself submit in jsdom, so a one-shot mock
    // would be consumed by the click and the explicit submit would get the default.
    vi.mocked(restoreAthleteAction).mockResolvedValue({
      ok: false,
      error: 'nope',
    } as Awaited<ReturnType<typeof restoreAthleteAction>>);
    const restore = screen.getByRole('button', { name: /Restore Ada/ });
    // ⚠️ CLICK, not a bare form submit: the click is what records which athlete the attempt was
    // for, so the failure message cannot later surface over a DIFFERENT archived callout.
    await act(async () => {
      fireEvent.click(restore);
      fireEvent.submit(document.getElementById(restore.getAttribute('form')!) as HTMLFormElement);
    });
    expect(screen.getByText(ATHLETE_FORM_COPY.restoreFailed('Ada'))).toBeTruthy();
    expect(routerReplace).not.toHaveBeenCalled();
  });

  it('a failed Restore for one athlete does NOT show its error over a DIFFERENT one', async () => {
    // 🔴 The cross-callout case. `restoreState` persists in `useActionState`, so scoping the error
    // to "an archived match" was not enough: a failure for Ada then read "Couldn't restore Bea"
    // above Bea's callout, about an attempt nobody made. The error is keyed to the match the click
    // was for.
    await warnWith(duplicateState({ archived: true }));
    vi.mocked(restoreAthleteAction).mockResolvedValue({
      ok: false,
      error: 'nope',
    } as Awaited<ReturnType<typeof restoreAthleteAction>>);
    const restore = screen.getByRole('button', { name: /Restore Ada/ });
    await act(async () => {
      fireEvent.click(restore);
      fireEvent.submit(document.getElementById(restore.getAttribute('form')!) as HTMLFormElement);
    });
    expect(screen.getByText(ATHLETE_FORM_COPY.restoreFailed('Ada'))).toBeTruthy();

    // Now a warning about somebody else, without ever pressing Restore for them.
    vi.mocked(addAthleteAction).mockResolvedValueOnce({
      ok: false,
      error: null,
      duplicate: {
        match: { publicId: 'p-other', name: 'Bea', kind: PROFILE_KIND.kid, archived: true },
        atCap: false,
        folded: 'bea',
      },
    } as Awaited<ReturnType<typeof addAthleteAction>>);
    fireEvent.change(nameField(), { target: { value: 'Bea' } });
    await act(async () => {
      fireEvent.submit(screen.getAllByRole('button')[0]!.closest('form')!);
    });

    expect(screen.getByRole('button', { name: /Restore Bea/ })).toBeTruthy();
    expect(screen.queryByText(ATHLETE_FORM_COPY.restoreFailed('Bea'))).toBeNull();
  });

  it('the acknowledgement rides the SUBMITTER, so it cannot be stale', async () => {
    await warnWith(duplicateState());
    const add = screen.getByRole('button', { name: /Add another Ada/ }) as HTMLButtonElement;
    expect(add.name).toBe('acknowledgedDuplicate');
    expect(add.value).toBe('ada');
  });

  it("🔴 the form's DEFAULT submit never carries the acknowledgement", async () => {
    await warnWith(duplicateState());

    // 🔴 **This is the real invariant, and the guard it replaces was too narrow.** The default
    // button is the FIRST submit button in tree order, visible or not — so any implicit submission
    // (Enter on the name field, Enter on a RADIO, a soft keyboard's Go, an IME confirm) activates
    // it. The first version unmounted the primary submit, which promoted the callout's "Add
    // another" into that role; a reviewer probed Enter on a focused radio in Chromium and it
    // acknowledged. An `onKeyDown` guard on the name input could not cover the radio path.
    const form = screen.getByRole('group').closest('form')!;
    const submits = Array.from(
      form.querySelectorAll<HTMLButtonElement>('button[type="submit"]'),
    ).filter((b) => b.form === form);
    expect(submits.length).toBeGreaterThan(0);
    expect(submits[0]!.name).not.toBe('acknowledgedDuplicate');

    // …and it is inert to sight, screen readers and Tab, while still being the default.
    expect(submits[0]!.hidden).toBe(true);
    expect(submits[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(submits[0]!.tabIndex).toBe(-1);
    // And the acknowledging buttons are still reachable — they are just not the DEFAULT.
    expect(screen.getByRole('button', { name: /Add another Ada/ })).toBeTruthy();
  });

  it('…and with no duplicate showing there is no sentinel, just the visible primary', () => {
    renderForm();
    const submits = Array.from(
      document.querySelectorAll<HTMLButtonElement>('button[type="submit"]'),
    );
    expect(submits).toHaveLength(1);
    expect(submits[0]!.hidden).toBe(false);
    expect(submits[0]!.textContent).toBe(ATHLETE_FORM_COPY.add);
  });

  it('editing the name past the match dismisses the callout and restores the primary submit', async () => {
    await warnWith(duplicateState());
    expect(screen.queryByRole('group')).toBeTruthy();
    fireEvent.change(nameField(), { target: { value: 'Bea' } });
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByRole('button', { name: ATHLETE_FORM_COPY.add })).toBeTruthy();
  });

  it('mounts ONE polite region, EMPTY on a client mount — success is a redirect, never announced', () => {
    renderForm();
    // Success ends in `redirect(…)`, so this component is gone before a status could render. The one
    // line the region can hold is a refusal that ARRIVED before hydration while the parent's focus
    // was elsewhere (td-unhydrated-refusal D5), and a client mount never arrived with anything.
    // Mounted empty, because a region that mounts together with its text is never announced.
    const regions = document.querySelectorAll('[role="status"], [aria-live]');
    expect(regions).toHaveLength(1);
    expect(regions[0]!.getAttribute('role')).toBe('status');
    expect(regions[0]!.textContent).toBe('');
  });
});

/** An answer the test sends when it chooses, so it can act while the button says "Adding…". */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('AddAthleteForm — while an answer is on its way', () => {
  const region = () => screen.getByRole('status');
  const type = (value: string) => fireEvent.change(nameField(), { target: { value } });
  const twin = (archived: boolean): ActionState => ({
    ok: false,
    error: null,
    duplicate: {
      match: { publicId: 'p-match', name: 'Ada', kind: PROFILE_KIND.kid, archived },
      atCap: false,
      folded: foldName('Ada'),
    },
  });
  const kindRefused: ActionState = {
    ok: false,
    error: null,
    fieldErrors: { kind: [CHOOSE_KIND_MESSAGE] },
    typed: { name: 'Ada' },
  };

  const nameRefused: ActionState = {
    ok: false,
    error: null,
    fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
    typed: { name: ' ', kind: PROFILE_KIND.adult },
  };

  /** Submit Add, do `meanwhile` while it is pending, then answer. */
  const addAnswered = async (state: ActionState, meanwhile: () => void = () => {}) => {
    const add = deferred<ActionState>();
    vi.mocked(addAthleteAction).mockReturnValueOnce(add.promise);
    await act(async () => {
      fireEvent.submit(nameField().form!);
    });
    expect(region().textContent).toBe('');
    act(meanwhile);
    expect(region().textContent).toBe('');
    await act(async () => add.resolve(state));
  };

  // The fields are locked by then, so only a keyboard's late composition can still correct the name.
  it('a name corrected before its refusal arrives: the form says nothing was added, twice if twice', async () => {
    renderForm();
    type(' ');
    fireEvent.click(radios()[1]!);
    await addAnswered(nameRefused, () => type('Ada'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(region().textContent).toBe('Not added. Tap Add athlete again.');
    // The button it names is there, and is described by it.
    const add = screen.getByRole('button', { name: ATHLETE_FORM_COPY.add });
    expect(add.getAttribute('aria-describedby')).toBe(region().id);
    // A second one: `addAnswered` asserts the line goes while pending, so it is read again.
    // A new object, as every real answer is: the same one would only show the first line again.
    type(' ');
    await addAnswered({ ...nameRefused }, () => type('Ada'));
    expect(region().textContent).toBe(ATHLETE_FORM_COPY.notAddedTapAgain);
  });

  it('an error seen, then corrected: no line, because the error said it', async () => {
    renderForm();
    type('Ada');
    await addAnswered(kindRefused);
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(radios()[1]!);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(region().textContent).toBe('');
  });

  it('a name edited past a duplicate in flight: the line shows, and goes for good if the name comes back', async () => {
    renderForm();
    type('Ada');
    await addAnswered(twin(false), () => type('Ada B'));
    expect(region().textContent).toBe(ATHLETE_FORM_COPY.notAddedTapAgain);
    type('Ada');
    // The warning hides Add athlete, so the line may not name it.
    expect(screen.getByRole('group')).toBeTruthy();
    expect(region().textContent).toBe('');
    type('Ada B');
    expect(region().textContent).toBe('');
  });

  /** The archived match's warning, with its Restore tapped and not yet answered. */
  const restoreSent = async () => {
    renderForm();
    type('Ada');
    fireEvent.click(radios()[0]!);
    await addAnswered(twin(true));
    return resend();
  };
  const resend = async () => {
    const answer = deferred<ActionState>();
    vi.mocked(restoreAthleteAction).mockReturnValueOnce(answer.promise);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: ATHLETE_FORM_COPY.restoreMatch('Ada') }));
    });
    return answer;
  };
  const enabledSubmits = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('button[type="submit"]')).filter(
      (b) => !b.disabled,
    );

  it('while a Restore is sent the name is locked and nothing can be submitted; a failure unlocks it', async () => {
    const answer = await restoreSent();
    expect(nameField().readOnly).toBe(true);
    expect(nameField().disabled).toBe(false);
    // Kid was chosen: it stays as it was, and Adult can't be tapped.
    expect(radios().map((r) => r.disabled)).toEqual([false, true]);
    expect(enabledSubmits()).toEqual([]);
    expect(screen.getByRole('button', { name: RESTORING_LABEL })).toBeTruthy();
    // A keyboard's late composition can still land: plain Add comes back, and is disabled too.
    type('Ada B');
    expect(screen.getByRole('button', { name: ATHLETE_FORM_COPY.add })).toHaveProperty(
      'disabled',
      true,
    );
    type('Ada');
    await act(async () => answer.resolve({ ok: false, error: 'nope' }));
    expect(screen.getByRole('alert').textContent).toBe(ATHLETE_FORM_COPY.restoreFailed('Ada'));
    expect(nameField().readOnly).toBe(false);
    expect(radios().map((r) => r.disabled)).toEqual([false, false]);
    expect(enabledSubmits().length).toBeGreaterThan(0);

    // A retry takes the old failure down, so the same one again is a new alert.
    const again = await resend();
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => again.resolve({ ok: false, error: RATE_LIMITED }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Couldn’t restore Ada. Too many saves just now. Wait a moment and try again.',
    );
  });

  it('an answer with weights to check unlocks the name and the other choice, and offers no Restore', async () => {
    const answer = await restoreSent();
    expect(nameField().readOnly).toBe(true);
    const checkWeights = RESTORE_CHECK_WEIGHTS.map((w) => ({
      ...w,
      athletes: w.athletes.map((a) => ({ ...a, name: 'Ada', profilePublicId: 'p-match' })),
    })) as CheckProgramWeight[];
    await act(async () => answer.resolve({ ok: false, error: null, checkWeights }));
    expect(nameField().readOnly).toBe(false);
    expect(screen.queryByRole('button', { name: /Restor/ })).toBeNull();
    expect(
      screen.getByRole('button', { name: ATHLETE_FORM_COPY.addAnother('Ada') }),
    ).toHaveProperty('disabled', false);
    // Edited past the match, plain Add is back and can be used.
    type('Ada B');
    expect(screen.getByRole('button', { name: ATHLETE_FORM_COPY.add })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('after a Restore succeeds the lock holds until the athlete’s page opens', async () => {
    const answer = await restoreSent();
    await act(async () => answer.resolve({ ok: true, error: null, savedId: 'p-match' }));
    expect(routerReplace).toHaveBeenCalledWith(athletePath('p-match'));
    expect(nameField().readOnly).toBe(true);
    expect(enabledSubmits()).toEqual([]);
    expect(screen.getByRole('button', { name: RESTORING_LABEL })).toBeTruthy();
  });
});

/**
 * `td-unhydrated-refusal.md` — **a refusal (or a Restore) that ARRIVES before hydration.**
 *
 * Each case seeds `useActionState`'s FIRST state by action (`@/test/arrived-answer`), renders it
 * with `renderToString` (the HTML the browser receives from the native POST), and for the
 * hydration cases runs `hydrateRoot` over that HTML. A submit-driven test cannot reach any of this:
 * its first state is always the initial one.
 */
describe('AddAthleteForm — an answer that arrives before hydration (td-unhydrated-refusal)', () => {
  const ui = () => <AddAthleteForm clientId={CLIENT_ID} />;
  const SAVED_ID = '019826b4-0000-7000-8000-0000000000aa';
  /** What the parent typed: surrounding spaces kept, as the echo keeps them (D2). */
  const TYPED = ' Ada ';
  /** A Restore refusal's text, whose wording this file does not assert. */
  const NOPE = 'nope';

  const answer = (over: Partial<ActionState>): ActionState => ({ ok: false, error: null, ...over });
  const kindError = answer({
    fieldErrors: { kind: [CHOOSE_KIND_MESSAGE] },
    typed: { name: TYPED },
  });
  const duplicateAnswer = answer({
    duplicate: {
      match: { publicId: 'p-match', name: 'Ada', kind: PROFILE_KIND.kid, archived: false },
      atCap: false,
      folded: foldName(TYPED),
    },
    typed: { name: TYPED, kind: PROFILE_KIND.adult },
  });

  /** The server's HTML with `first` as the add form's first state (and `restore` as Restore's). */
  const arriveWith = (first: ActionState | null, restore?: ActionState) => {
    if (first) arrived.firstAnswers.set(addAthleteAction, first);
    if (restore) arrived.firstAnswers.set(restoreAthleteAction, restore);
    return arrived.serverRender(ui());
  };
  const inContainer = (c: HTMLElement) => ({
    nameField: () => c.querySelector<HTMLInputElement>('input[name="name"]')!,
    radios: () => Array.from(c.querySelectorAll<HTMLInputElement>('input[name="kind"]')),
    region: () => c.querySelector('[role="status"]')!,
    autofocused: () => Array.from(c.querySelectorAll('[autofocus]')),
  });

  describe('a Restore answered with weights to check (chunk 9 plan P10)', () => {
    const first = RESTORE_CHECK_WEIGHTS[0].athletes[0];
    const asked = answer({ checkWeights: [...RESTORE_CHECK_WEIGHTS] as CheckProgramWeight[] });
    const said = RESTORE_CHECK_COPY.stillArchived(first.name);
    const href = `${SETTINGS_PATH}#athlete-${first.profilePublicId}`;

    it('before hydration: says they are still archived, not that it failed, and links to them', () => {
      const { html, container } = arriveWith(null, asked);
      const block = within(container).getByRole('group', { name: said });
      expect(block.hasAttribute('autofocus')).toBe(true);
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(block.querySelector('a')!.getAttribute('href')).toBe(href);
      expect(container.textContent).not.toContain(ATHLETE_FORM_COPY.restoreFailedBeforeLoad);
      expect(block.querySelector('.text-destructive')).toBeNull();
    });

    it('at hydration with focus elsewhere: the polite line points at the block, and names no failure', async () => {
      const { container } = arriveWith(null, asked);
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(c.region().textContent).toBe(
        `${first.name} is still archived. Check the message above the form.`,
      );
      expect(within(container).getByRole('group', { name: said })).toBeTruthy();
    });

    it('a tap on Add keeps the block, the only way to the check, and drops the line', async () => {
      const { container } = arriveWith(null, asked);
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      const link = () => within(container).getByRole('group', { name: said }).querySelector('a')!;
      const add = deferred<ActionState>();
      vi.mocked(addAthleteAction).mockReturnValueOnce(add.promise);
      await act(async () => {
        fireEvent.submit(c.nameField().form!);
      });
      expect(link().getAttribute('href')).toBe(href);
      expect(c.region().textContent).toBe('');
      // Corrected on its way: the shared region must be free to say that nothing was added.
      fireEvent.click(c.radios()[1]!);
      await act(async () => add.resolve(kindError));
      expect(link().getAttribute('href')).toBe(href);
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notAddedTapAgain);
    });

    /** Add answered with an archived match while the block is up. */
    const thenMatched = async (publicId: string, name: string) => {
      const { container } = arriveWith(null, asked);
      const c = inContainer(container);
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      fireEvent.change(c.nameField(), { target: { value: name } });
      vi.mocked(addAthleteAction).mockResolvedValueOnce(
        answer({
          duplicate: {
            match: { publicId, name, kind: PROFILE_KIND.kid, archived: true },
            atCap: false,
            folded: foldName(name),
          },
        }),
      );
      await act(async () => {
        fireEvent.submit(c.nameField().form!);
      });
      return within(container);
    };

    it('the same athlete added: the warning says who matched, not the block’s words again', async () => {
      const page = await thenMatched(first.profilePublicId, first.name);
      expect(page.getAllByRole('group', { name: said })).toHaveLength(1);
      const warning = page.getByRole('group', {
        name: ATHLETE_FORM_COPY.duplicateArchived(first.name, PROFILE_KIND_LABELS.kid),
      });
      expect(warning.querySelector('a')!.getAttribute('href')).toBe(href);
      expect(page.queryByRole('button', { name: /^Restore/ })).toBeNull();
    });

    it('another athlete’s Restore: the block goes at that tap, not when it is answered', async () => {
      const page = await thenMatched('p-other', 'Bea');
      expect(page.getByRole('group', { name: said })).toBeTruthy();
      const restore = deferred<ActionState>();
      vi.mocked(restoreAthleteAction).mockReturnValueOnce(restore.promise);
      await act(async () => {
        fireEvent.click(page.getByRole('button', { name: ATHLETE_FORM_COPY.restoreMatch('Bea') }));
      });
      expect(page.queryByRole('group', { name: said })).toBeNull();
      await act(async () => restore.resolve(answer({ error: NOPE })));
      expect(page.queryByRole('group', { name: said })).toBeNull();
    });
  });

  describe('the server render', () => {
    it('a DUPLICATE: the typed name, the checked kind, the callout, autofocus on the callout', () => {
      const { html, container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      // 🔴 The defect: the island mounted blank, so `foldName('')` never matched and the callout
      // never showed. Seeded from the echo, all three are back.
      expect(c.nameField().value).toBe(TYPED);
      expect(c.radios().map((r) => r.checked)).toEqual([false, true]);
      const callout = container.querySelector('[role="group"]')!;
      expect(callout.textContent).toContain(
        ATHLETE_FORM_COPY.duplicateLive('Ada', PROFILE_KIND_LABELS[PROFILE_KIND.kid]),
      );
      // Exactly ONE `autofocus`, and it is D4's target: the callout.
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([callout]);
      // The callout's acknowledgement is there before any script runs.
      expect(
        container.querySelector<HTMLButtonElement>('button[name="acknowledgedDuplicate"]')?.value,
      ).toBe(foldName(TYPED));
    });

    it('a KIND error: the typed name kept, nothing checked, autofocus on the first radio', () => {
      const { html, container } = arriveWith(kindError);
      const c = inContainer(container);
      expect(c.nameField().value).toBe(TYPED);
      expect(c.radios().some((r) => r.checked)).toBe(false);
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([c.radios()[0]]);
    });

    it('a NAME error: the kind stays checked, autofocus on the name field', () => {
      const { html, container } = arriveWith(
        answer({
          fieldErrors: { name: ['Enter a name.'] },
          typed: { name: '   ', kind: PROFILE_KIND.kid },
        }),
      );
      const c = inContainer(container);
      expect(c.nameField().value).toBe('   ');
      expect(c.radios().map((r) => r.checked)).toEqual([true, false]);
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(c.autofocused()).toEqual([c.nameField()]);
    });

    it('a FULL household: the line autofocused in its wrapper, the typing kept', () => {
      const { html, container } = arriveWith(
        answer({ error: HOUSEHOLD_FULL, typed: { name: TYPED, kind: PROFILE_KIND.kid } }),
      );
      const c = inContainer(container);
      const alert = container.querySelector('[role="alert"]')!;
      expect(alert.textContent).toBe(HOUSEHOLD_FULL);
      expect(arrived.autofocusCount(html)).toBe(1);
      // The WRAPPER (focusable, `tabIndex=-1`), not the bare `<p>`.
      expect(c.autofocused()).toEqual([alert.parentElement]);
      expect(alert.parentElement?.getAttribute('tabindex')).toBe('-1');
      // Named by its refusal: an alert in the page as it loads does not fire, so focus on a nameless
      // wrapper would be heard as nothing (round 1, Codex P1-3).
      expect(within(container).getByRole('group', { name: HOUSEHOLD_FULL })).toBe(
        alert.parentElement,
      );
      expect(c.nameField().value).toBe(TYPED);
    });

    it('a client mount carries NO autofocus anywhere', () => {
      const { html } = arriveWith(null);
      expect(arrived.autofocusCount(html)).toBe(0);
    });

    it('D6: a Restore that SUCCEEDED replaces the form with the line and a link to the athlete', () => {
      const { html, container } = arriveWith(null, { ok: true, error: null, savedId: SAVED_ID });
      expect(container.textContent).toContain(ATHLETE_FORM_COPY.restoredBeforeLoad);
      const link = container.querySelector('a')!;
      expect(link.getAttribute('href')).toBe(athletePath(SAVED_ID));
      expect(link.textContent).toBe(ATHLETE_FORM_COPY.openRestored);
      // INSTEAD of the form: a late `replace` at hydration then strands nothing.
      expect(container.querySelector('form')).toBeNull();
      expect(arrived.autofocusCount(html)).toBe(1);
      expect(container.querySelector('[autofocus]')?.textContent).toBe(
        ATHLETE_FORM_COPY.restoredBeforeLoad,
      );
    });

    it('D6: a Restore that FAILED says so above the form, with the route that still works', () => {
      const { html, container } = arriveWith(null, { ok: false, error: NOPE });
      const block = container.querySelector('[autofocus]')!;
      expect(block.textContent).toContain(ATHLETE_FORM_COPY.restoreFailedBeforeLoad);
      const link = block.querySelector('a')!;
      expect(link.getAttribute('href')).toBe(SETTINGS_PATH);
      expect(link.textContent).toBe(SETTINGS_COPY.heading);
      // The sentence names the screen the link under it opens, in that link's own words.
      expect(ATHLETE_FORM_COPY.restoreFailedBeforeLoad).toContain(`from ${SETTINGS_COPY.heading}.`);
      // Named from its own sentence, as `Callout` is, so focusing it is heard (round 1, Codex P1-3).
      expect(
        within(container).getByRole('group', { name: ATHLETE_FORM_COPY.restoreFailedBeforeLoad }),
      ).toBe(block);
      // ABOVE the form, which is still there to use.
      const form = container.querySelector('form')!;
      expect(block.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(arrived.autofocusCount(html)).toBe(1);
    });
  });

  describe('hydration', () => {
    it('focus already in the name field: it stays, and the region says the form was not saved', async () => {
      const { container } = arriveWith(kindError);
      const c = inContainer(container);
      c.nameField().focus();
      const errors = await arrived.hydrate(container, ui());
      expect(errors).toEqual([]);
      // 🔴 Before D5 the `[state]` effect moved focus to the first radio here, out of the field the
      // parent was already typing in.
      expect(document.activeElement).toBe(c.nameField());
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);
    });

    it('focus on <body> (autofocus did not take): focus lands on the target, the region stays empty', async () => {
      const { container } = arriveWith(kindError);
      const c = inContainer(container);
      expect(document.activeElement).toBe(document.body);
      const errors = await arrived.hydrate(container, ui());
      expect(errors).toEqual([]);
      expect(document.activeElement).toBe(c.radios()[0]);
      expect(c.region().textContent).toBe('');
    });

    it('D7: text typed BEFORE hydration reaches state, so the callout follows it', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      expect(container.querySelector('[role="group"]')).not.toBeNull();
      // The callout's own advice ("Add an initial…"), taken before the page loaded.
      c.nameField().value = 'Ada B';
      const errors = await arrived.hydrate(container, ui());
      // The callout is a `div` carrying `autofocus`: jsdom's mismatch, and nothing else.
      arrived.expectOnlyJsdomAutofocusMismatch(errors);
      // In state, so the derived duplicate no longer matches and the callout goes; and a re-render
      // (choosing a kind) leaves the field holding what was typed rather than the echo.
      expect(container.querySelector('[role="group"]')).toBeNull();
      act(() => c.radios()[0]!.click());
      expect(c.nameField().value).toBe('Ada B');
    });

    it('name edited past the duplicate and Add another focused, before load: the field takes focus, once the warning has gone', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().value = 'Ada B';
      container.querySelector<HTMLButtonElement>('[role="group"] button')!.focus();
      const describedAtFocus: (string | null)[] = [];
      c.nameField().addEventListener('focus', () =>
        describedAtFocus.push(c.nameField().getAttribute('aria-describedby')),
      );
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(document.activeElement).toBe(c.nameField());
      // At the moment of focus the field is no longer described by the warning.
      expect(describedAtFocus).toHaveLength(1);
      expect(describedAtFocus[0] ?? '').not.toContain('duplicate');
      expect(c.region().textContent).toBe('');
    });

    it('a kind error, and a kind chosen before load with focus on it: the line never points at the cleared error', async () => {
      const { container } = arriveWith(kindError);
      const c = inContainer(container);
      const chosen = c.radios()[1]!;
      chosen.checked = true;
      chosen.focus();
      const errors = await arrived.hydrate(container, ui());
      expect(errors).toEqual([]);
      expect(document.activeElement).toBe(chosen);
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(c.region().textContent).toBe('');
    });

    describe('a kind chosen before load, after a kind error', () => {
      const NAME_MESSAGE = 'Enter a name.';
      const bothWrong = answer({
        fieldErrors: { kind: [CHOOSE_KIND_MESSAGE], name: [NAME_MESSAGE] },
        typed: { name: '   ' },
      });

      /** Adult chosen, then `focusOn` focused (`null`: nothing is, as after a tap on iOS). */
      const chooseAdultThenHydrate = async (
        first: ActionState,
        focusOn: 'kid' | null,
        { retyped, element = ui() }: { retyped?: string; element?: ReactElement } = {},
      ) => {
        const { container } = arriveWith(first);
        const c = inContainer(container);
        c.radios()[1]!.checked = true;
        if (retyped !== undefined) c.nameField().value = retyped;
        if (focusOn === 'kid') c.radios()[0]!.focus();
        const focused: EventTarget[] = [];
        container.addEventListener('focusin', (e) => focused.push(e.target!));
        expect(await arrived.hydrate(container, element)).toEqual([]);
        // The choice reached state, which drives `defaultChecked` (`checked` was set above, by hand).
        expect(c.radios().map((r) => r.defaultChecked)).toEqual([false, true]);
        return { ...c, container, focused };
      };
      const alerts = (container: HTMLElement) =>
        Array.from(container.querySelectorAll('[role="alert"]')).map((a) => a.textContent);

      it.each([
        ['', () => ui()],
        [' (StrictMode)', () => <StrictMode>{ui()}</StrictMode>],
      ])('nothing focused: focus is not moved, and nothing is said%s', async (_mode, element) => {
        const c = await chooseAdultThenHydrate(kindError, null, { element: element() });
        // Before: the first radio, "Kid, not checked", for an error the choice had cleared.
        expect(c.focused).toEqual([]);
        expect(document.activeElement).toBe(document.body);
        expect(alerts(c.container)).toEqual([]);
        expect(c.region().textContent).toBe('');
      });

      it('focus left on the other radio: it stays, and nothing is said', async () => {
        const c = await chooseAdultThenHydrate(kindError, 'kid');
        expect(c.focused).toEqual([]);
        expect(document.activeElement).toBe(c.radios()[0]);
        expect(c.region().textContent).toBe('');
      });

      it('the name is wrong too, nothing focused: the name field takes focus', async () => {
        const c = await chooseAdultThenHydrate(bothWrong, null);
        expect(c.focused).toEqual([c.nameField()]);
        expect(alerts(c.container)).toEqual([NAME_MESSAGE]);
        expect(c.region().textContent).toBe('');
      });

      it('the name is wrong too, focus on a radio: it stays, and the line points at the name error', async () => {
        const c = await chooseAdultThenHydrate(bothWrong, 'kid');
        expect(c.focused).toEqual([]);
        expect(alerts(c.container)).toEqual([NAME_MESSAGE]);
        expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);
      });

      it.each([null, 'kid'] as const)(
        'the name was wrong too but is retyped (focus: %s): focus is not moved, and nothing is said',
        async (focusOn) => {
          const c = await chooseAdultThenHydrate(bothWrong, focusOn, { retyped: 'Ada' });
          expect(c.focused).toEqual([]);
          expect(c.nameField().value).toBe('Ada');
          expect(c.region().textContent).toBe('');
        },
      );
    });

    it('a DUPLICATE with focus in the name field: the line shows, and goes with the warning', async () => {
      const { container } = arriveWith(duplicateAnswer);
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      expect(document.activeElement).toBe(c.nameField());
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);

      fireEvent.change(c.nameField(), { target: { value: 'Ada B' } });
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(c.region().textContent).toBe('');
    });

    // Each reason keeps the line up by itself (`reasonShown`). Without its term the line would go,
    // while the message it points at is still on the form.
    it.each([
      [
        'a FULL household',
        answer({ error: HOUSEHOLD_FULL, typed: { name: TYPED, kind: PROFILE_KIND.kid } }),
        arrived.expectOnlyJsdomAutofocusMismatch,
        HOUSEHOLD_FULL,
      ],
    ])(
      '%s with focus on a radio: the line shows, and stays through an edit, as its reason does',
      async (_what, first, expectErrors, reason) => {
        const { container } = arriveWith(first);
        const c = inContainer(container);
        c.radios()[0]!.focus();
        expectErrors(await arrived.hydrate(container, ui()));
        expect(document.activeElement).toBe(c.radios()[0]);
        expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);

        fireEvent.change(c.nameField(), { target: { value: 'Ada B' } });
        expect(container.querySelector('[role="alert"]')?.textContent).toBe(reason);
        expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notSavedCheckMessage);
      },
    );

    const nameError = answer({
      fieldErrors: { name: [NAME_REQUIRED_MESSAGE] },
      typed: { name: '   ', kind: PROFILE_KIND.kid },
    });

    it('a NAME error with focus on a radio: the line and the error stay until the name is corrected, and go together', async () => {
      const { container } = arriveWith(nameError);
      const c = inContainer(container);
      c.radios()[0]!.focus();
      expect(await arrived.hydrate(container, ui())).toEqual([]);
      const shown = () => [
        container.querySelector('[role="alert"]')?.textContent ?? '',
        c.region().textContent,
      ];
      const both = [NAME_REQUIRED_MESSAGE, ATHLETE_FORM_COPY.notSavedCheckMessage];
      expect(document.activeElement).toBe(c.radios()[0]);
      expect(shown()).toEqual(both);
      // The spaces deleted: a different value, and still no name.
      fireEvent.change(c.nameField(), { target: { value: '' } });
      expect(shown()).toEqual(both);
      fireEvent.change(c.nameField(), { target: { value: 'Ada B' } });
      expect(shown()).toEqual(['', '']);
    });

    it('a NAME error corrected before load, nothing focused: focus is not moved, and nothing is said', async () => {
      const { container } = arriveWith(nameError);
      const c = inContainer(container);
      c.nameField().value = 'Ada';
      const focused: EventTarget[] = [];
      container.addEventListener('focusin', (e) => focused.push(e.target!));
      expect(await arrived.hydrate(container, ui())).toEqual([]);
      expect(focused).toEqual([]);
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(c.region().textContent).toBe('');
    });

    it('D6 failure with focus elsewhere: the polite line points at the block, and does not repeat it', async () => {
      const { container } = arriveWith(null, { ok: false, error: NOPE });
      const c = inContainer(container);
      c.nameField().focus();
      const errors = await arrived.hydrate(container, ui());
      arrived.expectOnlyJsdomAutofocusMismatch(errors);
      expect(document.activeElement).toBe(c.nameField());
      expect(c.region().textContent).toBe(ATHLETE_FORM_COPY.notRestoredCheckMessage);
      expect(
        within(container).getByRole('group', { name: ATHLETE_FORM_COPY.restoreFailedBeforeLoad }),
      ).toBeTruthy();
    });

    it('D6 failure from the rate limit: the block says so, and to wait first', () => {
      const { container } = arriveWith(null, { ok: false, error: RATE_LIMITED });
      const block = within(container).getByRole('group', {
        name: ATHLETE_FORM_COPY.restoreLimitedBeforeLoad,
      });
      expect(block.textContent).toContain('Too many saves just now. Wait a moment, then');
      expect(block.textContent).not.toContain(ATHLETE_FORM_COPY.restoreFailedBeforeLoad);
    });

    it('D6 failure: the block and its line go when Add is tapped, and stay gone after the answer', async () => {
      const { container } = arriveWith(null, { ok: false, error: NOPE });
      const c = inContainer(container);
      c.nameField().focus();
      arrived.expectOnlyJsdomAutofocusMismatch(await arrived.hydrate(container, ui()));
      const block = () =>
        within(container).queryByRole('group', { name: ATHLETE_FORM_COPY.restoreFailedBeforeLoad });
      expect(block()).toBeTruthy();
      const add = deferred<ActionState>();
      vi.mocked(addAthleteAction).mockReturnValueOnce(add.promise);
      await act(async () => {
        fireEvent.submit(c.nameField().form!);
      });
      expect(block()).toBeNull();
      expect(c.region().textContent).toBe('');
      await act(async () => add.resolve(kindError));
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(CHOOSE_KIND_MESSAGE);
      expect(block()).toBeNull();
      expect(c.region().textContent).toBe('');
    });

    /**
     * 🔴 **The branch the region does not cover** (round 1, Codex P1-3). With focus on `<body>`,
     * `settle` focuses the target and leaves the region empty, so the target's own name is the only
     * thing a screen reader can say.
     */
    it('D6 failure with focus on <body>: focus lands on the block, which is named by the failure', async () => {
      const { container } = arriveWith(null, { ok: false, error: NOPE });
      const c = inContainer(container);
      expect(document.activeElement).toBe(document.body);
      const errors = await arrived.hydrate(container, ui());
      arrived.expectOnlyJsdomAutofocusMismatch(errors);
      expect(document.activeElement).toBe(
        within(container).getByRole('group', { name: ATHLETE_FORM_COPY.restoreFailedBeforeLoad }),
      );
      expect(c.region().textContent).toBe('');
    });

    it('a FULL household with focus on <body>: the named wrapper takes focus; a later answer drops the name', async () => {
      const { container } = arriveWith(
        answer({ error: HOUSEHOLD_FULL, typed: { name: TYPED, kind: PROFILE_KIND.kid } }),
      );
      const c = inContainer(container);
      const errors = await arrived.hydrate(container, ui());
      arrived.expectOnlyJsdomAutofocusMismatch(errors);
      const wrapper = within(container).getByRole('group', { name: HOUSEHOLD_FULL });
      expect(document.activeElement).toBe(wrapper);
      expect(c.region().textContent).toBe('');

      // A hydrated answer INSERTS its alert, which fires: named as well, the reason would be read
      // twice. So the wrapper is a plain focus target again.
      vi.mocked(addAthleteAction).mockResolvedValue({
        ok: false,
        error: RATE_LIMITED,
      } as Awaited<ReturnType<typeof addAthleteAction>>);
      await act(async () => {
        fireEvent.submit(c.nameField().form!);
      });
      vi.mocked(addAthleteAction).mockReset();
      const alert = container.querySelector('[role="alert"]')!;
      expect(alert.textContent).toBe(RATE_LIMITED);
      expect(alert.parentElement?.hasAttribute('role')).toBe(false);
      expect(alert.parentElement?.hasAttribute('aria-labelledby')).toBe(false);
      expect(document.activeElement).toBe(alert.parentElement);
    });
  });
});
