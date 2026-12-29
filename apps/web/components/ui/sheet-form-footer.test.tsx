// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { REPEAT_MESSAGE_MS, SheetFormFooter } from './sheet-form-footer';

afterEach(cleanup);

const footer = {
  formId: 'form',
  messageId: 'message',
  message: '',
  action: 'Start',
  inactive: false,
  onCancel: () => {},
};

describe('SheetFormFooter: actionRef', () => {
  it('is the action button, not Cancel, when given', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<SheetFormFooter {...footer} actionRef={ref} />);
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Start' }));
  });

  it('changes nothing in the markup, so a footer without it is as it was', () => {
    const without = render(<SheetFormFooter {...footer} />);
    const html = without.container.innerHTML;
    expect(document.activeElement).toBe(document.body);
    without.unmount();
    const given = render(<SheetFormFooter {...footer} actionRef={createRef()} />);
    expect(given.container.innerHTML).toBe(html);
  });
});

describe('SheetFormFooter: the same message again', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const screenWith = (message: string) => (
    <>
      <form id="form" onSubmit={(event) => event.preventDefault()} />
      <form id="other" onSubmit={(event) => event.preventDefault()} />
      <SheetFormFooter {...footer} message={message} />
    </>
  );
  const submit = (id = 'form') => fireEvent.submit(document.getElementById(id)!);
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  /** The text's node: a live region reads a new one, and says nothing for one that stays. */
  const said = () => screen.getByRole('status').firstElementChild;

  it('is a new node once per submit it stands through', () => {
    render(screenWith('Choose a day'));
    const first = said();
    submit();
    expect(said()).toBe(first);
    wait(REPEAT_MESSAGE_MS);
    const second = said();
    expect(second).not.toBe(first);
    expect(second?.textContent).toBe('Choose a day');
    wait(REPEAT_MESSAGE_MS * 4);
    expect(said()).toBe(second);
    submit();
    wait(REPEAT_MESSAGE_MS);
    expect(said()).not.toBe(second);
  });

  it('a run of quick submits (a held Enter repeating) says it once, after the last', () => {
    render(screenWith('Choose a day'));
    const first = said();
    for (let i = 0; i < 5; i++) {
      submit();
      wait(REPEAT_MESSAGE_MS - 1);
      expect(said()).toBe(first);
    }
    wait(1);
    const second = said();
    expect(second).not.toBe(first);
    wait(REPEAT_MESSAGE_MS * 4);
    expect(said()).toBe(second);
  });

  it('a message cleared and set again inside the wait is left as that one change', () => {
    const view = render(screenWith('It failed'));
    submit();
    view.rerender(screenWith(''));
    view.rerender(screenWith('It failed'));
    const set = said();
    wait(REPEAT_MESSAGE_MS * 2);
    expect(said()).toBe(set);
  });

  it('a different message is said once', () => {
    const view = render(screenWith('Choose a day'));
    submit();
    view.rerender(screenWith('It failed'));
    const set = said();
    wait(REPEAT_MESSAGE_MS * 2);
    expect(said()).toBe(set);
  });

  it('a re-render, another form, or a submit with no message repeats nothing', () => {
    const view = render(screenWith('Choose a day'));
    const first = said();
    view.rerender(screenWith('Choose a day'));
    submit('other');
    wait(REPEAT_MESSAGE_MS * 2);
    expect(said()).toBe(first);
    view.rerender(screenWith(''));
    const empty = said();
    submit();
    wait(REPEAT_MESSAGE_MS * 2);
    expect(said()).toBe(empty);
  });
});
