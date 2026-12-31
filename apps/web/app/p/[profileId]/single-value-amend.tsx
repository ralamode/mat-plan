'use client';

import { isBlankEntry, type Unit } from '@mat-plan/shared';
import { type ReactNode, useActionState, useId, useLayoutEffect, useRef, useState } from 'react';

import { useSectionBusy } from '@/components/day/collapsible-section';
import { Button } from '@/components/ui/button';
import { InlineEditActions } from '@/components/ui/inline-edit-actions';
import { AMEND_COPY, changeLabel, INPUT_CLASS, type SingleValueCopy } from '@/lib/constants';
import { formatValueUnit } from '@/lib/entries/format-value-unit';

import { TickedCopy } from './log-tick';
import { useSingleValueLive } from './single-value-live';

/** What a submit answered, in the editor's own terms: each row's wrapper maps its action to this. */
export type AmendOutcome = { ok: true } | { ok: false; error: string; field?: string };

const NOT_SUBMITTED: AmendOutcome = { ok: true };

/**
 * **A question asked before a save is sent** (BETA1-G1 3a, R7): the row's wrapper owns the question
 * and its rules; this editor only asks it, shows it and forgets it. L2-3 runs L13's far weigh-in note
 * through it on Change (`bodyweight-far-note.tsx`'s hook and element, never a second copy). The
 * question is the screen's alone: the server never re-checks it (ADR 0010 rule 2).
 */
export type AmendAsk = {
  /**
   * Asked on a ✓ that would SAVE (a clear is never asked), with the typed text and the button that
   * submitted (`SubmitEvent.submitter`, `null` where the browser has none), so the question's own
   * "save anyway" button can pass. `true` sends nothing: the question stands instead.
   */
  holds: (text: string, submitter: HTMLElement | null) => boolean;
  /** The text changed, or the editor closed: the question and its answer are forgotten. */
  clear: () => void;
  /**
   * A save's result came back. The row decides what that does to its question: hide it, or keep it
   * while the editor holds for the saved value (the weigh-in's, `bodyweight-amend.tsx`). Called
   * after an `await`, from the render that sent the save, so it must be stable and only set state.
   */
  settled: () => void;
  /**
   * The question, rendered inside the form beneath the field, or `null` while none stands. `textId`
   * goes on its text, which then describes the field; `pending` is true while a save is in flight
   * or held; `focusField` puts the caret at the end of the field (a "fix the number" answer).
   */
  render: (ctx: { textId: string; pending: boolean; focusField: () => void }) => ReactNode;
};

/**
 * Change an already-logged single value, or clear it with a blank ✓ (V1-24 3b-bw W5; shared with
 * practice at 3b-life A2). The bodyweight and practice rows pass their copy, their field's name and
 * keypad, and a `submit` that runs their action and maps its answer to an `AmendOutcome`.
 *
 * ## Rendered on today and yesterday only
 *
 * A day before yesterday is read-only (`dayPageFlags`), so the section does not pass this control
 * there, and both actions refuse it too: they bound the write by the row's own day.
 *
 * ## The editor drops beneath the value, and its line wraps only at `narrow:`
 *
 * At 360px the row has ~294px usable, and an editor beside the value would WRAP, not overflow, so the
 * number being corrected would land in a narrow box in the gutter, and neither CI gate can see that.
 * So the form is `w-full` and drops beneath the value deterministically. Its first line is the field,
 * the unit and the icon-only ✓ / ✕ (`InlineEditActions`, maintainer 2026-11-16): ~139px fixed, so the
 * field keeps ~155px. What keeps the ✓ ✕ on that line is the `flex-1 min-w-0` on the field and on its wrapper (a zero
 * basis that shrinks), not the absence of `flex-wrap`: a fixed field width over ~155px would push the
 * ✕ onto its own line, which passes every gate, so the a11y spec measures that the pair shares the
 * field's row. The
 * hint and any error sit beneath. This is the one full statement of that argument; the receipts, the
 * a11y spec and the screenshot script point here.
 *
 * **Except at or below 20rem** (BETA1-G1 3a R7c, carried by L2-3; L16): the `narrow:` variant
 * (`app/globals.css`) follows the browser's text size, so it fires at 320px with normal text and up to
 * 640px with 200% text. At 320px with 200% text the row has ~222px (288 less the row's border and
 * `px-4`), and the ✓ ✕ alone are 192. So at `narrow:` the line may wrap: the field and its unit are one
 * flex item, the ✓ ✕ (`InlineEditActions`) the other, and the ✓ ✕ drop beneath, right-aligned so the ✕
 * stays at the outer edge, whenever the field's item would fall under its minimum width.
 * - **The minimum, `5.875rem + 26px`, is the widest weight beside its unit**: `200.000` with `kg`, the
 *   wider unit (`lb`'s `500.000` needs less), and the gap between them, in rem since they grow with
 *   the text; then the field's own padding and border in px, since those don't. Practice's `300 min`
 *   needs less. It is on the wrapper of the two, never on the field alone, which would push `min` off the number's
 *   line at 320px. `min(100%, …)` keeps it inside a row narrower than that.
 * - **The field's side padding stays 12px** (`narrow:px-[12px]`): `px-3` would be 24px a side at 200%,
 *   and at 320px that hid the last digit of a three-decimal weight.
 * - Measured (Chromium, 200%): 144px of text room for kg at 320px, where `200.000` needs ~133; the ✓ ✕ beneath
 *   up to ~515px, on the field's line from 520. `bodyweight-receipt.spec.ts` holds it from 320 to
 *   540px, and at 150% text and at 260px (a phone zoomed to 150%), where the minimum is tightest;
 *   `bodyweight-section.test.tsx` ties the 26px to the field's padding and border.
 *
 * ## The unit is text, never a picker
 *
 * A two-option picker beside the number is one thumb-drag from turning `84.5 lb` into `84.5 kg`.
 * Each writer pins the unit, so a crafted mismatch matches no row.
 *
 * ## A blank ✓ clears, and the hint says so before it is tapped
 *
 * The ✓ looks the same whether it saves or clears (maintainer, 2026-11-16: no red Clear, no trash);
 * the line under the field says a blank clears, and the ✓'s NAME follows the same predicate
 * as the clear (`clears`): `Clear weight` while it would clear. `isBlankEntry` is the one
 * predicate the name, the report and the server share. An archived athlete (`canClear` false) keeps
 * the save name and no hint, and a blank is refused: their page has no empty field to re-enter a
 * cleared value into.
 *
 * The hint gives way while a row's question stands (`ask`, below): clearing is not one of its answers,
 * and at 320px with 200% text the hint pushed the number asked about off the top of the screen.
 * Emptying the field ends the question, so the hint is back before a blank ✓ can clear.
 *
 * ## Escape cancels, from anywhere in the editor, but never mid-save
 *
 * The form catches it, so it works from the field and from either button. While a save is in flight,
 * or held (below), it does nothing: the write would still land behind a closed editor (the ✕ hides
 * for the same reason).
 *
 * ## A Save holds the editor until the saved value shows
 *
 * The number on the row is server-rendered; this editor owns only Change's name. So a successful
 * Save keeps the editor open in its saving look (`holding`: the field read-only, the ✓ busy) until
 * `logged.value` changes, then closes onto a Change that names the new value. Closing at once left
 * Change naming the OLD value for the seconds the revalidated tree takes on a slow phone, and
 * reopening there seeded the old number, whose re-save was refused as stale (tech debt rows 85/86).
 * - **A Save of the value already stored closes at once** (Change, then ✓ with nothing edited, or
 *   `84,5` against 84.5): the prop will not change, so a hold would never end.
 * - **Any prop change ends the hold**, another device's edit included.
 * - **No timer**, like a clear's "Cleared": if the tree never arrives, the page is broken anyway.
 * - **The field is `readOnly`, never `disabled`, while pending or held**: typing in the gap was
 *   silently dropped when the result landed, and `disabled` would drop focus and grey the number.
 *
 * ## A row may ask before a save is sent (`ask`, BETA1-G1 3a R7)
 *
 * Optional: the weigh-in's Change asks, practice's does not. A ✓ that would save asks `ask.holds` first; a clear is
 * never asked. A held ✓ sends nothing, sets the last refusal aside and shows `ask.render`'s question
 * under the field, which it then describes, and only while the field still holds the text it was
 * asked about (a revalidated value hides it). Typing, opening, ✕ and Escape forget the question; on
 * a save's result the row decides (`settled`). While a save is in flight or held, a submit sends nothing more. The
 * question's rules (what it asks, its grace, its buttons) are the row's, never this editor's.
 */
export function SingleValueAmend({
  logged,
  canClear,
  copy,
  fieldLabel,
  inputMode,
  parse,
  hiddenFields,
  submit,
  ask,
  announceChanged,
  describedBy: changeDescribedBy,
}: {
  logged: { entryId: string; value: number; unit: Unit };
  /** False for an archived athlete: Change stays, a clear does not (plan W5). */
  canClear: boolean;
  copy: SingleValueCopy;
  /** The field's accessible name; the visible unit beside it is `aria-hidden`. */
  fieldLabel: string;
  inputMode: 'decimal' | 'numeric';
  /**
   * The typed text as the value it saves, or `null`: read after a save, for the announcement and to
   * know whether to hold for a new value.
   */
  parse: (text: string) => number | null;
  /** Posted beside `value`: what the row's action needs to address and guard the row. */
  hiddenFields: Readonly<Record<string, string>>;
  submit: (formData: FormData) => Promise<AmendOutcome>;
  /** Asks before a save is sent (R7); absent, every ✓ is sent as before. */
  ask?: AmendAsk;
  /**
   * What a save that changed the value announces, given the shared "changed to" line and the number
   * saved: a row adds to the line here (the weigh-in's difference since the one before). Absent, the
   * shared line alone. Called after an `await`, so it must only build text.
   */
  announceChanged?: (done: string, saved: number) => string;
  /**
   * Ids of lines that describe the closed Change button (BETA1-G1 3a, R7b: the weigh-in's change
   * since last time, L12). Absent, Change has no `aria-describedby`, as before.
   */
  describedBy?: string;
}) {
  const live = useSingleValueLive();
  const shown = formatValueUnit(logged.value, logged.unit);
  const [editing, setEditing] = useState(false);
  /**
   * A clear that succeeded (tech debt "After Clear on the Life row…"): the row is gone on the server,
   * but the revalidated tree can take seconds on a slow phone. Until it lands the editor shows a
   * non-interactive "Cleared" in its place, so nothing can be typed into a row that no longer exists.
   */
  const [cleared, setCleared] = useState(false);
  /**
   * A Save that landed, waiting for the saved value to arrive (the docblock's "holds"): the value the
   * row held WHEN the save was sent, or `null`. Compared on every render, never only on a prop
   * change: a Server Action's response can render the refreshed tree before its result resolves,
   * and a hold that waited for a change it had already seen would never end.
   */
  const [holdingFrom, setHoldingFrom] = useState<number | null>(null);
  const [state, formAction, pending] = useActionState(
    async (_prev: AmendOutcome, formData: FormData): Promise<AmendOutcome> => {
      const result = await submit(formData);
      // A save the question let through kept it on screen until now.
      ask?.settled();
      const submitted = formData.get('value');
      if (result.ok) {
        if (isBlankEntry(submitted)) {
          // Said at once, and shown: the line is the only way back after a mistaken clear. Focus is
          // claimed only once "Cleared" has replaced this form (the layout effect below), so the claim
          // waits for the NEW form's field instead of landing on this one.
          setCleared(true);
          live.report({ message: copy.announcedCleared(shown), tone: 'status', focus: [] });
        } else {
          // Hold until the saved value arrives, unless it is already the stored one (the docblock).
          const saved = parse(String(submitted));
          // `logged.value` here is the row's value when the save was sent (this closure's render).
          if (saved === null || saved === logged.value) setEditing(false);
          else setHoldingFrom(logged.value);
          const done = copy.announcedChanged(formatValueUnit(saved ?? logged.value, logged.unit));
          const changed = saved !== null && saved !== logged.value;
          live.report({
            message: changed && announceChanged ? announceChanged(done, saved) : done,
            tone: 'sr',
            focus: ['change'],
          });
        }
      } else if (!result.field) {
        // A refusal the page has revalidated under: this editor may be gone (the row was cleared
        // elsewhere, the day closed), so the island shows it. If the editor survives (a stale value),
        // it stays open on the value that won, and its field keeps focus.
        live.report({ message: result.error, tone: 'alert', focus: ['field', 'change'] });
      } else {
        // A refusal under the field: the tap on Save blurred it and closed the keypad, so hand focus
        // back to the field (plan A4) — only from <body> or inside the island, never a steal.
        live.claimFocus(['field']);
      }
      return result;
    },
    NOT_SUBMITTED,
  );
  // An open editor, a save in flight, or a clear whose new form has not arrived yet holds the
  // section's "Collapse" (FAM-1 12c-iii §5): folding in the gap would summarise a row that is gone.
  useSectionBusy(editing || pending || cleared);
  // After a clear commits "Cleared", this form's field is unmounted, so the claim waits for the form
  // that replaces the row (`single-value-live.tsx`, a claim made with nothing mounted).
  // On `claimFocus` (a stable callback), never `live`, a new object each render: a re-render in the
  // gap would re-arm a claim the person's own tap already ended.
  const { claimFocus } = live;
  useLayoutEffect(() => {
    if (cleared) claimFocus(['field']);
  }, [cleared, claimFocus]);
  const [value, setValue] = useState(String(logged.value));
  // The outcome as of the last open: an error from a PREVIOUS open (submit 845, Cancel, reopen)
  // must not reappear under a correct value, and `useActionState` never resets on its own.
  const [stateAtOpen, setStateAtOpen] = useState(state);
  /** The archived athlete's blank ✓, refused before any request. Cleared by typing. */
  const [blankRefused, setBlankRefused] = useState(false);
  /**
   * The text a ✓ was held on (R7). The question shows only while the field still holds it: a
   * revalidated value that replaces the text (another device's correction) hides it at once, so its
   * "save anyway" can never send a number it did not ask about. Typing calls `ask.clear()` too.
   */
  const [heldText, setHeldText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const takeChange = live.focusRef('change');
  const takeField = live.focusRef('field');
  const ids = { value: useId(), hint: useId(), error: useId(), ask: useId() };

  // ⚠️ While the editor is open, follow the SERVER. A refused stale save revalidates: `seenValue`
  // (hidden, from props) moves to the value that won, so if the box kept the typed number one more
  // Save would pass the guard and silently revert the other device's correction.
  const [seenProp, setSeenProp] = useState(logged.value);
  if (logged.value !== seenProp) {
    setSeenProp(logged.value);
    setValue(String(logged.value));
  }
  // The row no longer holds what it held when the save was sent: the saved value (or another
  // device's) has arrived, before or after the result. Close onto a Change that names it; the claim
  // made at success lands there.
  if (holdingFrom !== null && logged.value !== holdingFrom) {
    setHoldingFrom(null);
    setEditing(false);
  }
  const holding = holdingFrom !== null;
  /** In flight, or landed and waiting for the saved value: the field takes no typing, ✓ ✕ Escape no taps. */
  const busy = pending || holding;

  // Opening SELECTS the value, once, so the first digit typed replaces it and a correction never
  // passes through an empty field (which would read Clear). In a layout effect, not `onFocus`, which
  // iOS undoes on mouseup.
  useLayoutEffect(() => {
    const node = inputRef.current;
    if (editing && node) {
      node.focus();
      node.setSelectionRange(0, node.value.length);
    }
  }, [editing]);

  const fresh = state !== stateAtOpen;
  const blank = isBlankEntry(value);
  const clears = blank && canClear;
  const valueErr = blankRefused ? copy.blankSave : fresh && !state.ok ? state.field : undefined;
  const saveLabel = clears ? copy.clearLabel : copy.saveLabel;
  const cancel = () => {
    // Never mid-save: the write would still land behind a closed editor, and a refusal under the
    // field would have nowhere to show. One guard for the ✕ and Escape.
    if (busy) return;
    ask?.clear();
    setEditing(false);
    live.dismiss();
    // The editor is about to unmount; hand focus back to the Change that opened it.
    live.claimFocus(['change']);
  };
  // Rendered once per render, while editing: the field is described by it only while it stands.
  const question =
    editing && ask && heldText === value
      ? ask.render({
          textId: ids.ask,
          pending: busy,
          focusField: () => {
            // By id, not the ref: this callback is handed out during render (react-compiler).
            const node = document.getElementById(ids.value) as HTMLInputElement | null;
            node?.focus();
            node?.setSelectionRange(node.value.length, node.value.length);
          },
        })
      : null;
  const asking = question !== null && question !== undefined && question !== false;
  /** One predicate for the hint and for the id that points at it. */
  const showHint = canClear && !asking;
  const describedBy =
    // A kept "already logged" alert (the only one that survives Change opening) names the number
    // that was not saved, so the field this editor focuses is described by it too.
    [showHint ? ids.hint : null, valueErr ? ids.error : null, asking ? ids.ask : null, live.alertId]
      .filter(Boolean)
      .join(' ') || undefined;

  if (cleared) {
    return (
      <span data-cleared className="text-muted-foreground flex min-h-11 items-center text-sm">
        {AMEND_COPY.cleared}
      </span>
    );
  }

  if (!editing) {
    return (
      <Button
        ref={takeChange}
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          // Re-seed from PROPS every time it opens: type 855, Cancel, reopen, and the box must show
          // what is SAVED, not the number just discarded one tap from Save.
          setValue(String(logged.value));
          setStateAtOpen(state);
          setBlankRefused(false);
          // A refusal from an earlier try is about a value this editor no longer shows, except an
          // "already logged" one, which names the number to enter here (`keepOnOpen`).
          live.dismissOnOpen();
          // A question from an earlier open was about a number this editor no longer shows.
          ask?.clear();
          setEditing(true);
        }}
        aria-label={changeLabel(copy.changeSubject, shown)}
        aria-describedby={changeDescribedBy || undefined}
      >
        {AMEND_COPY.change}
      </Button>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (blank && !canClear) {
          e.preventDefault();
          setBlankRefused(true);
          inputRef.current?.focus();
          return;
        }
        // R7: a ✓ that would save may be asked about first; a clear never is.
        if (!ask || blank) return;
        // While a save is in flight or held, the question's own button sends nothing more.
        if (busy) {
          e.preventDefault();
          return;
        }
        if (ask.holds(value, (e.nativeEvent as SubmitEvent).submitter ?? null)) {
          e.preventDefault();
          setHeldText(value);
          // A held ✓ sends nothing, so no new result replaces the last refusal: set it aside, as a
          // ✓ that was sent would, rather than leave it red under the question.
          setStateAtOpen(state);
          live.dismiss();
        }
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }}
      className="flex w-full flex-col gap-2"
    >
      {/* Guards and the address, not edits: each writer pins what it must. `seenValue` is what makes
          a second phone's correction un-revertable by this stale render. */}
      {Object.entries(hiddenFields).map(([name, v]) => (
        <input key={name} type="hidden" name={name} value={v} readOnly />
      ))}
      <input type="hidden" name="seenValue" value={logged.value} readOnly />

      {/* The `flex-1 min-w-0` on the field and on its wrapper keeps the ✓ and ✕ on this line (the
          docblock's width math), except at `narrow:` (20rem, the browser's text size included;
          BETA1-G1 3a R7c): there the ✓ ✕ wrap beneath, at the right, when sharing the line would
          leave the wrapper less than the widest weight and its unit need. */}
      <div className="flex items-center gap-2 narrow:flex-wrap narrow:justify-end">
        <div className="flex min-w-0 flex-1 items-center gap-2 narrow:min-w-[min(100%,calc(5.875rem+26px))]">
          <label htmlFor={ids.value} className="sr-only">
            {fieldLabel}
          </label>
          <input
            ref={(node) => {
              inputRef.current = node;
              return takeField(node);
            }}
            id={ids.value}
            name="value"
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setBlankRefused(false);
              // The question was about the number it judged; a new one is judged again (L13).
              ask?.clear();
            }}
            readOnly={busy}
            aria-invalid={valueErr ? true : undefined}
            aria-describedby={describedBy}
            className={`${INPUT_CLASS} min-w-0 flex-1 narrow:px-[12px]`}
          />
          <span aria-hidden="true" className="text-base">
            {logged.unit}
          </span>
        </div>
        <InlineEditActions
          confirm={{ label: saveLabel }}
          cancelLabel={copy.cancelLabel}
          onCancel={cancel}
          pending={busy}
        />
      </div>

      {showHint ? (
        // On a plain surface: the row drops its tint while this editor is open (LOGGED_ROW_CLASS).
        <p id={ids.hint} className="text-muted-foreground text-sm">
          {copy.clearHint}
        </p>
      ) : null}
      {valueErr ? (
        <p id={ids.error} role="alert" className="text-destructive text-sm">
          <TickedCopy text={valueErr} buttonLabel={saveLabel} />
        </p>
      ) : null}
      {asking ? question : null}
    </form>
  );
}
