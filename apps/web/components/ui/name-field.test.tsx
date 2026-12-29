// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { NAME_WRAP_CLASS } from '@/lib/constants';

import { NameField } from './name-field';

afterEach(cleanup);

const LABEL = 'Program name';
const keyLabel = (hint?: 'done' | 'next' | 'go') => {
  render(
    <NameField
      id="name"
      label={LABEL}
      value=""
      max={10}
      onChange={() => {}}
      error={null}
      enterKeyHint={hint}
    />,
  );
  return screen.getByRole('textbox', { name: LABEL }).getAttribute('enterkeyhint');
};

describe('NameField', () => {
  it('labels a phone’s Enter key done, unless the caller says otherwise', () => {
    expect(keyLabel()).toBe('done');
    cleanup();
    expect(keyLabel('go')).toBe('go');
  });

  it('draws the same refusal as a new alert when its count moves, and only then', () => {
    const field = (errorKey: number) => (
      <NameField
        id="name"
        label={LABEL}
        value=""
        max={10}
        onChange={() => {}}
        error="Taken."
        errorKey={errorKey}
      />
    );
    const { rerender } = render(field(1));
    const first = screen.getByRole('alert');
    rerender(field(1));
    expect(screen.getByRole('alert')).toBe(first);
    rerender(field(2));
    expect(screen.getByRole('alert')).not.toBe(first);
  });

  it('breaks a long unbroken name in its refusal', () => {
    render(
      <NameField id="name" label={LABEL} value="" max={10} onChange={() => {}} error="Taken." />,
    );
    // Without it a 60-character name was 786px wide in a 360px sheet (measured in Chromium).
    expect(screen.getByRole('alert').className).toContain(NAME_WRAP_CLASS);
  });
});
