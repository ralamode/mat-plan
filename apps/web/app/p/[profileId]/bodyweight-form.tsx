'use client';

import {
  BODYWEIGHT_UNITS,
  type BodyweightUnit,
  DEFAULT_BODYWEIGHT_UNIT,
  isBlankEntry,
  isBodyweightUnit,
  newId,
  parseTypedWeight,
} from '@mat-plan/shared';
import { useActionState, useId, useLayoutEffect, useRef, useState } from 'react';

import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';
import { BODYWEIGHT_COPY, INPUT_CLASS } from '@/lib/constants';
import { formatValueUnit } from '@/lib/entries/format-value-unit';

import { type ActionState, INITIAL_ACTION_STATE } from './action-state';
import { logBodyweightAction } from './actions';
import { weighInChange } from './bodyweight-change';
import {
  FAR_SAVE_ATTR,
  FarWeighInNote,
  useFarWeighIn,
  type WeighInReference,
} from './bodyweight-far-note';
import { DayField } from './day-field';
import { LogTick, TickedCopy } from './log-tick';
import { useSingleValueLive } from './single-value-live';

/**
 * The unlogged bodyweight row (V1-24 PR 1a; the prototype's ✓ row since 3b-bw, plan W1–W3).
 *
 * ## One row that cannot wrap, at 360px
 *
 * The field's wrapper is `min-w-[72px] flex-1` and the input `w-full min-w-0`, beside the unit select
 * and a 44px ✓. Measured at 328px of content: field 200, select 60, ✓ 44. Without the min-width the
 * input's intrinsic width (~256px) pushes the ✓ onto a second line, which no gate sees, so the row has
 * no `flex-wrap`: a regression is horizontal overflow instead, which `e2e/a11y.spec.ts` catches.
 *
 * **Except at or below 20rem** (BETA1-G1 3a, L2-2; L16): the `narrow:` variant (`app/globals.css`)
 * follows the browser's text size, so it fires at 320px with normal text and up to 640px with 200%
 * text, where the three cannot share one line. There the row wraps; at 360px and up with normal text it never does.
 * The field's wrapper then keeps room for the widest weight the field takes, `500.000` (the bound's
 * ceiling with every decimal place, `QUANTITY_DECIMALS`): `7ch` of text (`0` is the font's widest
 * digit; the wrapper is `text-base`, as the input is, so `ch` is the input's) plus `INPUT_CLASS`'s
 * `px-3` padding and its border. Without it the field shrank to its 72px minimum first: at 390px with
 * 200% text all three shared a line and the field held ~70px of text. Measured at 200% text, with
 * about 342px of content or more (360 to 453px wide) the ✓ wraps beneath, alone; below that (320px)
 * the field takes the line and the unit wraps beneath it, beside the ✓. One line from ~454px.
 * `e2e/bodyweight-receipt.spec.ts` holds both wraps (`expectWeighInWrap`), and
 * `bodyweight-section.test.tsx` ties the `7ch` and the padding to the constants they come from.
 *
 * ## The far weigh-in's note (L13, `bodyweight-far-note.tsx`)
 *
 * A ✓ on a weight more than 8% from `reference` stores nothing and asks first; the screen's alone.
 *
 * ## The ✓'s announcement names the weight and its change (A-05; L12, BETA1-G1 3a L2-1)
 *
 * "Bodyweight logged: 72 lb. Since Wed: +1.5 lb (1.5 lb more)", so a typo is heard, from the number
 * the form SENT and `reference`, the weigh-in the logged row then measures it from (`weighInChange`,
 * one helper for both).
 */
export function BodyweightForm({
  profileId,
  day,
  lastTime,
  initialUnit,
  reference,
}: {
  profileId: string;
  day: string;
  /** The "Last time" line, already formatted (`Last time 72.5 lb · Tue`), or `null` for none. */
  lastTime: string | null;
  /** The last weigh-in's unit, so a kg athlete is not shown `Last time 38 kg` over an `lb` select. */
  initialUnit?: BodyweightUnit;
  /**
   * The last weigh-in, which L13's note and the ✓'s change line measure a new one from; `null` only
   * for a real none (never "not read": the ✓ would announce "First weigh-in"), so it is required.
   */
  reference: WeighInReference | null;
}) {
  const live = useSingleValueLive();
  const far = useFarWeighIn(reference);
  const [state, formAction, pending] = useActionState(
    async (prev: ActionState, formData: FormData): Promise<ActionState> => {
      const result = await logBodyweightAction(prev, formData);
      // A save the note let through ("Save N lb") kept it on screen until now.
      far.dismiss();
      // Reported from the RESULT, never from a value appearing (another phone's save makes one too).
      // A field error stays in this form's own alert: the form is still mounted to show it.
      if (result.ok) {
        live.report({
          message: loggedAnnouncement(formData, reference, day),
          tone: 'sr',
          focus: ['change'],
        });
      } else if (!result.fieldErrors && result.error) {
        live.report({ message: result.error, tone: 'alert', focus: ['field', 'change'] });
      }
      return result;
    },
    INITIAL_ACTION_STATE,
  );
  /**
   * Client-stamped idempotency key, minted once per MOUNT and **never rotated** (V1-24 PR 1a). The
   * section keys this form on the day, and unmounts it while a value shows, so re-entering after a
   * clear mounts a fresh one: the hidden row's key is never replayed (plan D2).
   */
  const [clientId] = useState(newId);
  /**
   * CONTROLLED, and that is load-bearing (round 2 on #180, probed): React 19 resets an uncontrolled
   * field inside `<form action>` when the action settles — **including a rejected one** — so a refused
   * `845` would come back empty and the unit snap back to `lb`. `e2e/a11y.spec.ts` pins that both
   * survive a rejection.
   */
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState<BodyweightUnit>(initialUnit ?? DEFAULT_BODYWEIGHT_UNIT);
  /** The empty ✓'s refusal, set in the browser before any request. Cleared by typing. */
  const [blank, setBlank] = useState(false);
  /**
   * ⚠️ Controlling the `<select>` is NOT enough on its own (verified in the e2e). The reset is a native
   * `form.reset()`, and React never sets `defaultSelected` for a controlled `<select>`, so the reset
   * reselects the first option while `unit` still says `kg`. Re-assert it after every commit: a layout
   * effect runs after the reset and before paint, so the wrong unit is never shown.
   */
  const unitRef = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    if (unitRef.current && unitRef.current.value !== unit) unitRef.current.value = unit;
  });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const takeFocus = live.focusRef('field');
  /**
   * The result whose refusal a held ✓ has set aside. A ✓ the note holds sends nothing, so no new
   * result replaces the old one: without this, "check the decimal point" from `779` would stay red
   * under the note for `77.9`. Every ✓ drops the last refusal, as the prototype's does.
   */
  const [setAside, setSetAside] = useState<ActionState | null>(null);

  const ids = { value: useId(), unit: useId(), hint: useId(), error: useId(), note: useId() };
  const valueErr = blank
    ? BODYWEIGHT_COPY.blankLog
    : state === setAside
      ? undefined
      : state.fieldErrors?.value?.[0];
  // The island's status is in it too: after a clear, focus lands here, and arriving focus reads
  // "Bodyweight cleared. It was 84.5 lb." even if it pre-empted the live region's announcement.
  const describedBy = [
    lastTime ? ids.hint : null,
    valueErr ? ids.error : null,
    far.note ? ids.note : null,
    live.alertId,
    live.statusId,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // An empty ✓ is refused here, synchronously, so focus lands on the field inside the same tap
        // and the phone opens its keypad. No request is sent.
        if (isBlankEntry(value)) {
          e.preventDefault();
          setBlank(true);
          inputRef.current?.focus();
          return;
        }
        // The note's "Save N lb" stores at once (Q6); any other submit is a ✓ the note may hold.
        if ((e.nativeEvent as SubmitEvent).submitter?.hasAttribute(FAR_SAVE_ATTR)) {
          // Already saving (Save stays on screen until the result): a second tap sends nothing.
          if (pending) e.preventDefault();
          return;
        }
        if (far.holds(value, unit)) {
          e.preventDefault();
          setSetAside(state);
          live.dismiss();
        }
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="profileId" value={profileId} readOnly />
      <DayField day={day} />
      <input type="hidden" name="clientId" value={clientId} readOnly />
      {lastTime ? (
        <p id={ids.hint} className="text-muted-foreground text-sm tabular-nums">
          {lastTime}
        </p>
      ) : null}
      <div className="flex items-end gap-3 narrow:flex-wrap">
        <div className="flex min-w-[72px] flex-1 flex-col gap-1.5 text-base narrow:min-w-[calc(7ch+1.5rem+2px)]">
          <label htmlFor={ids.value} className="text-sm font-medium">
            {BODYWEIGHT_COPY.weightLabel}
          </label>
          <input
            ref={(node) => {
              inputRef.current = node;
              return takeFocus(node);
            }}
            id={ids.value}
            name="value"
            // Text, not `number` (plan W3): `type="number"` hands an unparseable entry to the form as
            // an empty string, so `84..5` would read as blank. The schema parses it instead.
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setBlank(false);
              far.clear();
            }}
            aria-invalid={valueErr ? true : undefined}
            aria-describedby={describedBy}
            className={`${INPUT_CLASS} w-full min-w-0`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.unit} className="text-sm font-medium">
            {BODYWEIGHT_COPY.unitLabel}
          </label>
          <select
            id={ids.unit}
            name="unit"
            ref={unitRef}
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value as BodyweightUnit);
              far.clear();
            }}
            className={INPUT_CLASS}
          >
            {BODYWEIGHT_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        {/* Outline while empty, filled while a weight waits to be sent (`log-tick.tsx`). */}
        <LogTick label={BODYWEIGHT_COPY.logLabel} pending={pending} ready={!isBlankEntry(value)} />
      </div>

      {valueErr ? (
        <p id={ids.error} role="alert" className="text-destructive text-sm">
          {/* The copy names the ✓; the glyph is hidden from a screen reader, which hears the
              button's own name in its place. */}
          {valueErr === BODYWEIGHT_COPY.blankLog ? (
            <TickedCopy text={valueErr} buttonLabel={BODYWEIGHT_COPY.logLabel} />
          ) : (
            valueErr
          )}
        </p>
      ) : null}

      {far.note ? (
        <FarWeighInNote
          key={far.note.key}
          note={far.note}
          textId={ids.note}
          tickLabel={BODYWEIGHT_COPY.logLabel}
          pending={pending}
          onFix={() => {
            // Back to the field, the caret after the number, and nothing saved.
            const input = inputRef.current;
            input?.focus();
            input?.setSelectionRange(input.value.length, input.value.length);
            far.clear();
          }}
        />
      ) : null}
    </form>
  );
}

/**
 * What a ✓ that stored says (A-05): the weight as sent, then its change since `reference` ("First
 * weigh-in" with none), joined as the prototype's `bw.announce` joins them. The server parses the
 * same text with the same `parseTypedWeight`, so the number heard is the number stored; a form the
 * server accepted always parses, and the bare announcement covers anything else.
 */
function loggedAnnouncement(
  formData: FormData,
  reference: WeighInReference | null,
  day: string,
): string {
  const value = parseTypedWeight(String(formData.get('value') ?? ''));
  const unit = String(formData.get('unit') ?? '');
  if (value === null || !isBodyweightUnit(unit)) return BODYWEIGHT_COPY.announcedLogged;
  return WEIGH_IN_COPY.announce(WEIGH_IN_COPY.logged(formatValueUnit(value, unit)), [
    weighInChange({ value, unit }, reference, day),
  ]);
}
