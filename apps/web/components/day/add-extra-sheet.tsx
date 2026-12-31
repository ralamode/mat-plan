'use client';

import {
  LENGTH_UNITS,
  newId,
  ROW_REFUSAL,
  TRACKING_TYPE_LABELS,
  UNIT_LABELS,
  type DayExtra,
  type ExtraResult,
  type LengthUnit,
} from '@mat-plan/shared';
import { useId, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { MovementPicker, type MovementPickerProps } from '@/components/movements/movement-picker';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { FieldLabel } from '@/components/ui/field-label';
import { FIELD_CLASS } from '@/components/ui/name-field';
import { Sheet } from '@/components/ui/sheet';
import { SheetFormFooter } from '@/components/ui/sheet-form-footer';
import { useAttempt } from '@/components/ui/use-attempt';
import { prefersFineFocus } from '@/lib/a11y/pointer';
import { INPUT_CLASS, NAME_WRAP_CLASS } from '@/lib/constants';
import { formatDayShort } from '@/lib/date';
import type { MovementOptionDTO, MovementPickerData } from '@/lib/movements/movement-option';
import { cn } from '@/lib/utils';

import { DAY_COPY, EXTRA_COPY, extraNotDone, extraRefusalCopy, type RefusalCopy } from './day-copy';
import { useDay } from './day-context';
import {
  EMPTY_EXTRA,
  errorsAfterChange,
  extraFields,
  fieldsHint,
  readExtra,
  type ExtraErrors,
  type ExtraField,
  type ExtraText,
} from './extra-values';
import { settle } from './use-extras';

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
  /** The sheet was closed before the answer: focus is the person's, not the section's to move. */
  away: boolean;
};

/**
 * **"Add an extra"'s two sheets** (Beta 1 L11, K9; chunk 3a L1-4): the shared picker (crossing 3)
 * listing movements only (`existingOnly`, R2: an extra stores a movement id and cannot make an
 * item), then a sheet for what was done, both fields optional and **both or neither** (a plain ✓);
 * a `check` takes no field, and a distance has its unit picked beside it, one set when Sets is empty. "Add to today" sends one `addExtra`, with one `clientId` per attempt: a
 * retry of the same pick and numbers resends it, so a lost answer never adds the extra twice.
 *
 * **Two sheets, one after the other, never stacked** (`sheet.tsx`: one open sheet at a time). The
 * picker closes on a pick, and the details sheet opens only once the picker's history entry is gone
 * (`afterSheetEntry`); "Change item" goes back the same way. Each returns focus to the opener.
 *
 * **Closing never stops a sent Add** and is never held: on a dead connection the answer can take a
 * long time, and the next set waits for no one. While it sends, Cancel reads "Close" and "Change
 * item" waits; after a close the answer goes to the page (`onAdded` with `away`, `onFailedAway`).
 *
 * The opener, `step` and `next` live in the section's `AddExtra` (`extras-section.tsx`), which loads
 * this module apart from the day page's code: the picker is most of its size, and a day that does
 * not offer Add never fetches it. Mounted once the items are loaded and kept, so an Add still
 * sending, and the `clientId` a retry resends, outlive a close (the next pick starts empty). Only where the section offers Add: `addExtra` and `loadItems` are handed
 * in, the day is today and the athlete is on a program.
 */
export function AddExtraSheets({
  athlete,
  today,
  picker,
  howTo,
  onAdded,
  onClosedDay,
  onSending,
  onFailedAway,
  onStaleItems,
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
  /** The day no longer takes extras: the `item` was not added. */
  onClosedDay: (item: string) => void;
  /** The item an Add in flight is for, or `null` once it is answered. */
  onSending: (item: string | null) => void;
  /** An Add that did not happen, answered after the sheet was closed. */
  onFailedAway: (copy: RefusalCopy) => void;
  /** An Add was refused for an item that has gone or changed: the list is out of date. */
  onStaleItems: () => void;
  step: AddStep;
  setStep: (step: AddStep) => void;
  nextRef: RefObject<AddNext>;
  openerRef: RefObject<HTMLButtonElement | null>;
}) {
  const { actions, profilePublicId, day, reload } = useDay();
  const base = useId();
  const fieldRefs = {
    sets: useRef<HTMLInputElement>(null),
    amount: useRef<HTMLInputElement>(null),
    unit: useRef<HTMLSelectElement>(null),
  };
  const [picked, setPicked] = useState<MovementOptionDTO | null>(null);
  const [text, setText] = useState<ExtraText>(EMPTY_EXTRA);
  const [errors, setErrors] = useState<ExtraErrors>({});
  const [message, setMessage] = useState('');
  const [offerReload, setOfferReload] = useState(false);
  const [pending, setPending] = useState(false);
  const sent = useRef<{ key: string; clientId: string } | null>(null);
  /** What to do once the details sheet has closed and focus is back. */
  const after = useRef<(() => void) | null>(null);
  /** The sheet was closed while its Add was sending. */
  const away = useRef(false);
  const { begin, isCurrent } = useAttempt();

  const write = actions.addExtra;
  if (!write) return null;
  const fields = picked ? extraFields(picked.trackingType) : null;
  const shownFields: ExtraField[] = [];
  if (fields?.sets) shownFields.push('sets');
  if (fields) shownFields.push('amount');
  if (fields?.unit) shownFields.push('unit');
  const hintId = `${base}-hint`;
  const messageId = `${base}-message`;
  const formId = `${base}-form`;

  function close() {
    away.current = pending;
    nextRef.current = null;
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

  /** A pick answers "choose one", and may bring the distance within the new unit's most. */
  function pickUnit(unit: LengthUnit) {
    if (!picked) return;
    const now = { ...text, unit };
    setText(now);
    setErrors(errorsAfterChange(picked.trackingType, errors, now));
    if (Object.values(errors).includes(message)) setMessage('');
  }

  async function submit() {
    if (pending || !picked || !write) return;
    const read = readExtra(picked.trackingType, text);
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
    const { sets, amount, unit } = read;
    const values =
      sets === undefined ? {} : { sets, amount, ...(unit === undefined ? {} : { unit }) };
    // What is sent, not what is on screen: a unit picked with no distance changes nothing.
    const key = JSON.stringify([picked.publicId, values]);
    const send = (clientId: string) => {
      sent.current = { key, clientId };
      return settle(
        write({ clientId, profilePublicId, day, itemPublicId: picked.publicId, ...values }),
      );
    };
    const n = begin();
    away.current = false;
    setPending(true);
    onSending(picked.name);
    let result = await send(sent.current?.key === key ? sent.current.clientId : newId());
    // The kept id's first answer was lost, and its extra has been removed since: this Add is a new one.
    // Sent whether or not the screen is still up, as any write already on its way lands.
    if (result.ok && result.hiddenAt !== undefined) result = await send(newId());
    // Only leaving the screen ends the attempt; a closed sheet does not.
    if (!isCurrent(n)) return;
    setPending(false);
    onSending(null);
    const { name, trackingType } = picked;
    const wasAway = away.current;
    /** Closes the sheet and acts once focus is back, or acts now when it is closed already. */
    const leave = (then: () => void) => {
      if (wasAway) return then();
      after.current = then;
      setStep('closed');
    };
    if (result.ok) {
      sent.current = null;
      leave(() => onAdded({ name, result, trackingType, away: wasAway }));
      return;
    }
    if (result.reason === ROW_REFUSAL.closed_day) return leave(() => onClosedDay(name));
    if (result.reason === ROW_REFUSAL.not_found || result.reason === ROW_REFUSAL.bad_value) {
      onStaleItems();
    }
    const copy =
      wasAway && result.reason !== ROW_REFUSAL.not_scheduled
        ? extraNotDone('add', name, result)
        : extraRefusalCopy(result.reason, athlete);
    if (wasAway) return onFailedAway(copy);
    setMessage(copy.message);
    setOfferReload(copy.reload);
  }

  /** An error's own line, and the hint, as a field is described by them. */
  const described = (field: ExtraField) =>
    errors[field] ? `${hintId} ${base}-${field}-error` : hintId;

  function numberField(field: 'sets' | 'amount', width = 'w-32') {
    const id = `${base}-${field}`;
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <FieldLabel htmlFor={id} optional>
          {field === 'sets' ? EXTRA_COPY.sets : fields?.amountLabel}
        </FieldLabel>
        <input
          ref={fieldRefs[field]}
          id={id}
          type="text"
          inputMode={field === 'sets' || fields?.whole ? 'numeric' : 'decimal'}
          autoComplete="off"
          enterKeyHint="done"
          className={cn(INPUT_CLASS, width)}
          value={text[field]}
          aria-invalid={errors[field] ? true : undefined}
          aria-describedby={described(field)}
          onChange={(event) => {
            const value = event.target.value;
            setText((was) => ({ ...was, [field]: value }));
          }}
        />
      </div>
    );
  }

  /** The workout editor's unit field, for a distance: nothing chosen until the person does. */
  function unitField() {
    const id = `${base}-unit`;
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <FieldLabel htmlFor={id}>{EXTRA_COPY.unit}</FieldLabel>
        <select
          ref={fieldRefs.unit}
          id={id}
          className={FIELD_CLASS}
          value={text.unit}
          aria-invalid={errors.unit ? true : undefined}
          aria-describedby={described('unit')}
          onChange={(event) => pickUnit(event.target.value as LengthUnit)}
        >
          {text.unit === '' ? (
            <option value="" disabled>
              {EXTRA_COPY.chooseUnit}
            </option>
          ) : null}
          {LENGTH_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {UNIT_LABELS[unit]}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const first = shownFields[0];
  return (
    <>
      <MovementPicker
        open={step === 'picking'}
        onOpenChange={(open) => {
          // Forward onto the picker's history entry waits too, while an Add is sending.
          if (open) return pending ? undefined : setStep('picking');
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
          const then = after.current;
          after.current = null;
          // Said from here, once focus is back: a page-level message in the closing tick is lost
          // under the sheet's `aria-hidden` (`sheet.tsx`, "What consumers owe").
          then?.();
        }}
        footer={
          <SheetFormFooter
            formId={formId}
            messageId={messageId}
            message={message}
            action={pending ? EXTRA_COPY.sending : EXTRA_COPY.submit}
            cancel={pending ? EXTRA_COPY.closeSending : undefined}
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
                className={PENDING_CLASS}
                // Held while an Add sends: a second pick would land beside the first.
                aria-disabled={pending || undefined}
                onClick={() => {
                  if (pending) return;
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
                {fields.unit ? (
                  <div className="@container flex flex-col gap-3">
                    {numberField('sets')}
                    <div className="grid grid-cols-2 gap-3 @max-3xs:grid-cols-1">
                      {numberField('amount', 'w-full min-w-0')}
                      {unitField()}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {fields.sets ? numberField('sets') : null}
                    {numberField('amount')}
                  </div>
                )}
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
                  {fieldsHint(picked.trackingType, fields.sets)}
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
