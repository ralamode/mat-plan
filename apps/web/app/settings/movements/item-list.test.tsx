// @vitest-environment jsdom
import { MOVEMENT_NAME_MESSAGES, MOVEMENT_RENAME_REFUSAL } from '@mat-plan/shared';
import type { MovementRename, MovementRenameResult } from '@mat-plan/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { ANNOUNCE_AFTER_FOCUS_MS, SAVING_LABEL } from '@/lib/constants';
import type { OwnItemDTO } from '@/lib/movements/own-item';

import { ItemList, STALE_WAIT_MS } from './item-list';
import { RENAME_COPY as COPY } from './rename-copy';

/**
 * The moments table in `docs/plans/beta1-g1b-chunk-8-catalog.md` → "8.6's screen": what each answer
 * shows and where focus goes. Focus is moved to <body> before each answer, so a button that merely
 * kept it cannot pass.
 */
const JUMP = 'id-jump';
const WEAVE = 'id-weave';
const item = (publicId: string, name: string, more: Partial<OwnItemDTO> = {}): OwnItemDTO => ({
  publicId,
  name,
  inLogs: false,
  libraryName: null,
  ...more,
});
const ITEMS = [item(JUMP, 'Porch Jumpz', { inLogs: true }), item(WEAVE, 'Yard Weave')];

type Answer = (result: MovementRenameResult | 'lost', focusFirst?: () => void) => Promise<void>;
/** The list over an action whose every answer the test gives by hand. */
function show(items: readonly OwnItemDTO[] = ITEMS) {
  const waiting: { resolve: (r: MovementRenameResult) => void; reject: (e: Error) => void }[] = [];
  const rename = vi.fn(
    (_input: MovementRename) =>
      new Promise<MovementRenameResult>((resolve, reject) => waiting.push({ resolve, reject })),
  );
  const view = render(<ItemList items={items} rename={rename} />);
  const answer: Answer = async (result, focusFirst) => {
    (document.activeElement as HTMLElement | null)?.blur();
    focusFirst?.();
    await act(async () => {
      const call = waiting.shift()!;
      if (result === 'lost') call.reject(new Error('network'));
      else call.resolve(result);
    });
  };
  const page = (next: readonly OwnItemDTO[]) =>
    view.rerender(<ItemList items={next} rename={rename} />);
  return { rename, answer, page };
}

const renameOf = (name: string) => screen.getByRole('button', { name: COPY.renameFor(name) });
const field = () => screen.getByLabelText<HTMLInputElement>(COPY.field);
const formShown = () => screen.queryByRole('form') !== null;
const open = (name: string) => fireEvent.click(renameOf(name));
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const save = () => fireEvent.submit(screen.getByRole('form'));
const saveAs = (value: string) => {
  type(value);
  save();
};
const undoOf = (name: string) => screen.getByRole('button', { name: COPY.undoFor(name) });
const region = () => screen.getByRole('status').textContent;
const speak = () => act(() => vi.advanceTimersByTime(ANNOUNCE_AFTER_FOCUS_MS));

const ok = (name: string, previousName: string): MovementRenameResult => ({
  ok: true,
  publicId: JUMP,
  name,
  previousName,
});
const no = (reason: 'stale' | 'not_found' | 'retry' | 'invalid'): MovementRenameResult => ({
  ok: false,
  reason: MOVEMENT_RENAME_REFUSAL[reason],
});

const reload = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('location', { ...window.location, reload });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the list', () => {
  it('says what each item is: in the logs or nothing, and the library movement it reads as', () => {
    show([item(JUMP, 'Pushups', { inLogs: true, libraryName: 'Push-up' }), ITEMS[1]!]);
    const [first, second] = screen.getAllByRole('listitem');
    expect(within(first!).getByText(COPY.inLogs)).toBeTruthy();
    expect(within(first!).getByText(COPY.libraryMatch('Push-up'))).toBeTruthy();
    expect(second!.querySelectorAll('p')).toHaveLength(1);
  });

  it('with none, says how one gets here, and still mounts the live region', () => {
    show([]);
    expect(screen.getByText(COPY.empty)).toBeTruthy();
    expect(screen.getByRole('status')).toBeTruthy();
  });
});

describe('the form', () => {
  it('opens on the current name with the field focused, as a form named for the item', () => {
    show();
    open('Porch Jumpz');
    expect(field().value).toBe('Porch Jumpz');
    expect(document.activeElement).toBe(field());
    expect(screen.getByRole('form', { name: COPY.renameFor('Porch Jumpz') })).toBeTruthy();
  });

  it.each([
    ['Save', save],
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: COPY.cancel }))],
    ['Escape', () => fireEvent.keyDown(field(), { key: 'Escape' })],
  ])('%s with nothing changed closes it with no call, and focus is on Rename', (_how, close) => {
    const { rename } = show();
    open('Porch Jumpz');
    close();
    expect(formShown()).toBe(false);
    expect(rename).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(renameOf('Porch Jumpz'));
  });

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: COPY.cancel }))],
    ['Escape', () => fireEvent.keyDown(field(), { key: 'Escape' })],
  ])(
    '%s on a changed name drops it: no call, no page load, the old name next time',
    (_how, close) => {
      const { rename } = show();
      open('Porch Jumpz');
      type('Porch Jump');
      close();
      expect(formShown()).toBe(false);
      expect(rename).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(renameOf('Porch Jumpz'));
      open('Porch Jumpz');
      expect(field().value).toBe('Porch Jumpz');
    },
  );

  it('Escape while an input method is composing leaves it open', () => {
    show();
    open('Porch Jumpz');
    fireEvent.keyDown(field(), { key: 'Escape', isComposing: true });
    expect(formShown()).toBe(true);
  });

  it.each([
    ['blank', '  ', COPY.blank],
    ['with no letter or number', '!!!', MOVEMENT_NAME_MESSAGES.noLetter],
  ])('a name %s is refused under the field, with no call', (_what, value, message) => {
    const { rename } = show();
    open('Porch Jumpz');
    (document.activeElement as HTMLElement).blur();
    saveAs(value);
    expect(rename).not.toHaveBeenCalled();
    expect(screen.getByText(message)).toBeTruthy();
    expect(document.activeElement).toBe(field());
  });

  it('another card’s Rename closes an unchanged form, and goes back to a changed one', () => {
    show();
    open('Porch Jumpz');
    open('Yard Weave');
    expect(field().value).toBe('Yard Weave');
    type('Yard Weaves');
    (document.activeElement as HTMLElement).blur();
    open('Porch Jumpz');
    expect(field().value).toBe('Yard Weaves');
    expect(document.activeElement).toBe(field());
  });

  it('🔴 sends the name it was opened under, whatever the page says since', () => {
    const { rename, page } = show();
    open('Porch Jumpz');
    page([item(JUMP, 'Porch Hopz'), ITEMS[1]!]);
    saveAs('Porch Jump');
    expect(rename).toHaveBeenCalledExactlyOnceWith({
      movementPublicId: JUMP,
      name: 'Porch Jump',
      seenName: 'Porch Jumpz',
    });
  });

  it('while a save is out, every control on the page does nothing and the field is read-only', () => {
    const { rename } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(button);
    }
    save();
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(field().readOnly).toBe(true);
    expect(screen.getByRole('button', { name: SAVING_LABEL })).toBeTruthy();
    expect(formShown()).toBe(true);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('two submits before the page draws the first are one call', () => {
    const { rename } = show();
    open('Porch Jumpz');
    type('Porch Jump');
    const form = screen.getByRole('form');
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(rename).toHaveBeenCalledTimes(1);
  });
});

describe('what a save answers', () => {
  const start = async (result: Parameters<Answer>[0], items = ITEMS, name = 'Porch Jump') => {
    const shown = show(items);
    open(items[0]!.name);
    saveAs(name);
    await shown.answer(result);
    return shown;
  };

  it('saved: the new name is drawn before the page has it, Undo is focused, then the region speaks', async () => {
    await start(ok('Porch Jump', 'Porch Jumpz'));
    expect(formShown()).toBe(false);
    expect(renameOf('Porch Jump')).toBeTruthy();
    expect(document.activeElement).toBe(undoOf('Porch Jumpz'));
    expect(region()).toBe('');
    speak();
    expect(region()).toBe(COPY.saved('Porch Jumpz', 'Porch Jump'));
  });

  it('the name from an answer is dropped once the page has moved past it', async () => {
    const { page } = await start(ok('Porch Jump', 'Porch Jumpz'));
    page([item(JUMP, 'Porch Jump'), ITEMS[1]!]);
    page([item(JUMP, 'Porch Jumpz'), ITEMS[1]!]);
    expect(renameOf('Porch Jumpz')).toBeTruthy();
  });

  it('a second rename before the page catches up is opened under the drawn name', async () => {
    const { rename } = await start(ok('Porch Jump', 'Porch Jumpz'));
    open('Porch Jump');
    expect(field().value).toBe('Porch Jump');
    saveAs('Porch Hop');
    expect(rename).toHaveBeenLastCalledWith({
      movementPublicId: JUMP,
      name: 'Porch Hop',
      seenName: 'Porch Jump',
    });
  });

  it('the library line goes with the name it was about', async () => {
    const items = [item(JUMP, 'Pushups', { libraryName: 'Push-up' })];
    const { page } = await start(ok('Porch Jump', 'Pushups'), items);
    expect(screen.queryByText(COPY.libraryMatch('Push-up'))).toBeNull();
    page([item(JUMP, 'Porch Jump', { libraryName: 'Porch jump' })]);
    expect(screen.getByText(COPY.libraryMatch('Porch jump'))).toBeTruthy();
  });

  it('saved with nothing changed (a retry whose first try never landed): no line', async () => {
    await start(ok('Porch Jump', 'Porch Jump'));
    // No saved line at all, whichever names it would carry.
    expect(screen.queryByText(/^Changed "/)).toBeNull();
    expect(document.activeElement).toBe(renameOf('Porch Jump'));
  });

  it.each([
    ['fails today’s name rule', '!!!', null, 'Porch Jump'],
    ['read as a library movement', 'Pushups', 'Push-up', 'Porch Jump'],
  ])('no Undo when the old name %s: focus is on Rename', async (_why, old, libraryName, name) => {
    await start(ok(name, old), [item(JUMP, old, { libraryName })], name);
    expect(screen.getAllByText(COPY.saved(old, name)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: COPY.undoFor(old) })).toBeNull();
    expect(document.activeElement).toBe(renameOf(name));
  });

  it('keeps Undo when a library match only changed its spelling', async () => {
    await start(
      ok('PushUps', 'Pushups'),
      [item(JUMP, 'Pushups', { libraryName: 'Push-up' })],
      'PushUps',
    );
    expect(document.activeElement).toBe(undoOf('Pushups'));
  });

  it.each([
    [
      { ok: false, reason: 'catalog_name', conflictName: 'Box jump' } as const,
      COPY.catalogName('Box jump', 'Porch Jumpz'),
    ],
    [
      { ok: false, reason: 'name_taken', conflictName: 'Porch Hop' } as const,
      COPY.nameTaken('Porch Hop'),
    ],
    [no('invalid'), COPY.invalid],
  ])('a refused name is said under the field, which takes focus (%o)', async (result, message) => {
    await start(result);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(message)).toBeTruthy();
    expect(field().value).toBe('Porch Jump');
    expect(document.activeElement).toBe(field());
  });

  it.each([
    ['the server’s', 'Porch Jump', async (answer: Answer) => answer(no('invalid'))],
    ['the shared rule’s', '!!!', async () => {}],
  ])('%s same refusal twice is a new alert, so it is read again', async (_whose, name, reply) => {
    const { answer } = show();
    open('Porch Jumpz');
    saveAs(name);
    await reply(answer);
    const first = screen.getByRole('alert');
    save();
    await reply(answer);
    const second = screen.getByRole('alert');
    expect(second).not.toBe(first);
    expect(second.textContent).toBe(first.textContent);
  });

  it('stale waits for the page’s name, then says so in the card, on its Rename', async () => {
    const { page } = await start(no('stale'));
    expect(formShown()).toBe(true);
    expect(renameOf('Yard Weave').getAttribute('aria-disabled')).toBe('true');
    page([item(JUMP, 'Porch Hopz'), ITEMS[1]!]);
    expect(formShown()).toBe(false);
    const button = renameOf('Porch Hopz');
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole('alert')).toBeNull();
    speak();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(COPY.stale('Porch Jump'));
    expect(button.getAttribute('aria-describedby')).toBe(alert.id);
  });

  it('stale with no newer page loads it whole', async () => {
    await start(no('stale'));
    act(() => vi.advanceTimersByTime(STALE_WAIT_MS - 1));
    expect(reload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stale for an item the new page no longer has says that instead', async () => {
    const { page } = await start(no('stale'));
    page([ITEMS[1]!]);
    expect(document.activeElement?.textContent).toBe(COPY.notFound);
  });

  it('not_found: a focused line above the list, and the page is read again', async () => {
    await start(no('not_found'));
    expect(formShown()).toBe(false);
    expect(document.activeElement?.textContent).toBe(COPY.notFound);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('retry: said by Save, the typed name kept, and a second one is a new alert', async () => {
    const { answer } = await start(no('retry'));
    const first = screen.getByRole('alert');
    expect(first.textContent).toBe(COPY.retry);
    expect(field().value).toBe('Porch Jump');
    save();
    await answer(no('retry'));
    expect(screen.getByRole('alert')).not.toBe(first);
  });

  it('🔴 a lost answer is never called a failure: Save always sends, Cancel loads the page', async () => {
    const { rename, answer } = await start('lost');
    expect(screen.getByRole('alert').textContent).toBe(COPY.lost);
    expect(renameOf('Yard Weave').getAttribute('aria-disabled')).toBe('true');
    // Back to the first name: still sent, because the lost save may have landed.
    saveAs('Porch Jumpz');
    expect(rename).toHaveBeenCalledTimes(2);
    await answer(no('retry'));
    fireEvent.click(screen.getByRole('button', { name: COPY.cancel }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('🔴 lost, then retry: the alert still says we can’t tell, never that it failed', async () => {
    const { answer } = await start('lost');
    const first = screen.getByRole('alert');
    save();
    // The lost Save may have landed, so this refusal does not settle anything.
    await answer(no('retry'));
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe(COPY.lost);
    expect(alert).not.toBe(first);
  });

  it('after a lost answer, a refusal in between does not stop the first name being sent', async () => {
    const { rename } = await start('lost');
    saveAs(' ');
    expect(screen.getByText(COPY.blank)).toBeTruthy();
    saveAs('Porch Jumpz');
    expect(rename).toHaveBeenCalledTimes(2);
    expect(rename).toHaveBeenLastCalledWith({
      movementPublicId: JUMP,
      name: 'Porch Jumpz',
      seenName: 'Porch Jumpz',
    });
  });

  it('stale on a second rename takes the first one’s Undo away', async () => {
    const { answer, page } = await start(ok('Porch Jump', 'Porch Jumpz'));
    page([item(JUMP, 'Porch Jump'), ITEMS[1]!]);
    open('Porch Jump');
    saveAs('Porch Hop');
    await answer(no('stale'));
    page([item(JUMP, 'Porch Hopz'), ITEMS[1]!]);
    expect(document.activeElement).toBe(renameOf('Porch Hopz'));
    expect(screen.queryByRole('button', { name: COPY.undoFor('Porch Jumpz') })).toBeNull();
  });

  it.each([
    ['not_found', async () => {}],
    ['stale', async (page: (next: readonly OwnItemDTO[]) => void) => page([ITEMS[1]!])],
  ] as const)(
    '🔴 lost, then %s for an item that is gone: never says nothing was saved',
    async (reason, then) => {
      const { answer, page } = await start('lost');
      save();
      await answer(no(reason));
      await act(async () => then(page));
      expect(document.activeElement?.textContent).toBe(COPY.gone);
    },
  );
});

describe('the open form’s item goes from the page', () => {
  const GONE = [ITEMS[1]!];
  const usable = () => {
    expect(formShown()).toBe(false);
    open('Yard Weave');
    expect(field().value).toBe('Yard Weave');
  };

  it('closes the form with a focused line, and the other buttons still work', () => {
    const { page } = show();
    open('Porch Jumpz');
    type('Porch Jump');
    page(GONE);
    expect(document.activeElement?.textContent).toBe(COPY.notFound);
    usable();
  });

  it('after a lost answer, does not say nothing was saved', async () => {
    const { page, answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer('lost');
    page(GONE);
    expect(document.activeElement?.textContent).toBe(COPY.gone);
    usable();
  });

  it.each([
    [ok('Porch Jump', 'Porch Jumpz'), COPY.gone],
    [ok('Porch Jump', 'Porch Jump'), COPY.gone],
    ['lost' as const, COPY.gone],
    [no('retry'), COPY.notFound],
    [no('invalid'), COPY.notFound],
  ])('during a save, waits for the answer, then says so (%o)', async (result, message) => {
    const { page, answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    page(GONE);
    expect(screen.queryByText(message)).toBeNull();
    await answer(result);
    expect(document.activeElement?.textContent).toBe(message);
    expect(screen.queryByRole('button', { name: COPY.undoFor('Porch Jumpz') })).toBeNull();
    usable();
  });

  it('during an Undo that lands, says so and offers no more', async () => {
    const { page, answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer(ok('Porch Jump', 'Porch Jumpz'));
    fireEvent.click(undoOf('Porch Jumpz'));
    page(GONE);
    await answer(ok('Porch Jumpz', 'Porch Jump'));
    expect(document.activeElement?.textContent).toBe(COPY.gone);
    usable();
  });
});

describe('Undo', () => {
  const undoThen = async (result: Parameters<Answer>[0]) => {
    const shown = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await shown.answer(ok('Porch Jump', 'Porch Jumpz'));
    shown.page([item(JUMP, 'Porch Jump'), ITEMS[1]!]);
    fireEvent.click(undoOf('Porch Jumpz'));
    expect(shown.rename).toHaveBeenLastCalledWith({
      movementPublicId: JUMP,
      name: 'Porch Jumpz',
      seenName: 'Porch Jump',
    });
    await shown.answer(result);
    return shown;
  };
  const noUndo = () =>
    expect(screen.queryByRole('button', { name: COPY.undoFor('Porch Jumpz') })).toBeNull();

  it('puts the name back, with no second Undo, and focus on Rename', async () => {
    await undoThen(ok('Porch Jumpz', 'Porch Jump'));
    noUndo();
    expect(document.activeElement).toBe(renameOf('Porch Jumpz'));
    speak();
    expect(region()).toBe(COPY.undone('Porch Jumpz'));
  });

  it.each([
    [no('retry'), COPY.undoRetry('Porch Jump', 'Porch Jumpz')],
    ['lost' as const, COPY.undoLost('Porch Jump', 'Porch Jumpz')],
  ])('stays, focused, when it can be tried again (%o)', async (result, message) => {
    await undoThen(result);
    expect(document.activeElement).toBe(undoOf('Porch Jumpz'));
    speak();
    expect(region()).toBe(message);
  });

  it('while it is out, a second tap and another card’s Rename do nothing', async () => {
    const { rename, answer, page } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer(ok('Porch Jump', 'Porch Jumpz'));
    page([item(JUMP, 'Porch Jump'), ITEMS[1]!]);
    const undo = undoOf('Porch Jumpz');
    const other = renameOf('Yard Weave');
    // In one act, so the page has not drawn the first tap when the others land.
    act(() => {
      undo.click();
      undo.click();
      other.click();
    });
    expect(rename).toHaveBeenCalledTimes(2);
    expect(formShown()).toBe(false);
    expect(undo.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(undo);
    open('Yard Weave');
    expect(rename).toHaveBeenCalledTimes(2);
    expect(formShown()).toBe(false);
  });

  it('not_found reads the page again', async () => {
    await undoThen(no('not_found'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  const cancelForm = () => fireEvent.click(screen.getByRole('button', { name: COPY.cancel }));

  it('lost, then retry: Cancel in that card’s form still loads the page', async () => {
    const { answer } = await undoThen('lost');
    fireEvent.click(undoOf('Porch Jumpz'));
    await answer(no('retry'));
    open('Porch Jump');
    cancelForm();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('🔴 lost, then retry: the line still says we can’t tell, and Undo stays', async () => {
    const { answer } = await undoThen('lost');
    fireEvent.click(undoOf('Porch Jumpz'));
    // The lost Undo may have landed, so this refusal does not settle anything.
    await answer(no('retry'));
    expect(document.activeElement).toBe(undoOf('Porch Jumpz'));
    speak();
    expect(region()).toBe(COPY.undoLost('Porch Jump', 'Porch Jumpz'));
  });

  it('lost Undo, then that form’s Save is refused with retry: a plain failure, Cancel still loads', async () => {
    const { answer } = await undoThen('lost');
    open('Porch Jump');
    save();
    // This Save is answered: it wrote nothing. The Undo's doubt stays with Cancel and the line.
    await answer(no('retry'));
    expect(screen.getByRole('alert').textContent).toBe(COPY.retry);
    cancelForm();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('🔴 lost: Undo can be tried again with that card’s form open, and only Undo', async () => {
    const { rename } = await undoThen('lost');
    const calls = rename.mock.calls.length;
    open('Porch Jump');
    expect(renameOf('Yard Weave').getAttribute('aria-disabled')).toBe('true');
    expect(undoOf('Porch Jumpz').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(undoOf('Porch Jumpz'));
    expect(formShown()).toBe(false);
    expect(rename).toHaveBeenCalledTimes(calls + 1);
    expect(rename).toHaveBeenLastCalledWith({
      movementPublicId: JUMP,
      name: 'Porch Jumpz',
      seenName: 'Porch Jump',
    });
  });

  it('lost, with that card’s name changed: Undo goes back to the field and sends nothing', async () => {
    const { rename } = await undoThen('lost');
    const calls = rename.mock.calls.length;
    open('Porch Jump');
    type('Porch Hop');
    fireEvent.click(undoOf('Porch Jumpz'));
    expect(rename).toHaveBeenCalledTimes(calls);
    expect(document.activeElement).toBe(field());
    expect(field().value).toBe('Porch Hop');
  });

  it('lost, then that form’s Save lost too: its alert is the one instruction left', async () => {
    const { answer } = await undoThen('lost');
    open('Porch Jump');
    save();
    await answer('lost');
    expect(screen.getByRole('alert').textContent).toBe(COPY.lost);
    noUndo();
    expect(screen.queryByText(COPY.undoLost('Porch Jump', 'Porch Jumpz'))).toBeNull();
  });

  it('lost, then another item’s Save lost too: no line says to try a dead Undo', async () => {
    const { answer } = await undoThen('lost');
    speak();
    expect(region()).toBe(COPY.undoLost('Porch Jump', 'Porch Jumpz'));
    open('Yard Weave');
    saveAs('Yard Weaves');
    await answer('lost');
    noUndo();
    expect(screen.queryByText(COPY.undoLost('Porch Jump', 'Porch Jumpz'))).toBeNull();
    expect(region()).toBe('');
  });

  it.each([
    // Renamed back by hand, since Undo has to wait.
    ['that form', 'Porch Jump', 'Porch Jumpz'],
    ['another item’s form', 'Yard Weave', 'Yard Weaves'],
  ])(
    'retry, then a Save lost in %s: no line says to try an Undo that is off',
    async (_in, name, to) => {
      const { rename, answer } = await undoThen(no('retry'));
      speak();
      expect(region()).toBe(COPY.undoRetry('Porch Jump', 'Porch Jumpz'));
      open(name);
      expect(undoOf('Porch Jumpz').getAttribute('aria-disabled')).toBeNull();
      const calls = rename.mock.calls.length;
      saveAs(to);
      expect(rename).toHaveBeenCalledTimes(calls + 1);
      await answer('lost');
      expect(screen.getByRole('alert').textContent).toBe(COPY.lost);
      expect(screen.queryByText(COPY.undoRetry('Porch Jump', 'Porch Jumpz'))).toBeNull();
      expect(region()).toBe('');
      noUndo();
    },
  );

  const WITHOUT_IT = [ITEMS[1]!];
  it.each<[string, (shown: ReturnType<typeof show>) => Promise<void>]>([
    [
      'Undo again is stale',
      async ({ answer, page }) => {
        fireEvent.click(undoOf('Porch Jumpz'));
        await answer(no('stale'));
        page(WITHOUT_IT);
      },
    ],
    [
      'its form is open and the page comes without it',
      async ({ page }) => {
        open('Porch Jump');
        page(WITHOUT_IT);
      },
    ],
    [
      'its form’s Save is not_found',
      async ({ answer }) => {
        open('Porch Jump');
        save();
        await answer(no('not_found'));
      },
    ],
    [
      'its form’s Save is stale',
      async ({ answer, page }) => {
        open('Porch Jump');
        save();
        await answer(no('stale'));
        page(WITHOUT_IT);
      },
    ],
  ])('🔴 lost, then gone when %s: never says nothing was saved', async (_when, then) => {
    await then(await undoThen('lost'));
    expect(document.activeElement?.textContent).toBe(COPY.gone);
  });

  it('🔴 lost, then not_found: never says nothing was saved', async () => {
    const { answer } = await undoThen('lost');
    fireEvent.click(undoOf('Porch Jumpz'));
    await answer(no('not_found'));
    expect(document.activeElement?.textContent).toBe(COPY.gone);
  });

  it.each([
    ['another item’s form', 'Yard Weave', 'Yard Weaves'],
    ['that item’s form', 'Porch Jump', 'Porch Hop'],
  ])('a Save lost in %s takes Undo away, and leaves what was renamed', async (_in, name, to) => {
    const { answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer(ok('Porch Jump', 'Porch Jumpz'));
    speak();
    open(name);
    saveAs(to);
    await answer('lost');
    noUndo();
    expect(screen.getByText(COPY.saved('Porch Jumpz', 'Porch Jump'))).toBeTruthy();
    expect(region()).toBe('');
  });

  it('a Save lost while focus is on Undo puts focus in the field, not on the page', async () => {
    const { answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer(ok('Porch Jump', 'Porch Jumpz'));
    open('Yard Weave');
    saveAs('Yard Weaves');
    await answer('lost', () => undoOf('Porch Jumpz').focus());
    noUndo();
    expect(document.activeElement).toBe(field());
  });

  it('a Save lost while focus is elsewhere does not move it', async () => {
    const { answer } = show();
    open('Yard Weave');
    saveAs('Yard Weaves');
    const button = screen.getByRole('button', { name: SAVING_LABEL });
    await answer('lost', () => button.focus());
    expect(document.activeElement).toBe(button);
  });

  it('lost: Cancel in another card’s form only closes it', async () => {
    await undoThen('lost');
    open('Yard Weave');
    cancelForm();
    expect(formShown()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('🔴 after a lost answer, the same name in that card’s form is still sent', async () => {
    const { rename } = await undoThen('lost');
    const calls = rename.mock.calls.length;
    open('Porch Jump');
    save();
    expect(rename).toHaveBeenCalledTimes(calls + 1);
    expect(rename).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'Porch Jump', seenName: 'Porch Jump' }),
    );
  });

  it.each([
    [
      { ok: false, reason: 'name_taken', conflictName: 'Porch Jumps' } as const,
      COPY.undoTaken('Porch Jumps', 'Porch Jump'),
    ],
    [no('invalid'), COPY.undoRefused('Porch Jump', 'Porch Jumpz')],
    [no('not_found'), COPY.notFound],
  ])('goes, and the focused line says why (%o)', async (result, message) => {
    await undoThen(result);
    noUndo();
    expect(document.activeElement?.textContent).toBe(message);
  });

  it('stale waits for the newer name first', async () => {
    const { page } = await undoThen(no('stale'));
    expect(screen.queryByText(COPY.undoStale('Porch Jump', 'Porch Jumpz'))).toBeNull();
    expect(undoOf('Porch Jumpz').getAttribute('aria-disabled')).toBe('true');
    expect(renameOf('Yard Weave').getAttribute('aria-disabled')).toBe('true');
    page([item(JUMP, 'Porch Hop'), ITEMS[1]!]);
    noUndo();
    expect(document.activeElement?.textContent).toBe(COPY.undoStale('Porch Jump', 'Porch Jumpz'));
    expect(renameOf('Porch Hop')).toBeTruthy();
  });

  it('goes back to a form whose name was changed, and sends nothing', async () => {
    const { rename, answer } = show();
    open('Porch Jumpz');
    saveAs('Porch Jump');
    await answer(ok('Porch Jump', 'Porch Jumpz'));
    open('Yard Weave');
    type('Yard Weaves');
    fireEvent.click(undoOf('Porch Jumpz'));
    expect(rename).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(field());
  });
});
