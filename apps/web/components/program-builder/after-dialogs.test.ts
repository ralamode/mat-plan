// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { afterDialogs, dialogOpen, pageHeld, RETURN_WAIT_MS } from './after-dialogs';

/**
 * Frames run by hand, one at a time, so a test can put a frame BEFORE the timeout Radix returns
 * focus in: the order a real browser can take and jsdom's 16ms frame timer never does.
 */
let queued: Array<FrameRequestCallback | null> = [];
const flushFrame = () => {
  const now = queued;
  queued = [];
  now.forEach((cb) => cb?.(0));
};
/** Lets the MutationObserver's records arrive (a microtask). */
const mutations = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

let trigger: HTMLButtonElement;
/** A dialog as Radix leaves it while open: the page `aria-hidden`, focus inside the dialog. */
function openDialog() {
  const page = document.getElementById('page')!;
  page.setAttribute('aria-hidden', 'true');
  page.setAttribute('data-aria-hidden', 'true');
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  const inside = document.createElement('button');
  dialog.append(inside);
  document.body.append(dialog);
  inside.focus();
  return {
    dialog,
    /** The node leaves at commit; focus falls to `<body>` with it. */
    remove: () => dialog.remove(),
    /** The effect cleanup that undoes `hideOthers`. */
    unhide: () => {
      page.removeAttribute('aria-hidden');
      page.removeAttribute('data-aria-hidden');
    },
  };
}

beforeEach(() => {
  queued = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => queued.push(cb));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    queued[id - 1] = null;
  });
  document.body.innerHTML = '<div id="page"><button id="trigger">Put on</button></div>';
  trigger = document.getElementById('trigger') as HTMLButtonElement;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('afterDialogs', () => {
  it('says at once, in the same task, when no dialog is open', () => {
    const say = vi.fn();
    afterDialogs(say);
    expect(say).toHaveBeenCalledTimes(1);
    expect(queued).toEqual([]);
  });

  it('dialogOpen sees a dialog or an alertdialog', () => {
    expect(dialogOpen()).toBe(false);
    const { dialog } = openDialog();
    expect(dialogOpen()).toBe(true);
    dialog.setAttribute('role', 'alertdialog');
    expect(dialogOpen()).toBe(true);
  });

  it('a frame that lands after the dialog left, before focus is back, says nothing', async () => {
    const say = vi.fn();
    const d = openDialog();
    afterDialogs(say);
    d.remove();
    d.unhide();
    await mutations();
    // The page is shown again but focus is on <body>: Radix has not returned it yet.
    expect(document.activeElement).toBe(document.body);
    flushFrame();
    expect(say).not.toHaveBeenCalled();
    // Radix's timeout: focus back on the trigger. The line is said a frame later.
    trigger.focus();
    expect(say).not.toHaveBeenCalled();
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('waits for the page to be un-hidden, even with focus back', async () => {
    const say = vi.fn();
    const d = openDialog();
    afterDialogs(say);
    d.remove();
    trigger.focus();
    await mutations();
    flushFrame();
    expect(say).not.toHaveBeenCalled();
    d.unhide();
    await mutations();
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('a dialog that opens again in the frame holds the line again', async () => {
    const say = vi.fn();
    const first = openDialog();
    afterDialogs(say);
    first.remove();
    first.unhide();
    trigger.focus();
    await mutations();
    const second = openDialog();
    flushFrame();
    expect(say).not.toHaveBeenCalled();
    second.remove();
    second.unhide();
    trigger.focus();
    await mutations();
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('when focus has nowhere to go, it is said RETURN_WAIT_MS after the dialog left', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const say = vi.fn();
    const d = openDialog();
    afterDialogs(say);
    d.remove();
    d.unhide();
    await vi.advanceTimersByTimeAsync(0);
    vi.advanceTimersByTime(RETURN_WAIT_MS - 1);
    flushFrame();
    expect(say).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('a change inside the open dialog does not start the wait: only the dialog leaving does', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const say = vi.fn();
    const d = openDialog();
    afterDialogs(say);
    // A re-render inside the sheet (a tick, the page refreshed behind it) while it stays open.
    d.dialog.setAttribute('data-state', 'open');
    d.dialog.append(document.createElement('span'));
    await vi.advanceTimersByTimeAsync(RETURN_WAIT_MS - 5);
    d.remove();
    d.unhide();
    await vi.advanceTimersByTimeAsync(10);
    flushFrame();
    // Focus is still on <body>: Radix has not returned it, and the wait started only now.
    expect(say).not.toHaveBeenCalled();
    trigger.focus();
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('a line that arrives after the dialog left but before the page is un-hidden is held', async () => {
    const say = vi.fn();
    const d = openDialog();
    d.remove();
    expect(dialogOpen()).toBe(false);
    expect(pageHeld()).toBe(true);
    afterDialogs(say);
    expect(say).not.toHaveBeenCalled();
    d.unhide();
    trigger.focus();
    await mutations();
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
    expect(pageHeld()).toBe(false);
  });

  it('held by a leftover marker and nothing else changes: said RETURN_WAIT_MS later', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const say = vi.fn();
    const page = document.getElementById('page')!;
    page.setAttribute('data-aria-hidden', 'true');
    trigger.focus();
    afterDialogs(say);
    expect(say).not.toHaveBeenCalled();
    vi.advanceTimersByTime(RETURN_WAIT_MS - 1);
    flushFrame();
    expect(say).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    flushFrame();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('cancel stops a held line, and a cancelled frame never says it', async () => {
    const say = vi.fn();
    const d = openDialog();
    const cancel = afterDialogs(say);
    cancel();
    d.remove();
    d.unhide();
    trigger.focus();
    await mutations();
    flushFrame();
    expect(say).not.toHaveBeenCalled();

    const again = openDialog();
    const cancelLate = afterDialogs(say);
    again.remove();
    again.unhide();
    trigger.focus();
    await mutations();
    cancelLate();
    flushFrame();
    expect(say).not.toHaveBeenCalled();
  });
});
