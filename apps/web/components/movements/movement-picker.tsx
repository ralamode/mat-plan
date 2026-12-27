'use client';

import {
  MOVEMENT_NAME_MAX,
  EQUIPMENT_LABELS,
  MODALITY_LABELS,
  requiresNoEquipment,
  SUPERVISION_LABELS,
  TRACKING_TYPE_LABELS,
  existingItem,
  equipmentFilterOrder,
  movementFilterCounts,
  movementFiltersOn,
  NO_MOVEMENT_FILTERS,
  type CatalogHowTo,
  type Equipment,
  type MovementFilters,
  movementNameSchema,
  searchMovementOptions,
} from '@mat-plan/shared';
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { ChevronRight } from 'lucide-react';

import {
  BROWSE_KEY,
  browseView,
  CLOSED_BROWSE,
  familyIdPart,
  familyKey,
  forgetClosed,
  isBrowseOpen,
  kindKey,
  seedBrowse,
  seedKeys,
  toggleBrowse,
  type BrowseKey,
  type BrowseOpenState,
  type BrowseView,
} from '@/lib/movements/browse-view';
import {
  hasLibraryData,
  matchable,
  type MovementOptionDTO,
  type MovementPickerData,
} from '@/lib/movements/movement-option';
import { MOVEMENT_PICKER_COPY as COPY } from '@/lib/movements/movement-picker-copy';
import { Button } from '@/components/ui/button';
import {
  FilterPanelBody,
  FilterPanelFooter,
  type FilterChange,
} from '@/components/movements/movement-filter-panel';
import { SHEET_COPY, Sheet, sheetStatusId } from '@/components/ui/sheet';
import { prefersFineFocus } from '@/lib/a11y/pointer';
import { INPUT_CLASS, movementCount } from '@/lib/constants';
import { cn } from '@/lib/utils';

/**
 * The movement picker (PICK-1 Decision 8) — **reusable, and it never writes.**
 *
 * 🔴 **It lives outside `app/p/[profileId]/` so `D2`'s program editor mounts the SAME component**
 * (criterion 34), and it imports no Server Action and no `app/` module — a source-scan test pins
 * that, because "it cannot write" is the property that makes it safe to reuse. A typed name is
 * created by the CALLER's save: the set's today, the program's later.
 *
 * ## What is settled elsewhere, so this file does not re-decide it
 *
 * The browse tree is `browseTree`'s (CAT-3 P12), arranged by `lib/movements/browse-view.ts`, which also
 * decides which of its groups are open; the aliases are the options'; the fold, the match and
 * the "already listed" signals are `searchMovementOptions`' and the server's `existingItem`'s
 * (Decision 4, CAT-3 C30), which are pure and tested against their vector tables; every string is `MOVEMENT_PICKER_COPY` (reuse S4). The eight gaps the
 * pre-implementation UX panel found in Decision 8 are decided in the plan's
 * § "UX panel, round 2" and implemented here — each marked `panel 2 · N` at its site.
 */

const SHEET_ID = 'movement-picker';
// The two ids an `htmlFor` / `aria-describedby` pair needs on both sides. Derived once: a
// `${SHEET_ID}-…` re-typed at the second site is how a label stops pointing at its field, silently.
const SEARCH_ID = `${SHEET_ID}-search`;
const TYPED_HINT_ID = `${SHEET_ID}-typed-hint`;
/** Multi mode's create button: the caller returns focus to it from its form. */
export const PICKER_CREATE_ID = `${SHEET_ID}-create`;
/** A multi row's option id, so a caller can focus the row it just selected. */
export const OPTION_ID_ATTR = 'data-option-id';

/** What the picker needs to know about the day's program, as IDS on both sides (panel 2 · 6). */
export type TodaysProgramForPicker = {
  /** The prescribed movements' option public ids, in program order. */
  readonly ids: readonly string[];
  /** Those already on a card. PR 4 resolves each card to an id; this component never sees a card. */
  readonly onFormIds: ReadonlySet<string>;
};

/**
 * Multi-select (FAM-1 step 9: the program builder's item picker). The picker still never writes:
 * rows toggle through `onToggle`, and "create" hands the typed text to `onCreate`, which the caller
 * turns into its own form. Every word specific to the caller comes in through these props.
 */
export type MultiPick = {
  /** Selected option ids, in the order they were picked. */
  readonly selected: readonly string[];
  /** `via` is `'enter'` for the search's Enter, where no row has focus to say what happened. */
  onToggle: (option: MovementOptionDTO, via?: 'tap' | 'enter') => void;
  /**
   * The typed text, trimmed (`''` from the plain "+ New item"). Never fired from Enter. A person's
   * deliberate create: from here the caller owns where the name goes (CAT-3 P6 is about the search).
   */
  onCreate: (typed: string) => void;
  /**
   * The create button's words: `''` gives the plain one, a name gives "New item: “Bear Crawl”".
   * ⚠️ **Called on every render with the live query, so it must be pure** (CAT-3 P6: the query
   * never leaves the device). It is the one prop the search text reaches before a tap.
   */
  createLabel: (typed: string) => string;
  /** Shown under the create button when nothing matches at all. */
  noMatchHint: string;
  /**
   * The id of a line of the caller's that also describes the create button (the builder's
   * household-full line, FAM-1 7b-ii), as a stopped control is tied to its reason elsewhere.
   */
  createDescribedBy?: string;
  /**
   * The caller's action ("Add 3 items"), beside the picker's own Close: side by side, so the footer
   * is one button tall and the list keeps its room with a phone's keyboard up (maintainer,
   * 2026-11-16). Close stays the last child.
   */
  footerAction: ReactNode;
  /** The caller's lines above the two buttons (the picks so far, a notice). */
  footerNote?: ReactNode;
  /** A message for the sheet's status region, in place of the count while it is set. */
  notice?: string;
  /** Every change of the search text; the caller clears a stale `notice` with it. */
  onQueryChange?: () => void;
  /** The search's label and placeholder: the caller's noun ("items"), not "movements". */
  searchLabel: string;
  searchPlaceholder: string;
  /**
   * The caller's own body and footer in place of the search and the list (the new-item form). The
   * list, the selection and the query are kept underneath.
   */
  takeover?: { body: ReactNode; footer: ReactNode } | null;
};

export type MovementPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `"Choose a movement"` on the log form; `D2` passes its own. */
  title: string;
  data: MovementPickerData;
  todaysProgram?: TodaysProgramForPicker;
  /** `D2`: movements already in the workout being edited. Absent on the log form. */
  alreadyIn?: { readonly ids: ReadonlySet<string>; readonly label: string };
  /** The card's current movement, marked `aria-current`. */
  currentId?: string;
  returnFocusTo: RefObject<HTMLElement | null>;
  /** Passed to the sheet: once per close, after focus is back (a page-level message's moment). */
  onReturned?: () => void;
  /**
   * "How to" (CAT-3 P16): the steps of a library row whose entry has instructions, by its public
   * id, loaded when the row is opened, or `null` when there are none. A failure is a rejection. **The caller's**, because the steps are read by
   * slug on the server and the picker imports no server action (invariant 2); an option carries no
   * slug. With no loader, no row shows "How to": a button that never works teaches people to
   * ignore it.
   */
  howTo?: (publicId: string) => Promise<CatalogHowTo | null>;
  /**
   * A row the caller is about to focus that the selection does not change (CAT-3 B3): an item
   * already ticked, or one made but not ticked because the workout is full. Its groups open as a new
   * selection's do, in the same commit. A new `revision` reveals it again, even the same id.
   */
  reveal?: { readonly id: string; readonly revision: number } | null;
} & (
  | {
      /** `typed` is a deliberate "use as typed" tap: the caller owns where the name goes (P6). */
      onPick: (picked: PickedExisting | { kind: 'typed'; name: string }) => void;
      existingOnly?: false;
      multiple?: never;
    }
  | {
      /**
       * **Listed movements only** (Beta 1 chunk 3a's R2, for "Add an extra"): a caller that stores
       * a movement id and cannot make an item (K9). No "Use as typed" and no hint for it; the
       * search's placeholder does not offer a new movement; and a query that finds nothing says
       * so on screen, as the prototype's "No item matches." does, because the status region is
       * read aloud only. So `onPick` never receives a typed name.
       */
      existingOnly: true;
      onPick: (picked: PickedExisting) => void;
      multiple?: never;
    }
  | { multiple: MultiPick; onPick?: never; existingOnly?: never }
);

/** A single-mode pick of a listed movement: all an `existingOnly` caller's `onPick` receives. */
export type PickedExisting = { kind: 'existing'; option: MovementOptionDTO };

/**
 * What the list shows (CAT-3 B1): the library's search, with short forms, part of another name and
 * near misses. Its `exact` and `aliasHit` are the plain match's for the text as typed, and
 * `shortFormHit` is the third signal beside them (spec P1, C30): any of the three means the
 * movement is already listed, as the server's `existingItem` says.
 */
export function searchPickerOptions(
  options: readonly MovementOptionDTO[],
  text: string,
  filters?: MovementFilters,
) {
  return searchMovementOptions(matchable(options), { query: text, filters });
}

/**
 * The option `text` already names (an exact name, an exact alias, or what its short forms spell),
 * or `undefined`. **It IS the server's `existingItem`**, over the same mapping, so the item form
 * and `newItem` can never name different items for one text, and "RDL" or "db row" selects the
 * listed movement rather than making a second one.
 */
export function listedAs(
  options: readonly MovementOptionDTO[],
  text: string,
): MovementOptionDTO | undefined {
  return existingItem(matchable(options), text)?.option;
}

/** A row, plus the single tag it earns. One tag per row, by precedence (panel 2 · 5). */
type Row = { option: MovementOptionDTO; tag: string | null };

/**
 * A held Enter is one press: a browser clicks a focused button again at every repeat, so a row would
 * tick and untick, and a button that just received focus would undo the press that moved it there.
 * Space needs nothing (it clicks on release). `holdRepeat`'s check, written out: the query-privacy
 * test allows this file no import from `components/weights-check/`.
 */
function ignoreHeldEnter(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}

/** How a row behaves: a pick (single), or a checkbox (multi); both may carry "How to". */
type RowMode = { howTo: HowToControl | null } & (
  | { kind: 'single'; currentId?: string; onPick: (option: MovementOptionDTO) => void }
  | {
      kind: 'multi';
      selected: ReadonlySet<string>;
      onPick: (option: MovementOptionDTO) => void;
    }
);

/** The one open "How to": which row on screen, which load, and where its steps are. */
type HowToState = {
  /** The row's instance, `${section}:${publicId}`. */
  key: string;
  option: MovementOptionDTO;
  /** This load's number; an answer for any other load is dropped. */
  request: number;
  /** Silenced by a newer event (a tick), so the caller's notice speaks. */
  quiet?: boolean;
} & (
  | { status: 'loading'; afterFailure: boolean }
  | { status: 'none' | 'failed' }
  | { status: 'ready'; steps: CatalogHowTo }
);

/** What a row needs to show and work its "How to" button (null: no loader, so no button). */
type HowToControl = {
  openKey: string | null;
  state: HowToState | null;
  toggle: (key: string, option: MovementOptionDTO) => void;
  retry: (key: string, option: MovementOptionDTO) => void;
  hide: () => void;
};

/**
 * A row's second line (CAT-3 P14): how it is logged, then what it needs. A household item says
 * "Custom item" there and never "No equipment": it has no equipment to show.
 */
/** A library row's supervision, or `null`: a household item has none (P13). */
function supervisionOf(option: MovementOptionDTO) {
  return hasLibraryData(option) ? option.supervision : null;
}

export function rowMeta(option: MovementOptionDTO): string {
  const tracking = TRACKING_TYPE_LABELS[option.trackingType];
  if (option.owner === 'household') return COPY.rowMeta(tracking, COPY.customItem);
  // An unread library row (`UnreadLibraryRow`) has no equipment to show until the next read, and
  // saying "No equipment" would be a claim nobody made: just how it is logged.
  if (!hasLibraryData(option)) return tracking;
  const needs = requiresNoEquipment(option)
    ? COPY.emptyEquipment
    : COPY.equipmentList(option.equipment.map((item) => EQUIPMENT_LABELS[item]));
  return COPY.rowMeta(tracking, needs);
}

/**
 * Ids → options, in the given order, **dropping what the map does not have.**
 *
 * Both id-driven sections need this and both must drop silently: a recent id can name a movement
 * that has since been soft-deleted, and a prescription can name one outside the picker's map
 * (panel 2 · 6). Rendering a hole, or an `undefined` row, is the failure to avoid.
 */
function resolveOptions(
  ids: readonly string[],
  byId: Map<string, MovementOptionDTO>,
): MovementOptionDTO[] {
  return ids.map((id) => byId.get(id)).filter((o): o is MovementOptionDTO => !!o);
}

export function MovementPicker({
  open,
  onOpenChange,
  title,
  data,
  todaysProgram,
  alreadyIn,
  currentId,
  returnFocusTo,
  onPick,
  existingOnly,
  multiple,
  onReturned,
  howTo,
  reveal,
}: MovementPickerProps) {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const headingId = useId();

  // ── Filters (CAT-3 P7 to P10, B2-ii) ─────────────────────────────────────────────────────────────
  // 🔴 **Kept across opens, reset on leaving the workout** (P7): the state lives here and the
  // caller keeps this component mounted while its editor is, so a reopen still has them and leaving
  // the editor drops them. The panel REPLACES the body and footer while open (panel row 11).
  const [filters, setFilters] = useState<MovementFilters>(NO_MOVEMENT_FILTERS);
  const filtersOn = movementFiltersOn(filters);
  // ── Which browse groups are open (CAT-3 B3; `browse-view.ts` holds the rules) ───────────────────
  // ONE model, here, so it survives the filter panel, the item form's takeover, a no-match query
  // and clearing the search. Reset when the sheet opens, below. `seededFor` is the selection whose
  // groups have been opened, so a NEW tick or current row is noticed during render. Each entry is
  // the row's id AND whether it was read whole (`seedKeyOf`): an unread row the next read lists
  // whole has new ancestors (its kind and family), so it is seeded again (CAT-3 PR 2, UX review).
  const [browseOpen, setBrowseOpen] = useState<BrowseOpenState>(CLOSED_BROWSE);
  const [seededFor, setSeededFor] = useState<ReadonlySet<string>>(() => new Set());
  /**
   * A row that moved in the tree under focus (unread → read): focus follows it after the commit.
   * Numbered, so the effect below handles each request once without setting state itself.
   */
  const [refocus, setRefocus] = useState<{ readonly id: string; readonly n: number } | null>(null);
  const refocusHandled = useRef(0);
  /** Whether Today's program held a ticked row at the last render: its rise is seeded, below. */
  const [programHeldTicked, setProgramHeldTicked] = useState(false);
  /** The `reveal` revision whose groups have been opened. Not reset on open: a reveal is one-off. */
  const [revealedRevision, setRevealedRevision] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  /** The panel's last change, said once in the sheet's one region (P15, panel row 12). */
  const [panelNote, setPanelNote] = useState<Omit<FilterChange, 'next'> | null>(null);
  const [shownBeyond, setShownBeyond] = useState<ReadonlySet<Equipment>>(() => new Set());
  /** Said once after a reopen with filters still on (panel row 10). */
  const [keptNote, setKeptNote] = useState('');
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  // Where focus goes once the next render has drawn it: the panel's heading, or the Filters button
  // the panel hid. A ref and an effect, because the target does not exist until after the render.
  const focusNext = useRef<'heading' | 'filters' | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === 'heading') panelHeadingRef.current?.focus();
    if (target === 'filters') filtersButtonRef.current?.focus();
  });
  // The row that moved under focus: its old element unmounted, so focus fell to the page or the
  // sheet. Put it back on the row, and only then: a person who moved focus elsewhere keeps it.
  useEffect(() => {
    if (refocus === null || refocus.n === refocusHandled.current) return;
    refocusHandled.current = refocus.n;
    const active = document.activeElement;
    const lost = !active || active === document.body || active.getAttribute('role') === 'dialog';
    if (!lost) return;
    document.querySelector<HTMLElement>(`[${OPTION_ID_ATTR}="${refocus.id}"]`)?.focus();
  }, [refocus]);
  /** The panel's own state, as a close and a reopen both leave it. */
  const resetPanel = () => {
    setPanelOpen(false);
    setPanelNote(null);
    setShownBeyond(new Set());
  };
  const openPanel = () => {
    setHow(null);
    setPanelNote(null);
    // The reopen's line was said; Back must not say it again (review of B2-ii).
    setKeptNote('');
    setPanelOpen(true);
    focusNext.current = 'heading';
  };
  const closePanel = () => {
    resetPanel();
    focusNext.current = 'filters';
  };
  const changeFilters = (change: FilterChange) => {
    // A ticked item stays listed after it is unticked while the panel is open (panel row 13).
    setShownBeyond((shown) => new Set([...shown, ...filters.chosenEquipment]));
    setFilters(change.next);
    setBrowseOpen(forgetClosed);
    setPanelNote({ choice: change.choice, on: change.on });
    setKeptNote('');
  };
  const clearFilters = (from: 'panel' | 'list') => {
    setFilters(NO_MOVEMENT_FILTERS);
    setBrowseOpen(forgetClosed);
    setKeptNote('');
    if (from === 'panel') {
      setPanelNote({ choice: COPY.filtersCleared, on: null });
      focusNext.current = 'heading';
    } else {
      // The line holding the button goes with the filters: focus moves to Filters (panel row 13).
      focusNext.current = 'filters';
    }
  };
  // The reopen's line is set AFTER the sheet has mounted its region: a region that mounts with its
  // text is silent (Announcer's rule 1). So the reopen marks it pending (below, during render) and
  // a timer says it once the region is there.
  const [keptPending, setKeptPending] = useState(false);
  useEffect(() => {
    if (!keptPending) return;
    const timer = setTimeout(() => {
      setKeptPending(false);
      if (filtersOn > 0) setKeptNote(COPY.statusFiltersKept(filtersOn));
    }, 0);
    return () => clearTimeout(timer);
  }, [keptPending, filtersOn]);

  // ── "How to" (CAT-3 P16): one row open at a time, its steps loaded by the caller's `howTo` ──────
  // 🔴 **Keyed by the row ON SCREEN** (`${section}:${publicId}`), not the movement: a movement can
  // be listed twice (Recent and its group), and two open boxes would share an id. Each load carries
  // its own number, and an answer is applied only while THAT load is still the open one, read from
  // state: so every path that resets `how` (reopen, a search change, the takeover) drops a late
  // answer without having to remember a counter.
  const [how, setHow] = useState<HowToState | null>(null);
  const howRequest = useRef(0);
  const loadHowTo = (key: string, option: MovementOptionDTO, afterFailure = false) => {
    if (!howTo) return;
    const request = (howRequest.current += 1);
    setHow({ key, option, request, status: 'loading', afterFailure });
    const settle = (next: HowToState) =>
      setHow((current) =>
        current && current.request === request && current.key === key ? next : current,
      );
    // Through `Promise.resolve().then`, so a loader that THROWS (not rejects) is a failure too, and
    // the box never sits "loading" forever.
    Promise.resolve()
      .then(() => howTo(option.publicId))
      .then(
        (steps) =>
          settle(
            steps
              ? { key, option, request, status: 'ready', steps }
              : { key, option, request, status: 'none' },
          ),
        () => settle({ key, option, request, status: 'failed' }),
      );
  };
  const howToControl: HowToControl | null = howTo
    ? {
        openKey: how?.key ?? null,
        state: how,
        toggle: (key, option) => (how?.key === key ? setHow(null) : loadHowTo(key, option)),
        retry: (key, option) => loadHowTo(key, option, true),
        hide: () => setHow(null),
      }
    : null;
  /**
   * Said in the sheet's one status region while a load has failed, and kept through its retry (so
   * the region does not fall back to re-reading the search count, criterion 46). It goes with the
   * box: Hide, a search change or a reopen ends it. **It wins over the caller's `notice`** while it
   * stands, being the newer event, until a tick or a create silences it (`quiet`).
   */
  const howMessage =
    how && !how.quiet && (how.status === 'failed' || (how.status === 'loading' && how.afterFailure))
      ? COPY.statusHowToFailed(how.option.name)
      : '';

  // The query resets on every open (UX NIT) — a sheet that reopens holding the last search makes the
  // browse list unreachable without a manual clear.
  //
  // ⚠️ **Adjusted DURING render, not in an effect.** `setQuery('')` inside `useEffect` is React's
  // documented cascading-render smell and this repo's lint refuses it: the sheet would paint once
  // with the stale query before clearing it. Comparing against the previous `open` and setting
  // during render is the documented pattern for deriving state from a prop, and React re-renders
  // immediately without committing the intermediate paint.
  const [wasOpen, setWasOpen] = useState(open);
  /** This render is the one that resets the sheet: the selection is seeded on the next. */
  let reopening = false;
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery('');
      setHow(null);
      // Every group starts from its default again; the selection's groups are opened next render.
      setBrowseOpen(CLOSED_BROWSE);
      setSeededFor(new Set());
      setProgramHeldTicked(false);
      reopening = true;
    }
    // The panel never reopens with the sheet: it opens on the list, filters kept (P7).
    resetPanel();
    setKeptNote('');
    setKeptPending(open && filtersOn > 0);
  }

  // Multi: the search is cleared when the caller's takeover (the new-item form) OPENS, not when it
  // closes. The deferred query then settles while the form is up, so the list is whole the moment
  // the form goes: the row the caller focuses is the one that stays. Cleared on close instead, a
  // browser drew the row first among the matches and then again in the full list, and focus went
  // with the first one (jsdom settles the deferred value at once, so only a browser shows it).
  const inTakeover = !!multiple?.takeover;
  const [wasTakeover, setWasTakeover] = useState(inTakeover);
  if (inTakeover !== wasTakeover) {
    setWasTakeover(inTakeover);
    if (inTakeover) {
      setQuery('');
      setHow(null);
    }
  }

  // 🔴 **The search box takes focus only when there is no on-screen keyboard to raise** (criterion
  // 18): focusing a field on touch covers the list the sheet exists to show. Where `matchMedia` is
  // absent (the server) the default (the sheet's title) applies (`lib/a11y/pointer.ts`).

  // 🔴 **ONE query drives everything below: the deferred one.** `query` itself reaches only the
  // `<input>`'s own `value`. Filtering ~110 rows on the deferred value keeps typing responsive
  // (FE-12's intent) — but the reason the immediate value is not *also* read anywhere is
  // correctness, not performance.
  //
  // React commits the urgent render with the OLD deferred value and corrects it in a second pass. So
  // a render that mixes the two shows states that are briefly WRONG rather than merely stale. Both
  // directions were real here: typing `f` into an empty box rendered **"No matches."** plus the loud
  // create button against a match computed for `''` — so the live region announced "No matches." and
  // then "N matches" on the first keystroke of EVERY search, which is precisely the read-once
  // problem criterion 46 exists to prevent. The other way round, `rd` → `rdl` offered for one frame
  // to create `rdl` against a stale `aliasHit`, and that button mints an undeletable household
  // movement duplicating Romanian Deadlift — the exact case this component exists to withhold.
  //
  // An earlier fix held creation while the two disagreed. That patched one symptom of two; one value
  // removes the class. The cost is that the footer lags a frame behind the text on a slow device,
  // which is a thumb reaching for a button that is correct rather than one that is current.
  //
  // ⚠️ Not folded. Folding happens inside the search, and nothing in this file tests a
  // FOLDED value for emptiness — the point of panel 2 · 4, below.
  const deferredTrimmed = useDeferredValue(query).trim();

  const matchableOptions = useMemo(() => matchable(data.options), [data.options]);
  const result = useMemo(
    () => searchMovementOptions(matchableOptions, { query: deferredTrimmed, filters }),
    [matchableOptions, deferredTrimmed, filters],
  );
  /**
   * The search with no filter, for what must not depend on them (panel row 9): whether the create
   * button is loud, and the similar name its hint names. A filter hides rows; it never makes a
   * name new, so a duplicate is still a duplicate under one.
   */
  const unfiltered = useMemo(
    () =>
      filtersOn > 0 ? searchMovementOptions(matchableOptions, { query: deferredTrimmed }) : result,
    [filtersOn, matchableOptions, deferredTrimmed, result],
  );
  /**
   * Whether any row has the library's data, so a filter can judge it. An unread library row
   * (`UnreadLibraryRow`) is a catalog row that every filter empties, so it does not count: a list
   * of only those gets no filter panel (7a-ii review).
   */
  const hasLibrary = useMemo(() => data.options.some(hasLibraryData), [data.options]);
  /** The panel's numbers (P7), only while it is open. */
  const panelCounts = useMemo(
    () =>
      panelOpen
        ? movementFilterCounts(matchableOptions, { query: deferredTrimmed, filters })
        : null,
    [panelOpen, matchableOptions, deferredTrimmed, filters],
  );
  /** The equipment list's order, ranked with no muscle on, so ticking a muscle never reshuffles it. */
  const equipmentOrder = useMemo(
    () =>
      panelOpen
        ? equipmentFilterOrder(
            movementFilterCounts(matchableOptions, {
              query: deferredTrimmed,
              filters: NO_MOVEMENT_FILTERS,
            }),
          )
        : [],
    [panelOpen, matchableOptions, deferredTrimmed],
  );

  const byId = useMemo(
    () => new Map(data.options.map((o) => [o.publicId, o] as const)),
    [data.options],
  );

  /** The ONE tag a row earns, highest precedence first (Decision 8; panel 2 · 5). */
  const tagFor = (option: MovementOptionDTO) => {
    if (alreadyIn?.ids.has(option.publicId)) return COPY.tagAlreadyIn(alreadyIn.label);
    // An exact hit the filters would hide is listed anyway, and says why it is there (P8).
    if (hitsOutside.has(option.publicId)) {
      // An unread row's taxonomy is not known here, so "not in your filters" could be false: no tag.
      return hasLibraryData(option) ? COPY.tagNotInFilters : null;
    }
    // `also called` fires ONLY for a row the search found through another name, naming that alias:
    // an exact alias, part of one, or a near miss of one (C30's `foundByAlias`), never for every
    // aliased row in search results (panel 2 · 5, against UX1 8).
    //
    // ⚠️ The alias comes from the MATCHER, never re-derived here: "fold both sides, compare keys"
    // is `movement-search.ts`'s rule and a copy in a component drifts the first time it changes.
    const alias = aliasFound.get(option.publicId);
    if (alias !== undefined) return COPY.tagAlsoCalled(alias);
    if (option.publicId === currentId) return COPY.tagCurrent;
    // No group tag (spec P12): a row's second line is P14's alone. No `household` tag either: the
    // row's second line already says "Custom item" (P14), everywhere.
    return null;
  };

  const rowsFrom = (options: readonly MovementOptionDTO[]): Row[] =>
    options.map((option) => ({ option, tag: tagFor(option) }));

  /** The alias each row was found through, by option id (C30's `foundByAlias`). */
  const aliasFound = new Map(
    [...result.foundByAlias].map(([row, alias]) => [row.option.publicId, alias] as const),
  );

  // ── The ordered candidate list, and what Enter may act on (panel 2 · 3) ─────────────────────────
  // 🔴 The match result carries the DTO it was given, so there is nothing to look up. An earlier
  // version re-keyed by `name` — which is not the identity, `publicId` is: two options sharing a
  // display name collapsed to whichever was last in `data.options`, defeating the contract's tie
  // rules and duplicating a React `key`. `MovementPickerData` promises no name uniqueness, so the
  // component must not depend on Decision 5's read happening to shadow it.
  const matches = result.matches.map((m) => m.option);
  // Near misses and some-words are only filled when `matches` is empty (the contract's rule). A row
  // in both is shown, and counted, once: under "Did you mean" (CAT-3 P5).
  const near = result.near.map((m) => m.option);
  const nearIds = new Set(near.map((o) => o.publicId));
  const someWords = result.someWords.map((m) => m.option).filter((o) => !nearIds.has(o.publicId));
  /** Under a filter, the household's items the query found: their own section (P9). */
  const custom = result.custom.map((m) => m.option);
  /** Hits a filter would hide, listed first anyway (P8). Only under a filter. */
  const hitsOutside = new Set(result.hitsOutsideFilters.map((m) => m.option.publicId));
  /** The hits lead `matches` with no heading under a filter (P8, panel row 15). */
  const hitCount = filtersOn > 0 ? result.hits.length : 0;
  /** Rows on the screen for the query. */
  const shown = matches.length + custom.length + near.length + someWords.length;
  /**
   * Anything listed for the query, filters or not: what makes the create button the quiet one
   * (UX2 B1, P5). 🔴 **Read before the filters** (panel row 9): a match the filters hide is still
   * a movement of that name, and a loud create beside it invites a permanent duplicate.
   */
  const hasCandidates =
    unfiltered.matches.length > 0 || unfiltered.near.length > 0 || unfiltered.someWords.length > 0;
  /**
   * The row the create hint names: the closest similar name, and only that. A some-words row is not
   * similar, and naming the first of several (by name) would point a new movement at an arbitrary
   * one (review of B1: `zercher squat` named Back Squat). From the unfiltered search, so a filter
   * never hides the name a person may mean; the hint then says it is outside the filters.
   */
  const similar = unfiltered.near[0]?.option;
  const similarOutside =
    similar !== undefined &&
    !near.some((o) => o.publicId === similar.publicId) &&
    !custom.some((o) => o.publicId === similar.publicId);
  /**
   * The movement the text already names, by the server's three signals (spec P1, C30): an exact
   * name or exact alias is the first row, else the row its short forms spell. The status names it,
   * Enter picks it, and "use as typed" is withheld for it. ⚠️ This is `existingItem`'s rule read off
   * the result the list already has; a test holds it and `listedAs` (which IS `existingItem`) to
   * one answer, so a change to the server's rule turns that test red rather than drifting.
   */
  const listed =
    result.exact || result.aliasHit !== null
      ? matches[0]
      : (result.shortFormHit?.option ?? undefined);
  // Enter picks the search's own target (P5, P8): a hit, whatever the filters, or the one match
  // there is when it was found by its own name. Never a similar name or a some-words row: a typo
  // and Enter must not choose a guess. A test holds it to `listed` for every hit.
  const enterTarget = result.enterTarget?.option;

  // ── "Use as typed": offered for non-empty text that is not already in the list ─────────────────
  // 🔴 **Emptiness is tested on the RAW text, never on the fold** (panel 2 · 4). `🙂` and `---` fold
  // to `''`; a fold-based check would drop them into browse mode and never render the disabled
  // footer Decision 8 promises for them. Probed by replacing this with a fold-based test, which
  // reddens the aria-disabled cases.
  // Never for a caller that cannot make an item (`existingOnly`, R2).
  const offersTyped = !existingOnly && deferredTrimmed !== '' && !listed;
  // The reason comes from the SCHEMA, so the UI never hand-composes a rule the boundary owns. A name
  // breaking two rules shows the first, by `typedMovementNameIssues`' order.
  const typedNameIssue = useMemo(() => {
    if (!offersTyped) return null;
    const parsed = movementNameSchema.safeParse(deferredTrimmed);
    return parsed.success ? null : (parsed.error.issues[0]?.message ?? null);
  }, [offersTyped, deferredTrimmed]);

  // ── The status region: ONE shape, `{count}. {reason}`, one reason by precedence (panel 2 · 1-2) ──
  const status = (() => {
    if (deferredTrimmed === '') return COPY.statusEmpty; // mounts silent — Announcer's rule 1
    // With no matches: "No matches." once, then each list's own count, close spellings first (P5).
    // Custom items set apart under a filter are on the screen, so they are counted (P9), each as
    // what it was found as: the search fills near misses and some-words only when nothing at all
    // matched, so with unfiltered matches every custom row is a match, and otherwise it is a near
    // miss or a some-words row (review of B2-ii: a custom near miss was announced as "1 match.").
    const customMatched = unfiltered.matches.length > 0 ? custom.length : 0;
    const nearIdsUnfiltered = new Set(unfiltered.near.map((m) => m.option.publicId));
    const customNear =
      customMatched > 0 ? 0 : custom.filter((o) => nearIdsUnfiltered.has(o.publicId)).length;
    const customSome = custom.length - customMatched - customNear;
    const count =
      matches.length + customMatched > 0
        ? COPY.statusCount(matches.length + customMatched)
        : near.length + customNear + someWords.length + customSome > 0
          ? COPY.statusNone(near.length + customNear, someWords.length + customSome)
          : result.outsideFilters > 0
            ? COPY.statusOutsideOnly(result.outsideFilters)
            : COPY.statusNone(0, 0);
    const reason = listed
      ? // An unread row's taxonomy is not known here, so it is never said to be outside the filters.
        hitsOutside.has(listed.publicId) && hasLibraryData(listed)
        ? COPY.statusAlreadyListedOutside(listed.name)
        : COPY.statusAlreadyListed(listed.name)
      : typedNameIssue;
    return reason ? `${count} ${reason}` : count;
  })();

  const pickExisting = (option: MovementOptionDTO) => {
    // Multi: a row toggles and the sheet stays open. A tick is the newer event: the caller's notice
    // about it speaks, not a How-to failure still standing.
    if (multiple) {
      setHow((current) => (current ? { ...current, quiet: true } : current));
      return multiple.onToggle(option);
    }
    onPick({ kind: 'existing', option });
    onOpenChange(false);
  };

  const selectedSet = useMemo(() => new Set(multiple?.selected ?? []), [multiple?.selected]);
  const mode: RowMode = multiple
    ? { kind: 'multi', selected: selectedSet, onPick: pickExisting, howTo: howToControl }
    : { kind: 'single', currentId, onPick: pickExisting, howTo: howToControl };

  // ── The browse tree (CAT-3 P12, K24): "All movements", or under a filter what fits it ───────────
  const view = useMemo(() => browseView(data.options, filters), [data.options, filters]);
  // Today's program: never under a filter or with `alreadyIn` (D2 edits a workout, with no "today").
  // ⚠️ A prescribed id with no option is DROPPED before the open/closed decision (panel 2 · 6):
  // otherwise the section opens over a row it cannot render. It happens when a prescription names a
  // movement outside the picker map, or a household row that fell off Decision 5's list.
  const programOptions = useMemo(
    () => (todaysProgram && !alreadyIn ? resolveOptions(todaysProgram.ids, byId) : []),
    [todaysProgram, alreadyIn, byId],
  );
  const programIds = useMemo(
    () => new Set(programOptions.map((o) => o.publicId)),
    [programOptions],
  );
  // Open while any prescribed movement is NOT yet on a card; the list always holds every prescribed
  // row, so a second card for one stays one tap away: only the heading changes.
  const programAllOnForm = programOptions.every((o) => todaysProgram?.onFormIds.has(o.publicId));
  // Live, not only seeded: a program whose ids arrive after the tick still opens for it.
  const programHoldsTicked = programOptions.some((o) => selectedSet.has(o.publicId));
  const defaults = { ...view, programAllOnForm, programHoldsTicked };
  const isGroupOpen = (key: BrowseKey) => isBrowseOpen(key, browseOpen, defaults);
  const toggleGroup = (key: BrowseKey) =>
    setBrowseOpen((state) => toggleBrowse(state, key, isBrowseOpen(key, state, defaults)));
  // 🔴 **A new selection opens every group above it**, even one the person closed: a tick, the
  // caller's select or create (whose row it then focuses), or the current row. Adjusted DURING
  // render against the selection last seeded, never in an effect, so the row is in the same commit
  // the caller's focus runs after. Unticking closes nothing: `seeded` never shrinks while open.
  const wanted = [
    ...new Set([...selectedSet, ...(currentId === undefined ? [] : [currentId])]),
  ].filter((id) => byId.has(id));
  if (!reopening) {
    const seedKeyOf = (id: string) => `${id}|${hasLibraryData(byId.get(id)!) ? 'read' : 'unread'}`;
    const fresh = wanted.filter((id) => !seededFor.has(seedKeyOf(id)));
    if (fresh.length > 0 || seededFor.size !== wanted.length) {
      setSeededFor(new Set(wanted.map(seedKeyOf)));
      // An unread row now listed whole: its element moves into its kind, so focus follows it.
      const moved = fresh.find((id) => seededFor.has(`${id}|unread`));
      if (moved !== undefined) setRefocus((last) => ({ id: moved, n: (last?.n ?? 0) + 1 }));
      if (fresh.length > 0)
        setBrowseOpen((state) =>
          seedBrowse(
            state,
            resolveOptions(fresh, byId),
            // Today's program latches open for a multi-mode TICK only: never the current row
            // (single mode), whose card is already there, nor a reveal.
            new Set(fresh.filter((id) => selectedSet.has(id) && programIds.has(id))),
            view.filtered,
          ),
        );
    }
    // 🔴 Today's program that ARRIVES holding a ticked row (its ids came after the tick was
    // seeded) is latched open the moment it does, the same way: else unticking would fold it.
    if (programHoldsTicked !== programHeldTicked) {
      setProgramHeldTicked(programHoldsTicked);
      if (programHoldsTicked) setBrowseOpen((state) => seedKeys(state, [BROWSE_KEY.program]));
    }
    // The caller's `reveal`: the same seed, for a row whose selection did not change.
    const revealed = reveal ? byId.get(reveal.id) : undefined;
    if (reveal && revealed && reveal.revision !== revealedRevision) {
      setRevealedRevision(reveal.revision);
      setBrowseOpen((state) => seedBrowse(state, [revealed], undefined, view.filtered));
    }
  }

  // ⚠️ **ONE element, rendered at every site that shows the tree** (the empty query and "no matches
  // at all", each with a filter or without): written out at each, two constructions of the old
  // browse groups drifted by a prop. The filter is in `view`, so the filtered tree is this one too.
  const browse = (
    <Browse
      view={view}
      headingId={headingId}
      isOpen={isGroupOpen}
      onToggle={toggleGroup}
      rowsFrom={rowsFrom}
      mode={mode}
    />
  );

  // "Your custom items": with no filter its own section, open at `CUSTOM_OPEN_AT_MOST` or fewer;
  // under one, folded however few and marked "not filtered" (P9, K25). Two keys, so opening it with
  // no filter does not carry 24 open rows above the filtered results.
  const customKey = view.filtered ? BROWSE_KEY.customFiltered : BROWSE_KEY.custom;
  const customGroup =
    view.custom.length > 0 ? (
      <Group
        id={`${headingId}-household`}
        level={3}
        landmark
        label={view.filtered ? COPY.householdNotFiltered : COPY.household}
        count={view.custom.length}
        open={isGroupOpen(customKey)}
        onToggle={() => toggleGroup(customKey)}
      >
        <OptionList rows={rowsFrom(view.custom)} mode={mode} scope={`${headingId}-household`} />
      </Group>
    ) : null;

  // Browsing with a filter on (P9, P10, P12): the household's items folded first, then any unread
  // library row (a filter cannot judge it, and the item just made must stay reachable: it is drawn
  // outside the counted group, and above "none fit" when nothing does), then "Movements that fit
  // your filters", the same tree; or, when nothing fits, the line with Clear filters. Recent and
  // Today's program are not shown. Also the list beneath a query that matched nothing.
  const filteredBrowse = (
    <>
      {customGroup}
      {view.filtered && view.unread.length > 0 ? (
        <OptionList rows={rowsFrom(view.unread)} mode={mode} scope={`${headingId}-unread`} />
      ) : null}
      {view.total > 0 ? browse : <ListLine text={COPY.noneFit} />}
    </>
  );

  return (
    <Sheet
      id={SHEET_ID}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      returnFocusTo={returnFocusTo}
      onReturned={onReturned}
      initialFocus={prefersFineFocus() && !multiple?.takeover ? searchRef : undefined}
      status={
        panelOpen
          ? panelNote && panelCounts
            ? panelNote.on === null
              ? COPY.panelStatusChoice(panelNote.choice, panelCounts.total, deferredTrimmed !== '')
              : COPY.panelStatus(
                  panelNote.choice,
                  panelNote.on,
                  panelCounts.total,
                  deferredTrimmed !== '',
                )
            : ''
          : howMessage || multiple?.notice || keptNote || status
      }
      onEscapeKeyDown={(event) => {
        // A held Escape's repeats never reach here: the Sheet ignores them.
        if (!panelOpen) return;
        // Escape closes the panel only, as a nested dialog's would (panel row 11).
        event.preventDefault();
        closePanel();
      }}
      headerExtra={
        multiple?.takeover ? undefined : (
          // Hidden, not unmounted, while the panel is open (panel row 11): the query and the button
          // focus returns to are kept.
          // Wraps at 200 % text, where the button beside the box would leave it a few letters wide.
          <div hidden={panelOpen} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={SEARCH_ID}>
              {multiple?.searchLabel ?? (existingOnly ? COPY.searchLabel : COPY.searchOrAddLabel)}
            </label>
            <input
              ref={searchRef}
              id={SEARCH_ID}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setKeptNote('');
                // Typing closes an open "How to" (the prototype's rule): the row may leave the list.
                if (how) setHow(null);
                multiple?.onQueryChange?.();
              }}
              onKeyDown={(e) => {
                // Enter picks only when unambiguous, and NEVER fires "use as typed" (UX3 N8).
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (!enterTarget) {
                  // Nothing to pick. On a phone the Search key still puts the keyboard away, so
                  // the rows it is covering show: several matches, near misses, some-words.
                  // With `existingOnly` and nothing listed, the browse tree beneath is all there is.
                  if (!prefersFineFocus() && (shown > 0 || existingOnly)) {
                    e.currentTarget.blur();
                  }
                  return;
                }
                if (!multiple) return pickExisting(enterTarget);
                // Multi: Enter SELECTS (never deselects, never creates), then clears for the next.
                if (!selectedSet.has(enterTarget.publicId)) multiple.onToggle(enterTarget, 'enter');
                setQuery('');
                setHow(null);
                if (!prefersFineFocus()) e.currentTarget.blur();
              }}
              maxLength={MOVEMENT_NAME_MAX}
              autoComplete="off"
              // ⚠️ `autoCorrect` stays OFF — `rdl` → `roll` would be actively worse than no help.
              autoCorrect="off"
              // 🔴 **`words`, NOT `off`, and the reason is the CREATE half of this field.** Decision 8
              // chose `autocapitalize off` for a search box; this box also creates. With it off, a kid
              // typing `zercher squat` on a phone and tapping the footer puts **`zercher squat`** in
              // the household's list, next to `Back Squat`, until someone renames it in Group
              // settings (`MOV-1`) — and the hint asks them to "check the spelling", which case is
              // not. Capitalising costs matching NOTHING: every comparison goes through `foldName`,
              // so `Rdl` still alias-hits `RDL` (probed). Found by the UX review of the built
              // component; neither earlier panel weighed the create side.
              autoCapitalize="words"
              spellCheck={false}
              enterKeyHint="search"
              // `existingOnly` offers no new movement, so its placeholder does not invite one (R2).
              placeholder={
                multiple?.searchPlaceholder ??
                (existingOnly ? COPY.searchPlaceholder : COPY.searchOrAddPlaceholder)
              }
              aria-describedby={sheetStatusId(SHEET_ID)}
              // The placeholder is the field's only visible label: muted text, not the 3.74:1 default.
              className={cn(
                INPUT_CLASS,
                'placeholder:text-muted-foreground min-w-0 flex-1 basis-48',
              )}
            />
            {hasLibrary ? (
              <Button
                ref={filtersButtonRef}
                type="button"
                variant="outline"
                size="lg"
                aria-label={COPY.filtersName(filtersOn)}
                onClick={openPanel}
                // Back, Show and the list's Clear filters move focus here.
                onKeyDown={ignoreHeldEnter}
                className="shrink-0 text-base"
              >
                {COPY.filters(filtersOn)}
              </Button>
            ) : null}
          </div>
        )
      }
      footer={
        multiple?.takeover ? (
          multiple.takeover.footer
        ) : panelOpen && panelCounts ? (
          <FilterPanelFooter
            filters={filters}
            total={panelCounts.total}
            searching={deferredTrimmed !== ''}
            onClear={() => clearFilters('panel')}
            onShow={closePanel}
          />
        ) : multiple ? (
          // The caller's action beside the picker's own Close, which stays LAST (panel 2 · 7).
          <div className="flex flex-col gap-2">
            {multiple.footerNote}
            <div className="grid grid-cols-2 gap-2">
              {multiple.footerAction}
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full text-base"
                onClick={() => onOpenChange(false)}
              >
                {SHEET_COPY.close}
              </Button>
            </div>
          </div>
        ) : (
          // 🔴 **ALWAYS a footer, and Close is ALWAYS its last child** (panel 2 · 7). U0 renders a
          // full-width outline Close when no footer is passed, so a conditional footer made the slot
          // swap Close for an outline "Use as typed" at the same thumb position two keystrokes apart —
          // and that button mints a household movement with no in-app undo until V1-9b.
          <div className="flex flex-col gap-2">
            {offersTyped ? (
              <>
                <Button
                  type="button"
                  // Quiet with candidates above, loud with none (UX2 B1). `someWords` counts as
                  // candidates (panel 2 · 8): UX3 6 exists to steer toward them; so does `near` (P5).
                  variant={hasCandidates ? 'ghost' : 'outline'}
                  size="lg"
                  aria-disabled={typedNameIssue !== null}
                  aria-describedby={TYPED_HINT_ID}
                  onClick={() => {
                    // focusable but inert, with the reason in the hint
                    if (typedNameIssue || existingOnly) return;
                    onPick({ kind: 'typed', name: deferredTrimmed });
                    onOpenChange(false);
                  }}
                  // `button.tsx` is `whitespace-nowrap`; a long typed name must wrap, not clip.
                  // ⚠️ **`aria-disabled:` styles, because `Button` only styles `disabled:`.** Round 1
                  // chose `aria-disabled` so a keyboard user could REACH the reason, not so a sighted
                  // user would lose the inert cue — without these the button looks live, the tap does
                  // nothing, and the only signal is a `text-xs` line underneath.
                  className="h-auto min-h-11 w-full whitespace-normal wrap-anywhere text-base aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                >
                  {COPY.asTyped(deferredTrimmed)}
                </Button>
                {/* `wrap-anywhere`: the hint quotes the typed name, up to MOVEMENT_NAME_MAX with no
                    space, and must wrap at 360px as the button above it does. */}
                <p id={TYPED_HINT_ID} className="text-muted-foreground text-sm wrap-anywhere">
                  {typedNameIssue ??
                    (similar
                      ? similarOutside
                        ? COPY.asTypedHintOutside(similar.name, deferredTrimmed)
                        : COPY.asTypedHintNear(similar.name, deferredTrimmed)
                      : COPY.asTypedHint(deferredTrimmed))}
                </p>
              </>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full text-base"
              onClick={() => onOpenChange(false)}
            >
              {SHEET_COPY.close}
            </Button>
          </div>
        )
      }
    >
      {multiple?.takeover ? (
        multiple.takeover.body
      ) : panelOpen && panelCounts ? (
        <FilterPanelBody
          filters={filters}
          counts={panelCounts}
          equipmentOrder={equipmentOrder}
          onChange={changeFilters}
          onBack={closePanel}
          headingRef={panelHeadingRef}
          shownBeyond={shownBeyond}
        />
      ) : (
        <>
          {multiple ? (
            <CreateTop
              multiple={multiple}
              typed={deferredTrimmed}
              offersTyped={offersTyped}
              issue={typedNameIssue}
              loud={!hasCandidates}
              noMatch={deferredTrimmed !== '' && !hasCandidates}
              // Never a ticked row: tapping it would untick what the person meant to keep.
              similar={
                offersTyped && similar && !selectedSet.has(similar.publicId)
                  ? { name: similar.name, outside: similarOutside }
                  : undefined
              }
            />
          ) : null}
          {filtersOn > 0 ? (
            <ListLine text={COPY.filtersOnLine(filtersOn)}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => clearFilters('list')}
                className="shrink-0 text-base"
              >
                {COPY.clearFilters}
              </Button>
            </ListLine>
          ) : null}
          {deferredTrimmed === '' && filtersOn > 0 ? (
            filteredBrowse
          ) : filtersOn > 0 ? (
            // Under a query with a filter on (P8 to P10): the hits first with no heading, the
            // filtered matches, the custom items set apart, then the near misses and some-words.
            <>
              {hitCount > 0 ? (
                <div className="mb-4">
                  <OptionList
                    rows={rowsFrom(matches.slice(0, hitCount))}
                    mode={mode}
                    scope={`${headingId}-hits`}
                  />
                </div>
              ) : null}
              <Section
                mode={mode}
                id={`${headingId}-matches`}
                heading={hitCount > 0 ? COPY.moreMatches : COPY.matches}
                rows={rowsFrom(matches.slice(hitCount))}
              />
              <Section
                mode={mode}
                id={`${headingId}-custom`}
                heading={COPY.householdNotFiltered}
                rows={rowsFrom(custom)}
              />
              <Section
                mode={mode}
                id={`${headingId}-near`}
                heading={COPY.near}
                rows={rowsFrom(near)}
              />
              <Section
                mode={mode}
                id={`${headingId}-some`}
                heading={COPY.someWords}
                rows={rowsFrom(someWords)}
              />
              {result.outsideFilters > 0 ? (
                <ListLine
                  text={COPY.outsideLine(result.outsideFilters, deferredTrimmed, shown > 0)}
                >
                  {/* Its own Clear filters: after a scroll, the line at the top is out of reach. */}
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => clearFilters('list')}
                    className="shrink-0 text-base"
                  >
                    {COPY.clearFilters}
                  </Button>
                </ListLine>
              ) : null}
              {/* No match at all: the list beneath is the filtered one, never the whole (P10). With
                  matches the filters hide, it is not shown: a kid reads it as results for the query
                  (the accepted prototype shows it only when nothing matched). */}
              {shown === 0 && result.outsideFilters === 0 ? (
                <>
                  {/* As below: `existingOnly` says on screen that nothing matched (R2). */}
                  {existingOnly ? <ListLine text={COPY.statusNoMatches} /> : null}
                  {filteredBrowse}
                </>
              ) : null}
            </>
          ) : deferredTrimmed === '' ? (
            // P12's order: Your custom items, Recent, Today's program, All movements.
            <>
              {customGroup}
              {data.recentIds && data.recentIds.length > 0 ? (
                <Section
                  mode={mode}
                  id={`${headingId}-recent`}
                  heading={COPY.recent}
                  rows={rowsFrom(resolveOptions(data.recentIds, byId))}
                />
              ) : null}
              {programOptions.length > 0 ? (
                <Group
                  id={`${headingId}-${BROWSE_KEY.program}`}
                  level={3}
                  landmark
                  label={programAllOnForm ? COPY.todaysProgramAllOnForm : COPY.todaysProgram}
                  open={isGroupOpen(BROWSE_KEY.program)}
                  onToggle={() => toggleGroup(BROWSE_KEY.program)}
                >
                  <OptionList
                    rows={rowsFrom(programOptions)}
                    mode={mode}
                    scope={`${headingId}-${BROWSE_KEY.program}`}
                  />
                </Group>
              ) : null}
              {browse}
            </>
          ) : matches.length > 0 ? (
            <Section
              mode={mode}
              id={`${headingId}-matches`}
              heading={COPY.matches}
              rows={rowsFrom(matches)}
            />
          ) : near.length > 0 || someWords.length > 0 ? (
            // "Did you mean" first, then some-words (P5); each section omits itself when empty.
            <>
              <Section
                mode={mode}
                id={`${headingId}-near`}
                heading={COPY.near}
                rows={rowsFrom(near)}
              />
              <Section
                mode={mode}
                id={`${headingId}-some`}
                heading={COPY.someWords}
                rows={rowsFrom(someWords)}
              />
            </>
          ) : (
            // No matches at all: All movements stays reachable under the "No matches" status, so the
            // sheet is never a dead end. No custom section: the search already looked there.
            // ⚠️ The status is read aloud only. Elsewhere "Use as typed" is the visible sign that
            // nothing matched; `existingOnly` has none, so it says so on screen (R2, UX P1-1).
            <>
              {existingOnly ? <ListLine text={COPY.statusNoMatches} /> : null}
              {browse}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

/**
 * Multi mode's create control, at the TOP of the body (FAM-1 step 9): with the keyboard up the
 * footer scrolls to the end of a long list, so a create button there is about 110 rows away. Quiet
 * with candidates, loud with none (UX2 B1); withheld when the text already names a movement (an exact name or alias, or what its
 * short forms spell), where the status says
 * what is already listed; a plain "+ New item" when the query is empty. Never fired from Enter.
 */
function CreateTop({
  multiple,
  typed,
  offersTyped,
  issue,
  loud,
  noMatch,
  similar,
}: {
  multiple: MultiPick;
  typed: string;
  offersTyped: boolean;
  issue: string | null;
  loud: boolean;
  noMatch: boolean;
  /**
   * The closest similar name, while one is listed. The button sits above the list (the
   * maintainer's placement, 2026-11-16) and carries the person's own spelling, so its hint names
   * the movement they may mean, for sight and for a screen reader alike (UX panel, B1).
   */
  similar?: { name: string; outside: boolean };
}) {
  if (typed !== '' && !offersTyped) return null;
  const hint =
    issue ??
    (noMatch
      ? multiple.noMatchHint
      : similar
        ? similar.outside
          ? COPY.similarOutside(similar.name)
          : COPY.similarListed(similar.name, 'below')
        : null);
  return (
    <div className="mb-4 flex flex-col gap-1">
      <Button
        id={PICKER_CREATE_ID}
        type="button"
        // The plain "+ New item" is a button that looks like one (the prototype's), and so is the
        // only path when nothing matches; with candidates above, it is quiet.
        variant={typed === '' || loud ? 'outline' : 'ghost'}
        size="lg"
        aria-disabled={issue !== null || undefined}
        aria-describedby={
          [hint ? TYPED_HINT_ID : null, multiple.createDescribedBy ?? null]
            .filter(Boolean)
            .join(' ') || undefined
        }
        onClick={() => {
          if (issue) return;
          multiple.onCreate(typed);
        }}
        // The caller's Cancel moves focus here.
        onKeyDown={ignoreHeldEnter}
        className="h-auto min-h-11 w-full justify-start whitespace-normal wrap-anywhere text-base aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      >
        {multiple.createLabel(typed)}
      </Button>
      {hint ? (
        <p id={TYPED_HINT_ID} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A line in the list with an optional control beside it: the filters-on line (panel row 10) and
 * the counts outside the filters (P10). Plain text: the sheet's one region says the count.
 */
function ListLine({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      {/* `wrap-anywhere`: the outside line quotes the query, which may have no space. */}
      <p className="text-sm font-medium wrap-anywhere">{text}</p>
      {children}
    </div>
  );
}

/** A heading level a section can sit at; "How to"'s heading is one below its section's. */
type HeadingLevel = 3 | 4 | 5 | 6;

/**
 * A section's rows. `scope` is the section's id: it keys each row's "How to" (one per row on screen).
 * `howToLevel` is the level of a row's "How to" heading: one below the heading the rows sit under.
 */
function OptionList({
  rows,
  mode,
  scope,
  howToLevel = 4,
  className,
}: {
  rows: Row[];
  mode: RowMode;
  scope: string;
  howToLevel?: HeadingLevel;
  className?: string;
}) {
  return (
    // `@container`: a row stacks "How to" under the name when the list is narrower than `@xs`
    // (20rem, against the ROOT font size): any text enlargement on a 360px phone, or a zoomed page
    // (WCAG 1.4.4). See `OptionRow`.
    <ul className={cn('@container flex flex-col gap-1', className)}>
      {rows.map(({ option, tag }) => (
        <OptionRow
          key={option.publicId}
          option={option}
          tag={tag}
          mode={mode}
          rowKey={`${scope}:${option.publicId}`}
          howToLevel={howToLevel}
        />
      ))}
    </ul>
  );
}

/**
 * One option, in either mode (CAT-3 P13, P14, P16). The pick control holds the name, the
 * supervision label and the second line; "How to" sits beside it, and its steps open under the row.
 *
 * - **Multi:** a `button role="checkbox"` with the box on the LEFT (the accepted prototype's), so
 *   ticks line up whether or not a row has "How to", and no thumb aimed at the box lands on it
 *   (UX panel, B2). A ticked row is outlined, never filled: muted text on the accent fill was under AA
 *   when this was written (4.34:1, 4.64:1 since `--muted-foreground` moved to L 0.54); the outline
 *   stays as a choice.
 * - **Single:** a button, `aria-current` on the card's movement. Hover outlines it too, as the ticked
 *   row is, now that the row has a muted second line.
 * - The tag joins the second line: three lines and a tag line left under two rows on a phone with
 *   the keyboard up (UX panel, B2).
 * - With a loader, a row without steps keeps the "How to" column empty (the prototype's spacer), so
 *   the rows' outlines end at one edge and names wrap at one width.
 * - 🔴 **Below `@xs` of its list, "How to" drops under the name** (`@max-xs:flex-col`) and the
 *   spacer goes. At 360px and 100% text the list is 328px, so the row is one line and the name
 *   column keeps 194px in multi mode. At 200% text everything here scales: side by side the name
 *   column would be about 30px, a letter per line; stacked it is about 174px (296px list). On a
 *   page zoomed to 195 CSS px it is about 101px (163px list) instead of a few letters.
 * - **The threshold moves with the text**, because `@xs` is 20rem and rem resolves against the
 *   root: measured, a row stacks from about 103% text at 360px, 112% at 390px and 118% at 412px.
 *   So it is any text enlargement on a 360px phone, which is the right trigger: a px threshold
 *   would keep the row side by side at 110% text, where the name column has already shrunk.
 */
function OptionRow({
  option,
  tag,
  mode,
  rowKey,
  howToLevel,
}: {
  option: MovementOptionDTO;
  tag: string | null;
  mode: RowMode;
  rowKey: string;
  howToLevel: HeadingLevel;
}) {
  const howButton = useRef<HTMLButtonElement>(null);
  const supervision = supervisionOf(option);
  const hasHowTo = mode.howTo !== null && hasLibraryData(option) && option.hasInstructions;
  const howState = hasHowTo && mode.howTo?.openKey === rowKey ? mode.howTo.state : null;
  const howId = `how-to-${rowKey}`;
  const checked = mode.kind === 'multi' && mode.selected.has(option.publicId);
  // The row's accessible name reads its parts apart, "Pull-Up, Learn with a coach present, Reps ·
  // Pull-up bar": stacked spans carry no space between them, so the name ran "Pull-UpLearn with…".
  const pause = <span className="sr-only">{', '}</span>;
  const text = (
    <span className="flex min-w-0 flex-col">
      <span className="text-base wrap-anywhere">{option.name}</span>
      {supervision ? (
        <>
          {pause}
          {/* Full contrast in every row state (the prototype's `.sup`; P0 left the contrast owed). */}
          <span className="text-foreground text-sm font-medium">
            {SUPERVISION_LABELS[supervision]}
          </span>
        </>
      ) : null}
      {pause}
      <span className="text-muted-foreground text-sm wrap-anywhere">
        {rowMeta(option)}
        {tag ? (
          <>
            {COPY.separator}
            {/*
              ⚠️ `aria-current` on a single row already announces it, so the VISIBLE `current` tag
              is hidden from assistive tech: otherwise the row reads "current, current".
            */}
            <span data-row-tag aria-hidden={tag === COPY.tagCurrent || undefined}>
              {tag}
            </span>
          </>
        ) : null}
      </span>
    </span>
  );
  return (
    <li>
      <div className="flex items-stretch gap-1 @max-xs:flex-col">
        {mode.kind === 'multi' ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            {...{ [OPTION_ID_ATTR]: option.publicId }}
            onClick={() => mode.onPick(option)}
            onKeyDown={ignoreHeldEnter}
            className="focus-visible:ring-ring hover:border-border aria-checked:border-foreground grid min-h-12 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-left outline-none focus-visible:ring-3"
          >
            <span
              aria-hidden
              className={cn(
                'border-muted-foreground flex size-6 items-center justify-center rounded border text-sm',
                checked && 'border-primary bg-primary text-primary-foreground',
              )}
            >
              {checked ? '✓' : ''}
            </span>
            {text}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => mode.onPick(option)}
            // `aria-current` marks the card's movement; `min-h-12` is the ≥44px tap target.
            aria-current={option.publicId === mode.currentId ? true : undefined}
            className="focus-visible:ring-ring hover:border-border min-h-12 min-w-0 flex-1 rounded-lg border border-transparent px-3 py-2 text-left outline-none focus-visible:ring-3"
          >
            {text}
          </button>
        )}
        {hasHowTo ? (
          <button
            ref={howButton}
            type="button"
            aria-label={COPY.howToFor(option.name)}
            aria-expanded={howState !== null}
            // Only while open: a reference to an element that is not there points at nothing.
            aria-controls={howState ? howId : undefined}
            onClick={() => mode.howTo?.toggle(rowKey, option)}
            // Hide and Try again move focus here.
            onKeyDown={ignoreHeldEnter}
            // Looks like its own button beside the pick target (the prototype's): underlined, medium,
            // and a divider at 3:1, so a thumb can tell where the row ends.
            className="focus-visible:ring-ring hover:bg-muted border-muted-foreground/60 min-h-11 w-17 shrink-0 rounded-lg border-l px-2 text-sm font-medium underline underline-offset-3 outline-none focus-visible:ring-3 @max-xs:self-start"
          >
            {COPY.howTo}
          </button>
        ) : mode.howTo !== null ? (
          <span aria-hidden className="w-17 shrink-0 @max-xs:hidden" />
        ) : null}
      </div>
      {howState && mode.howTo ? (
        <HowToSteps
          id={howId}
          level={howToLevel}
          option={option}
          state={howState}
          // Focus first, then change: Try again and Hide are inside what they replace (UX panel).
          onRetry={() => {
            howButton.current?.focus();
            mode.howTo?.retry(rowKey, option);
          }}
          onHide={() => {
            howButton.current?.focus();
            mode.howTo?.hide();
          }}
        />
      ) : null}
    </li>
  );
}

/**
 * The open "How to" (CAT-3 P16, K17): a named region with the name as its heading, **the
 * supervision label first** whenever the movement has one (from the option, so a loader that leaves
 * it out cannot drop it), then the steps. All text at full contrast on the `bg-muted` box: steps are
 * must-read, though muted text there passes AA since L 0.54 (4.64:1).
 */
function HowToSteps({
  id,
  level,
  option,
  state,
  onRetry,
  onHide,
}: {
  id: string;
  /** One below the heading its row sits under: `h4` under a section, `h6` under a family. */
  level: HeadingLevel;
  option: MovementOptionDTO;
  state: HowToState;
  onRetry: () => void;
  onHide: () => void;
}) {
  const supervision =
    supervisionOf(option) ?? (state.status === 'ready' ? state.steps.supervision : null);
  const steps =
    state.status === 'ready'
      ? state.steps.instructions
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : [];
  const titleId = `${id}-title`;
  const Title = `h${level}` as const;
  return (
    <div
      id={id}
      role="region"
      aria-labelledby={titleId}
      aria-busy={state.status === 'loading' || undefined}
      className="bg-muted text-foreground mt-1 flex flex-col gap-2 rounded-lg p-3 text-sm"
    >
      <Title id={titleId} className="font-semibold">
        {COPY.howToFor(option.name)}
      </Title>
      {supervision ? <p className="font-medium">{SUPERVISION_LABELS[supervision]}</p> : null}
      {state.status === 'loading' ? <p>{COPY.howToLoading}</p> : null}
      {state.status === 'none' || (state.status === 'ready' && steps.length === 0) ? (
        <p>{COPY.howToNone}</p>
      ) : null}
      {state.status === 'failed' ? (
        <>
          <p>{COPY.howToFailed}</p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="self-start"
            onClick={onRetry}
          >
            {COPY.howToRetry}
          </Button>
        </>
      ) : null}
      {steps.length > 0 ? (
        <ol className="list-decimal pl-5">
          {steps.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      ) : null}
      {/* Outline, not ghost: a ghost's hover fill is the box's own colour, so it read as text. */}
      <Button type="button" variant="outline" size="lg" className="self-start" onClick={onHide}>
        {COPY.howToHide}
      </Button>
    </div>
  );
}

/**
 * One labelled section of the list. **Module scope, not nested in `MovementPicker`** — a component
 * defined inside another is a new type on every render, which remounts its whole subtree and loses
 * focus; this repo's lint refuses it ("Cannot create components during render").
 */
function Section({
  id,
  heading,
  rows,
  mode,
}: {
  id: string;
  heading: string;
  rows: Row[];
  mode: RowMode;
}) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mb-4">
      <h3 id={id} className="text-muted-foreground mb-1 text-sm font-semibold">
        {heading}
      </h3>
      <OptionList rows={rows} mode={mode} scope={id} />
    </section>
  );
}

/**
 * One group of the list that a person opens and closes (CAT-3 B3): "Your custom items", Today's
 * program, All movements (or what fits the filters), a kind and a family.
 * The picker's one disclosure. **The APG disclosure: a button inside
 * its heading, not `<details>`.** React controls it fully, so the open state is the picker's one
 * model and never a DOM attribute React and the browser disagree on (a `toggle` event also fires on
 * a programmatic open, and a heading inside `<summary>` is not reliably exposed on iOS VoiceOver).
 *
 * - **A closed group renders nothing**: Tab walks kind, family, then rows, never hundreds of rows.
 * - **`landmark`** for the top sections only: a region per kind and family floods a screen
 *   reader's landmark list. A kind and a family are a plain `div`.
 * - **The indent is the button's.** Rows step in `ml-3` only from 400px (`min-[400px]:ml-3`): at
 *   360px the name column keeps 194px in multi mode with "How to", and every pixel of indent is
 *   taken from it (at 200% text, or on a page zoomed to 195 CSS px, the row stacks "How to" under
 *   the name: `OptionRow`). The label is `min-w-0 flex-1`, so a long family wraps inside the tap
 *   target and its count never sits alone on a line (about 128px for the label at 200% text).
 * - **The count is said once**: visibly "· 12", hidden; to a screen reader ", 12 movements", the
 *   same words as a filter choice's name (`choiceName`).
 * - **The focus ring is inset**, so the sheet's scroll container cannot clip it at the edges.
 */
function Group({
  id,
  level,
  label,
  count,
  open,
  onToggle,
  landmark = false,
  indent,
  children,
}: {
  /** The heading's id; the body's is `${id}-body`. */
  id: string;
  level: 3 | 4 | 5;
  label: string;
  /** Shown after the label; Today's program has none, as before it moved onto `Group`. */
  count?: number;
  open: boolean;
  onToggle: () => void;
  landmark?: boolean;
  indent?: 'kind' | 'family';
  children: ReactNode;
}) {
  const Heading = `h${level}` as const;
  const bodyId = `${id}-body`;
  const inner = (
    <>
      <Heading
        id={id}
        className={cn(
          'text-sm',
          level === 3 ? 'text-muted-foreground font-semibold' : 'text-foreground',
          level === 4 && 'font-semibold',
          level === 5 && 'font-medium',
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          // Only while open: a reference to an element that is not there points at nothing.
          aria-controls={open ? bodyId : undefined}
          onClick={onToggle}
          onKeyDown={ignoreHeldEnter}
          className={cn(
            'focus-visible:ring-ring hover:bg-muted flex min-h-11 w-full items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-inset [--forced-focus-offset:-3px]',
            indent === 'kind' && 'pl-3',
            indent === 'family' && 'pl-6',
          )}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              'size-4 shrink-0 transition-transform motion-reduce:transition-none',
              open && 'rotate-90',
            )}
          />
          <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
          {count === undefined ? null : (
            <>
              <span aria-hidden className="shrink-0 pr-2 tabular-nums">
                {COPY.separator.trimStart()}
                {count}
              </span>
              <span className="sr-only">
                {COPY.choiceJoin}
                {movementCount(count)}
              </span>
            </>
          )}
        </button>
      </Heading>
      {open ? (
        <div id={bodyId} className="mt-1">
          {children}
        </div>
      ) : null}
    </>
  );
  return landmark ? (
    <section aria-labelledby={id} className="mb-4">
      {inner}
    </section>
  ) : (
    <div className="mb-1">{inner}</div>
  );
}

/**
 * "All movements" (CAT-3 P12): the kinds in `BROWSE_KINDS`' order, each with its families (biggest
 * first) or, for a kind in `BROWSE_FLAT_KINDS`, its rows by name. Any `unread` library row comes
 * first, unheaded, before the kinds, and is counted. Under a filter it is "Movements that fit your
 * filters", the same tree over the rows that fit (P12): `browseTree` drops an empty kind or family,
 * and an `unread` row is drawn OUTSIDE this group (`filteredBrowse`), since a filter cannot judge it
 * and the group's count is what fits. It draws `browseView`'s tree and decides nothing about it.
 * Module scope, as `Section` is.
 *
 * Headings: All movements `h3`, a kind `h4`, a family `h5`, so no level is
 * skipped and a screen reader can jump between kinds and between families.
 */
function Browse({
  view,
  headingId,
  isOpen,
  onToggle,
  rowsFrom,
  mode,
}: {
  view: BrowseView;
  headingId: string;
  isOpen: (key: BrowseKey) => boolean;
  onToggle: (key: BrowseKey) => void;
  rowsFrom: (options: readonly MovementOptionDTO[]) => Row[];
  mode: RowMode;
}) {
  if (view.total === 0) return null;
  return (
    <Group
      id={`${headingId}-${BROWSE_KEY.all}`}
      level={3}
      landmark
      label={view.filtered ? COPY.fitHeading : COPY.allMovements}
      count={view.total}
      open={isOpen(BROWSE_KEY.all)}
      onToggle={() => onToggle(BROWSE_KEY.all)}
    >
      {/* Library rows this screen has not read whole (`UnreadLibraryRow`) have no kind: they sit
          first in All movements, before any kind's heading, so they never read as part of one and
          every listed row is reachable by browsing (invariant 11) until the next read files them. */}
      {view.unread.length > 0 && !view.filtered ? (
        <OptionList
          rows={rowsFrom(view.unread)}
          mode={mode}
          scope={`${headingId}-${BROWSE_KEY.all}`}
          howToLevel={4}
          className="min-[400px]:ml-3"
        />
      ) : null}
      {view.tree.map(({ kind, count, families }) => {
        const key = kindKey(kind);
        const id = `${headingId}-${kind}`;
        return (
          <Group
            key={key}
            id={id}
            level={4}
            indent="kind"
            label={MODALITY_LABELS[kind]}
            count={count}
            open={isOpen(key)}
            onToggle={() => onToggle(key)}
          >
            {families.map(({ family, label, options }) => {
              if (family === null || label === null) {
                // A kind with no family level (K27): its rows straight under it, by name.
                return (
                  <OptionList
                    key={key}
                    rows={rowsFrom(options)}
                    mode={mode}
                    scope={id}
                    howToLevel={5}
                    className="min-[400px]:ml-3"
                  />
                );
              }
              const childKey = familyKey(kind, family);
              const childId = `${headingId}-${familyIdPart(kind, family)}`;
              return (
                <Group
                  key={childKey}
                  id={childId}
                  level={5}
                  indent="family"
                  label={label}
                  count={options.length}
                  open={isOpen(childKey)}
                  onToggle={() => onToggle(childKey)}
                >
                  <OptionList
                    rows={rowsFrom(options)}
                    mode={mode}
                    scope={childId}
                    howToLevel={6}
                    className="min-[400px]:ml-3"
                  />
                </Group>
              );
            })}
          </Group>
        );
      })}
    </Group>
  );
}
