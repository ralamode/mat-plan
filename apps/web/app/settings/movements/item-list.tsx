'use client';

import {
  MOVEMENT_NAME_MAX,
  MOVEMENT_NAME_MESSAGES,
  movementSlug,
  typedMovementNameIssues,
  type MovementRename,
  type MovementRenameResult,
} from '@mat-plan/shared';
import { MOVEMENT_RENAME_REFUSAL } from '@mat-plan/shared/values';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { flushSync } from 'react-dom';

import { UndoLine } from '@/components/undo-line';
import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { NameField } from '@/components/ui/name-field';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { focusField } from '@/components/ui/use-attempt';
import {
  ANNOUNCE_AFTER_FOCUS_MS,
  NAME_WRAP_CLASS,
  SAVING_LABEL,
  UNDO_BUTTON_ATTR,
  UNDO_LABEL,
} from '@/lib/constants';

import type { OwnItemDTO } from '@/lib/movements/own-item';

import { RENAME_COPY } from './rename-copy';

const LINE_ID = 'rename-result';
/** The focus sentinel for the Undo button, which has no id of its own. */
const UNDO_FOCUS = 'undo';
const renameButtonId = (publicId: string) => `rename-${publicId}`;
const fieldId = (publicId: string) => `new-name-${publicId}`;
const cardAlertId = (publicId: string) => `rename-alert-${publicId}`;
const formAlertId = (publicId: string) => `rename-failed-${publicId}`;

/** How long `stale` waits for the page that holds the newer name, before loading it whole. */
export const STALE_WAIT_MS = 5000;

/** Why the shared rule refuses a typed name, or `null`. The server's check is the authority. */
function nameIssue(name: string): string | null {
  if (!name) return RENAME_COPY.blank;
  if (name.length > MOVEMENT_NAME_MAX) return MOVEMENT_NAME_MESSAGES.tooLong;
  return typedMovementNameIssues(name)[0] ?? null;
}

type OpenForm = {
  id: string;
  /** The name when the form opened. Never read from the page again: it is what `stale` compares. */
  seenName: string;
  value: string;
  error: string | null;
  /** Counts refusals, so the same one twice is a new alert, and is read again. */
  refusals: number;
  /** A failure that is not about the name. `n` makes a repeat a new node, so it is read again. */
  failed: { n: number; text: string } | null;
  /** Whose answer was lost, so the name may have been written: this form's own, or an Undo's. */
  doubt: 'save' | 'undo' | null;
};
type Undo = {
  id: string;
  from: string;
  to: string;
  /** An Undo's answer was lost, so the name on the card may already be the old one. */
  unknown?: boolean;
  /** This Undo was sent and not done (`retry`, or no answer), so its line says to try it again. */
  tried?: boolean;
};
/** The line above the list: with Undo, or a refusal that takes the focus itself. */
type Line = { text: string; undo: Undo | null; takesFocus: boolean };
/** The item is not in the list. `unsure` when a write to it may have landed all the same. */
const goneLine = (unsure: boolean): Line => ({
  text: unsure ? RENAME_COPY.gone : RENAME_COPY.notFound,
  undo: null,
  takesFocus: true,
});
type Focus = {
  target: string;
  /** What the live region says once focus has landed. */
  say?: string;
  /** A refusal drawn in a card once focus has landed on its Rename. */
  cardAlert?: { id: string; text: string };
};

/**
 * The list, its one open form and Undo (`MOV-1`). Which moment shows what, and where focus goes, is
 * the table in `docs/plans/beta1-g1b-chunk-8-catalog.md` → "8.6's screen"; the tests hold each row.
 *
 * - **One write at a time, for the whole page.** While one is out, every button is inert, so Undo
 *   and a second rename can never cross.
 * - **A saved name is drawn from the answer** until the page carries it (`renamed`), so a button never
 *   takes focus under its old name. `stale` has no name to draw, so it waits for the page's.
 * - **Focus first, then the words** (`ANNOUNCE_AFTER_FOCUS_MS`).
 */
export function ItemList({
  items,
  rename,
}: {
  items: readonly OwnItemDTO[];
  rename: (input: MovementRename) => Promise<MovementRenameResult>;
}) {
  const router = useRouter();
  const [form, setForm] = useState<OpenForm | null>(null);
  const [sending, setSending] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const [cardAlert, setCardAlert] = useState<{ id: string; text: string } | null>(null);
  const [region, setRegion] = useState({ n: 0, text: '' });
  const [focus, setFocus] = useState<Focus | null>(null);
  /** The name an answer gave an item, until the page's own name for it moves off `base`. */
  const [renamed, setRenamed] = useState<Record<string, { base: string; name: string }>>({});
  /** A `stale` answer, held until the page shows a name other than `from`. */
  const [stale, setStale] = useState<{
    id: string;
    from: string;
    then: Focus;
    line: Line | null;
    /** An earlier answer for this item was lost. */
    unsure: boolean;
  } | null>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  /** The same fact as `sending`, for two taps inside one render. */
  const inFlight = useRef(false);
  /** The page's list now, for an answer that arrives after it changed: set as it is drawn, not after. */
  const latest = useRef(items);
  useLayoutEffect(() => {
    latest.current = items;
  }, [items]);
  const isGone = (id: string) => !latest.current.some((i) => i.publicId === id);

  const shownName = (item: OwnItemDTO) => {
    const answer = renamed[item.publicId];
    return answer?.base === item.name ? answer.name : item.name;
  };
  // Dropped once the page has moved past it, or a later page back on `base` would show it again.
  const passed = items.filter((i) => {
    const answer = renamed[i.publicId];
    return answer !== undefined && answer.base !== i.name;
  });
  if (passed.length > 0) {
    const left = { ...renamed };
    for (const item of passed) delete left[item.publicId];
    setRenamed(left);
  }
  const busy = sending || stale !== null;
  const othersInert = busy || (form !== null && form.doubt !== null);

  if (form && !busy && !items.some((i) => i.publicId === form.id)) {
    setForm(null);
    setCardAlert(null);
    setLine(goneLine(form.doubt !== null));
    setFocus({ target: LINE_ID });
  }

  if (stale) {
    const item = items.find((i) => i.publicId === stale.id);
    if (!item || shownName(item) !== stale.from) {
      setStale(null);
      setForm(null);
      setLine(item ? stale.line : goneLine(stale.unsure));
      setFocus(item ? stale.then : { target: LINE_ID });
    }
  }
  useEffect(() => {
    if (!stale) return;
    const t = setTimeout(() => window.location.reload(), STALE_WAIT_MS);
    return () => clearTimeout(t);
  }, [stale]);

  useEffect(() => {
    if (!focus) return;
    const el =
      focus.target === UNDO_FOCUS
        ? document.querySelector<HTMLElement>(`[${UNDO_BUTTON_ATTR}]`)
        : document.getElementById(focus.target);
    el?.focus();
    const t = setTimeout(() => {
      setRegion(({ n }) => ({ n: n + 1, text: focus.say ?? '' }));
      setCardAlert(focus.cardAlert ?? null);
    }, ANNOUNCE_AFTER_FOCUS_MS);
    return () => clearTimeout(t);
  }, [focus]);

  /** One write; `null` when no answer came back, so it may have landed. */
  const send = async (input: MovementRename) => {
    inFlight.current = true;
    setSending(true);
    try {
      return await rename(input);
    } catch {
      // Not an answer: the caller says "we can't tell", never "it failed".
      return null;
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const drawName = (id: string, name: string) => {
    const base = items.find((i) => i.publicId === id)?.name;
    if (base !== undefined) setRenamed((all) => ({ ...all, [id]: { base, name } }));
  };

  const closeTo = (next: Focus, nextLine: Line | null = line) => {
    setForm(null);
    setCardAlert(null);
    setLine(nextLine);
    setFocus(next);
  };

  /** Whether the open form, if any, can be left: a changed one is shown to the person instead. */
  const canLeaveForm = () => {
    if (!form || form.value.trim() === form.seenName.trim()) return true;
    focusField(fieldRef.current);
    return false;
  };

  const open = (item: OwnItemDTO) => {
    if (othersInert || inFlight.current || !canLeaveForm()) return;
    const seenName = shownName(item);
    // Focused inside the tap, or iOS shows no keyboard.
    flushSync(() => {
      setCardAlert(null);
      setForm({
        id: item.publicId,
        seenName,
        value: seenName,
        error: null,
        refusals: 0,
        failed: null,
        // So Save asks the server even with nothing changed, and Cancel loads the page.
        doubt: line?.undo?.id === item.publicId && line.undo.unknown === true ? 'undo' : null,
      });
    });
    focusField(fieldRef.current);
  };

  const cancel = () => {
    if (!form || busy) return;
    // The name may have been written: only a full load shows which one holds.
    if (form.doubt) return window.location.reload();
    closeTo({ target: renameButtonId(form.id) });
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form || busy || inFlight.current) return;
    const { id, seenName, doubt } = form;
    const button = renameButtonId(id);
    const name = form.value.trim();
    if (!doubt && (form.value === seenName || name === seenName)) {
      return closeTo({ target: button });
    }
    const refuse = (error: string) => {
      setForm((f) => f && { ...f, error, refusals: f.refusals + 1, failed: null });
      focusField(fieldRef.current);
    };
    const issue = nameIssue(name);
    if (issue) return refuse(issue);

    const result = await send({ movementPublicId: id, name, seenName });
    const fail = (text: string, lost: boolean) =>
      setForm(
        (f) =>
          f && {
            ...f,
            error: null,
            failed: { n: (f.failed?.n ?? 0) + 1, text },
            doubt: lost ? 'save' : f.doubt,
          },
      );
    if (!result) {
      // The earlier rename's Undo can't be sent again: this Save has to get an answer, or the page be
      // loaded, first. So its button goes. What was renamed is still true; "try again" is not.
      if (document.activeElement?.hasAttribute(UNDO_BUTTON_ATTR)) focusField(fieldRef.current);
      setLine((l) => (l?.undo?.tried ? null : l && { ...l, undo: null }));
      setRegion(({ n }) => ({ n, text: '' }));
      return fail(RENAME_COPY.lost, true);
    }
    if (result.ok) {
      if (isGone(id)) return closeTo({ target: LINE_ID }, goneLine(true));
      drawName(id, result.name);
      if (result.name === result.previousName) return closeTo({ target: button }, null);
      const text = RENAME_COPY.saved(result.previousName, result.name);
      // Undo is a rename back, so it is offered only where that would not be refused at once.
      const matchedLibrary = items.find((i) => i.publicId === id)?.libraryName != null;
      const undoable =
        nameIssue(result.previousName) === null &&
        !(matchedLibrary && movementSlug(result.previousName) !== movementSlug(result.name));
      const undo = undoable ? { id, from: result.name, to: result.previousName } : null;
      return closeTo(
        { target: undo ? UNDO_FOCUS : button, say: text },
        { text, undo, takesFocus: false },
      );
    }
    if ('conflictName' in result) {
      return refuse(
        result.reason === MOVEMENT_RENAME_REFUSAL.catalog_name
          ? RENAME_COPY.catalogName(result.conflictName, seenName)
          : RENAME_COPY.nameTaken(result.conflictName),
      );
    }
    switch (result.reason) {
      case MOVEMENT_RENAME_REFUSAL.stale:
        return setStale({
          id,
          from: seenName,
          then: { target: button, cardAlert: { id, text: RENAME_COPY.stale(name) } },
          line: null,
          unsure: doubt !== null,
        });
      case MOVEMENT_RENAME_REFUSAL.not_found:
        // The page says what is true now: the item gone, or, with no session, the sign-in page.
        router.refresh();
        return closeTo({ target: LINE_ID }, goneLine(doubt !== null));
      case MOVEMENT_RENAME_REFUSAL.invalid:
        return refuse(RENAME_COPY.invalid);
      default:
        // After this form's own Save got no answer, that Save may still have landed.
        return fail(doubt === 'save' ? RENAME_COPY.lost : RENAME_COPY.retry, false);
    }
  };

  const undo = async ({ id, from, to, unknown }: Undo) => {
    if (busy || inFlight.current || !canLeaveForm()) return;
    setForm(null);
    const result = await send({ movementPublicId: id, name: to, seenName: from });
    const refused = (text: string): Line => ({ text, undo: null, takesFocus: true });
    if (result?.ok) {
      if (isGone(id)) return closeTo({ target: LINE_ID }, goneLine(true));
      drawName(id, result.name);
      const text = RENAME_COPY.undone(result.name);
      return closeTo(
        { target: renameButtonId(id), say: text },
        { text, undo: null, takesFocus: false },
      );
    }
    if (!result || result.reason === MOVEMENT_RENAME_REFUSAL.retry) {
      // A `retry` after an earlier try got no answer is still a doubt: that try may have landed.
      const lost = unknown === true || !result;
      const text = lost ? RENAME_COPY.undoLost(from, to) : RENAME_COPY.undoRetry(from, to);
      return closeTo(
        { target: UNDO_FOCUS, say: text },
        {
          text,
          undo: { id, from, to, unknown: lost, tried: true },
          takesFocus: false,
        },
      );
    }
    if (result.reason === MOVEMENT_RENAME_REFUSAL.stale) {
      return setStale({
        id,
        from,
        then: { target: LINE_ID },
        line: refused(RENAME_COPY.undoStale(from, to)),
        unsure: unknown === true,
      });
    }
    if (result.reason === MOVEMENT_RENAME_REFUSAL.not_found) {
      router.refresh();
      return closeTo({ target: LINE_ID }, goneLine(unknown === true));
    }
    return closeTo(
      { target: LINE_ID },
      refused(
        'conflictName' in result
          ? RENAME_COPY.undoTaken(result.conflictName, from)
          : RENAME_COPY.undoRefused(from, to),
      ),
    );
  };

  const lineUndo = line?.undo ?? null;
  return (
    <>
      {/* The page's one live region, mounted with the empty list too (`announcer.tsx` rule 1). */}
      <Announcer message={region.text} messageKey={region.n} />
      {line?.takesFocus ? (
        // Focus reads it, so it is no alert: the two together would say it twice.
        <p
          id={LINE_ID}
          tabIndex={-1}
          className={`focus-visible:ring-ring rounded-sm text-sm outline-none focus-visible:ring-3 ${NAME_WRAP_CLASS}`}
        >
          {line.text}
        </p>
      ) : (
        <UndoLine
          message={line?.text ?? ''}
          messageId={LINE_ID}
          undoLabel={lineUndo ? RENAME_COPY.undoFor(lineUndo.to) : UNDO_LABEL}
          pending={busy}
          onUndo={lineUndo ? () => void undo(lineUndo) : undefined}
        />
      )}

      {items.length === 0 ? (
        <p className="text-muted-foreground">{RENAME_COPY.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => {
            const id = item.publicId;
            const name = shownName(item);
            const alert = cardAlert?.id === id ? cardAlert.text : null;
            return (
              <li key={id} className="flex flex-col gap-2 rounded-lg border px-4 py-3">
                <p dir="auto" className={`font-medium ${NAME_WRAP_CLASS}`}>
                  {name}
                </p>
                {item.inLogs ? (
                  <p className="text-muted-foreground text-sm">{RENAME_COPY.inLogs}</p>
                ) : null}
                {/* About the page's own name for it, so not under a name the page does not have yet. */}
                {item.libraryName && name === item.name ? (
                  <p className={`text-sm ${NAME_WRAP_CLASS}`}>
                    {RENAME_COPY.libraryMatch(item.libraryName)}
                  </p>
                ) : null}
                {alert ? (
                  <p
                    id={cardAlertId(id)}
                    role="alert"
                    className={`text-destructive text-sm ${NAME_WRAP_CLASS}`}
                  >
                    {alert}
                  </p>
                ) : null}
                {form?.id === id ? (
                  <RenameForm
                    form={form}
                    fieldRef={fieldRef}
                    busy={busy}
                    onChange={(value) => setForm((f) => f && { ...f, value, error: null })}
                    onSubmit={onSubmit}
                    onCancel={cancel}
                  />
                ) : (
                  <Button
                    id={renameButtonId(id)}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={RENAME_COPY.renameFor(name)}
                    aria-describedby={alert ? cardAlertId(id) : undefined}
                    aria-disabled={othersInert || undefined}
                    className={`self-start ${PENDING_CLASS}`}
                    onClick={() => open(item)}
                  >
                    {RENAME_COPY.rename}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function RenameForm({
  form,
  fieldRef,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  form: OpenForm;
  fieldRef: React.RefObject<HTMLInputElement | null>;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const onKeyDown = (event: KeyboardEvent) => {
    // An input method's own Escape drops what is being composed, not the form.
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    onCancel();
  };
  return (
    <form
      aria-label={RENAME_COPY.renameFor(form.seenName)}
      onSubmit={onSubmit}
      onKeyDown={onKeyDown}
      noValidate
      className="flex flex-col gap-3"
    >
      <NameField
        ref={fieldRef}
        id={fieldId(form.id)}
        label={RENAME_COPY.field}
        hint={RENAME_COPY.hint}
        value={form.value}
        max={MOVEMENT_NAME_MAX}
        onChange={onChange}
        error={form.error}
        errorKey={form.refusals}
        enterKeyHint="go"
        readOnly={busy}
        dir="auto"
      />
      {form.failed ? (
        <p
          key={form.failed.n}
          id={formAlertId(form.id)}
          role="alert"
          className="text-destructive text-sm"
        >
          {form.failed.text}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          aria-disabled={busy || undefined}
          aria-describedby={form.failed ? formAlertId(form.id) : undefined}
          className={PENDING_CLASS}
        >
          {busy ? SAVING_LABEL : RENAME_COPY.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-disabled={busy || undefined}
          className={PENDING_CLASS}
          onClick={onCancel}
        >
          {RENAME_COPY.cancel}
        </Button>
      </div>
    </form>
  );
}
