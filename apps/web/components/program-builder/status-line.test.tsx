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

afterEach(cleanup);

/** Waits past the status line's clear-then-set frame. */
const frames = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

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
    expect(button()!.textContent).toBe('Move back');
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

  it('a spoken suffix is in the live region, sr-only; the visible line is its aria-hidden twin', async () => {
    const { report } = mount();
    act(() =>
      report('Moved.', 'status', action('m1'), 'Move back is at the bottom of the screen.'),
    );
    await frames();
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('Moved. Move back is at the bottom of the screen.');
    expect(region.className).toBe('sr-only');
    const twin = screen.getByText('Moved.');
    expect(twin.getAttribute('aria-hidden')).toBe('true');
    // Without a suffix there is no twin: the region is the visible banner, as before.
    act(() => report('Renamed.'));
    await frames();
    expect(screen.getByRole('status').className).not.toBe('sr-only');
    expect(document.querySelectorAll('[aria-hidden="true"]').length).toBe(0);
  });
});
