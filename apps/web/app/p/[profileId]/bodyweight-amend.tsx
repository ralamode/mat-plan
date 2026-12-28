'use client';

import { isBodyweightUnit, parseTypedWeight } from '@mat-plan/shared';

import { AMEND_COPY, AMEND_ERROR_COPY, BODYWEIGHT_COPY } from '@/lib/constants';
import type { LoggedBodyweight } from '@/lib/entries/activity-totals';

import { INITIAL_ACTION_STATE } from './action-state';
import { editBodyweightAction } from './actions';
import { announceWeighIn } from './bodyweight-change';
import {
  FAR_SAVE_ATTR,
  FarWeighInNote,
  useFarWeighIn,
  type WeighInReference,
} from './bodyweight-far-note';
import { type AmendAsk, SingleValueAmend } from './single-value-amend';

/**
 * Change an already-logged bodyweight (V1-24 PR 1b), or clear it with a blank ✓ (3b-bw, plan W5).
 * The editor itself is `SingleValueAmend`, shared with practice since 3b-life; its docblock holds the
 * reasoning. This wrapper is bodyweight's: a decimal keypad, the unit posted as a guard (the bound is
 * per unit, and the writer pins it), and the form action's envelope mapped to the editor's outcome.
 *
 * ## The far weigh-in's note runs on Change too (BETA1-G1 3a L2-3; L13, Q7)
 *
 * The same hook and element as the first log (`bodyweight-far-note.tsx`), asked through the editor's
 * `ask` (R7), never a second copy: typing clears it, the ✓'s grace, Fix first as `type="button"`,
 * "Save N lb" storing at once. Measured from `reference`, the weigh-in BEFORE the day, so the row
 * being edited is skipped, as the prototype's `prevSame` does: fixing yesterday's 97.9 to 77.9
 * against Tuesday's 77.5 is near, and saves at once.
 * - **Never asked about the value already stored** (Change, then ✓ with nothing edited): the editor
 *   closes at once on that, so a note there would question a number nobody typed.
 * - **No "Did you mean kg?"**: Change's unit is text, not a picker (`single-value-amend.tsx`), so the
 *   sentence would point at a control that is not there.
 * - **After a save that landed, the note stays while the editor holds** for the saved value: focus is
 *   on its Save, and unmounting it then would drop focus to `<body>` until Change arrives. It goes
 *   when the editor closes, or when the field's text changes under it (a revalidated value). So
 *   `settled` does nothing here, and the hiding is `submit`'s: **a refusal hides it at once**, as on
 *   the first log, keeping its answer, so a ✓ that retries the same number stores without asking.
 *
 * ## A Change announces its difference too (A-05)
 *
 * "Bodyweight changed to 72 lb. Since Wednesday: 1.5 lb more", from the first log's own builder. With
 * no `reference` it says only the first sentence: `null` is also "not read", so "First weigh-in"
 * could be false.
 */
export function BodyweightAmend({
  profileId,
  day,
  logged,
  canClear,
  describedBy,
  reference,
}: {
  profileId: string;
  /** The day the weight is logged on, which the announcement counts back from. */
  day: string;
  logged: LoggedBodyweight;
  /** False for an archived athlete: Change stays, a clear does not (plan W5). */
  canClear: boolean;
  /** The change line's id (L12, BETA1-G1 3a L2-1), which describes Change (R7b). */
  describedBy?: string;
  /**
   * The weigh-in before the day, which L13's note (L2-3) and the announcement measure a changed
   * weight from. `null` for none, or when it was not read: then nothing asks, and the announcement
   * gives no difference.
   */
  reference: WeighInReference | null;
}) {
  const far = useFarWeighIn(reference);
  const unit = isBodyweightUnit(logged.unit) ? logged.unit : null;
  const ask: AmendAsk | undefined =
    reference && unit
      ? {
          holds: (text, submitter) => {
            // The note's own "Save N lb" is the answer (Q6); stores at once.
            if (submitter?.hasAttribute(FAR_SAVE_ATTR)) return false;
            // The stored value, ✓'d unedited, closes the editor; it is never questioned.
            if (parseTypedWeight(text) === logged.value) return false;
            return far.holds(text, unit);
          },
          clear: far.clear,
          // A landed save keeps it through the hold; `submit` hides it on a refusal (the docblock).
          settled: () => {},
          render: ({ textId, pending, focusField }) =>
            far.note ? (
              <FarWeighInNote
                key={far.note.key}
                note={{ ...far.note, otherUnit: null }}
                textId={textId}
                tickLabel={BODYWEIGHT_COPY.saveLabel}
                pending={pending}
                onFix={() => {
                  // Back to the field, the caret after the number, and nothing saved.
                  focusField();
                  far.clear();
                }}
              />
            ) : null,
        }
      : undefined;

  return (
    <SingleValueAmend
      logged={logged}
      canClear={canClear}
      copy={BODYWEIGHT_COPY}
      fieldLabel={AMEND_COPY.valueLabel(logged.unit)}
      inputMode="decimal"
      parse={parseTypedWeight}
      describedBy={describedBy}
      ask={ask}
      announceChanged={
        reference
          ? (done, value) => announceWeighIn(done, { value, unit: logged.unit }, reference, day)
          : undefined
      }
      hiddenFields={{ profileId, entryId: logged.entryId, unit: logged.unit }}
      submit={async (formData) => {
        const result = await editBodyweightAction(INITIAL_ACTION_STATE, formData);
        if (result.ok) return { ok: true };
        // A refusal: the note gives way to it, as on the first log (`far.dismiss` keeps its answer).
        far.dismiss();
        const field = result.fieldErrors?.value?.[0];
        // A zod refusal on a field this editor does not show (a tampered `unit` or `seenValue`, or a
        // stale bundle) has no "errors below" to point at; say what is true instead.
        if (result.fieldErrors && !field) {
          return { ok: false, error: AMEND_ERROR_COPY.notFound(BODYWEIGHT_COPY.noun) };
        }
        return { ok: false, error: result.error ?? '', field };
      }}
    />
  );
}
