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

  it('breaks a long unbroken name in its refusal', () => {
    render(
      <NameField id="name" label={LABEL} value="" max={10} onChange={() => {}} error="Taken." />,
    );
    // Without it a 60-character name was 786px wide in a 360px sheet (measured in Chromium).
    expect(screen.getByRole('alert').className).toContain(NAME_WRAP_CLASS);
  });
});
