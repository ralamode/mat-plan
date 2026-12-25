// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SheetFormFooter } from './sheet-form-footer';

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
