'use client';

import {
  CHECK_WEIGHTS,
  type CheckWeight,
  FREE_TEXT_NOTE_MAX,
  type KeptWeight,
  MAX_WORKOUT_ITEMS,
  newId,
  PROGRAM_REFUSAL,
  WORKOUT_NAME_MAX,
  type ProgramActions,
  type ProgramListEntry,
  supersetLabels,
  type Unit,
  type WorkoutDraft,
  type WorkoutDraftItem,
} from '@mat-plan/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '@/components/ui/button';
import {
  CTA_CLASS,
  FOCUS_TARGET_CLASS,
  NAME_WRAP_CLASS,
  NAV_LINK_CLASS,
  SAVING_LABEL,
  WRAP_BUTTON_CLASS,
} from '@/lib/constants';
import type { MovementOptionDTO, MovementPickerData } from '@/lib/movements/movement-option';
import { moveDown, moveUp } from '@/lib/routine/editor';

import {
  addedText,
  backToLabel,
  BUILDER_COPY,
  EDITOR_COPY,
  FAR_WEIGHT_COPY,
  ITEM_PICKER_COPY,
  fieldsToFixText,
  movedText,
  PENDING_CLASS,
  linkedText,
  removedText,
  saveRefusal,
  supersetLetterOf,
  undoneText,
  unlinkedText,
  unitChangedText,
  usedByText,
  weightsToCheckText,
  workoutFullText,
  workoutSavedText,
  type MoveDirection,
  type SupersetChange,
} from './builder-text';
import {
  fieldId,
  readDraft,
  cardHeadingId,
  newCard,
  toCards,
  type EditorCard,
  type EditorError,
  type EditorField,
} from './editor-draft';
import {
  FarWeightNote,
  inCardOrder,
  keptFrom,
  notesFromAnswer,
  weightKey,
  weightFixId,
  weightKeepId,
  weightNoteId,
  weightNoteTextId,
  type WeightNote,
} from './far-weight-note';
import { ItemCard, type CardControl, type CardLink } from './item-card';
import type { MovementPickerProps } from '@/components/movements/movement-picker';
import { ItemPicker } from './item-picker/item-picker';
import { NameField } from '@/components/ui/name-field';
import { noteArrival } from '@/lib/arrival';
import { programPath } from '@/lib/program-routes';
import { StatusLine, useStatusLine } from './status-line';
import { clearingScroll, restingScroll, TAP_SLACK, type TapPoint } from './tap-rest';
import { linkWithNext, normalizeSupersets, unlinkFromNext } from './supersets';
import { holdRepeat, useSureGrace } from '@/components/weights-check/sure-grace';
import { focusField, holdUnderThumb, isSameTap, useAttempt } from '@/components/ui/use-attempt';
import { BuilderLink } from './route-link';

/**
 * The workout editor: one screen of item cards and one Save (FAM-1 step 8; plan §8 "Workout
 * editor"; the prototype's `vWorkout`), with superset links and their rest (8b); 9 adds the item
 * picker ("+ Add items").
 *
 * **The screen is the page.** Its route is thin, so the screen renders the page's `<h1>` and its
 * top-level blocks, inside the shell's one `<main>`. Its `<form>` is unnamed, so it adds no landmark.
 *
 * - `draft` is read **once**, when the editor opens: what it loaded, what "changed" compares with,
 *   and the ids Save sends (its `workoutClientId`, so a retried Save replays the same attempt). A
 *   later `draft` from a page re-rendered (`router.refresh`) does not move them; a browser reload
 *   remounts the screen, so it starts again from the page's draft.
 * - `program` names the program in the back link and says who a change applies to. **Optional**:
 *   the preview route does not pass it yet (the maintainer kept the harness as it is, 2026-11-16);
 *   7b's page must (`owed.test.ts`). Without it the link reads "← Program" and the line is hidden.
 * - `picker` is the item picker's data (step 9).
 *
 * Decided at step 8 _(maintainer, 2026-11-16)_: a superset is kept well formed after every move
 * and remove (`normalizeSupersets`); Remove has no undo but Cancel, as the prototype; leaving with
 * changes asks first; Reps are a whole number; Sets are required. Enter never saves: Save is the
 * button.
 *
 * **A save can ask before it stores a far weight** (chunk 9 plan P8, `far-weight-note.tsx`). Save
 * always sends `keptWeights`, empty on the first Save. An answer of `check_weights` saved nothing:
 * each named card shows a note, focus goes to the first, and the save bar's own line says nothing was
 * saved and how many weights are left to check. Keep records the weight with the athletes the note
 * named; Fix leaves the note's text up and puts the caret in the weight field. An edit of the number
 * or unit, or Remove, drops that card's note and its Keep.
 */
export type WorkoutEditorScreenProps = {
  draft: WorkoutDraft;
  picker: MovementPickerData;
  actions: ProgramActions;
  program?: ProgramListEntry;
  /**
   * The item picker's "How to" loader (CAT-3 P16): a library row's steps by its public id, or
   * `null`; a failure rejects. Absent, no row shows "How to". The preview passes a fixture one; the
   * real page passes one once the option read carries the slug (P11).
   */
  howTo?: MovementPickerProps['howTo'];
};

const HEADING_ID = 'workout-editor-heading';
const ITEMS_HEADING_ID = 'workout-items';
const SAVE_ALERT_ID = 'workout-save-alert';
const DISCARD_QUESTION_ID = 'workout-discard-question';
const ITEMS_FULL_ID = 'workout-items-full';
/** The save bar's "Not saved yet" line, after a save that asked about weights (P8). */
export const WEIGHTS_LINE_ID = 'workout-weights-to-check';
/** How far from the viewport's top, and above the save bar, a revealed note or field rests. */
const REVEAL_MARGIN = 8;
/**
 * A save bar button: at 320px with 200% text the usual padding pushed Save past the bar. The query
 * is `ItemCard`'s fields grid's own, a column only enlarged text or zoom makes this narrow.
 */
const BAR_BUTTON_CLASS = `${WRAP_BUTTON_CLASS} @max-3xs:px-1.5`;

/**
 * Everything typed, as one comparable value: the screen is "changed" when it differs. Group keys
 * are compared by their order of first appearance, so a key minted by an unlink and relink is not
 * a change by itself.
 */
const snapshot = (name: string, description: string, cards: readonly EditorCard[]) => {
  const keys = new Map<string, number>();
  const plain = cards.map((card) => {
    const superset = card.item.superset;
    if (!superset) return card;
    if (!keys.has(superset.group)) keys.set(superset.group, keys.size);
    return {
      ...card,
      item: { ...card.item, superset: { ...superset, group: keys.get(superset.group) } },
    };
  });
  return JSON.stringify([name, description, plain]);
};

export function WorkoutEditorScreen({
  draft,
  picker,
  actions,
  program,
  howTo,
}: WorkoutEditorScreenProps) {
  const router = useRouter();
  // The draft as opened, held for the life of the screen.
  const [loaded] = useState(() => {
    const cards = toCards(draft);
    return { draft, cards, snapshot: snapshot(draft.name, draft.description ?? '', cards) };
  });
  const [name, setName] = useState(loaded.draft.name);
  const [description, setDescription] = useState(loaded.draft.description ?? '');
  const [cards, setCards] = useState(loaded.cards);
  const [errors, setErrors] = useState<EditorError[]>([]);
  const [pending, setPending] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { status, report } = useStatusLine();
  const { begin, isCurrent } = useAttempt();

  // ── The weights a save asked about (P8) ─────────────────────────────────────────────────────────
  /** The notes on screen: open ones ask; a fixed one describes its field, and counts in the bar when none is open. */
  const [notes, setNotes] = useState<WeightNote[]>([]);
  /** The weights kept: every Save sends them, `[]` before any. */
  const [kept, setKept] = useState<KeptWeight[]>([]);
  /**
   * A save asked, and none has saved since: the bar's line shows. `named`: athletes the answer named.
   * `refused`: a later Save was refused, which ends "Press Save to finish" until a save asks again.
   */
  const [asked, setAsked] = useState<{ named: number; refused: boolean } | null>(null);
  /** One for all the notes and Save: a tap within it is the last answer's double tap. */
  const grace = useSureGrace();
  const saveRef = useRef<HTMLButtonElement>(null);
  /** The cards as they are now, for an answer that arrives after an edit made while it was in flight. */
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  });

  const lastRemoveAt = useRef(0);
  /** The last link tap per card: a second one on the same card is the same tap. */
  const lastLinkAt = useRef(new Map<string, number>());
  /**
   * The last link or unlink: on which card, the cards before it, and the cards it made. The
   * opposite tap on the same card, with nothing else changed in between (`cards` is still
   * `after`, by identity: every other edit makes a new array), puts `before` back exactly. Any
   * other edit leaves it stale, so it can never bring back a rest over one typed since.
   */
  const lastToggle = useRef<{
    id: string;
    before: EditorCard[];
    after: EditorCard[];
  } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const controls = useRef(new Map<string, HTMLButtonElement>());
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  /** What asked "Discard?": Keep editing returns there. */
  const leftFrom = useRef<HTMLElement | null>(null);
  const itemsHeadingRef = useRef<HTMLHeadingElement>(null);

  // ── The item picker (step 9) ─────────────────────────────────────────────────────────────────────
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Ticked items, in pick order. Kept across a Close until Add _(maintainer, 2026-11-16)_. */
  const [picked, setPicked] = useState<string[]>([]);
  /** Items made in the picker, so a reopened picker lists them. */
  const [made, setMade] = useState<MovementOptionDTO[]>([]);
  const addItemsRef = useRef<HTMLButtonElement>(null);
  /** Where focus goes when the picker closes: "+ Add items", or the first card it added. */
  const pickerReturn = useRef<HTMLElement | null>(null);
  // An item made here is kept until the route's own list has it (a reload, or the preview's fake,
  // which adds it at once); then it is listed once, from there.
  const listed = new Set(picker.options.map((option) => option.publicId));
  const pickerOptions = [
    ...picker.options,
    ...made.filter((option) => !listed.has(option.publicId)),
  ];

  const openNotes = inCardOrder(
    notes.filter((note) => !note.fixed),
    cards,
  );
  /**
   * Said once per count: the count's text changes only when it does. With no note open, the ones
   * left are Fixed with their number untouched: Save would ask about them again, so they are still
   * to check.
   *
   * "Press Save to finish" shows only while it is the next step: not while saving, not over the
   * "Discard?" question (which has no Save), and not once a save is refused, whose own words say
   * what to do, until a save asks again. ⚠️ Not hidden and brought back with the refusal: a polite line returning is
   * read out over the first letter typed to fix it.
   */
  const pressSave = asked && !asked.refused && !pending && !leaving;
  const weightsLine =
    asked && notes.length
      ? weightsToCheckText(openNotes.length || notes.length)
      : pressSave
        ? FAR_WEIGHT_COPY.pressSaveToFinish
        : '';
  // Everyone on the program gets the number; with no program, the answer's own names tell.
  const everyoneGetsIt = program ? program.athletes.length > 1 : (asked?.named ?? 0) > 1;

  const back = programPath(loaded.draft.programPublicId);
  const workoutFull = cards.length >= MAX_WORKOUT_ITEMS;
  const dirty = snapshot(name, description, cards) !== loaded.snapshot;
  const labels = supersetLabels(cards.map((card) => card.item));
  const groupOf = (index: number) => cards[index]?.item.superset?.group ?? null;
  /** The card's link to the next one, or `null` on the last card. */
  const linkOf = (index: number): CardLink | null => {
    const next = cards[index + 1];
    if (!next) return null;
    const [a, b] = [groupOf(index), groupOf(index + 1)];
    const joins =
      a !== null && b !== null && a !== b
        ? ([supersetLetterOf(labels[index]!), supersetLetterOf(labels[index + 1]!)] as const)
        : null;
    return { linked: a !== null && a === b, joins, next: next.item.itemName };
  };
  /** The superset's letter, on its last card only: where the group's rest is edited. */
  const restLetterOf = (index: number) => {
    const group = groupOf(index);
    return group !== null && groupOf(index + 1) !== group
      ? labels[index]
        ? supersetLetterOf(labels[index]!)
        : null
      : null;
  };

  // The browser's own "leave this page?" while there are changes. The App Router has no hook for
  // its own navigations, so Cancel and the back link ask inline instead (guide invariant 15).
  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, pending]);

  const control = (card: string, which: CardControl) => controls.current.get(`${card}:${which}`);
  const errorsOf = (card: string | null) => errors.filter((error) => error.card === card);
  const errorOn = (field: EditorField) =>
    errors.find((error) => error.card === null && error.field === field)?.message ?? null;

  /** Drops refusals once their field is edited; the bar's alert goes with the last one. */
  const clearErrors = (keep: (error: EditorError) => boolean) => {
    const left = errors.filter(keep);
    if (left.length === errors.length) return;
    setErrors(left);
    if (!left.length && status.tone === 'alert') report('');
  };
  const clearError = (card: string | null, field: EditorField) =>
    clearErrors((error) => !(error.card === card && error.field === field));

  /** The next edit clears a status message, so the bar does not stay tall with an old one. */
  const quiet = () => {
    if (status.message && status.tone === 'status') report('');
  };

  /** An edit of a card's number or unit, or its Remove, wins over the answer: its note and Keep go. */
  const dropWeights = (id: string) => {
    if (notes.some((note) => note.card === id)) {
      setNotes((all) => all.filter((note) => note.card !== id));
    }
    if (kept.some((k) => k.prescriptionClientId === id)) {
      setKept((all) => all.filter((k) => k.prescriptionClientId !== id));
    }
  };

  /**
   * Focuses `element` and scrolls its top into view, clear of the sticky save bar as it measures
   * now: the form's `scroll-mb-40` reaches only its controls, and the bar grows with its lines.
   */
  function reveal(element: HTMLElement | null) {
    if (!element) return;
    element.focus({ preventScroll: true });
    const box = element.getBoundingClientRect();
    const barTop = barRef.current?.getBoundingClientRect().top ?? window.innerHeight;
    if (box.top < REVEAL_MARGIN) window.scrollBy(0, box.top - REVEAL_MARGIN);
    else if (box.bottom > barTop - REVEAL_MARGIN) {
      // As little as clears the bar, but never past the element's own top.
      window.scrollBy(0, Math.min(box.top - REVEAL_MARGIN, box.bottom - barTop + REVEAL_MARGIN));
    }
  }

  /**
   * Focuses a note and rests its top at the screen's, so its words are what is read first.
   *
   * `withHeading`: where the card's heading and the whole note fit above the save bar, the page
   * scrolls as little as shows both instead, so the note's exercise is on screen (its words name
   * only the number). Not for a tapped Keep: `restAfterKeep` starts from the note's top.
   */
  function focusNote(note: WeightNote, withHeading = false) {
    const element = document.getElementById(weightNoteId(note.card, note.slot));
    if (!element) return;
    element.focus({ preventScroll: true });
    const box = element.getBoundingClientRect();
    const heading = withHeading ? document.getElementById(cardHeadingId(note.card)) : null;
    if (heading) {
      const top = heading.getBoundingClientRect().top;
      const bottom =
        (barRef.current?.getBoundingClientRect().top ?? window.innerHeight) - REVEAL_MARGIN;
      if (box.bottom - top <= bottom - REVEAL_MARGIN) {
        if (top < REVEAL_MARGIN) window.scrollBy(0, top - REVEAL_MARGIN);
        else if (box.bottom > bottom) window.scrollBy(0, box.bottom - bottom);
        return;
      }
    }
    window.scrollBy(0, box.top - REVEAL_MARGIN);
  }

  /**
   * 🔴 **Where the page rests after a tap on Keep at height `y`**, so another tap on the same spot,
   * however late, never keeps a weight nobody read. The finger rests on the next note's words, with
   * both its buttons below it, the bar over them or not. Where the page ends first, and after the last Keep,
   * it takes the smallest scroll that clears every open Keep, Remove and link. At once, never
   * smoothly: a smooth scroll would carry those past the finger.
   */
  function restAfterKeep(y: number, next: WeightNote | undefined, open: readonly WeightNote[]) {
    const fix = next && document.getElementById(weightFixId(next.card, next.slot));
    if (next && fix) {
      const past = fix.getBoundingClientRect().top - (y + TAP_SLACK);
      // Never past the note's own top: tall text keeps its first words on screen.
      if (past < 0) window.scrollBy(0, past);
    }
    const spans = (elements: readonly (HTMLElement | null | undefined)[]) =>
      elements.flatMap((element) => (element ? [element.getBoundingClientRect()] : []));
    const keeps = spans(open.map((n) => document.getElementById(weightKeepId(n.card, n.slot))));
    const others = spans(
      cards.flatMap(({ item }) => [
        control(item.prescriptionClientId, 'remove'),
        control(item.prescriptionClientId, 'link'),
      ]),
    );
    const { scrollHeight, clientHeight } = document.documentElement;
    const reach = { up: window.scrollY, down: scrollHeight - clientHeight - window.scrollY };
    const by =
      clearingScroll(y, [...keeps, ...others], reach) ?? clearingScroll(y, keeps, reach) ?? 0;
    if (by) window.scrollBy(0, by);
  }

  /**
   * **Where the page rests after a tap on Fix**, so a second tap there, fast or slow, leaves the
   * cursor in the weight field: on the note's words, which take no focus once answered. Where the
   * page can't show the field too (large text), on the field itself, when it is that wide. At once,
   * as after Keep.
   *
   * ⚠️ Left as it was, where the page can't scroll enough: Fix tapped near the top of the screen,
   * away from the weight field, can still have Unit, Sets or Reps under it, and on a tablet with the
   * page at its top (a first card, a short workout), Instructions.
   */
  function restAfterFix(at: TapPoint, note: WeightNote, field: HTMLElement) {
    const words = document.getElementById(weightNoteId(note.card, note.slot));
    if (!words) return;
    const box = field.getBoundingClientRect();
    const barTop = barRef.current?.getBoundingClientRect().top ?? window.innerHeight;
    const view = { top: REVEAL_MARGIN, bottom: barTop - REVEAL_MARGIN };
    const { scrollHeight, clientHeight } = document.documentElement;
    const reach = { up: window.scrollY, down: scrollHeight - clientHeight - window.scrollY };
    let by = restingScroll(at.y, words.getBoundingClientRect(), box, view, reach);
    if (by === null && at.x >= box.left && at.x <= box.right) {
      by = restingScroll(at.y, box, box, view, reach);
    }
    if (by) window.scrollBy(0, by);
  }

  /** The save answered `check_weights`: nothing was saved. The notes replace any before them. */
  function ask(weights: readonly CheckWeight[], sent: WorkoutDraft) {
    const next = notesFromAnswer(weights, sent, cardsRef.current);
    const named = new Set(weights.flatMap((w) => w.athletes.map((a) => a.profilePublicId))).size;
    flushSync(() => {
      setNotes(next);
      setAsked({ named, refused: false });
    });
    if (next[0]) focusNote(next[0], true);
  }

  /**
   * Keep: the weight is recorded, never saved; focus goes to the next open note after it, else to
   * the first one left, else to Save. `y` is the tap's height on screen, `null` for a key.
   */
  function keepWeight(note: WeightNote, y: number | null) {
    const key = weightKey(note);
    const at = openNotes.findIndex((open) => weightKey(open) === key);
    const next = openNotes[at + 1] ?? openNotes.find((open) => weightKey(open) !== key);
    flushSync(() => {
      // Answering a note answers "Discard?" too: the person is still editing.
      setLeaving(false);
      setKept((all) => [...all.filter((k) => weightKey(k) !== key), keptFrom(note)]);
      setNotes((all) => all.filter((n) => weightKey(n) !== key));
    });
    // A tapped Keep's rest (`restAfterKeep`) starts from the note's top; a key's shows the heading.
    if (next) focusNote(next, y === null);
    // Save is in the sticky bar, on screen already. ⚠️ Without `preventScroll`, WebKit scrolls for it
    // after `restAfterKeep` has measured, and can bring a Remove under the finger.
    else saveRef.current?.focus({ preventScroll: true });
    if (y === null) return;
    restAfterKeep(
      y,
      next,
      openNotes.filter((open) => weightKey(open) !== key),
    );
  }

  /**
   * Fix: the caret goes to the end of the card's weight field. `at` is the tap's place on screen,
   * `null` for a key.
   *
   * ⚠️ **The note's text stays up** (UX verdict ux-2; B-20261223-2157):
   * it holds the athlete's last weight, the reference the new number is typed against. Only its
   * buttons go, and its count while another note is open (`weightsLine`); the first edit of the number or unit removes it (`dropWeights`). A
   * number left as it was is not a Keep: it never enters `kept`, so the next Save asks again. The
   * plan's first version closed the note here: `setNotes((all) => all.filter(...))`.
   */
  function fixWeight(note: WeightNote, at: TapPoint | null) {
    const key = weightKey(note);
    flushSync(() => {
      setLeaving(false);
      setNotes((all) => all.map((n) => (weightKey(n) === key ? { ...n, fixed: true } : n)));
    });
    const field = document.getElementById(fieldId(note.card, 'value'));
    if (field instanceof HTMLInputElement) {
      reveal(field);
      field.setSelectionRange(field.value.length, field.value.length);
      if (at) restAfterFix(at, note, field);
    }
  }

  const updateCard = (id: string, patch: Partial<EditorCard>) =>
    setCards((all) =>
      all.map((card) => (card.item.prescriptionClientId === id ? { ...card, ...patch } : card)),
    );

  /** Re-forms the supersets after a move or a remove, and says what changed. */
  const settle = (next: EditorCard[]): { settled: EditorCard[]; change: SupersetChange } => {
    const result = normalizeSupersets(next.map((card) => card.item));
    const settled = next.map((card, index) => ({ ...card, item: result.items[index]! }));
    const change = {
      ended: result.ended,
      left: result.left.map((index) => next[index]!.item.itemName),
      droppedRests: result.droppedRests.length,
    };
    return { settled, change };
  };

  function move(index: number, direction: MoveDirection) {
    const card = cards[index]!;
    if (direction === 'up' ? index === 0 : index === cards.length - 1) {
      report(direction === 'up' ? EDITOR_COPY.alreadyFirst : EDITOR_COPY.alreadyLast);
      return;
    }
    const { settled, change } = settle(
      direction === 'up' ? moveUp(cards, index) : moveDown(cards, index),
    );
    holdCard(card.item.prescriptionClientId, direction, settled);
    report(movedText(card.item.itemName, direction, change));
  }

  /**
   * Puts `next` on screen and keeps the tapped control focused and where the thumb is, so a second
   * tap lands on the same control.
   */
  function holdCard(id: string, which: CardControl, next: EditorCard[]) {
    holdUnderThumb(
      () => control(id, which),
      () => setCards(next),
      barRef.current,
    );
  }

  /** Links the card at `index` with the next, or unlinks them. `at` is the tap's time. */
  function toggleLink(index: number, at: number) {
    const first = cards[index]!;
    const second = cards[index + 1]!;
    const firstId = first.item.prescriptionClientId;
    const last = lastLinkAt.current.get(firstId);
    if (isSameTap(last, at)) return;
    lastLinkAt.current.set(firstId, at);
    const a = first.item.superset?.group ?? null;
    const b = second.item.superset?.group ?? null;
    const unlinking = a !== null && a === b;

    // The opposite of the last tap, on the same card, with nothing changed since: undo it.
    const undo = lastToggle.current;
    if (undo && undo.id === firstId && undo.after === cards) {
      lastToggle.current = null;
      holdCard(firstId, 'link', undo.before);
      report(undoneText(!unlinking));
      return;
    }

    const items = cards.map((card) => card.item);
    const letter = (i: number) => (labels[i] ? supersetLetterOf(labels[i]!) : '');
    const settled = (out: readonly WorkoutDraftItem[]) => {
      const next = withItems(out);
      lastToggle.current = { id: firstId, before: cards, after: next };
      holdCard(firstId, 'link', next);
      return supersetLabels(out);
    };

    if (unlinking) {
      const result = unlinkFromNext(items, index);
      const after = settled(result.items);
      const sides = [index, index + 1].filter((i) => result.items[i]!.superset);
      const size =
        sides.length === 1
          ? result.items.filter(
              (item) => item.superset?.group === result.items[sides[0]!]!.superset!.group,
            ).length
          : null;
      report(
        unlinkedText({
          letter: sides.length === 1 ? supersetLetterOf(after[sides[0]!]!) : letter(index),
          ended: result.ended,
          size,
          droppedRest: result.droppedRest,
        }),
      );
      return;
    }

    const result = linkWithNext(items, index);
    const after = settled(result.items);
    const group = result.items[index]!.superset!.group;
    report(
      linkedText({
        letter: supersetLetterOf(after[index]!),
        joined: result.merged ? 'groups' : a || b ? 'one' : 'pair',
        size: result.items.filter((item) => item.superset?.group === group).length,
        from: result.merged ? [letter(index), letter(index + 1)] : null,
        dropped: result.droppedRest,
      }),
    );
  }

  const withItems = (out: readonly WorkoutDraftItem[]) =>
    cards.map((card, i) => ({ ...card, item: out[i]! }));

  /** How many items the last Add put in, until it is said. */
  const justAdded = useRef(0);

  /**
   * Adds a card per ticked item, in pick order, with no numbers (`newCard`), and closes the picker
   * with focus on the first new card's heading.
   */
  function addPicked() {
    const byId = new Map(pickerOptions.map((option) => [option.publicId, option] as const));
    const added = picked.flatMap((id) => {
      const option = byId.get(id);
      return option ? [newCard(option, newId())] : [];
    });
    if (!added.length) return;
    flushSync(() => {
      setCards((all) => [...all, ...added]);
      setPicked([]);
    });
    pickerReturn.current = document.getElementById(
      cardHeadingId(added[0]!.item.prescriptionClientId),
    );
    // Said once focus is back (`onReturned`): while the sheet is open the bar is hidden from a
    // screen reader. Only after an Add, never after a plain Close. Set BEFORE the close, so a
    // close that runs at once still finds it.
    justAdded.current = added.length;
    setPickerOpen(false);
    quiet();
  }

  /** The group's rest, typed on its last card. */
  function changeRest(id: string, value: string) {
    setCards((all) =>
      all.map((card) =>
        card.item.prescriptionClientId === id
          ? { ...card, item: { ...card.item, restAfter: value === '' ? null : value } }
          : card,
      ),
    );
    clearError(id, 'rest');
    quiet();
  }

  /** `at` is the tap's `event.timeStamp`. */
  function remove(index: number, at: number) {
    // A double tap lands on the next card's Remove, which slides up under the thumb.
    if (isSameTap(lastRemoveAt.current || undefined, at)) return;
    lastRemoveAt.current = at;
    const card = cards[index]!;
    const neighbour = cards[index + 1] ?? cards[index - 1];
    const rest = cards.filter((_, i) => i !== index);
    // The group's rest was on the removed card: it passes to the group's new last member.
    const group = card.item.superset?.group;
    if (card.item.restAfter && group) {
      const heir = rest.findLastIndex((other) => other.item.superset?.group === group);
      if (heir >= 0) {
        rest[heir] = {
          ...rest[heir]!,
          item: { ...rest[heir]!.item, restAfter: card.item.restAfter },
        };
      }
    }
    const { settled, change } = settle(rest);
    flushSync(() => {
      setCards(settled);
      dropWeights(card.item.prescriptionClientId);
    });
    const target = neighbour ? control(neighbour.item.prescriptionClientId, 'remove') : null;
    (target ?? itemsHeadingRef.current)?.focus();
    report(removedText(card.item.itemName, change));
  }

  function changeUnit(card: EditorCard, unit: Unit) {
    const typed = card.value.trim();
    updateCard(card.item.prescriptionClientId, { unit, dropped: null });
    dropWeights(card.item.prescriptionClientId);
    // One write: the unit's refusal goes, and the number's too (its ceiling was the old unit's);
    // Save reads the number again under the new unit.
    const id = card.item.prescriptionClientId;
    clearErrors((e) => !(e.card === id && (e.field === 'value' || e.field === 'unit')));
    quiet();
    if (typed && card.unit && card.unit !== unit && Number.isFinite(Number(typed))) {
      report(unitChangedText(card.item.itemName, Number(typed), card.unit, unit));
    }
  }

  /** Shows the refusals, says `message` in the bar, and focuses the first refused field. */
  function refuse(found: EditorError[], message: string) {
    flushSync(() => {
      setErrors(found);
      setAsked((now) => now && { ...now, refused: true });
    });
    report(message, 'alert');
    const first = found[0];
    if (first) focusField(document.getElementById(fieldId(first.card, first.field)));
  }

  /** `at` is the submit's `event.timeStamp`. */
  async function save(at: number) {
    if (pending) return;
    // A note still open is answered first: Save goes back to it and sends nothing.
    if (openNotes[0]) return focusNote(openNotes[0], true);
    // A Save straight after the last Keep is that Keep's double tap.
    if (grace.within(at)) return;
    const read = readDraft(loaded.draft, { name, description, cards });
    if (!read.ok) {
      if (!read.errors.length) return refuse([], saveRefusal(PROGRAM_REFUSAL.invalid));
      const nameOnly = read.errors.length === 1 && read.errors[0]!.field === 'name';
      refuse(read.errors, nameOnly ? read.errors[0]!.message : fieldsToFixText(read.errors.length));
      return;
    }
    const mine = begin();
    setPending(true);
    report('');
    // Always with the list, `[]` before any Keep: a save without it is not checked (R19).
    const result = await actions.saveWorkout({ ...read.draft, keptWeights: kept });
    if (!isCurrent(mine)) return;
    // `pending` stays set on success: the page changes, and Save must not read as ready again.
    // `replace`, never `push`, here and on every way out (7b plan, U1-1): Back after a Save never
    // returns to this editor, whose draft is the one from before the save, nor to `/workouts/new`.
    if (result.ok) {
      setNotes([]);
      setAsked(null);
      // The program page takes focus and says it, once it mounts: this page and its Save are gone.
      noteArrival(loaded.draft.programPublicId, workoutSavedText(read.draft.name));
      return router.replace(back);
    }
    setPending(false);
    if (result.reason === CHECK_WEIGHTS) return ask(result.weights, read.draft);
    const message = saveRefusal(result.reason);
    refuse(
      result.reason === PROGRAM_REFUSAL.name_taken ? [{ card: null, field: 'name', message }] : [],
      message,
    );
  }

  function leave(from: HTMLElement | null) {
    if (!dirty) return router.replace(back);
    leftFrom.current = from;
    report('');
    flushSync(() => setLeaving(true));
    keepEditingRef.current?.focus();
  }

  function keepEditing() {
    flushSync(() => setLeaving(false));
    (leftFrom.current?.isConnected ? leftFrom.current : cancelRef.current)?.focus();
  }

  /**
   * Enter in a field never submits: a half-built workout must not save from the keyboard. It
   * closes the keyboard instead, which is what the phone's "Done" key promises. A held Enter's
   * repeats leave a field that Save or Fix has just focused as it is.
   */
  const holdEnter = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.key === 'Enter' && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      event.preventDefault();
      if (!event.repeat) target.blur();
    }
    // Chromium submits a form on Enter in a select; Space and the arrows still work it.
    if (event.key === 'Enter' && target.tagName === 'SELECT') event.preventDefault();
    // A held Escape that just closed the picker repeats here: it is not an answer.
    if (event.key === 'Escape' && leaving && !event.repeat) keepEditing();
  };

  return (
    <>
      <form
        className="flex flex-col gap-6 [&_:is(input,select,textarea,button,a)]:scroll-mb-40"
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.timeStamp);
        }}
        onKeyDown={holdEnter}
        noValidate
      >
        <div className="flex flex-col gap-2">
          <BuilderLink
            href={back}
            // Leaving replaces the editor's entry, as Save and Discard do (7b-ii): Back never
            // reopens an editor holding the draft as it was before a save.
            replace
            className={NAV_LINK_CLASS}
            // The label names where the link goes ("Back to Family program"), which the program's
            // name alone does not; the visible words are inside it (WCAG 2.5.3).
            aria-label={program ? backToLabel(program.name) : undefined}
            // A held Enter asks "Discard?" once: here, on Cancel and on Keep editing, which pass
            // focus to each other.
            onKeyDown={holdRepeat}
            onClick={(event) => {
              // A new tab (cmd, ctrl or shift) leaves this one as it is.
              if (!dirty || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              leave(event.currentTarget);
            }}
          >
            {program ? (
              <>
                <span aria-hidden>← </span>
                <span className={NAME_WRAP_CLASS}>{program.name}</span>
              </>
            ) : (
              EDITOR_COPY.backToProgram
            )}
          </BuilderLink>
          <h1 id={HEADING_ID} className="text-2xl font-semibold tracking-tight">
            {loaded.draft.workoutPublicId ? EDITOR_COPY.editWorkout : EDITOR_COPY.newWorkout}
          </h1>
          {program ? (
            <p className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}>
              {usedByText(program.athletes)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          <NameField
            id={fieldId(null, 'name')}
            label={EDITOR_COPY.workoutName}
            value={name}
            max={WORKOUT_NAME_MAX}
            placeholder={EDITOR_COPY.workoutNamePlaceholder}
            error={errorOn('name')}
            announce={false}
            onChange={(value) => {
              setName(value);
              quiet();
              clearError(null, 'name');
            }}
          />
          <NameField
            id={fieldId(null, 'description')}
            label={EDITOR_COPY.description}
            value={description}
            max={FREE_TEXT_NOTE_MAX}
            error={errorOn('description')}
            announce={false}
            optional
            multiline
            onChange={(value) => {
              setDescription(value);
              quiet();
              clearError(null, 'description');
            }}
          />
        </div>

        <section aria-labelledby={ITEMS_HEADING_ID} className="flex flex-col gap-3">
          <h2
            id={ITEMS_HEADING_ID}
            ref={itemsHeadingRef}
            tabIndex={-1}
            className={`rounded-sm text-lg font-semibold ${FOCUS_TARGET_CLASS}`}
          >
            {EDITOR_COPY.items}
          </h2>
          {cards.length > 1 ? (
            <p className="text-muted-foreground text-sm">{EDITOR_COPY.supersetIntro}</p>
          ) : null}
          {cards.length ? (
            <ol className="flex flex-col gap-3">
              {cards.map((card, index) => {
                const id = card.item.prescriptionClientId;
                const cardNotes = notes.filter((note) => note.card === id);
                return (
                  <ItemCard
                    key={id}
                    card={card}
                    label={labels[index] ?? null}
                    isFirst={index === 0}
                    isLast={index === cards.length - 1}
                    errors={errorsOf(id)}
                    controlRef={(which, node) => {
                      if (node) controls.current.set(`${id}:${which}`, node);
                      else controls.current.delete(`${id}:${which}`);
                    }}
                    onChange={(field, value) => {
                      // The first edit of the number ends the note about what it was.
                      updateCard(
                        id,
                        field === 'value' ? { value, dropped: null } : { [field]: value },
                      );
                      if (field === 'value') dropWeights(id);
                      quiet();
                      clearError(id, field);
                    }}
                    onUnit={(unit) => changeUnit(card, unit)}
                    onMove={(direction) => move(index, direction)}
                    onRemove={(at) => remove(index, at)}
                    link={linkOf(index)}
                    onLink={(at) => toggleLink(index, at)}
                    restLetter={restLetterOf(index)}
                    onRest={(value) => changeRest(id, value)}
                    weightNoteTextIds={cardNotes.map((note) => weightNoteTextId(id, note.slot))}
                    weightNotes={cardNotes.map((note) => (
                      <FarWeightNote
                        key={weightKey(note)}
                        note={note}
                        item={card.item.itemName}
                        headingId={cardHeadingId(id)}
                        lineId={WEIGHTS_LINE_ID}
                        everyone={everyoneGetsIt}
                        grace={grace}
                        onFix={(at) => fixWeight(note, at)}
                        onKeep={(y) => keepWeight(note, y)}
                      />
                    ))}
                  />
                );
              })}
            </ol>
          ) : (
            <p className="text-muted-foreground">{EDITOR_COPY.noItems}</p>
          )}
          {/* One instance after both branches, so the picker's return target never detaches. */}
          <Button
            ref={addItemsRef}
            type="button"
            variant={cards.length ? 'ghost' : 'outline'}
            // Looks stopped when full, with the reason under it (7b-ii; it looked live: #460).
            className={`${CTA_CLASS} ${PENDING_CLASS}`}
            aria-disabled={workoutFull || undefined}
            aria-describedby={workoutFull ? ITEMS_FULL_ID : undefined}
            // A held Enter on the picker's Close repeats here once focus is back: it would reopen it.
            onKeyDown={holdRepeat}
            onClick={() => {
              // A full workout says so here, rather than opening a picker where every row refuses.
              if (workoutFull) return report(workoutFullText);
              pickerReturn.current = addItemsRef.current;
              setPickerOpen(true);
            }}
          >
            {ITEM_PICKER_COPY.open}
          </Button>
          {workoutFull ? (
            <p id={ITEMS_FULL_ID} className="text-muted-foreground text-sm">
              {workoutFullText}
            </p>
          ) : null}
        </section>

        {/* The save bar: always in view on a phone, where Save and what it says are. The status
          line keeps two lines' height, which a link or unlink message never passes, so one
          does not push the bar up over a card. */}
        <div
          ref={barRef}
          className="bg-background @container sticky bottom-0 flex flex-col gap-2 border-t pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex flex-col">
            <StatusLine status={status} alertId={SAVE_ALERT_ID} className="min-h-14 justify-end" />
            {/* Its own polite line, mounted before it has words, so a status message (and the
              edit that clears one) never erases it (UX verdict ux-1). Empty, it takes no height. */}
            <p id={WEIGHTS_LINE_ID} aria-live="polite" className="text-sm font-medium">
              {weightsLine}
            </p>
          </div>
          {leaving ? (
            <div role="group" aria-labelledby={DISCARD_QUESTION_ID} className="flex flex-col gap-2">
              <p id={DISCARD_QUESTION_ID} className="text-sm font-medium">
                {EDITOR_COPY.discardQuestion}
              </p>
              <div className="flex gap-2">
                <Button
                  ref={keepEditingRef}
                  type="button"
                  variant="outline"
                  className={`flex-1 ${BAR_BUTTON_CLASS}`}
                  onKeyDown={holdRepeat}
                  onClick={keepEditing}
                >
                  {EDITOR_COPY.keepEditing}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className={`text-destructive flex-1 ${BAR_BUTTON_CLASS}`}
                  onClick={() => router.replace(back)}
                >
                  {EDITOR_COPY.discard}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                ref={cancelRef}
                type="button"
                variant="ghost"
                className={BAR_BUTTON_CLASS}
                onKeyDown={holdRepeat}
                onClick={(event) => leave(event.currentTarget)}
              >
                {BUILDER_COPY.cancel}
              </Button>
              <Button
                ref={saveRef}
                type="submit"
                className={`flex-1 ${BAR_BUTTON_CLASS} ${PENDING_CLASS}`}
                aria-disabled={pending || undefined}
                aria-describedby={`${SAVE_ALERT_ID} ${WEIGHTS_LINE_ID}`}
                // A held Enter on the last Keep repeats here once focus lands: held back.
                onKeyDown={holdRepeat}
              >
                {pending ? SAVING_LABEL : EDITOR_COPY.save}
              </Button>
            </div>
          )}
        </div>
      </form>
      {/* Outside the form: a portal's events bubble to React ancestors, and the picker's own form
        must not submit the workout. */}
      <ItemPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        returnFocusTo={pickerReturn}
        options={pickerOptions}
        howTo={howTo}
        selected={picked}
        onToggle={(option) =>
          setPicked((all) =>
            all.includes(option.publicId)
              ? all.filter((id) => id !== option.publicId)
              : [...all, option.publicId],
          )
        }
        inWorkout={new Set(cards.map((card) => card.item.itemPublicId))}
        room={MAX_WORKOUT_ITEMS - cards.length}
        newItem={actions.newItem}
        // Once per item: a retried Create can answer twice for the same one.
        onCreated={(option) =>
          setMade((all) =>
            all.some((made) => made.publicId === option.publicId) ? all : [...all, option],
          )
        }
        onAdd={addPicked}
        onReturned={() => {
          if (justAdded.current) report(addedText(justAdded.current));
          justAdded.current = 0;
        }}
      />
    </>
  );
}
