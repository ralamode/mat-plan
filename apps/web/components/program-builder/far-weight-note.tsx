'use client';

import {
  type CheckWeight,
  type KeptWeight,
  isMassUnit,
  type MassUnit,
  QUANTITY_SLOT_CODES,
  type QuantitySlot,
  WEIGHT_OUTCOME,
  type WorkoutDraft,
} from '@mat-plan/shared';
import type { MouseEvent } from 'react';

import { Button } from '@/components/ui/button';
import { NAME_WRAP_CLASS } from '@/lib/constants';
import { deviceToday } from '@/lib/date';

import {
  checkWeightText,
  FAR_WEIGHT_COPY,
  farLastText,
  forItemLabel,
  keepWeightText,
  noHistoryText,
} from './builder-text';
import type { EditorCard } from './editor-draft';
import type { TapPoint } from './tap-rest';
import { holdRepeat, type useSureGrace } from '@/components/weights-check/sure-grace';

type NamedAthlete = CheckWeight['athletes'][number];
type FarAthlete = Extract<NamedAthlete, { outcome: typeof WEIGHT_OUTCOME.far }>;
type NoHistoryAthlete = Extract<NamedAthlete, { outcome: typeof WEIGHT_OUTCOME.no_history }>;

/**
 * **One prescribed weight the save asked about** (chunk 9 plan P8): the card and slot, the number
 * and unit the save sent, and the athletes the answer named, the far ones first.
 */
export type WeightNote = {
  card: string;
  slot: QuantitySlot;
  value: number;
  unit: MassUnit;
  far: readonly FarAthlete[];
  none: readonly NoHistoryAthlete[];
  /**
   * "Fix the number" was pressed (B-20261223-2157): the text stays up, still describing the weight
   * field, and the buttons go, and its place in the bar's count while another note is open. It is not
   * a Keep: the next Save asks again about a number left as it was, so with no note open the bar
   * counts it. The first edit of the number or unit removes the note.
   */
  fixed: boolean;
};

/** A note and a kept weight belong to one card and one slot. */
export const weightKey = (w: { card: string; slot: QuantitySlot } | KeptWeight) =>
  'card' in w ? `${w.card} ${w.slot}` : `${w.prescriptionClientId} ${w.slot}`;

/** The note's own id (it takes focus) and its text's (it names the note and describes the field). */
export const weightNoteId = (card: string, slot: QuantitySlot) => `card-${card}-weight-${slot}`;
export const weightNoteTextId = (card: string, slot: QuantitySlot) =>
  `${weightNoteId(card, slot)}-text`;
/** Its two buttons' ids: where they are decides where the page rests after a Keep (`restAfterKeep`). */
export const weightFixId = (card: string, slot: QuantitySlot) => `${weightNoteId(card, slot)}-fix`;
export const weightKeepId = (card: string, slot: QuantitySlot) =>
  `${weightNoteId(card, slot)}-keep`;

/**
 * The notes an answer earns, in card order. An entry earns none when no athlete in it is far (it
 * would say "far above:" over nothing), when its card has gone since the save was sent, or when the
 * card's number or unit is no longer what was sent: the edit wins over the answer.
 */
export function notesFromAnswer(
  weights: readonly CheckWeight[],
  sent: WorkoutDraft,
  cards: readonly EditorCard[],
): WeightNote[] {
  const notes = weights.flatMap((weight): WeightNote[] => {
    const far = weight.athletes.filter((a): a is FarAthlete => a.outcome === WEIGHT_OUTCOME.far);
    if (!far.length) return [];
    const item = sent.items.find((i) => i.prescriptionClientId === weight.prescriptionClientId);
    const quantity = item?.quantities.find((q) => q.slot === weight.slot);
    const card = cards.find((c) => c.item.prescriptionClientId === weight.prescriptionClientId);
    if (!quantity || quantity.value === null || !isMassUnit(quantity.unit) || !card) return [];
    const typed = card.value.trim();
    if (card.unit !== quantity.unit || !typed || Number(typed) !== quantity.value) return [];
    return [
      {
        card: weight.prescriptionClientId,
        slot: weight.slot,
        value: quantity.value,
        unit: quantity.unit,
        far,
        none: weight.athletes.filter(
          (a): a is NoHistoryAthlete => a.outcome === WEIGHT_OUTCOME.no_history,
        ),
        fixed: false,
      },
    ];
  });
  return inCardOrder(notes, cards);
}

/** Notes in the order their cards are on screen, a card's slots in their code order. */
export function inCardOrder<T extends { card: string; slot: QuantitySlot }>(
  notes: readonly T[],
  cards: readonly EditorCard[],
): T[] {
  const at = (n: T) => cards.findIndex((c) => c.item.prescriptionClientId === n.card);
  const slot = (n: T) => QUANTITY_SLOT_CODES.indexOf(n.slot);
  return [...notes].sort((a, b) => at(a) - at(b) || slot(a) - slot(b));
}

/** What a Keep records: the number kept and every athlete the note named, as it showed them. */
export const keptFrom = (note: WeightNote): KeptWeight => ({
  prescriptionClientId: note.card,
  slot: note.slot,
  value: note.value,
  unit: note.unit,
  athletes: [
    ...note.far.map((a) => ({
      profilePublicId: a.profilePublicId,
      last: { value: a.last.value, unit: a.last.unit },
    })),
    ...note.none.map((a) => ({ profilePublicId: a.profilePublicId, last: null })),
  ],
});

/**
 * **The note on a card whose weight the save asked about** (chunk 9 plan P8; the day page's far
 * weigh-in note's pattern, `app/p/[profileId]/bodyweight-far-note.tsx`). A question, not an error:
 * the muted surface, never the destructive colour, no `aria-invalid`, no `role="alert"`. The number
 * stays the adult's: the note never suggests, changes or lowers it.
 *
 * - A group that takes focus until Fix answers it (`tabIndex={-1}`), named by the card's heading and its text, and
 *   described by the save bar's line (`lineId`), which says nothing was saved.
 * - "Fix the number", then "Keep 200 lb": stacked, full width, both outline (a load that reaches a
 *   child is never the filled default). Each name adds the item.
 * - **The grace** (`useSureGrace`) is the editor's, one for every note: a tap on any note's button
 *   within it is ignored, so a double tap never answers a note nobody read, this one or the one that
 *   moved under the thumb. It restarts each time a note itself takes focus, and at each answer; a Tab
 *   onto a button is not the note taking focus. A held Enter is held back.
 * - Its ring shows on any focus, not only the keyboard's: a Keep moves the page to the next note, and
 *   the ring says which.
 */
export function FarWeightNote({
  note,
  item,
  headingId,
  lineId,
  everyone,
  grace,
  onFix,
  onKeep,
}: {
  note: WeightNote;
  /** The card's item name, for the buttons' names. */
  item: string;
  headingId: string;
  /** The save bar's "Not saved yet" line. */
  lineId: string;
  /** More than one athlete gets this number: say so. */
  everyone: boolean;
  /** The editor's one grace, shared by its notes and its Save. */
  grace: ReturnType<typeof useSureGrace>;
  /** With the tap's place in the viewport, `null` when it was a key. */
  onFix: (at: TapPoint | null) => void;
  /** With the tap's height in the viewport, `null` when it was a key. */
  onKeep: (y: number | null) => void;
}) {
  const textId = weightNoteTextId(note.card, note.slot);
  // The note mounts only after a save answered in this browser, so its today never meets a server's.
  const today = deviceToday();
  /** The taps' own `event.timeStamp`s, as the editor's other double-tap guards (`isSameTap`). */
  const answer = (act: (at: TapPoint | null) => void) => (event: MouseEvent) => {
    if (grace.within(event.timeStamp)) return;
    grace.restart(event.timeStamp);
    // A key's click has no place on the screen, and says so with `detail` 0.
    act(event.detail > 0 ? { x: event.clientX, y: event.clientY } : null);
  };
  const keep = keepWeightText(note.value, note.unit);

  return (
    <div
      id={weightNoteId(note.card, note.slot)}
      role="group"
      // Answered with Fix, its words rest under the finger (`restAfterFix`): a press on them must not
      // take the cursor from the weight field.
      tabIndex={note.fixed ? undefined : -1}
      onMouseDown={note.fixed ? (event) => event.preventDefault() : undefined}
      aria-labelledby={`${headingId} ${textId}`}
      aria-describedby={lineId}
      onFocus={(event) => {
        if (event.target === event.currentTarget) grace.restart(event.timeStamp);
      }}
      className="bg-muted focus:ring-ring flex flex-col gap-2 rounded-lg px-3 py-2.5 outline-none focus:ring-3"
    >
      <div id={textId} className="flex flex-col gap-1 text-sm">
        <p>{checkWeightText(note.value, note.unit)}</p>
        <ul className="flex list-disc flex-col gap-0.5 pl-5">
          {note.far.map((athlete) => (
            <li key={athlete.profilePublicId} className={NAME_WRAP_CLASS}>
              {farLastText(athlete, note.unit, today)}
            </li>
          ))}
        </ul>
        {note.none.length ? (
          <p className={NAME_WRAP_CLASS}>{noHistoryText(note.none.map((a) => a.name))}</p>
        ) : null}
        {everyone ? <p>{FAR_WEIGHT_COPY.everyone}</p> : null}
      </div>
      {note.fixed ? null : (
        <>
          <Button
            id={weightFixId(note.card, note.slot)}
            type="button"
            variant="outline"
            className="h-auto min-h-11 w-full whitespace-normal"
            aria-label={forItemLabel(FAR_WEIGHT_COPY.fixNumber, item)}
            onKeyDown={holdRepeat}
            onClick={answer(onFix)}
          >
            {FAR_WEIGHT_COPY.fixNumber}
          </Button>
          <Button
            id={weightKeepId(note.card, note.slot)}
            type="button"
            variant="outline"
            className="h-auto min-h-11 w-full whitespace-normal"
            aria-label={forItemLabel(keep, item)}
            onKeyDown={holdRepeat}
            onClick={answer((at) => onKeep(at && at.y))}
          >
            {keep}
          </Button>
        </>
      )}
    </div>
  );
}
