// @vitest-environment jsdom
import type { SetupActions, SetupResult } from '@mat-plan/shared';
import { SETUP_RESULTS } from '@mat-plan/shared/program/fixtures/pending';
import {
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  HOUSEHOLD_DEFAULT_NAME,
  HOUSEHOLD_NAME_MAX,
  SETUP_PUBLIC_REFUSAL,
} from '@mat-plan/shared/values';
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
// The rest of the module is real: Next's own test for an action its server no longer knows.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ replace }),
}));
const fullLoad = vi.fn();
vi.mock('./full-load', () => ({ fullLoad: (path: string) => fullLoad(path) }));

import { ADD_ATHLETE_PATH, APP_HOME_PATH, MAIN_CONTENT_ID, PRIVACY_PATH } from '@/lib/constants';

import { DOUBLE_TAP_MS } from '@/components/ui/use-attempt';
import { hydrate, reset as resetHydrated, serverRender } from '@/test/arrived-answer';

import { ONBOARDING_COPY } from './onboarding-copy';
import { CREATE_TRANSITION, SetupScreen, setupOutcome } from './setup-screen';

/**
 * COMPONENT TIER for the setup screen (lane O's plan § O-6): one case per row of its results table,
 * each with its focus target, plus the double tap, a lost response and the privacy lines. What jsdom
 * cannot see (layout, contrast, 44px targets, 360px, dark, 200% text) is `e2e/onboarding.a11y.spec.ts`'s.
 */

const COPY = ONBOARDING_COPY.setup;
const FIRST_ID = '019826b4-0000-7000-8000-000000022001';
const SECOND_ID = '019826b4-0000-7000-8000-000000022002';

afterEach(() => {
  cleanup();
  replace.mockClear();
  fullLoad.mockClear();
});

/** A deferred answer, so a test can tap again while the first request is in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mount(answer: SetupActions['setupHousehold']) {
  const setupHousehold = vi.fn(answer);
  const actions: SetupActions = { setupHousehold };
  const view = render(<SetupScreen clientId={FIRST_ID} actions={actions} />);
  return { setupHousehold, actions, view };
}

const field = () => screen.getByRole('textbox', { name: COPY.nameLabel });
const submit = () => screen.getByRole('button', { name: COPY.create });
const STATEMENT = AUDIENCE_STATEMENT_WORDING[CURRENT_AUDIENCE_STATEMENT_VERSION].text;
// By its exact name: the hint under the box is a description, never part of what is ticked.
const box = () => screen.getByRole<HTMLInputElement>('checkbox', { name: STATEMENT });
/** What the parent does: tick the statement if it is not ticked yet, then Create. */
const send = () => {
  if (!box().checked) fireEvent.click(box());
  fireEvent.click(submit());
};
/** `send`, with the answer, its render and its focus move all done on return. */
const sendAndSettle = async () => {
  if (!box().checked) fireEvent.click(box());
  await act(async () => {
    fireEvent.click(submit());
  });
};
const answering = (result: SetupResult) => () => Promise.resolve(result);
const describedBy = (el: HTMLElement) =>
  (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent);

/** The failure's box, named by its message; the message alone is also in the live region at times. */
const callout = (text: string = COPY.retry) => screen.getByRole('group', { name: text });
const findCallout = (text: string = COPY.retry) => screen.findByRole('group', { name: text });
const spoken = () => screen.getByRole('status').textContent;

describe('SetupScreen', () => {
  it('shows the heading, what comes next, the privacy notice, the name and the statement, in that order', () => {
    const { view } = mount(answering(SETUP_RESULTS.created));
    expect(screen.getByRole('heading', { level: 1 })).toHaveProperty('textContent', COPY.heading);
    const privacy = screen.getByRole('region', { name: COPY.privacyHeading });
    expect(privacy.querySelector('h2')?.textContent).toBe(COPY.privacyHeading);
    const text = view.container.textContent ?? '';
    const order = [
      COPY.next,
      COPY.privacyHeading,
      ...COPY.privacy,
      COPY.nameLabel,
      STATEMENT,
      COPY.statementHint,
      COPY.create,
    ].map((s) => text.indexOf(s));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // One list of the four facts, so a screen reader hears how many there are.
    const list = within(privacy).getByRole('list');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([...COPY.privacy]);
    const link = screen.getByRole('link', { name: COPY.privacyLink });
    expect(link.getAttribute('href')).toBe(PRIVACY_PATH);
    // A new tab, and it says so: leaving this one would drop the typed name and the tick.
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.textContent).toMatch(/new tab/);
  });

  it('the privacy lines say weigh-ins and everyone on a signed-in phone, and never that only the group can see', () => {
    const lines = COPY.privacy.join(' ').toLowerCase();
    expect(lines).toContain('weigh-ins');
    expect(lines).toContain('the app’s copy of the address you were invited at');
    expect(lines).toContain('everyone using a phone signed in to this group');
    expect(lines).not.toMatch(/only (your|the) (household|group)/);
  });

  it('the Clerk line names what the notice says Google gives Clerk, and nothing the app does not store', () => {
    const [stored] = COPY.privacy;
    expect(stored).toContain(
      'your email address, name and profile picture from your Google account',
    );
    // The notice's "A workout moved to another day": the move, and a reason only if one is picked.
    expect(stored).toContain(
      'If a workout is moved to another day, the app keeps the move, and the reason if one is picked.',
    );
    // The app's own record, said apart from what Clerk keeps.
    expect(stored).toContain('The app also keeps which version of the statement below you ticked');
  });

  it('prefills the name with the default, caps it at the schema limit, and describes it', () => {
    mount(answering(SETUP_RESULTS.created));
    const input = field();
    expect(input).toHaveProperty('value', HOUSEHOLD_DEFAULT_NAME);
    // jsdom ignores maxLength when typing, so the attribute is what is asserted.
    expect(input.getAttribute('maxlength')).toBe(String(HOUSEHOLD_NAME_MAX));
    expect(input.getAttribute('autocapitalize')).toBe('words');
    expect(input.getAttribute('spellcheck')).toBe('false');
    // Enter submits this form, so the phone's key says so.
    expect(input.getAttribute('enterkeyhint')).toBe('go');
    expect(describedBy(input)).toContain(COPY.nameHint);
  });

  it('Create never fades its opacity: served disabled, it steps to full at hydration (4.36:1 mid-fade)', () => {
    mount(answering(SETUP_RESULTS.created));
    const classes = submit().className.split(/\s+/);
    expect(classes).toContain(CREATE_TRANSITION);
    expect(classes).not.toContain('transition-all');
    expect(CREATE_TRANSITION).not.toMatch(/opacity|\ball\b/);
  });

  it('posts nowhere before hydration: method post, no action, so the name never lands in a URL', () => {
    const { view } = mount(answering(SETUP_RESULTS.created));
    const form = view.container.querySelector('form')!;
    expect(form.getAttribute('method')).toBe('post');
    expect(form.hasAttribute('action')).toBe(false);
  });

  it('a new household goes on to Add an athlete, sending the trimmed name, the clientId and the ticked version', async () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.created));
    fireEvent.change(field(), { target: { value: '  The Smiths  ' } });
    send();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(ADD_ATHLETE_PATH));
    expect(setupHousehold).toHaveBeenCalledWith({
      clientId: FIRST_ID,
      name: 'The Smiths',
      audienceStatement: 'v1',
    });
    // Still pending: the button must not read ready while the page changes.
    expect(screen.getByRole('button', { name: COPY.creating }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('a member calling again goes home, never to Add an athlete (no duplicate athlete)', async () => {
    mount(answering(SETUP_RESULTS.existing));
    send();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(APP_HOME_PATH));
    expect(replace).not.toHaveBeenCalledWith(ADD_ATHLETE_PATH);
  });

  it('routes any ok by existed alone, so the reserved joined field changes nothing', () => {
    expect(setupOutcome({ ok: true, existed: false, joined: true })).toEqual({
      kind: 'route',
      to: ADD_ATHLETE_PATH,
    });
  });

  it('not linked is a full load home, where the page says no household and offers Sign out', async () => {
    mount(answering(SETUP_RESULTS.notLinked));
    send();
    await waitFor(() => expect(fullLoad).toHaveBeenCalledWith(APP_HOME_PATH));
    expect(replace).not.toHaveBeenCalled();
  });

  it('not found is a full load, and the button stays pending so that clientId is never sent again', async () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.notFound));
    send();
    await waitFor(() => expect(fullLoad).toHaveBeenCalledWith(APP_HOME_PATH));
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY.creating }));
    await act(async () => {});
    expect(setupHousehold).toHaveBeenCalledTimes(1);
  });

  it('after not found, a remount sends the clientId it was given, not the refused one', async () => {
    // The full load renders the page afresh with a new id; a remount is that page's screen.
    const { setupHousehold, actions, view } = mount(answering(SETUP_RESULTS.notFound));
    send();
    await waitFor(() => expect(fullLoad).toHaveBeenCalled());
    view.rerender(<SetupScreen key={SECOND_ID} clientId={SECOND_ID} actions={actions} />);
    send();
    await waitFor(() => expect(setupHousehold).toHaveBeenCalledTimes(2));
    const [first, second] = setupHousehold.mock.calls.map(([input]) => input.clientId);
    expect(first).toBe(FIRST_ID);
    expect(second).toBe(SECOND_ID);
    expect(second).not.toBe(first);
  });

  it('invalid says why under the field and focuses it', async () => {
    mount(answering({ ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid }));
    send();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(COPY.nameInvalid);
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toContain(alert.id);
    expect(replace).not.toHaveBeenCalled();
  });

  it('an empty or blank name is refused here, with no call', async () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.created));
    fireEvent.change(field(), { target: { value: '   ' } });
    send();
    expect((await screen.findByRole('alert')).textContent).toBe(COPY.nameInvalid);
    expect(document.activeElement).toBe(field());
    expect(setupHousehold).not.toHaveBeenCalled();
  });

  it('focuses the retry callout even when the next frame comes before the callout renders', async () => {
    // A frame callback that runs at once is the worst case of a loaded machine: before React has
    // rendered the callout. Focus has to wait for the callout itself, not for a frame.
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      run(0);
      return 0;
    });
    try {
      mount(() => Promise.resolve(SETUP_RESULTS.retry));
      fireEvent.change(field(), { target: { value: 'Home team' } });
      await sendAndSettle();
      expect(document.activeElement).toBe(callout());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a second retry in a row moves focus back to the callout', async () => {
    mount(() => Promise.resolve(SETUP_RESULTS.retry));
    fireEvent.change(field(), { target: { value: 'Home team' } });
    await sendAndSettle();
    expect(document.activeElement).toBe(callout());
    field().focus();
    await sendAndSettle();
    expect(document.activeElement).toBe(callout(COPY.retryAgain(2)));
  });

  it('retry shows the callout, focuses it, keeps the name, and resends the same clientId', async () => {
    let answer: SetupResult = SETUP_RESULTS.retry;
    const { setupHousehold } = mount(() => Promise.resolve(answer));
    fireEvent.change(field(), { target: { value: 'Home team' } });
    await sendAndSettle();
    const shown = callout();
    expect(document.activeElement).toBe(shown);
    expect(shown.getAttribute('tabindex')).toBe('-1');
    expect(field()).toHaveProperty('value', 'Home team');
    expect(submit().hasAttribute('aria-disabled')).toBe(false);

    answer = SETUP_RESULTS.created;
    send();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(ADD_ATHLETE_PATH));
    expect(setupHousehold.mock.calls.map(([input]) => input.clientId)).toEqual([
      FIRST_ID,
      FIRST_ID,
    ]);
    expect(screen.queryByText(COPY.retry)).toBeNull();
  });

  it('a rejected action (a lost response) behaves as retry, and does not say it failed', async () => {
    mount(() => Promise.reject(new Error('network')));
    await sendAndSettle();
    expect(document.activeElement).toBe(callout(COPY.unsure(1)));
    expect(replace).not.toHaveBeenCalled();
  });

  it('an unknown reason word behaves as retry (the result is typed, not parsed)', () => {
    expect(setupOutcome({ ok: false, reason: 'teapot' } as unknown as SetupResult)).toEqual({
      kind: 'retry',
    });
  });

  it('a double tap sends one request', async () => {
    const pending = deferred<SetupResult>();
    const { setupHousehold } = mount(() => pending.promise);
    fireEvent.click(box());
    const button = submit();
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.submit(button.closest('form')!);
    expect(setupHousehold).toHaveBeenCalledTimes(1);
    pending.resolve(SETUP_RESULTS.created);
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  });
});

describe('SetupScreen — a save that fails', () => {
  /** Answers each send in turn, when the test says so. */
  function held() {
    const sends: ReturnType<typeof deferred<SetupResult>>[] = [];
    const view = mount(() => {
      const next = deferred<SetupResult>();
      sends.push(next);
      return next.promise;
    });
    const answer = (result: SetupResult = SETUP_RESULTS.retry) =>
      act(async () => sends.at(-1)!.resolve(result));
    return { ...view, answer };
  }

  it('moves focus to the message when nothing has moved, and speaks nothing', async () => {
    const { answer } = held();
    fireEvent.click(box());
    submit().focus();
    send();
    await answer();
    expect(document.activeElement).toBe(callout());
    expect(spoken()).toBe('');
  });

  it('moves focus from the page’s main, where a tap on blank page after the send leaves it', async () => {
    const main = document.createElement('main');
    main.id = MAIN_CONTENT_ID;
    main.tabIndex = -1;
    document.body.append(main);
    try {
      const { answer } = held();
      send();
      main.focus();
      await answer();
      expect(document.activeElement).toBe(callout());
    } finally {
      main.remove();
    }
  });

  it('moves focus from the name field when the form was sent from there, unedited', async () => {
    const { answer } = held();
    fireEvent.click(box());
    field().focus();
    fireEvent.submit(field().closest('form')!);
    await answer();
    expect(document.activeElement).toBe(callout());
  });

  it('moves focus when closing the keyboard has left it on the body', async () => {
    const { answer } = held();
    fireEvent.click(box());
    field().focus();
    fireEvent.submit(field().closest('form')!);
    field().blur();
    await answer();
    expect(document.activeElement).toBe(callout());
  });

  it('shows and focuses the message in one step, so no keystroke lands in between', async () => {
    const pending = deferred<SetupResult>();
    mount(() => pending.promise);
    send();
    // Outside `act`, React renders on its own schedule, as in a browser: a few microtasks are
    // enough for the answer to arrive and not for a scheduled render.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    try {
      pending.resolve(SETUP_RESULTS.retry);
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
      expect(document.activeElement).toBe(callout());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** Records each `scrollIntoView` with its element (jsdom has none), and puts Create at `top`. */
  function watchScroll(createAt: { top: number; bottom: number }) {
    const calls: [Element, unknown][] = [];
    Element.prototype.scrollIntoView = function (this: Element, arg?: unknown) {
      calls.push([this, arg]);
    };
    submit().getBoundingClientRect = () => createAt as DOMRect;
    return calls;
  }
  const ON_SCREEN = { top: window.innerHeight - 44, bottom: window.innerHeight };
  const NEAREST = { block: 'nearest' };
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('scrolls only as far as the message needs when focus moves to it', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    const focused = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      send();
      await answer();
      expect(focused).toHaveBeenLastCalledWith({ preventScroll: true });
      expect(calls).toEqual([[callout(), NEAREST]]);
    } finally {
      focused.mockRestore();
    }
  });

  it('after a changed tick, scrolls to the message without moving focus', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    send();
    fireEvent.click(box());
    await answer();
    expect(document.activeElement).toBe(document.body);
    expect(calls).toEqual([[callout(), NEAREST]]);
    expect(screen.queryByText(COPY.retryAtName)).toBeNull();
  });

  it('scrolls to what has focus last, so the message never pushes it off screen', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    box().getBoundingClientRect = () => ({ top: 0, bottom: window.innerHeight }) as DOMRect;
    send();
    box().focus();
    fireEvent.click(box());
    await answer();
    expect(document.activeElement).toBe(box());
    expect(calls).toEqual([
      [callout(), NEAREST],
      [box(), NEAREST],
    ]);
  });

  it.each([
    ['above the screen', { top: -44, bottom: -20 }],
    ['partly above it', { top: -20, bottom: 24 }],
    ['partly below it', { top: window.innerHeight - 20, bottom: window.innerHeight + 24 }],
  ])('with what has focus %s, scrolls to the message and does not scroll back', async (_w, at) => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    const link = screen.getByRole('link', { name: COPY.privacyLink });
    link.getBoundingClientRect = () => at as DOMRect;
    send();
    link.focus();
    await answer();
    expect(document.activeElement).toBe(link);
    expect(calls).toEqual([[callout(), NEAREST]]);
  });

  it.each([
    ['above', { top: -0.4, bottom: 43.6 }],
    ['below', { top: window.innerHeight - 43.6, bottom: window.innerHeight + 0.4 }],
  ])('a fraction of a pixel off the screen, %s, still counts as on it', async (_w, at) => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    const link = screen.getByRole('link', { name: COPY.privacyLink });
    link.getBoundingClientRect = () => at as DOMRect;
    send();
    link.focus();
    await answer();
    expect(calls).toEqual([
      [callout(), NEAREST],
      [link, NEAREST],
    ]);
  });

  it('keeps what has focus below Create in view, though the message pushes it off screen', async () => {
    // As the page's Sign out, under this form.
    const below = document.createElement('button');
    document.body.append(below);
    try {
      const { answer } = held();
      const calls = watchScroll(ON_SCREEN);
      below.getBoundingClientRect = () => {
        const pushed = screen.queryByRole('group', { name: COPY.retry }) ? 80 : 0;
        return {
          top: window.innerHeight - 44 + pushed,
          bottom: window.innerHeight + pushed,
        } as DOMRect;
      };
      send();
      below.focus();
      await answer();
      expect(below.getBoundingClientRect().bottom).toBe(window.innerHeight + 80);
      expect(document.activeElement).toBe(below);
      expect(calls).toEqual([
        [callout(), NEAREST],
        [below, NEAREST],
      ]);
    } finally {
      below.remove();
    }
  });

  it('a repeat failure with focus still on the message scrolls to it once', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    send();
    await answer();
    calls.length = 0;
    send();
    await answer();
    expect(document.activeElement).toBe(callout(COPY.retryAgain(2)));
    expect(calls).toEqual([[callout(COPY.retryAgain(2)), NEAREST]]);
  });

  it('from the page’s main, scrolls to the message and not to the page', async () => {
    const main = document.createElement('main');
    main.id = MAIN_CONTENT_ID;
    main.tabIndex = -1;
    document.body.append(main);
    try {
      const { answer } = held();
      const calls = watchScroll(ON_SCREEN);
      send();
      fireEvent.click(box());
      main.focus();
      await answer();
      expect(calls).toEqual([[callout(), NEAREST]]);
    } finally {
      main.remove();
    }
  });

  it.each([
    ['below', { top: window.innerHeight, bottom: window.innerHeight + 44 }],
    ['above', { top: -44, bottom: 0 }],
  ])('with Create scrolled off %s, the page stays where the adult is reading', async (_w, at) => {
    const { answer } = held();
    const calls = watchScroll(at);
    send();
    fireEvent.click(box());
    await answer();
    expect(callout()).toBeTruthy();
    expect(spoken()).toBe(COPY.retry);
    expect(calls).toEqual([]);
  });

  it('typing in the name: focus, cursor and page stay, and a line under the field says so', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    fireEvent.click(box());
    const name = field() as HTMLInputElement;
    name.focus();
    fireEvent.submit(name.closest('form')!);
    fireEvent.change(name, { target: { value: 'Home team' } });
    name.setSelectionRange(4, 4);
    await answer();
    // The same node: a remounted field would lose the cursor.
    expect(field()).toBe(name);
    expect(document.activeElement).toBe(name);
    expect(name.selectionStart).toBe(4);
    expect(calls).toEqual([]);
    expect(screen.getByText(COPY.retryAtName).closest('[role]')).toBeNull();
    expect(name.hasAttribute('aria-invalid')).toBe(false);
    expect(describedBy(name)).not.toContain(COPY.retryAtName);
    expect(callout()).toBeTruthy();
    expect(spoken()).toBe(COPY.retry);
  });

  it('tapping into the name during the save counts as typing, before any key', async () => {
    const { answer } = held();
    const calls = watchScroll(ON_SCREEN);
    send();
    field().focus();
    await answer();
    expect(document.activeElement).toBe(field());
    expect(calls).toEqual([]);
    expect(screen.getByText(COPY.retryAtName)).toBeTruthy();
    expect(spoken()).toBe(COPY.retry);
  });

  it('the line under the name outlives the next key, a blur and a retry, and counts the tries', async () => {
    const { answer } = held();
    fireEvent.click(box());
    field().focus();
    fireEvent.submit(field().closest('form')!);
    fireEvent.change(field(), { target: { value: 'Home t' } });
    await answer();
    fireEvent.change(field(), { target: { value: 'Home te' } });
    expect(screen.getByText(COPY.retryAtName)).toBeTruthy();
    field().blur();
    expect(screen.getByText(COPY.retryAtName)).toBeTruthy();
    send();
    expect(screen.getByText(COPY.retryAtName)).toBeTruthy();
    // This one finds nobody typing: the message takes focus, and the line stays so nothing moves.
    await answer();
    expect(document.activeElement).toBe(callout(COPY.retryAgain(2)));
    expect(screen.getByText(COPY.retryAgainAtName(2))).toBeTruthy();
    expect(screen.queryByText(COPY.retryAtName)).toBeNull();
    send();
    await answer({ ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid });
    expect(screen.queryByText(COPY.retryAgainAtName(2))).toBeNull();
    // The failure cleared, so the next one starts again, with no line unless someone is typing.
    screen.getByRole('link', { name: COPY.privacyLink }).focus();
    send();
    await answer();
    expect(callout()).toBeTruthy();
    expect(screen.queryByText(COPY.retryAtName)).toBeNull();
  });

  it('a failure that takes focus from an unedited name shows no line under it', async () => {
    const { answer } = held();
    fireEvent.click(box());
    field().focus();
    fireEvent.submit(field().closest('form')!);
    await answer();
    expect(document.activeElement).toBe(callout());
    expect(screen.queryByText(COPY.retryAtName)).toBeNull();
  });

  it('counts a changed tick as moving on, though a tap may leave focus on the body', async () => {
    const { answer } = held();
    send();
    fireEvent.click(box());
    await answer();
    expect(document.activeElement).toBe(document.body);
    expect(spoken()).toBe(COPY.retry);
  });

  it('leaves focus on a link the adult moved to, and speaks instead', async () => {
    const { answer } = held();
    send();
    const link = screen.getByRole('link', { name: COPY.privacyLink });
    link.focus();
    await answer();
    expect(document.activeElement).toBe(link);
    expect(spoken()).toBe(COPY.retry);
  });

  it('counts the tries, keeping the last message up while a retry is pending', async () => {
    const { answer } = held();
    send();
    await answer();
    // Focus is still on the message, so focusing it again would say nothing.
    send();
    expect(callout()).toBeTruthy();
    const creating = screen.getByRole('button', { name: COPY.creating });
    expect(creating.hasAttribute('aria-describedby')).toBe(false);
    expect(spoken()).toBe('');
    await answer();
    expect(callout(COPY.retryAgain(2))).toBeTruthy();
    expect(spoken()).toBe(COPY.retryAgain(2));
    send();
    expect(spoken()).toBe('');
    await answer();
    expect(spoken()).toBe(COPY.retryAgain(3));
    expect(COPY.retryAgain(3)).toBe(
      'Couldn’t save after 3 tries. Check the connection and try again.',
    );
  });

  it.each([
    ['a blank name', () => fireEvent.change(field(), { target: { value: ' ' } })],
    ['an unticked statement', () => fireEvent.click(box())],
  ])('%s refused here clears the message, and the count starts again', async (_what, spoil) => {
    const { answer } = held();
    send();
    await answer();
    spoil();
    fireEvent.click(submit());
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.change(field(), { target: { value: 'Home team' } });
    send();
    await answer();
    expect(callout()).toBeTruthy();
  });

  it('a blank name refused here also silences a failure that was spoken', async () => {
    const { answer } = held();
    send();
    // Moved on during the send, so the failure is spoken rather than focused.
    screen.getByRole('link', { name: COPY.privacyLink }).focus();
    await answer();
    expect(spoken()).toBe(COPY.retry);
    fireEvent.change(field(), { target: { value: ' ' } });
    // Typing does not silence it: the refusal does.
    expect(spoken()).toBe(COPY.retry);
    fireEvent.click(submit());
    expect(screen.getByRole('alert').textContent).toBe(COPY.nameInvalid);
    expect(spoken()).toBe('');
  });

  it('any other answer clears the message', async () => {
    const { answer } = held();
    send();
    await answer();
    send();
    await answer({ ok: false, reason: SETUP_PUBLIC_REFUSAL.invalid });
    expect(screen.queryByRole('group')).toBeNull();
    expect(document.activeElement).toBe(field());
    send();
    await answer();
    expect(callout()).toBeTruthy();
    send();
    await answer(SETUP_RESULTS.created);
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('SetupScreen — the 13+ statement', () => {
  it('is unticked on mount, named by the approved wording alone, and described by its hint', () => {
    mount(answering(SETUP_RESULTS.created));
    expect(box().checked).toBe(false);
    expect(box().getAttribute('aria-required')).toBe('true');
    expect(box().hasAttribute('aria-invalid')).toBe(false);
    expect(describedBy(box())).toEqual([COPY.statementHint]);
  });

  it('Create with it unticked makes no call, says why, and focuses the box', () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.created));
    fireEvent.click(submit());
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(box().getAttribute('aria-invalid')).toBe('true');
    // The reason first: a screen reader may cut a description short, or read it after a pause.
    expect(describedBy(box())).toEqual([COPY.statementRequired, COPY.statementHint]);
    expect(document.activeElement).toBe(box());
    // Focus reads it out; a second announcement would say it twice.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(spoken()).toBe('');
    expect(submit().hasAttribute('aria-disabled')).toBe(false);
  });

  it('the error is on the page, describing the box, at the moment focus reaches it', () => {
    mount(answering(SETUP_RESULTS.created));
    const atFocus: (string | null | undefined)[][] = [];
    box().addEventListener('focus', () => atFocus.push(describedBy(box())));
    fireEvent.click(submit());
    expect(atFocus).toEqual([[COPY.statementRequired, COPY.statementHint]]);
  });

  it('with the box already focused (a phone leaves focus there), the error is spoken, again on each Create, and still scrolled to', () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.created));
    const scrolled = vi.fn();
    box().scrollIntoView = scrolled;
    box().focus();
    // jsdom, like iOS Safari, does not move focus to a clicked button.
    fireEvent.click(submit());
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(box());
    expect(spoken()).toBe(COPY.statementRequired);
    expect(scrolled).toHaveBeenCalledTimes(1);
    const first = screen.getByRole('status').firstElementChild;
    fireEvent.click(submit());
    // A new node, so the same words are read again (announcer.tsx, `messageKey`).
    expect(spoken()).toBe(COPY.statementRequired);
    expect(screen.getByRole('status').firstElementChild).not.toBe(first);
    expect(scrolled).toHaveBeenCalledTimes(2);
    // Ticking answers it, and the region falls silent.
    fireEvent.click(box());
    expect(spoken()).toBe('');
  });

  it('refused again from the name field, focus reads the error, so the spoken one goes', () => {
    mount(answering(SETUP_RESULTS.created));
    box().focus();
    fireEvent.click(submit());
    expect(spoken()).toBe(COPY.statementRequired);
    field().focus();
    fireEvent.submit(field().closest('form')!);
    expect(document.activeElement).toBe(box());
    expect(describedBy(box())).toEqual([COPY.statementRequired, COPY.statementHint]);
    expect(spoken()).toBe('');
  });

  it('both missing: both errors show, focus goes to the name, and the name’s is the one alert', () => {
    const { setupHousehold } = mount(answering(SETUP_RESULTS.created));
    fireEvent.change(field(), { target: { value: ' ' } });
    fireEvent.click(submit());
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert').map((el) => el.textContent)).toEqual([COPY.nameInvalid]);
    expect(screen.getByText(COPY.statementRequired)).toBeTruthy();
    expect(document.activeElement).toBe(field());
    expect(spoken()).toBe('');

    // Typing a name answers the name's error only.
    fireEvent.change(field(), { target: { value: 'Home' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(COPY.statementRequired)).toBeTruthy();
  });

  it('a tap on the error does not tick the box; ticking it clears the error', () => {
    mount(answering(SETUP_RESULTS.created));
    fireEvent.click(submit());
    fireEvent.click(screen.getByText(COPY.statementRequired));
    fireEvent.click(screen.getByText(COPY.statementHint));
    expect(box().checked).toBe(false);
    fireEvent.click(box());
    expect(screen.queryByText(COPY.statementRequired)).toBeNull();
    expect(box().hasAttribute('aria-invalid')).toBe(false);
  });

  it('the tick survives a retry, whose callout appears below the button and describes it', async () => {
    mount(answering(SETUP_RESULTS.retry));
    send();
    const shown = await findCallout();
    expect(box().checked).toBe(true);
    expect(describedBy(submit())).toEqual([COPY.retry]);
    expect(submit().compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('is never restored by the browser: the box opts out of form-state restore', () => {
    mount(answering(SETUP_RESULTS.created));
    // Without it, Chromium and WebKit tick the box again on Back, and the mount sync would count it.
    expect(box().getAttribute('autocomplete')).toBe('off');
  });

  it('an outdated statement is a full load, and the button stays pending', async () => {
    const outdated = { ok: false, reason: SETUP_PUBLIC_REFUSAL.statement_outdated } as const;
    expect(setupOutcome(outdated)).toStrictEqual({ kind: 'reload', to: APP_HOME_PATH });
    const { setupHousehold } = mount(answering(outdated));
    send();
    await waitFor(() => expect(fullLoad).toHaveBeenCalledWith(APP_HOME_PATH));
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: COPY.creating }));
    await act(async () => {});
    expect(setupHousehold).toHaveBeenCalledTimes(1);
  });
});

/**
 * **Typed or ticked before the page was ready.** React keeps the DOM's `value` and `checked` when it
 * hydrates, while state starts from the defaults: without the mount sync, Create refused a tick that
 * was on screen and sent the default name.
 */
describe('SetupScreen — before hydration', () => {
  afterEach(resetHydrated);

  it('a tick and a name made before hydration are what Create sends', async () => {
    const setupHousehold = vi.fn(answering(SETUP_RESULTS.created));
    const ui = <SetupScreen clientId={FIRST_ID} actions={{ setupHousehold }} />;
    const { container } = serverRender(ui);
    const tick = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    const name = container.querySelector<HTMLInputElement>(
      'input[type="text"], input:not([type])',
    )!;
    expect(tick.checked).toBe(false);
    expect(name.value).toBe(HOUSEHOLD_DEFAULT_NAME);
    tick.checked = true;
    name.value = 'The Smiths';
    expect(await hydrate(container, ui)).toEqual([]);
    expect(tick.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: COPY.create }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(ADD_ATHLETE_PATH));
    expect(setupHousehold).toHaveBeenCalledWith({
      clientId: FIRST_ID,
      name: 'The Smiths',
      audienceStatement: CURRENT_AUDIENCE_STATEMENT_VERSION,
    });
    expect(screen.queryByText(COPY.statementRequired)).toBeNull();
  });

  it('a box left unticked before hydration is still refused', async () => {
    const setupHousehold = vi.fn(answering(SETUP_RESULTS.created));
    const ui = <SetupScreen clientId={FIRST_ID} actions={{ setupHousehold }} />;
    const { container } = serverRender(ui);
    expect(await hydrate(container, ui)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: COPY.create }));
    expect(setupHousehold).not.toHaveBeenCalled();
    expect(screen.getByText(COPY.statementRequired)).toBeTruthy();
  });

  it('Create is off until the page is ready, so a tap or Enter cannot reload the form away', async () => {
    const ui = <SetupScreen clientId={FIRST_ID} actions={{ setupHousehold: vi.fn() }} />;
    const { container } = serverRender(ui);
    const create = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    // The native attribute: it is what stops Enter's implicit submit too (the browser test's claim).
    expect(create.disabled).toBe(true);
    // Firefox would otherwise bring back an enabled button on a reload.
    expect(create.getAttribute('autocomplete')).toBe('off');
    const name = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    name.value = 'The Smiths';
    // Every value React writes to the field is recorded: the default name must never be one.
    const written = vi.spyOn(HTMLInputElement.prototype, 'value', 'set');
    expect(await hydrate(container, ui)).toEqual([]);
    const values = written.mock.calls.map(([value]) => value);
    written.mockRestore();
    expect(values).not.toContain(HOUSEHOLD_DEFAULT_NAME);
    expect(name.value).toBe('The Smiths');
    expect(create.disabled).toBe(false);
  });
});

describe('SetupScreen — the note for a page that is slow to be ready', () => {
  const ui = () => (
    <SetupScreen clientId={FIRST_ID} actions={{ setupHousehold: answering(SETUP_RESULTS.retry) }} />
  );
  /** The server's page, its note given `height` (jsdom lays nothing out; `late-note` is CSS). */
  const served = (height: number) => {
    const { container } = serverRender(ui());
    const note = container.querySelector<HTMLElement>('.late-note')!;
    Object.defineProperty(note, 'offsetHeight', { value: height });
    return { container, note, reload: note.querySelector('a')! };
  };
  afterEach(resetHydrated);

  it('is in the server’s HTML, below Create and describing it, with a plain link', () => {
    const { container, note, reload } = served(0);
    const create = container.querySelector('button[type="submit"]')!;
    expect(create.nextElementSibling).toBe(note);
    const sentence = note.querySelector('p')!;
    expect(sentence.textContent).toBe(COPY.notReady);
    expect(create.getAttribute('aria-describedby')).toBe(sentence.id);
    expect(reload.getAttribute('href')).toBe(APP_HOME_PATH);
    expect(reload.textContent).toBe(COPY.reload);
  });

  it('is gone once the page is ready, if it never showed', async () => {
    const { container, note } = served(0);
    expect(await hydrate(container, ui())).toEqual([]);
    expect(note.isConnected).toBe(false);
    expect(submit().getAttribute('aria-describedby')).toBeNull();
  });

  it('if it was showing, keeps its room unseen until the first send, and Reload’s focus goes to Create', async () => {
    const { container, note, reload } = served(130);
    reload.focus();
    expect(document.activeElement).toBe(reload);
    expect(await hydrate(container, ui())).toEqual([]);
    expect(note.isConnected).toBe(true);
    expect(note.className).toBe('invisible');
    expect(document.activeElement).toBe(submit());
    // Refused here, with no send: the room stays.
    fireEvent.click(submit());
    expect(screen.getByText(COPY.statementRequired)).toBeTruthy();
    expect(note.isConnected).toBe(true);
    await sendAndSettle();
    expect(note.isConnected).toBe(false);
  });
});

/** The group may exist under a name that was sent and never answered; the retry replays it. */
describe('SetupScreen — a lost answer, then another name', () => {
  const lost = () => Promise.reject(new Error('network'));
  const type = (value: string) => fireEvent.change(field(), { target: { value } });

  it('says the group may keep the name sent, only while the box holds another one', async () => {
    mount(lost);
    type('  Home team ');
    await sendAndSettle();
    expect(callout(COPY.unsure(1))).toBeTruthy();
    type('The Smiths');
    const warned = COPY.mayExist(['Home team'], 1);
    expect(callout(warned)).toBeTruthy();
    expect(describedBy(submit())).toEqual([warned]);
    // Under the field too: a phone's keyboard can cover the message. Read out once, by this edit.
    expect(screen.getByText(COPY.seeMessage)).toBeTruthy();
    expect(spoken()).toBe(COPY.mayExist(['Home team'], 0));
    const said = screen.getByRole('status').firstElementChild;
    type('The Smith');
    expect(screen.getByRole('status').firstElementChild).toBe(said);
    // The same name, spaces aside, is the name that was sent.
    type('Home team ');
    expect(callout(COPY.unsure(1))).toBeTruthy();
    expect(screen.queryByText(warned)).toBeNull();
  });

  it('typed while the save was in flight: kept, warned about and spoken', async () => {
    const pending = deferred<SetupResult>();
    mount(() => pending.promise);
    fireEvent.click(box());
    field().focus();
    fireEvent.submit(field().closest('form')!);
    type('The Smiths');
    await act(async () => pending.reject(new Error('network')));
    const warned = COPY.mayExist([HOUSEHOLD_DEFAULT_NAME], 1);
    expect(field()).toHaveProperty('value', 'The Smiths');
    expect(document.activeElement).toBe(field());
    expect(spoken()).toBe(warned);
    expect(callout(warned)).toBeTruthy();
    // It may have been created, so the line under the name does not say it was not.
    expect(screen.getByText(COPY.seeMessage)).toBeTruthy();
    expect(screen.queryByText(COPY.retryAtName)).toBeNull();
  });

  it('the name unchanged: seen, under the field and spoken, no line says it was not created', async () => {
    const sends: ReturnType<typeof deferred<SetupResult>>[] = [];
    mount(() => {
      const next = deferred<SetupResult>();
      sends.push(next);
      return next.promise;
    });
    fireEvent.click(box());
    fireEvent.submit(field().closest('form')!);
    field().focus();
    // The first lost answer: the words are spoken in the same step that records the name.
    await act(async () => sends[0]!.reject(new Error('network')));
    expect(spoken()).toBe(COPY.unsure(1));
    expect(callout(COPY.unsure(1))).toBeTruthy();
    expect(screen.getByText(COPY.unsureAtName(1))).toBeTruthy();
    // A later answer that is a typed `retry` says nothing about the send that was lost.
    fireEvent.submit(field().closest('form')!);
    field().blur();
    field().focus();
    await act(async () => sends[1]!.resolve(SETUP_RESULTS.retry));
    expect(callout(COPY.unsure(2))).toBeTruthy();
    expect(screen.getByText(COPY.unsureAtName(2))).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Couldn’t (save|create)/);
  });

  it('lists the unanswered names that are not in the box', async () => {
    mount(lost);
    await sendAndSettle();
    type('The Smiths');
    await sendAndSettle();
    const names = [HOUSEHOLD_DEFAULT_NAME, 'The Smiths'];
    expect(callout(COPY.mayExist([HOUSEHOLD_DEFAULT_NAME], 2))).toBeTruthy();
    type('Third');
    expect(callout(COPY.mayExist(names, 2))).toBeTruthy();
  });

  it('lists a name sent twice once', async () => {
    mount(lost);
    await sendAndSettle();
    await sendAndSettle();
    type('The Smiths');
    expect(callout(COPY.mayExist([HOUSEHOLD_DEFAULT_NAME], 2))).toBeTruthy();
  });

  it('a retry the server did answer adds no name, and clears none', async () => {
    let answer: () => Promise<SetupResult> = answering(SETUP_RESULTS.retry);
    mount(() => answer());
    await sendAndSettle();
    type('The Smiths');
    expect(callout()).toBeTruthy();
    answer = lost;
    await sendAndSettle();
    answer = answering(SETUP_RESULTS.retry);
    type('Third');
    await sendAndSettle();
    expect(callout(COPY.mayExist(['The Smiths'], 3))).toBeTruthy();
  });

  it('names one, two or three, in words', () => {
    expect(COPY.mayExist(['A'], 0)).toBe('The group may already exist as “A” and keep that name.');
    expect(COPY.mayExist(['A', 'B'], 1)).toContain('Couldn’t confirm this saved. The group');
    expect(COPY.mayExist(['A', 'B'], 1)).toContain('as “A” or “B” and');
    expect(COPY.mayExist(['A', 'B', 'C'], 2)).toContain('as “A”, “B” or “C” and');
  });

  it('outlives a blank name refused here, which clears the failure', async () => {
    const { setupHousehold } = mount(lost);
    await sendAndSettle();
    type(' ');
    fireEvent.click(submit());
    expect(setupHousehold).toHaveBeenCalledTimes(1);
    type('The Smiths');
    expect(callout(COPY.mayExist([HOUSEHOLD_DEFAULT_NAME], 0))).toBeTruthy();
  });
});

describe('SetupScreen — a tab left open across a deploy', () => {
  // Next's own error, so this fails if an upgrade stops its check from knowing it.
  const unknownAction = () => Promise.reject(new UnrecognizedActionError('not found'));
  const reload = () => screen.getByRole('button', { name: COPY.reload });

  it('says the page is out of date and what a reload clears, and loads only when asked', async () => {
    mount(unknownAction);
    await sendAndSettle();
    expect(document.activeElement).toBe(callout(COPY.outOfDate));
    expect(fullLoad).not.toHaveBeenCalled();
    // The tap that sent, repeated: Reload may have arrived under it.
    fireEvent.click(reload());
    expect(fullLoad).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
    fireEvent.click(reload());
    expect(fullLoad).toHaveBeenCalledExactlyOnceWith(APP_HOME_PATH);
  });

  it('keeps the message and Reload when Create is then refused here', async () => {
    const { setupHousehold } = mount(unknownAction);
    await sendAndSettle();
    fireEvent.change(field(), { target: { value: ' ' } });
    fireEvent.click(submit());
    expect(callout(COPY.outOfDate)).toBeTruthy();
    expect(reload()).toBeTruthy();
    fireEvent.change(field(), { target: { value: 'The Smiths' } });
    fireEvent.click(box());
    fireEvent.click(submit());
    expect(setupHousehold).toHaveBeenCalledTimes(1);
    expect(callout(COPY.outOfDate)).toBeTruthy();
    expect(reload()).toBeTruthy();
  });

  it('after a lost answer, an out-of-date page shows only its own message', async () => {
    let answer: () => Promise<SetupResult> = () => Promise.reject(new Error('network'));
    mount(() => answer());
    await sendAndSettle();
    answer = unknownAction;
    await sendAndSettle();
    fireEvent.change(field(), { target: { value: 'The Smiths' } });
    expect(callout(COPY.outOfDate)).toBeTruthy();
    expect(screen.queryByText(/may already exist/)).toBeNull();
  });

  it('stays out of date when a later send is lost, and never says that name may be the group’s', async () => {
    let answer: () => Promise<SetupResult> = unknownAction;
    mount(() => answer());
    await sendAndSettle();
    answer = () => Promise.reject(new Error('network'));
    await sendAndSettle();
    expect(callout(COPY.outOfDate)).toBeTruthy();
    // The server knows the action again: the out-of-date message, which would hide a wrong name, goes.
    answer = answering(SETUP_RESULTS.retry);
    await sendAndSettle();
    fireEvent.change(field(), { target: { value: 'The Smiths' } });
    expect(callout(COPY.retryAgain(3))).toBeTruthy();
    expect(screen.queryByText(/may already exist/)).toBeNull();
  });

  it('typing when the answer arrives: the line under the name points to the message', async () => {
    const pending = deferred<SetupResult>();
    mount(() => pending.promise);
    fireEvent.click(box());
    fireEvent.submit(field().closest('form')!);
    // Tapped into during the save: that is what counts as typing.
    field().focus();
    await act(async () => pending.reject(new UnrecognizedActionError('not found')));
    expect(screen.getByText(COPY.seeMessage)).toBeTruthy();
    expect(spoken()).toBe(COPY.outOfDate);
  });

  it('any other failure offers no reload', async () => {
    mount(() => Promise.reject(new Error('network')));
    await sendAndSettle();
    expect(screen.queryByRole('button', { name: COPY.reload })).toBeNull();
  });
});
