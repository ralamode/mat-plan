// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NAME_WRAP_CLASS } from '@/lib/constants';

import { Sheet, sheetStatusId } from './sheet';

afterEach(() => {
  // The geometry tests install a stub; leave it behind and an unrelated test inherits a viewport.
  Reflect.deleteProperty(window, 'visualViewport');
  cleanup();
  window.history.replaceState(null, '');
});

/**
 * COMPONENT TIER for U0, the shared sheet. The contract is `docs/plans/u0-sheet-primitive.md`.
 *
 * ⚠️ **What jsdom cannot do, so nothing here pretends to:** it has no `visualViewport` (the compact
 * rule and the keyboard geometry), no layout (the 360px and 200%-zoom widths), and no real back
 * gesture from a browser chrome. Those are `e2e/a11y.spec.ts`'s open-sheet test. What this file
 * pins is the part that is pure DOM contract — and the part most likely to rot, because Radix
 * supplies none of it: **focus return**.
 */
function Harness({
  variant,
  footer,
  status,
  statusKey,
  withLink,
  consumerClose,
  onReturned,
  onEscapeKeyDown,
  reopenFromHistory,
}: {
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  reopenFromHistory?: boolean;
  variant?: 'sheet' | 'dialog';
  footer?: React.ReactNode;
  status?: string;
  statusKey?: number;
  withLink?: boolean;
  consumerClose?: boolean;
  onReturned?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Bare `<main>` on purpose — see the detached-trigger test. It stands for a page OUTSIDE the app
  // shell (the error boundary, `/design/tokens`), which is where the runtime patch still earns its
  // keep; a harness that adds a `tabIndex` hides a fallback that does nothing.
  return (
    <main>
      <button ref={trigger} type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Sheet
        id="test-sheet"
        open={open}
        onOpenChange={setOpen}
        title="Pick a movement"
        returnFocusTo={trigger}
        variant={variant}
        footer={
          consumerClose ? (
            // 🔴 The shape EVERY real consumer uses: its own state setter, never Radix's
            // `onOpenChange`. `sheet-demo.tsx`'s own footer does exactly this.
            <button type="button" onClick={() => setOpen(false)}>
              Use as typed
            </button>
          ) : (
            footer
          )
        }
        status={status}
        statusKey={statusKey}
        onReturned={onReturned}
        onEscapeKeyDown={onEscapeKeyDown}
        reopenFromHistory={reopenFromHistory}
      >
        <p>Body</p>
        {withLink ? <a href="/elsewhere">Create a program</a> : null}
      </Sheet>
    </main>
  );
}

const dialog = () => screen.getByRole('dialog');

/**
 * ⚠️ **The trigger is captured BEFORE opening, and closing is flushed.** Two jsdom facts bite here,
 * and both are really the component working:
 *
 *  - once the sheet is open, Radix `aria-hidden`s every sibling of the portal, so `getByRole` can no
 *    longer see the trigger at all — the very mechanism criterion 46 relies on;
 *  - Radix returns focus from `FocusScope`'s cleanup behind a `setTimeout(0)`
 *    (`react-focus-scope@1.3.4`, its unmount cleanup), so an assertion made synchronously after the click reads
 *    the state before the handler ran.
 */
function openAndCapture() {
  const trigger = screen.getByRole('button', { name: 'Open' });
  fireEvent.click(trigger);
  return trigger;
}

async function closeVia(fn: () => void) {
  await act(async () => {
    fn();
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

/** Both Closes are named "Close"; the header icon is first in the DOM. */
const headerClose = () => screen.getAllByRole('button', { name: /close/i })[0]!;

describe('Sheet — the frame', () => {
  // ⚠️ **Renamed at PICK-1 PR 3.** It was called "names itself from the title, which is also the
  // initial focus target" and asserted only the name — nothing in it looked at focus, and nothing in
  // `sheet.tsx` wired `onOpenAutoFocus`, so the second half of the name was a claim no test made and
  // no code kept. The name now says what it checks; the focus target has its own case below.
  it('names itself from the title', () => {
    render(<Harness />);
    openAndCapture();
    // Radix wires `aria-labelledby` to the Title; the name is what a screen reader announces on
    // open. No jest-dom in this repo, so the IDREF is resolved by hand — which also pins the
    // indirection rather than trusting a matcher to follow it.
    expect(dialog().getAttribute('aria-labelledby')).toBeTruthy();
    const titleId = dialog().getAttribute('aria-labelledby')!;
    expect(document.getElementById(titleId)?.textContent).toBe('Pick a movement');
  });

  it('lets a long unbroken title wrap, so a name cannot push Close off a narrow screen', () => {
    render(<Harness />);
    openAndCapture();
    const titleId = dialog().getAttribute('aria-labelledby')!;
    const title = document.getElementById(titleId)!;
    for (const cls of NAME_WRAP_CLASS.split(' ')) expect(title.className).toContain(cls);
  });

  it('focuses what `initialFocus` names', () => {
    // 🔴 What this CAN and CANNOT prove, stated so the next reader does not over-read it. It proves
    // the sheet calls `focus()` on the right element — the wiring PICK-1 PR 3 added, which did not
    // exist before. It does NOT prove where a real browser leaves focus: jsdom's focus handling
    // under Radix's `FocusScope` would not settle that (four probes disagreed), so the question
    // belongs to PR 4's e2e. A test that cannot answer a question should not be named for it.
    const focused: string[] = [];
    const Spy = () => {
      const target = useRef<HTMLButtonElement>(null);
      const trigger = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(false);
      return (
        <main>
          <button ref={trigger} type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Sheet
            id="spy"
            open={open}
            onOpenChange={setOpen}
            title="Pick a movement"
            returnFocusTo={trigger}
            initialFocus={target}
          >
            <button ref={target} type="button" onFocus={() => focused.push('named target')}>
              Named target
            </button>
          </Sheet>
        </main>
      );
    };
    render(<Spy />);
    act(() => {
      screen.getByRole('button', { name: 'Open' }).click();
    });
    expect(focused).toContain('named target');
  });

  it('focuses the TITLE when `initialFocus` is omitted', () => {
    // 🔴 **Its own test, because the case above was named for both halves and asserted one.** The
    // default is the claim this file has made since U0 — "the title is the initial focus target" —
    // and until PR 3 wired `onOpenAutoFocus` nothing made it true. A test name that promises two
    // behaviours and checks one is the shape that let the original slip through.
    //
    // ⚠️ Same limit as above: this proves the sheet CALLS `focus()` on the title, via the event that
    // reaches it. Where a real browser leaves focus afterwards is PR 4's e2e.
    const focusedText: (string | null)[] = [];
    const onFocusIn = (e: Event) => focusedText.push((e.target as HTMLElement).textContent);
    document.addEventListener('focusin', onFocusIn);
    try {
      render(<Harness />);
      openAndCapture();
      // The harness's own title, which is also what the `Dialog.Title` renders.
      expect(focusedText).toContain('Pick a movement');
    } finally {
      document.removeEventListener('focusin', onFocusIn);
    }
  });

  it('gives the in-sheet status region the id `sheetStatusId` derives, so a control can describe from it', () => {
    render(<Harness status="3 matches" />);
    openAndCapture();
    const region = dialog().querySelector('[role="status"]');
    // 🔴 **The LITERAL is on the assertion side, exactly once** — the deliberate exception in
    // AGENTS.md's constants rule. Asserting `sheetStatusId('test-sheet')` here would put the helper
    // on both sides, so changing the suffix would change both identically: probed, and it reported
    // GREEN under a mutation that renamed `-status` to `-live`. A contract test that pins a value
    // must not compute the expectation from the thing it is pinning.
    expect(region?.id).toBe('test-sheet-status');
    // …and the helper agrees with it, which is what makes a consumer safe to use the helper.
    expect(sheetStatusId('test-sheet')).toBe(region?.id);
  });

  it('`statusKey`: the same status text with a new key is a new node, so it is read again (FAM-1 15c)', () => {
    const view = render(<Harness status="Moved to 2 of 2" statusKey={1} />);
    openAndCapture();
    const region = () => dialog().querySelector('[role="status"]')!;
    const first = region().firstElementChild;
    expect(region().textContent).toBe('Moved to 2 of 2');
    view.rerender(<Harness status="Moved to 2 of 2" statusKey={2} />);
    expect(region().textContent).toBe('Moved to 2 of 2');
    expect(region().firstElementChild).not.toBe(first);
  });

  it('renders an overlay even for the full-screen sheet — the scroll lock lives on it', () => {
    render(<Harness />);
    openAndCapture();
    // 🔴 `RemoveScroll` wraps the OVERLAY, not the content. A future "a full-screen sheet needs no
    // scrim" edit would silently remove the iOS touch interception.
    expect(document.body.hasAttribute('data-scroll-locked')).toBe(true);
  });

  it('unlocks scroll when it closes', async () => {
    render(<Harness />);
    openAndCapture();
    await closeVia(() => fireEvent.click(headerClose()));
    expect(document.body.hasAttribute('data-scroll-locked')).toBe(false);
  });

  it('renders a Close in the FOOTER when the consumer passes none', () => {
    render(<Harness />);
    openAndCapture();
    // Not decoration: on a phone the header's top-right icon is the hardest one-handed target, and
    // an installed PWA has no edge-swipe to fall back on.
    expect(screen.getAllByRole('button', { name: /close/i }).length).toBeGreaterThanOrEqual(2);
  });

  it('uses the consumer’s footer when given one, and still keeps the header Close', () => {
    render(<Harness footer={<button type="button">Use as typed</button>} />);
    openAndCapture();
    expect(screen.getByRole('button', { name: 'Use as typed' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /close/i }).length).toBe(1);
  });
});

describe('Sheet — focus return, which Radix does NOT do for us', () => {
  /**
   * 🔴 `DialogContentModal` composes `onCloseAutoFocus` with `preventDefault()` and focuses
   * `triggerRef.current` — `null` here, because this design uses no `Dialog.Trigger`. The
   * `preventDefault()` also disables FocusScope's own fallback. Without the Sheet's handler, EVERY
   * close path lands on `<body>`.
   */
  it('returns focus to the trigger on Close', async () => {
    render(<Harness />);
    const trigger = openAndCapture();
    // Start state asserted, or this measures the end state twice (lessons.md → guards that pass
    // while guarding nothing).
    expect(document.activeElement).not.toBe(trigger);
    await closeVia(() => fireEvent.click(headerClose()));
    expect(document.activeElement).toBe(trigger);
  });

  it('calls onReturned once, AFTER focus is back on the trigger, and not on open', async () => {
    let focusedAtCall: Element | null = null;
    const onReturned = vi.fn(() => {
      focusedAtCall = document.activeElement;
    });
    render(<Harness onReturned={onReturned} />);
    const trigger = openAndCapture();
    expect(onReturned).not.toHaveBeenCalled();
    await closeVia(() => fireEvent.click(headerClose()));
    expect(onReturned).toHaveBeenCalledTimes(1);
    expect(focusedAtCall).toBe(trigger);
  });

  it('returns focus on Escape too', async () => {
    render(<Harness />);
    const trigger = openAndCapture();
    expect(document.activeElement).not.toBe(trigger);
    await closeVia(() => fireEvent.keyDown(dialog(), { key: 'Escape' }));
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the sheet open when the consumer's onEscapeKeyDown prevents the default", () => {
    // The movement picker's filter panel closes ITSELF on Escape and leaves the list open (CAT-3
    // B2-ii). Without `preventDefault` the same key closes the sheet, as the test above shows.
    const onEscapeKeyDown = vi.fn((event: KeyboardEvent) => event.preventDefault());
    render(<Harness onEscapeKeyDown={onEscapeKeyDown} />);
    openAndCapture();
    fireEvent.keyDown(dialog(), { key: 'Escape' });
    expect(onEscapeKeyDown).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it("ignores a held Escape's repeats, with or without a consumer's handler; a press still closes", async () => {
    // A repeat after a step back (the picker's panel) or a nested layer's close is not a new press.
    render(<Harness />);
    const trigger = openAndCapture();
    // Still open is the check: Radix prevents the default of an Escape it closes on, too.
    fireEvent.keyDown(dialog(), { key: 'Escape', repeat: true });
    expect(screen.queryByRole('dialog')).not.toBeNull();
    await closeVia(() => fireEvent.keyDown(dialog(), { key: 'Escape' }));
    expect(document.activeElement).toBe(trigger);

    cleanup();
    const onEscapeKeyDown = vi.fn();
    render(<Harness onEscapeKeyDown={onEscapeKeyDown} />);
    openAndCapture();
    fireEvent.keyDown(dialog(), { key: 'Escape', repeat: true });
    expect(onEscapeKeyDown).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('still closes on Escape when the consumer only listens', async () => {
    const onEscapeKeyDown = vi.fn();
    render(<Harness onEscapeKeyDown={onEscapeKeyDown} />);
    const trigger = openAndCapture();
    await closeVia(() => fireEvent.keyDown(dialog(), { key: 'Escape' }));
    expect(onEscapeKeyDown).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it('falls back to main rather than <body> when the trigger has been detached', async () => {
    // The picker's trigger card can be re-rendered away by the very pick that closes the sheet.
    // `focus()` on a detached node is a SILENT no-op, which would leave a screen-reader user at the
    // top of the document with no indication anything happened.
    // ⚠️ **Genuinely DETACHED, not merely null.** A `createRef()` that was never attached has
    // `current === null`, which an `if (el)` check catches just as well — so a test built on one
    // would pass with the `isConnected` guard deleted, and prove nothing. This node is created,
    // attached, then removed, which is what the picker does to its own trigger card.
    const stale = document.createElement('button');
    document.body.appendChild(stale);
    const detached = { current: stale } as React.RefObject<HTMLElement | null>;
    stale.remove();
    expect(stale.isConnected).toBe(false);
    // The pick path `onReturned` exists for: the trigger card is gone, focus goes to `main`, and the
    // announcement must still run, after that focus.
    let focusedAtCall: Element | null = null;
    const onReturned = vi.fn(() => {
      focusedAtCall = document.activeElement;
    });

    function Detached() {
      const [open, setOpen] = useState(true);
      // 🔴 **A BARE `<main>`, no `tabIndex`** — and that is the point of this harness. The first
      // version wrote `<main tabIndex={-1}>`, which NO page then had, so the test asserted focus
      // landing on an element the real app left unfocusable. It passed while the fallback was a
      // silent no-op in production.
      //
      // ⚠️ **`UI-5` made the app's shell pages focusable** (`AppShell` sets `id` + `tabIndex={-1}`),
      // so this harness no longer stands for every page — it stands for the two outside the shell,
      // which is precisely the case the runtime patch now exists for. Keep it bare: it is what
      // proves the component still makes its own target focusable when nothing else did.
      return (
        <main>
          <Sheet
            id="detached"
            open={open}
            onOpenChange={setOpen}
            title="T"
            returnFocusTo={detached}
            onReturned={onReturned}
          >
            <p>Body</p>
          </Sheet>
        </main>
      );
    }
    render(<Detached />);
    await closeVia(() => fireEvent.click(headerClose()));
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.tagName).toBe('MAIN');
    expect((document.activeElement as HTMLElement).tabIndex).toBe(-1);
    expect(onReturned).toHaveBeenCalledTimes(1);
    expect((focusedAtCall as Element | null)?.tagName).toBe('MAIN');
  });
});

describe('Sheet — criterion 46, the live region', () => {
  it('puts the status region INSIDE the dialog', () => {
    render(<Harness status="3 matches" />);
    openAndCapture();
    // Radix `aria-hidden`s every sibling of the portal, so a page-level region is dropped by a
    // screen reader while this is open. Being a descendant is the whole point.
    const region = screen.getByRole('status');
    expect(dialog().contains(region)).toBe(true);
    expect(region.textContent).toBe('3 matches');
  });

  it('mounts the region with empty text, so the first message is announced', () => {
    render(<Harness />);
    openAndCapture();
    // A live region that mounts together with its text is never announced — `announcer.tsx` rule 1.
    expect(screen.getByRole('status').textContent).toBe('');
  });
});

/**
 * 🔴 **This tier can prove the properties are WRITTEN; only the e2e can prove they are right.**
 * jsdom has no visual viewport, but a stub is enough for the defect that shipped: the effect read a
 * ref that was still `null`, because `Dialog.Portal` mounts Content in a second commit, so nothing
 * was ever written and the sheet fell back to the layout viewport — the exact thing A2 exists to
 * prevent. A stub cannot catch a wrong `calc()`; it catches the hook not running at all, which is
 * what happened. The real geometry is `e2e/a11y.spec.ts`.
 */
/**
 * Whether `el` scrolls with the list (compact) rather than staying pinned at the sheet's bottom.
 * One scroller holds both either way; pinned is the footer being `sticky bottom-0`.
 */
function scrollsWithBody(el: HTMLElement): boolean {
  return !el.closest('.sticky');
}

describe('Sheet — the keyboard geometry', () => {
  function withVisualViewport(height: number, offsetTop = 0) {
    const vv = Object.assign(new EventTarget(), { height, offsetTop });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    return vv;
  }

  it('writes the visual viewport onto the content element on open', () => {
    withVisualViewport(640, 12);
    render(<Harness />);
    openAndCapture();
    expect(dialog().style.getPropertyValue('--sheet-vvh')).toBe('640px');
    expect(dialog().style.getPropertyValue('--sheet-vvt')).toBe('12px');
  });

  it('re-writes them when the keyboard opens, and flips to the compact layout', () => {
    const vv = withVisualViewport(640);
    render(<Harness footer={<button type="button">Use as typed</button>} />);
    openAndCapture();
    // Pinned: the footer sits below the scrolling body, not inside any scroller.
    const action = screen.getByRole('button', { name: 'Use as typed' });
    expect(scrollsWithBody(action)).toBe(false);
    expect(action.parentElement!.classList.contains('border-t')).toBe(true);

    // 844×390 landscape with the keyboard up: ~190px of visual viewport. Two pinned bars would
    // leave about 30px of list, so under COMPACT_VIEWPORT_HEIGHT the footer scrolls with the body.
    act(() => {
      Object.assign(vv, { height: 190 });
      vv.dispatchEvent(new Event('resize'));
    });
    expect(dialog().style.getPropertyValue('--sheet-vvh')).toBe('190px');
    expect(scrollsWithBody(screen.getByRole('button', { name: 'Use as typed' }))).toBe(true);
    // Under the keyboard it is the end of the list, with no line above it.
    expect(action.parentElement!.classList.contains('border-t')).toBe(false);
    // 🔴 The SAME element, not a re-mounted copy: a flip must not drop focus from a footer button.
    expect(screen.getByRole('button', { name: 'Use as typed' })).toBe(action);
    // Compact still truncates the title: tailwind-merge keeps `truncate` beside NAME_WRAP_CLASS,
    // and `nowrap` wins, so a long name stays on one line while the keyboard is up.
    const title = document.getElementById(dialog().getAttribute('aria-labelledby')!)!;
    expect(title.className).toContain('truncate');
  });

  it('keeps focus on a footer button when the keyboard opens and closes (compact flips)', () => {
    const vv = withVisualViewport(640);
    render(<Harness footer={<button type="button">Create</button>} />);
    openAndCapture();
    const create = screen.getByRole('button', { name: 'Create' });
    act(() => create.focus());
    expect(document.activeElement).toBe(create);
    for (const height of [300, 640]) {
      act(() => {
        Object.assign(vv, { height });
        vv.dispatchEvent(new Event('resize'));
      });
      expect(create.isConnected).toBe(true);
      expect(document.activeElement).toBe(create);
    }
  });

  it('keeps the list’s scroll position when the keyboard opens and closes (one scroller)', () => {
    const vv = withVisualViewport(640);
    render(<Harness footer={<button type="button">Add</button>} />);
    openAndCapture();
    const scroller = dialog().querySelector('.overflow-y-auto')!;
    scroller.scrollTop = 600;
    for (const height of [300, 640]) {
      act(() => {
        Object.assign(vv, { height });
        vv.dispatchEvent(new Event('resize'));
      });
      // The SAME scroller, so the offset it holds is the one the user scrolled to.
      expect(dialog().querySelector('.overflow-y-auto')).toBe(scroller);
      expect(scroller.scrollTop).toBe(600);
    }
  });

  it('keeps a one-button footer pinned at 520px under the default threshold', () => {
    withVisualViewport(520);
    render(<Harness footer={<button type="button">Add</button>} />);
    openAndCapture();
    expect(scrollsWithBody(screen.getByRole('button', { name: 'Add' }))).toBe(false);
  });

  /**
   * 🔴 **Asserts the CLASS, not the pixel, and that is deliberate.** jsdom resolves neither
   * `env(safe-area-inset-top)` nor a breakpoint, so the rendered inset is unobservable here. The
   * defect is not a wrong value: it is `cn` running `tailwind-merge` (`lib/utils.ts:5`) and
   * silently DROPPING the base `pt-…` because a compact `py-2` conflicts with it — leaving the
   * title under the status bar on a notched phone in landscape, the one device compact exists for.
   * A dropped class is visible in the class string, so that is what this watches.
   */
  it('keeps the safe-area top inset under compact, which tailwind-merge would drop', () => {
    const vv = withVisualViewport(190);
    render(<Harness />);
    openAndCapture();
    act(() => {
      vv.dispatchEvent(new Event('resize'));
    });
    const header = dialog().querySelector('.border-b');
    expect(header?.className).toContain('safe-area-inset-top');
  });
});

describe('Sheet — the back gesture', () => {
  it('pushes one history entry on open and pops it on a normal close', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness />);
    openAndCapture();
    // The entry carries the sheet's id AND the token of the document that wrote it — see the
    // "previous document" test for what the second field is load-bearing for.
    expect(push).toHaveBeenCalledWith({ sheet: 'test-sheet', doc: expect.any(String) }, '');

    await closeVia(() => fireEvent.click(headerClose()));
    expect(back).toHaveBeenCalledTimes(1);
    push.mockRestore();
    back.mockRestore();
  });

  it('a popstate close does NOT pop a second entry', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness />);
    openAndCapture();
    // ⚠️ **The history state must actually MOVE first.** A bare `dispatchEvent` leaves
    // `window.history.state` reading `{sheet: …}`, so the component correctly concludes it is still
    // on its own entry and stays open — the test would then be asserting against a back press that
    // never happened. `replaceState` stands in for the browser having popped to another entry.
    await closeVia(() => {
      window.history.replaceState({ other: true }, '');
      window.dispatchEvent(new PopStateEvent('popstate', { state: { other: true } }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });

  /**
   * 🔴 **The path every real consumer takes, and the one that shipped broken.** The pop used to live
   * in the `Dialog.Root` handler, so it only ran for closes Radix initiated (✕, Escape, outside
   * tap). A consumer closing through its own `setOpen(false)` — the shape of every call site,
   * including this sheet's own demo footer — pushed an entry and never popped it. The next sheet
   * then stacked on the orphan, so dismissing THAT one popped back onto the first and reopened a
   * sheet the user had already closed.
   */
  it('pops the entry when the CONSUMER closes it, not only when Radix does', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness consumerClose />);
    openAndCapture();
    await closeVia(() => fireEvent.click(screen.getByRole('button', { name: 'Use as typed' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  /**
   * 🔴 **The cross-route half of A10.** A link that leaves the route unmounts the component, so no
   * `popstate` listener survives to hear the back press: the page is rebuilt from `open = false`
   * while the entry still says the sheet was open. Reading history on mount is the only thing that
   * can restore it, and the first implementation did not have it — leaving ASSIGN-1's real case
   * (criterion 36) with a back press that did nothing.
   */
  it('restores itself on MOUNT when the landed-on entry is its own', () => {
    // 🔴 **The entry is written by the component, not hand-rolled.** It carries a per-document
    // token as well as the id, so a literal `{ sheet: 'test-sheet' }` would not match — and a test
    // that hand-rolls the shape stops testing the shape. Opening once and remounting is also the
    // faithful sequence: a cross-route link unmounts this component while the entry stays put.
    const { unmount } = render(<Harness />);
    openAndCapture();
    const entry = window.history.state;
    expect(entry?.sheet).toBe('test-sheet');

    unmount();
    window.history.replaceState(entry, ''); // the browser is still sitting on that entry
    render(<Harness />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('does NOT restore on mount for another sheet’s entry', () => {
    const { unmount } = render(<Harness />);
    openAndCapture();
    const entry = window.history.state;
    unmount();
    // Ids are the history keys; a stale entry from a different sheet must not open this one.
    window.history.replaceState({ ...entry, sheet: 'some-other-sheet' }, '');
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /**
   * 🔴 **The reload, which the e2e found and the id alone could not distinguish.** `history.state`
   * outlives the document, so a restore keyed on the id reopened the sheet after a refresh — a
   * modal sitting there in a document the user never opened it in, emptied of whatever had been
   * typed. The entry records which document wrote it; a new document has a new token.
   */
  it('does NOT restore from an entry written by a previous document', () => {
    window.history.replaceState({ sheet: 'test-sheet', doc: 'a-previous-document' }, '');
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /**
   * 🔴 The navigation case. A sheet may hold a route link (ASSIGN-1's "Create a program",
   * criterion 36): the link pushes a SECOND entry on top of ours, so an unconditional
   * `history.back()` would pop THAT one and bounce the parent back with the sheet shut.
   */
  it('does not pop when the top entry is no longer this sheet’s', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness withLink />);
    openAndCapture();
    // Stand in for the router pushing a route entry over ours. A real one has another URL: Next
    // replaces, never pushes, for a navigation to the URL already shown (`app-router.js`).
    const here = window.location.pathname;
    try {
      window.history.pushState({ some: 'route' }, '', '/elsewhere');
      await closeVia(() => fireEvent.click(headerClose()));
      expect(back).not.toHaveBeenCalled();
    } finally {
      // The URL-based pop is order-sensitive: never leave `/elsewhere` to the next test.
      window.history.replaceState(null, '', here);
      back.mockRestore();
    }
  });

  /**
   * 🔴 **A server action while the sheet is open, then a close** (proved in a browser, 2026-11-19:
   * the item picker's "+ New item", then Close, left one dead Back press). Next's router rewrites the
   * current entry without `sheet` (`preserveCustomHistoryState: false`), at the same URL.
   */
  it('still pops its entry when the router rewrote it at the same URL while open', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness consumerClose />);
    openAndCapture();
    window.history.replaceState({ __NA: true }, '');
    await closeVia(() => fireEvent.click(screen.getByRole('button', { name: 'Use as typed' })));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('a sheet reopened onto its own entry (no push) still pops after the rewrite', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const push = vi.spyOn(window.history, 'pushState');
    render(<Harness consumerClose />);
    openAndCapture();
    const token = (window.history.state as { doc: string }).doc;
    cleanup();
    push.mockClear();
    // Landed back on our entry: the restore on mount reopens without pushing.
    window.history.replaceState({ sheet: 'test-sheet', doc: token }, '');
    render(<Harness consumerClose />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    window.history.replaceState({ __NA: true }, '');
    await closeVia(() => fireEvent.click(screen.getByRole('button', { name: 'Use as typed' })));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
    push.mockRestore();
  });

  it('a Back press after that rewrite closes it without popping a second entry', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness />);
    openAndCapture();
    window.history.replaceState({ __NA: true }, '');
    // The browser has gone back to the entry under ours: same URL, not ours.
    await closeVia(() =>
      window.dispatchEvent(new PopStateEvent('popstate', { state: { __NA: true } })),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });
});

/**
 * `reopenFromHistory` (FAM-1 15c follow-up): a sheet whose trigger the page has hidden must not come
 * back on Forward. Each case first opens and closes the sheet, so its entry is real, then stands on
 * that entry again as Forward would.
 */
describe('Sheet — reopenFromHistory', () => {
  /** Open, close through the consumer, and return the entry the sheet wrote. */
  async function openCloseAndTakeEntry(back: ReturnType<typeof vi.spyOn>) {
    openAndCapture();
    const entry = window.history.state;
    expect(entry?.sheet).toBe('test-sheet');
    await closeVia(() => fireEvent.click(screen.getByRole('button', { name: 'Use as typed' })));
    expect(screen.queryByRole('dialog')).toBeNull();
    back.mockClear();
    return entry;
  }

  async function forwardOnto(entry: unknown) {
    await closeVia(() => {
      window.history.replaceState(entry, '');
      window.dispatchEvent(new PopStateEvent('popstate', { state: entry }));
    });
  }

  it('refused: Forward onto its entry bounces back once and stays closed', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness consumerClose reopenFromHistory={false} />);
    const entry = await openCloseAndTakeEntry(back);
    await forwardOnto(entry);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
    // The bounce lands on the entry below (the page's): that popstate does nothing further, so no
    // Back press is left dead and nothing else is popped.
    await closeVia(() => {
      window.history.replaceState({ page: true }, '');
      window.dispatchEvent(new PopStateEvent('popstate', { state: { page: true } }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('refused: the restore on mount stays shut and never calls back()', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { unmount } = render(<Harness reopenFromHistory={false} />);
    openAndCapture();
    const entry = window.history.state;
    unmount();
    back.mockClear();
    window.history.replaceState(entry, '');
    render(<Harness reopenFromHistory={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });

  it('by default, Forward onto its entry reopens it and does not call back()', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<Harness consumerClose />);
    const entry = await openCloseAndTakeEntry(back);
    await forwardOnto(entry);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });
});

describe('Sheet — the dialog variant', () => {
  /**
   * ⚠️ **The first version of this test rendered the dialog and asserted it existed** — it passed
   * identically with A9 deleted, with `variant` ignored, and with the two branches swapped. The
   * asymmetry IS the behaviour, so both variants have to be driven and the two results compared.
   *
   * `pointerdown` on `document.body`: Radix's `DismissableLayer` listens on the document and treats
   * a target the layer does not contain as outside. The portal mounts *into* body, so body itself is
   * outside the content — which is what a tap on the scrim is.
   *
   * ⚠️ **Two timing details, both read from the pinned source rather than guessed.** The
   * `pointerdown` listener is attached inside a `setTimeout(0)`
   * (`react-dismissable-layer@1.2.1`), so a press fired straight after render hits nothing; and a
   * primary-button press can be deferred to the following `click`, so both are dispatched.
   */
  async function tapOutside(variant: 'sheet' | 'dialog') {
    const onOpenChange = vi.fn();
    render(
      <Sheet
        id={`tap-${variant}`}
        open
        onOpenChange={onOpenChange}
        title="Clear Tuesday?"
        returnFocusTo={createRef()}
        variant={variant}
      >
        <p>Every live entry is removed.</p>
      </Sheet>,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    await act(async () => {
      fireEvent.pointerDown(document.body);
      fireEvent.click(document.body);
      await new Promise((r) => setTimeout(r, 0));
    });
    return onOpenChange;
  }

  it('the dialog variant closes on an outside tap — a confirm loses nothing to a mis-tap', async () => {
    expect(await tapOutside('dialog')).toHaveBeenCalledWith(false);
  });

  it('the sheet variant REFUSES an outside tap — unsaved toggles with no undo', async () => {
    // M12 chose full screen on phones so there is "no backdrop to mis-tap"; above 600px the same
    // sheet shows ~300px of scrim on a tablet, so the intent has to be re-applied by hand.
    expect(await tapOutside('sheet')).not.toHaveBeenCalled();
  });
});

/**
 * `focusKey` and `footerScrolls`: for a sheet that swaps its content while open (Put on's weight
 * check). Both off by default, and the "off" cases matter most: every sheet shares this file.
 */
describe('Sheet — a swap while open', () => {
  function Swapping({ keys }: { keys: readonly (number | undefined)[] }) {
    const [at, setAt] = useState(0);
    const trigger = useRef<HTMLButtonElement>(null);
    return (
      <Sheet
        id="swap"
        open
        onOpenChange={() => {}}
        title={`Step ${at}`}
        returnFocusTo={trigger}
        focusKey={keys[at]}
        footer={
          <button type="button" onClick={() => setAt(at + 1)}>
            Next
          </button>
        }
      >
        <p data-testid="body">Body</p>
      </Sheet>
    );
  }
  const next = () => {
    const button = screen.getByRole('button', { name: 'Next' });
    button.focus();
    fireEvent.click(button);
  };
  const scroller = () => screen.getByTestId('body').parentElement!.parentElement!;

  it('a new focusKey focuses the title and scrolls the body to the top; the same one does not', () => {
    render(<Swapping keys={[undefined, 1, 1, 2]} />);
    const title = () => screen.getByRole('heading', { level: 2 });
    for (const moves of [true, false, true]) {
      scroller().scrollTop = 50;
      next();
      expect(document.activeElement === title()).toBe(moves);
      expect(scroller().scrollTop).toBe(moves ? 0 : 50);
    }
  });

  it('without a focusKey, or when it goes away, focus and scroll stay', () => {
    render(<Swapping keys={[undefined, undefined, 1, undefined]} />);
    scroller().scrollTop = 50;
    next();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    expect(scroller().scrollTop).toBe(50);
    next();
    scroller().scrollTop = 50;
    next();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    expect(scroller().scrollTop).toBe(50);
  });
});

describe('Sheet — a footer taller than half its scroller', () => {
  /** jsdom has no layout: a 900px panel, a 600px scroller, and the footer as tall as each test says. */
  let footerHeight = 0;
  let resized: (() => void)[] = [];
  beforeEach(() => {
    resized = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const panel = this.getAttribute('role') === 'dialog';
      const height = panel ? 900 : this.classList.contains('overflow-y-auto') ? 600 : footerHeight;
      return { height } as DOMRect;
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const sheet = (footerScrolls?: boolean) => {
    const trigger = createRef<HTMLButtonElement>();
    const at = (open: boolean) => (
      <Sheet
        id="tall"
        open={open}
        onOpenChange={() => {}}
        title="Tall"
        returnFocusTo={trigger}
        footerScrolls={footerScrolls}
        footer={<button type="button">Start</button>}
      >
        <p>Body</p>
      </Sheet>
    );
    const { rerender } = render(at(true));
    setOpen = (open) => rerender(at(open));
    return screen.getByRole('button', { name: 'Start' });
  };
  /** Closes and opens the same mounted sheet, as a page that keeps one does. */
  let setOpen: (open: boolean) => void;

  const resizeTo = (height: number) => {
    footerHeight = height;
    act(() => resized.forEach((run) => run()));
  };

  it('scrolls with the body once it is taller, and keeps the button mounted', () => {
    footerHeight = 300;
    const button = sheet(true);
    expect(scrollsWithBody(button)).toBe(false);
    button.focus();
    resizeTo(301);
    expect(scrollsWithBody(button)).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it('🔴 never comes back over the row just tapped: it scrolls until the sheet closes', () => {
    footerHeight = 301;
    const button = sheet(true);
    resizeTo(100);
    expect(scrollsWithBody(button)).toBe(true);
    setOpen(false);
    setOpen(true);
    expect(scrollsWithBody(screen.getByRole('button', { name: 'Start' }))).toBe(false);
  });

  it('pinned, it has its top border and the scroll padding; unpinned, only the border', () => {
    footerHeight = 300;
    const footer = sheet(true).parentElement!;
    const scroller = footer.parentElement!;
    const padded = () => scroller.className.includes('scroll-pb-');
    expect(footer.classList.contains('border-t')).toBe(true);
    expect(padded()).toBe(true);
    resizeTo(301);
    expect(footer.classList.contains('border-t')).toBe(true);
    expect(padded()).toBe(false);
  });

  it('off by default: however tall, the footer stays pinned', () => {
    footerHeight = 500;
    expect(scrollsWithBody(sheet())).toBe(false);
  });
});
