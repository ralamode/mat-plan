// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  StatusActionButton,
  StatusLine,
  useStatusLine,
  type Report,
  type StatusAction,
} from './status-line';
import { manualFrames } from './test-frames';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Waits past the status line's clear-then-set frame. */
const frames = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

/** Lets a task run (a `setTimeout(0)`), with no frame. */
const afterATask = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

/** A bar as the program page builds it: the line first, the button only with an action. */
function Bar({ onReady }: { onReady(api: { report: Report; seq: () => number }): void }) {
  const { status, report, seq } = useStatusLine();
  useEffect(() => {
    onReady({ report, seq });
  }, [onReady, report, seq]);
  return (
    <div>
      <StatusLine status={status} />
      {status.action ? <StatusActionButton key={status.action.key} action={status.action} /> : null}
    </div>
  );
}

function mount() {
  let api!: { report: Report; seq: () => number };
  render(<Bar onReady={(a) => (api = a)} />);
  return api;
}

const action = (key: string, run: () => Promise<void> = async () => {}): StatusAction => ({
  key,
  label: 'Move back',
  name: 'Move back to today, Ana’s Heavy B',
  pendingLabel: 'Moving back…',
  pendingName: 'Moving back to today, Ana’s Heavy B…',
  run,
});
const button = () => screen.queryByRole('button');

describe('the status line’s action (BETA1-G1 P2b)', () => {
  it('rides the cleared frame: the button is there before the line is', async () => {
    const { report } = mount();
    act(() => report('Moved.', 'status', action('m1')));
    expect(button()).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    await frames();
    expect(screen.getByRole('status').textContent).toBe('Moved.');
    expect(button()!.getAttribute('aria-label')).toBe('Move back to today, Ana’s Heavy B');
    expect(button()!.textContent).toBe('Move back');
  });

  it('the same key keeps the button’s node, and its focus, across a new line', async () => {
    const { report } = mount();
    const a = action('m1');
    act(() => report('Moved.', 'status', a));
    await frames();
    const node = button()!;
    node.focus();
    act(() => report('Couldn’t move it back.', 'alert', a));
    await frames();
    expect(button()).toBe(node);
    expect(document.activeElement).toBe(node);
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t move it back.');
  });

  it('a report without an action removes the button', async () => {
    const { report } = mount();
    act(() => report('Moved.', 'status', action('m1')));
    await frames();
    act(() => report('Renamed.'));
    expect(button()).toBeNull();
    act(() => report('Moved.', 'status', action('m2')));
    act(() => report(''));
    expect(button()).toBeNull();
    // Still gone after the earlier report's frame (C-3).
    await frames();
    expect(button()).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('a second tap while one is in flight is one call, and the pending words show', async () => {
    let finish: () => void = () => {};
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { report } = mount();
    act(() => report('Moved.', 'status', action('m1', run)));
    await frames();
    fireEvent.click(button()!);
    fireEvent.click(button()!);
    expect(run).toHaveBeenCalledTimes(1);
    expect(button()!.textContent).toBe('Moving back…');
    expect(button()!.getAttribute('aria-label')).toBe('Moving back to today, Ana’s Heavy B…');
    expect(button()!.getAttribute('aria-disabled')).toBe('true');
    await act(async () => finish());
    await frames();
    expect(button()!.textContent).toBe('Move back');
    fireEvent.click(button()!);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('an answer that drops the button in its own frame: the button leaves still pending', async () => {
    const flush = manualFrames();
    let finish: () => void = () => {};
    const labels: string[] = [];
    const { report } = mount();
    // As Move back's answer: queue the report's frame, then resolve.
    const run = () =>
      new Promise<void>((resolve) => {
        finish = () => {
          requestAnimationFrame(() => report('Ana’s Heavy B is back on today.'));
          resolve();
        };
      });
    act(() => report('Moved.', 'status', action('m1', run)));
    flush();
    const seen = new MutationObserver(() => {
      const b = button();
      if (b) labels.push(`${b.textContent}|${b.getAttribute('aria-label')}`);
    });
    seen.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    fireEvent.click(button()!);
    await act(async () => finish());
    // A task later, before the frame (a `setTimeout` reset would have run): still pending.
    await afterATask();
    expect(button()!.textContent).toBe('Moving back…');
    expect(button()!.getAttribute('aria-disabled')).toBe('true');
    // One frame: the answer's report and the reset land together, and the button goes.
    flush();
    seen.disconnect();
    expect(button()).toBeNull();
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((l) => l.startsWith('Moving back…|Moving back'))).toBe(true);
  });

  it('a kept button (a retry) is live again in the frame after its answer, and ignores a tap before it', async () => {
    const flush = manualFrames();
    let finish: () => void = () => {};
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { report } = mount();
    const kept = action('m1', run);
    act(() => report('Moved.', 'status', kept));
    flush();
    fireEvent.click(button()!);
    // The retry: the same action, reported at once, then the run resolves.
    await act(async () => {
      report('Couldn’t move it back. Try again.', 'alert', kept);
      finish();
    });
    await afterATask();
    // Still marked pending until the frame, so a tap now is ignored, as aria-disabled says.
    expect(button()!.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button()!);
    expect(run).toHaveBeenCalledTimes(1);
    flush();
    expect(button()!.textContent).toBe('Move back');
    expect(button()!.getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(button()!);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('`seq()` counts reports, raised at once, before the line is set', async () => {
    const { report, seq } = mount();
    expect(seq()).toBe(0);
    act(() => report('One.'));
    expect(seq()).toBe(1);
    act(() => report(''));
    expect(seq()).toBe(2);
  });

  it('a spoken suffix is a second, sr-only node of the visible live region: no aria-hidden twin', async () => {
    const { report } = mount();
    act(() =>
      report('Moved.', 'status', action('m1'), 'Move back is at the bottom of the screen.'),
    );
    await frames();
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('Moved. Move back is at the bottom of the screen.');
    // The region is the banner a sighted parent sees; only its pointer node is hidden from sight.
    expect(region.className).toContain('bg-muted');
    expect(region.className).not.toMatch(/(^|\s)sr-only(\s|$)/);
    expect(region.className).toContain('[&>span+span]:sr-only');
    const [line, pointer, ...rest] = Array.from(region.children);
    expect(rest).toEqual([]);
    expect(line!.textContent).toBe('Moved.');
    expect(pointer!.textContent).toBe(' Move back is at the bottom of the screen.');
    expect(screen.getAllByText('Moved.', { exact: false })).toHaveLength(1);
    expect(document.querySelectorAll('[aria-hidden="true"]').length).toBe(0);
    // Without a suffix the region holds the line alone, as before.
    act(() => report('Renamed.'));
    await frames();
    expect(screen.getByRole('status').textContent).toBe('Renamed.');
    expect(screen.getByRole('status').className).toContain('bg-muted');
    expect(document.querySelectorAll('[aria-hidden="true"]').length).toBe(0);
  });

  it('each report’s spoken line is new nodes, even with no cleared render between two reports', () => {
    const line = (report: number) =>
      ({
        message: 'Moved.',
        tone: 'status',
        spoken: 'Move back is at the bottom of the screen.',
        report,
      }) as const;
    const { rerender } = render(<StatusLine status={line(1)} />);
    const [first, firstPointer] = Array.from(screen.getByRole('status').children);
    // The same words, a later report, as if React had batched the clear away.
    rerender(<StatusLine status={line(2)} />);
    const [second, secondPointer] = Array.from(screen.getByRole('status').children);
    expect(second).not.toBe(first);
    expect(secondPointer).not.toBe(firstPointer);
    expect(secondPointer!.textContent).toBe(' Move back is at the bottom of the screen.');
  });
});

describe('the same words twice are read twice', () => {
  const SAME = 'Could not take Ana off. Try again.';

  it.each(['alert', 'status'] as const)(
    'a later report’s %s is a new node in the same region, and a re-render is not',
    (tone) => {
      const status = (report: number) => ({ message: SAME, tone, report });
      const { rerender } = render(<StatusLine status={status(1)} />);
      const region = screen.getByRole(tone);
      const first = region.firstElementChild;
      expect(first?.textContent).toBe(SAME);
      rerender(<StatusLine status={status(1)} />);
      expect(region.firstElementChild).toBe(first);
      rerender(<StatusLine status={status(2)} />);
      expect(screen.getByRole(tone)).toBe(region);
      expect(region.firstElementChild).not.toBe(first);
      expect(region.textContent).toBe(SAME);
    },
  );

  it.each(['alert', 'status'] as const)(
    'when the frame lands before the clear is rendered, a repeated %s is still a new node',
    (tone) => {
      const nextFrame = manualFrames();
      const { report } = mount();
      act(() => report(SAME, tone));
      nextFrame();
      const region = screen.getByRole(tone);
      const first = region.firstElementChild;
      expect(first?.textContent).toBe(SAME);
      // One `act` around both, so React renders the clear and the line together.
      act(() => {
        report(SAME, tone);
        nextFrame();
      });
      expect(region.firstElementChild).not.toBe(first);
      expect(region.textContent).toBe(SAME);
    },
  );

  it('a plain line after a spoken one is a new node, and the alert stays empty', () => {
    const { rerender } = render(
      <StatusLine
        status={{ message: 'Moved.', tone: 'status', spoken: 'Move back is below.', report: 1 }}
      />,
    );
    const before = Array.from(screen.getByRole('status').children);
    expect(before).toHaveLength(2);
    rerender(<StatusLine status={{ message: 'Moved.', tone: 'status', report: 2 }} />);
    const after = Array.from(screen.getByRole('status').children);
    expect(after).toHaveLength(1);
    expect(before).not.toContain(after[0]);
    expect(screen.getByRole('alert').childNodes).toHaveLength(0);
  });
});
