// @vitest-environment jsdom
import { parseTypedWeight } from '@mat-plan/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BODYWEIGHT_COPY } from '@/lib/constants';

import { type AmendAsk, type AmendOutcome, SingleValueAmend } from './single-value-amend';
import { SingleValueLive } from './single-value-live';

/**
 * **The editor's `ask` prop** (BETA1-G1 3a, R7): a row's question before a save is sent. L2-3 runs
 * L13's far weigh-in note through it on Change; here a stand-in question asks about one number, so
 * each test is about what the EDITOR does with a question, never what the question says. The rest
 * of the editor's behaviour is pinned through the bodyweight section (`bodyweight-section.test.tsx`).
 */
afterEach(cleanup);

const LOGGED = { entryId: 'entry-a', value: 84.5, unit: 'lb' as const };
/** The number the stand-in question asks about. */
const ASKED = '95';
/** The stand-in's "save anyway" button carries this: its submit is let through. */
const ANYWAY = 'data-anyway';
const SAVE = BODYWEIGHT_COPY.saveLabel;
const CANCEL = BODYWEIGHT_COPY.cancelLabel;
const FIELD = 'Weight';

type Log = (string | [string, string, boolean])[];

/** The editor with a stand-in question, and a log of what the editor asked of it. */
function Harness({
  submit,
  log,
  withAsk = true,
}: {
  submit: (formData: FormData) => Promise<AmendOutcome>;
  log: Log;
  withAsk?: boolean;
}) {
  const [asked, setAsked] = useState<string | null>(null);
  const ask: AmendAsk = {
    holds: (text, submitter) => {
      const anyway = submitter?.hasAttribute(ANYWAY) ?? false;
      log.push(['holds', text, anyway]);
      if (anyway || text !== ASKED) return false;
      setAsked(text);
      return true;
    },
    clear: () => {
      log.push('clear');
      setAsked(null);
    },
    settled: () => {
      log.push('settled');
      setAsked(null);
    },
    render: ({ textId, pending, focusField }) =>
      asked === null ? null : (
        <div role="group" aria-labelledby={textId}>
          <p id={textId}>Check {asked}</p>
          <button type="button" onClick={focusField}>
            Fix
          </button>
          <button type="submit" {...{ [ANYWAY]: true }} aria-busy={pending || undefined}>
            Save anyway
          </button>
        </div>
      ),
  };
  return (
    <SingleValueLive>
      <SingleValueAmend
        logged={LOGGED}
        canClear
        copy={BODYWEIGHT_COPY}
        fieldLabel={FIELD}
        inputMode="decimal"
        parse={parseTypedWeight}
        hiddenFields={{ entryId: LOGGED.entryId }}
        submit={submit}
        ask={withAsk ? ask : undefined}
      />
    </SingleValueLive>
  );
}

const field = () => screen.getByLabelText(FIELD) as HTMLInputElement;
const question = () => screen.queryByRole('group');
const openWith = (text: string) => {
  fireEvent.click(screen.getByRole('button', { name: /change/i }));
  fireEvent.change(field(), { target: { value: text } });
};
const tick = async (name: string | RegExp = SAVE) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};
const sent = (submit: ReturnType<typeof vi.fn>) =>
  submit.mock.calls.map(([fd]) => (fd as FormData).get('value'));

describe('SingleValueAmend — a question before a save (R7)', () => {
  it('a ✓ the question holds sends nothing, and the question describes the field', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith(ASKED);
    await tick();
    expect(submit).not.toHaveBeenCalled();
    expect(log).toContainEqual(['holds', ASKED, false]);
    const text = screen.getByText(`Check ${ASKED}`);
    expect(question()).toBeTruthy();
    expect(field().getAttribute('aria-describedby')?.split(' ')).toContain(text.id);
  });

  it('a ✓ the question lets through is sent as before, and no question shows', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith('85');
    await tick();
    expect(sent(submit)).toEqual(['85']);
    expect(question()).toBeNull();
    expect(log).toContain('settled');
  });

  it('the question’s own submit is let through, and its result hides the question', async () => {
    let finish: (o: AmendOutcome) => void = () => {};
    const submit = vi.fn(() => new Promise<AmendOutcome>((resolve) => (finish = resolve)));
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith(ASKED);
    await tick();
    await tick('Save anyway');
    expect(sent(submit)).toEqual([ASKED]);
    expect(log).toContainEqual(['holds', ASKED, true]);
    // In flight: the question stays, told it is pending, and a second tap sends nothing more.
    expect(screen.getByRole('button', { name: 'Save anyway' }).getAttribute('aria-busy')).toBe(
      'true',
    );
    await tick('Save anyway');
    expect(submit).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ok: true }));
    expect(log).toContain('settled');
    expect(question()).toBeNull();
  });

  it('a blank ✓ clears without being asked', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith('');
    await tick(BODYWEIGHT_COPY.clearLabel);
    expect(sent(submit)).toEqual(['']);
    expect(log.filter((l) => Array.isArray(l) && l[0] === 'holds')).toEqual([]);
  });

  it('typing forgets the question, so the new number is judged again', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith(ASKED);
    await tick();
    expect(question()).toBeTruthy();
    fireEvent.change(field(), { target: { value: '9' } });
    expect(question()).toBeNull();
    expect(field().getAttribute('aria-describedby') ?? '').not.toMatch(/«|:r/);
  });

  it('✕, Escape and a reopen forget the question', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    const log: Log = [];
    render(<Harness submit={submit} log={log} />);
    openWith(ASKED);
    await tick();
    fireEvent.click(screen.getByRole('button', { name: CANCEL }));
    expect(question()).toBeNull();
    const clearsAfterCancel = log.filter((l) => l === 'clear').length;
    expect(clearsAfterCancel).toBeGreaterThan(0);

    openWith(ASKED);
    await tick();
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(question()).toBeNull();

    // Reopening clears too, before a single key is typed.
    const before = log.filter((l) => l === 'clear').length;
    fireEvent.click(screen.getByRole('button', { name: /change/i }));
    expect(log.filter((l) => l === 'clear').length).toBeGreaterThan(before);
  });

  it('the question’s focusField puts the caret at the end of the field', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    render(<Harness submit={submit} log={[]} />);
    openWith(ASKED);
    await tick();
    const fix = screen.getByRole('button', { name: 'Fix' });
    fix.focus();
    fireEvent.click(fix);
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([ASKED.length, ASKED.length]);
  });

  it('a held ✓ sets the last refusal aside, as a ✓ that was sent would', async () => {
    const refusal = 'That is not a weight.';
    const submit = vi.fn(async () => ({ ok: false, error: '', field: refusal }) as AmendOutcome);
    render(<Harness submit={submit} log={[]} />);
    openWith('800');
    await tick();
    expect(screen.getByRole('alert').textContent).toContain(refusal);
    fireEvent.change(field(), { target: { value: ASKED } });
    await tick();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(refusal, { exact: false })).toBeNull();
    expect(question()).toBeTruthy();
  });

  it('without `ask`, every ✓ is sent, the asked number included', async () => {
    const submit = vi.fn(async () => ({ ok: true }) as AmendOutcome);
    render(<Harness submit={submit} log={[]} withAsk={false} />);
    openWith(ASKED);
    await tick();
    expect(sent(submit)).toEqual([ASKED]);
    expect(question()).toBeNull();
  });
});
