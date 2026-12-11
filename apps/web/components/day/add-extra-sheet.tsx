'use client';

import {
  newId,
  ROW_REFUSAL,
  TRACKING_TYPE_LABELS,
  type DayExtra,
  type ExtraResult,
} from '@mat-plan/shared';
import { useId, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { MovementPicker, type MovementPickerProps } from '@/components/movements/movement-picker';
import { Button } from '@/components/ui/button';
import { FieldLabel } from '@/components/ui/field-label';
import { Sheet } from '@/components/ui/sheet';
import { SheetFormFooter } from '@/components/ui/sheet-form-footer';
import { useAttempt } from '@/components/ui/use-attempt';
import { prefersFineFocus } from '@/lib/a11y/pointer';
import { INPUT_CLASS, NAME_WRAP_CLASS } from '@/lib/constants';
import { formatDayShort } from '@/lib/date';
import type { MovementOptionDTO, MovementPickerData } from '@/lib/movements/movement-option';
import { cn } from '@/lib/utils';

import { DAY_COPY, EXTRA_COPY, extraRefusalCopy } from './day-copy';
import { useDay } from './day-context';
import {
  EMPTY_EXTRA,
  extraFields,
  readExtra,
  type ExtraField,
  type ExtraText,
} from './extra-values';

/** The details sheet's stable name (`Sheet`'s `id`, kept in `history.state`). */
const SHEET_ID = 'add-extra';

/**
 * How long a sheet waits for the one before it to leave history (`afterSheetEntry`): the closed
 * sheet's own `history.back()` normally lands within a frame or two.
 */
const SHEET_ENTRY_WAIT_MS = 400;

/** Which of the two sheets is open; `between` while one waits for the other to leave history. */
export type AddStep = 'closed' | 'picking' | 'between' | 'details';

/** Where to go once the sheet closing now has left history: the details, or back to the picker. */
export type AddNext = 'details' | 'picker' | null;

/** What an Add answered, handed to the section once focus is back on the opener. */
export type Added = {
  name: string;
  result: Extract<ExtraResult, { ok: true }>;
  trackingType: DayExtra['trackingType'];
};

/**
 * **"Add an extra"'s two sheets** (Beta 1 L11, K9; chunk 3a L1-4): the shared picker (crossing 3)
 * listing movements only (`existingOnly`, R2: an extra stores a movement id and cannot make an
 * item), then a sheet for what was done, both fields optional and **both or neither** (a plain ✓);
 * a `check` takes no field. "Add to today" sends one `addExtra`, with one `clientId` per attempt: a
 * retry of the same pick and numbers resends it, so a lost answer never adds the extra twice.
 *
 * **Two sheets, one after the other, never stacked** (`sheet.tsx`: one open sheet at a time). The
 * picker closes on a pick, and the details sheet opens only once the picker's history entry is gone
 * (`afterSheetEntry`); "Change item" goes back the same way. Each returns focus to the opener.
 *
 * The opener, `step` and `next` live in the section's `AddExtra` (`extras-section.tsx`), which loads
 * this module apart from the day page's code (`React.lazy`): the picker is most of its size, and a
 * day that does not offer Add never fetches it. Mounted at the first tap and kept, so a pick and its
 * numbers outlive a close. Only where the section offers Add: `addExtra` and the picker's data are
 * handed in, the day is today and the athlete is on a program.
 */
export function AddExtraSheets({
  athlete,
  today,
  picker,
  howTo,
  onAdded,
  step,
  setStep,
  nextRef,
  openerRef,
}: {
  athlete: string;
  today: string;
  picker: MovementPickerData;
  howTo?: MovementPickerProps['howTo'];
  onAdded: (added: Added) => void;
  step: AddStep;
  setStep: (step: AddStep) => void;
  nextRef: RefObject<AddNext>;
  openerRef: RefObject<HTMLButtonElement | null>;
}) {
  const { actions, profilePublicId, day, reload, closeDay } = useDay();
  const base = useId();
  const fieldRefs = {
    sets: useRef<HTMLInputElement>(null),
    amount: useRef<HTMLInputElement>(null),
  };
  const [picked, setPicked] = useState<MovementOptionDTO | null>(null);
  const [text, setText] = useState<ExtraText>(EMPTY_EXTRA);
  const [errors, setErrors] = useState<Partial<Record<ExtraField, string>>>({});
  const [message, setMessage] = useState('');
  const [offerReload, setOfferReload] = useState(false);
  const [pending, setPending] = useState(false);
  const sent = useRef<{ key: string; clientId: string } | null>(null);
  const done = useRef<Added | null>(null);
  const { begin, isCurrent, cancel } = useAttempt();

  const write = actions.addExtra;
  if (!write) return null;
  const fields = picked ? extraFields(picked.trackingType, picked.unitDefault) : null;
  const shownFields: ExtraField[] = fields ? (fields.sets ? ['sets', 'amount'] : ['amount']) : [];
  const hintId = `${base}-hint`;
  const messageId = `${base}-message`;
  const formId = `${base}-form`;

  function close() {
    cancel();
    nextRef.current = null;
    setPending(false);
    setStep('closed');
  }

  function pick(option: MovementOptionDTO) {
    setPicked(option);
    setText(EMPTY_EXTRA);
    setErrors({});
    setMessage('');
    setOfferReload(false);
    nextRef.current = 'details';
  }

  async function submit() {
    if (pending || !picked || !write) return;
    const read = readExtra(picked.trackingType, picked.unitDefault, text);
    if (!read.ok) {
      const first = shownFields.find((f) => read.errors[f]);
      const field = first ? fieldRefs[first].current : null;
      // Focus moving to the field reads its new description. Focus already ON it (Enter in its
      // only field) moves nowhere, and the error line is not live: the footer's region says it.
      const here = field !== null && field === document.activeElement;
      // Committed before focus moves, so the field is described by its error when it arrives.
      flushSync(() => {
        setErrors(read.errors);
        setMessage(here && first ? (read.errors[first] ?? '') : '');
      });
      if (field && !here) field.focus();
      return;
    }
    setErrors({});
    setMessage('');
    setOfferReload(false);
    const values = read.sets === undefined ? {} : { sets: read.sets, amount: read.amount };
    const key = JSON.stringify([picked.publicId, read.sets ?? null, read.amount ?? null]);
    const clientId = sent.current?.key === key ? sent.current.clientId : newId();
    sent.current = { key, clientId };
    const n = begin();
    setPending(true);
    let result: ExtraResult;
    try {
      result = await write({
        clientId,
        profilePublicId,
        day,
        itemPublicId: picked.publicId,
        ...values,
      });
    } catch {
      result = { ok: false, reason: ROW_REFUSAL.retry };
    }
    if (!isCurrent(n)) return;
    setPending(false);
    if (result.ok) {
      sent.current = null;
      done.current = { name: picked.name, result, trackingType: picked.trackingType };
      setStep('closed');
      reload();
      return;
    }
    if (result.reason === ROW_REFUSAL.closed_day) {
      close();
      closeDay();
      return;
    }
    const copy = extraRefusalCopy(result.reason, picked.name);
    setMessage(copy.message);
    setOfferReload(copy.reload);
  }

  const first = shownFields[0];
  return (
    <>
      <MovementPicker
        open={step === 'picking'}
        onOpenChange={(open) => {
          if (open) return setStep('picking');
          setStep(nextRef.current === 'details' ? 'between' : 'closed');
        }}
        title={EXTRA_COPY.title}
        data={picker}
        howTo={howTo}
        returnFocusTo={openerRef}
        existingOnly
        onPick={({ option }) => pick(option)}
        onReturned={() => {
          if (nextRef.current !== 'details') return;
          nextRef.current = null;
          afterSheetEntry(() => setStep('details'));
        }}
      />
      <Sheet
        id={SHEET_ID}
        open={step === 'details'}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title={EXTRA_COPY.title}
        returnFocusTo={openerRef}
        initialFocus={first && prefersFineFocus() ? fieldRefs[first] : undefined}
        onReturned={() => {
          if (nextRef.current === 'picker') {
            nextRef.current = null;
            afterSheetEntry(() => setStep('picking'));
            return;
          }
          const added = done.current;
          done.current = null;
          // Said from here, once focus is back: a page-level message in the closing tick is lost
          // under the sheet's `aria-hidden` (`sheet.tsx`, "What consumers owe").
          if (added) onAdded(added);
        }}
        footer={
          <SheetFormFooter
            formId={formId}
            messageId={messageId}
            message={message}
            action={EXTRA_COPY.submit}
            inactive={pending}
            onCancel={close}
            lead={<p className={cn('text-sm', NAME_WRAP_CLASS)}>{EXTRA_COPY.lead(athlete)}</p>}
          />
        }
      >
        {picked ? (
          <form
            id={formId}
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <p className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>
              {EXTRA_COPY.sub(athlete, formatDayShort(today))}
            </p>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 grow">
                <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {EXTRA_COPY.tag}
                </p>
                <h3 className={cn('text-lg font-semibold', NAME_WRAP_CLASS)}>{picked.name}</h3>
                <p className="text-muted-foreground text-sm">
                  {TRACKING_TYPE_LABELS[picked.trackingType]}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  cancel();
                  setPending(false);
                  nextRef.current = 'picker';
                  setStep('between');
                }}
              >
                {EXTRA_COPY.changeItem}
              </Button>
            </div>
            {fields ? (
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 text-sm font-medium">{EXTRA_COPY.doneLegend}</legend>
                <div className="flex flex-wrap gap-3">
                  {shownFields.map((field) => {
                    const id = `${base}-${field}`;
                    const error = errors[field];
                    return (
                      <div key={field} className="flex flex-col gap-1">
                        <FieldLabel htmlFor={id} optional>
                          {field === 'sets' ? EXTRA_COPY.sets : fields.amountLabel}
                        </FieldLabel>
                        <input
                          ref={fieldRefs[field]}
                          id={id}
                          type="text"
                          inputMode={field === 'sets' || fields.whole ? 'numeric' : 'decimal'}
                          autoComplete="off"
                          enterKeyHint="done"
                          className={cn(INPUT_CLASS, 'w-32')}
                          value={text[field]}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${hintId} ${id}-error` : hintId}
                          onChange={(event) => {
                            const value = event.target.value;
                            setText((was) => ({ ...was, [field]: value }));
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                {shownFields
                  .filter((field) => errors[field])
                  .map((field) => (
                    <p
                      key={field}
                      id={`${base}-${field}-error`}
                      className="text-destructive text-sm"
                    >
                      {errors[field]}
                    </p>
                  ))}
                <p id={hintId} className="text-muted-foreground text-sm">
                  {fields.sets ? EXTRA_COPY.doneHint : EXTRA_COPY.oneHint}
                </p>
              </fieldset>
            ) : (
              <p className="text-muted-foreground text-sm">{EXTRA_COPY.checkOnly}</p>
            )}
            {offerReload ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="self-start"
                onClick={() => {
                  close();
                  reload();
                }}
              >
                {DAY_COPY.reload}
              </Button>
            ) : null}
          </form>
        ) : null}
      </Sheet>
    </>
  );
}

/**
 * Runs `then` once the sheet that just closed has left history (its `history.back()`): opening the
 * next sheet before that pop lands would push its entry first, and the pop would then close it.
 * Waits at most `SHEET_ENTRY_WAIT_MS`, so a pop that never comes (no entry to leave) holds nothing.
 */
function afterSheetEntry(then: () => void) {
  const state: unknown = window.history.state;
  if (!(state && typeof state === 'object' && 'sheet' in state)) return then();
  // Both are asynchronous, so `timer` is set before `go` can run.
  const go = () => {
    window.removeEventListener('popstate', go);
    clearTimeout(timer);
    then();
  };
  window.addEventListener('popstate', go);
  const timer = setTimeout(go, SHEET_ENTRY_WAIT_MS);
}
