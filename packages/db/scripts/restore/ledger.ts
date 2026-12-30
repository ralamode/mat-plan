/**
 * `OPS-3` PR 4a: the deletion ledger, read as text, and the one check a restore must pass against it
 * ([plan](../../../../docs/plans/ops-3-restore-drill.md) → § 4 "The ledger").
 *
 * **Pure.** No database, no environment, no file system: the runner (PR 4b) reads the operator's
 * ledger file and hands its text here. Nothing in this module sends the ledger anywhere.
 *
 * **What a restore needs from the ledger.** A per-household restore must not bring back anything a
 * deletion removed, so the ledger is the authority:
 *
 * - every entry carries exactly one `target: <grain> <public_id> <state>` line, the one id the entry
 *   deleted (or renamed, or is about to reverse). Every other id an entry mentions (the requesting
 *   household, a kept copy) is not a target and never refuses (an id on the entry heading refuses:
 *   ids go on their own lines);
 * - the household being restored has its own target line, in state `reversing` (authorised, not yet
 *   done); the operator marks it `reversed` only after the restore's commit is read back;
 * - any other target line naming an id the restore would bring back refuses, in any state;
 * - the source the restore reads names an endpoint label written on the household's own entry.
 *
 * **Fail closed on the text.** Lines end at `\r\n`, `\r` or `\n`, as Markdown reads them. A line
 * holding an invisible or control character, or a code fence, refuses. A line that claims to be a
 * target or source line (`claimKey`) but does not parse exactly refuses, so a typo never turns a
 * deletion into a non-target. An entry with no target line, or with two, refuses: entries are found
 * by their heading, not by their prose, so an entry whose target line was lost is still seen. A
 * UUID-shaped token that is not canonical refuses wherever it is.
 *
 * 🔴 **No value leaves through a refusal.** `LedgerRefusal` is a `CorrectionRefusal`, so its message
 * passes `redactedFailure` unchanged and is printed as it is. Every message names line numbers,
 * entry numbers, grains and states only: never an id, a label or a line's text. ⚠️ **That is not
 * fact-free**: "an athlete line in the extract is pending" says that someone in the household has an
 * open deletion request, and an entry number approximates how many requests the ledger holds. A real
 * sitting's output stays in the operator's terminal and the ledger; only the drill's, on a household
 * holding nobody's data, goes to a PR.
 *
 * **The format is runbooks.md's** → "The deletion ledger" → "How an entry is written" (`OPS-3` PR
 * 2, #985), written for every grain: `LEDGER_ENTRY_HEADING`, `LEDGER_GRAINS`,
 * `RECORDED_ONLY_GRAINS`, `LEDGER_STATES`, `HOUSEHOLD_ONLY_STATES`, `LEDGER_PROSE_FIELDS` and `ENDPOINT_LABEL` are its forms. A change to one
 * is a change to that section, in the same PR.
 */
import { uuidSchema } from '@mat-plan/shared';

import { CorrectionRefusal } from '../corrections/redact';

/** The line that opens one ledger entry, optionally followed by a space and the request date. */
export const LEDGER_ENTRY_HEADING = '### Ledger entry';

/**
 * The grains a restore of one household brings back, so the ones whose ids it extracts and compares:
 * the household, athlete and item sections' targets.
 */
export const LEDGER_GRAINS = ['household', 'athlete', 'program', 'workout', 'item'] as const;
export type LedgerGrain = (typeof LEDGER_GRAINS)[number];

/**
 * The grains a target line may also name, and a restore of one household never brings back
 * (`MEMBER-1` D6): `member` is a `household_members` row, which that restore skips, so its line is
 * recorded for a restore of the whole database only. ⚠️ Never add one to `LEDGER_GRAINS`: the copy
 * would then look for its ids in an extract that holds none.
 */
export const RECORDED_ONLY_GRAINS = ['member'] as const;
export type RecordedOnlyGrain = (typeof RECORDED_ONLY_GRAINS)[number];

/** Every grain a target line may name. */
export type LedgerTargetGrain = LedgerGrain | RecordedOnlyGrain;

/**
 * A target's state (plan § 4). `reversing`: a restore is authorised and not yet read back.
 * `reversed`: the restore committed and a dry run since refused "already present".
 */
export const LEDGER_STATES = ['removed', 'renamed', 'pending', 'reversing', 'reversed'] as const;
export type LedgerState = (typeof LEDGER_STATES)[number];

/**
 * The states only a household's own line may hold (runbooks.md: "`reversing` and `reversed` are never
 * written on an athlete, program, workout, item or member line"). A line at any other grain holding one
 * refuses when the ledger is parsed. Before #995, `target: athlete <id> reversed` would have cleared
 * a restore of that athlete (no restore has run: the runner is not built). The other half of the
 * rule is `clearRestore`'s step 2: a household line naming any other extract id refuses too.
 */
export const HOUSEHOLD_ONLY_STATES = [
  'reversing',
  'reversed',
] as const satisfies readonly LedgerState[];
const HOUSEHOLD_ONLY: ReadonlySet<LedgerState> = new Set(HOUSEHOLD_ONLY_STATES);

/**
 * The ledger fields whose names start with `target` or `source` and are NOT target or source lines
 * (runbooks.md → "The deletion ledger": "Target host (step 3)"). Every other line whose words start
 * that way claims to be one and must parse exactly (`claimKey`). Written as `claimKey` leaves them.
 */
export const LEDGER_PROSE_FIELDS = ['target host'] as const;

/** A refusal raised on the ledger. Its message names positions, grains and states only (module docblock). */
export class LedgerRefusal extends CorrectionRefusal {
  constructor(message: string) {
    super(`ledger: ${message}`);
    this.name = 'LedgerRefusal';
  }
}

/** 🔴 Holds a public id from the ledger: never print it. */
export type LedgerTarget = {
  grain: LedgerTargetGrain;
  /** The target's public id, canonical (lower case, dashed). */
  id: string;
  state: LedgerState;
  /** 1-based line number in the ledger text. */
  line: number;
};

/** 🔴 Holds public ids and endpoint labels from the ledger, other families' included: never print it. */
export type LedgerEntry = {
  /** 1-based, in file order. */
  number: number;
  /** The heading's 1-based line number. */
  line: number;
  target: LedgerTarget;
  /** Endpoint labels from this entry's `source:` lines, in order. */
  sources: string[];
  /** Every other canonical UUID the entry mentions (never on its heading, which refuses one), with its line: reported, never refused. */
  mentions: { id: string; line: number }[];
};

/** 🔴 The whole ledger, parsed: never print it. */
export type Ledger = { entries: LedgerEntry[] };

/**
 * Canonical: the repo's one uuid validator (`@mat-plan/shared`'s `uuidSchema`, which folds case)
 * accepts it and hands back the same text, so it is a valid UUID, lower case and dashed.
 */
function isCanonicalId(token: string): boolean {
  const parsed = uuidSchema.safeParse(token);
  return parsed.success && parsed.data === token;
}

/**
 * A maximal run of letters, digits and dashes. A token is UUID-shaped when, without its dashes, it
 * is exactly 32 hex digits; a 40-digit commit hash is not, and neither is an id run into a word
 * (`branch-0190…`), which is why a target id lives only on its strictly parsed `target:` line.
 */
const TOKEN = /[0-9A-Za-z-]+/g;

function isUuidShaped(token: string): boolean {
  return /^[0-9a-fA-F]{32}$/.test(token.replaceAll('-', ''));
}

/** A line ends where Markdown ends it: a lone `\r` is a line break too, not a character inside one. */
const LINE_BREAK = /\r\n|\r|\n/;

/**
 * Characters a reader cannot see: format characters (zero-width spaces and joiners, bidi marks, the
 * soft hyphen) and every other default-ignorable code point (variation selectors, the combining
 * grapheme joiner, the Hangul fillers, which are letters), the Unicode line and paragraph
 * separators, and every control character but the tab. A line holding one refuses, so an invisible
 * character can never split or hide a word the claim check reads (round 2: `\p{Cf}` alone missed the
 * selectors and the fillers).
 */
const HIDDEN =
  /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029\u0000-\u0008\u000B-\u001F\u007F-\u009F]/u;

/** A Markdown code fence. The ledger holds none: text inside one would be read as live lines. */
const FENCE = /^(?:```|~~~)/;

/** An HTML comment opened and not closed on its line: the lines after it would be read as live. */
function opensComment(trimmed: string): boolean {
  const open = trimmed.lastIndexOf('<!--');
  return open >= 0 && !trimmed.includes('-->', open + 4);
}

const GRAIN_ALT = [...LEDGER_GRAINS, ...RECORDED_ONLY_GRAINS].join('|');
const STATE_ALT = LEDGER_STATES.join('|');
/** The id field is any one word here, and must then be a canonical id (`isCanonicalId`). */
const TARGET_LINE = new RegExp(`^target: (${GRAIN_ALT}) (\\S+) (${STATE_ALT})$`);

/**
 * A Neon endpoint label as the console shows it (`ep-<words>-<digits>`), lower case, and never a
 * pooled host's (`-pooler`): runbooks.md's `source: <endpoint label>`, the `ep-…` id alone. The
 * runner derives its source's label from the URL it connects with and passes that here.
 */
const ENDPOINT_LABEL = /^ep-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POOLER_LABEL = /-pooler$/;
const SOURCE_LINE = /^source: (\S+)$/;

/** Whether `label` is an endpoint label a `source:` line may hold (the runner checks its own). */
export function isEndpointLabel(label: string): boolean {
  return ENDPOINT_LABEL.test(label) && !POOLER_LABEL.test(label);
}

/**
 * The words a line starts with, for deciding whether it claims to be a target or source line: the
 * text NFKC-normalised (a full-width colon becomes `:`), emphasis and backticks removed anywhere,
 * everything before the first letter removed (bullets, `1.`, `|`, `>`, `<!--`), lower-cased.
 *
 * ⚠️ **Claimed by exclusion, not by shape** (round 1, which found typos the shape list missed). The
 * plan says a line "whose trimmed, lower-cased text starts with `target`" claims; this module reads
 * that through the furniture above, as a whole word (`targets` too, not `targeted`), and excludes only
 * the ledger's own prose fields (`LEDGER_PROSE_FIELDS`), which the plan's wording would refuse in
 * every entry. `source` claims the same way.
 */
function claimKey(trimmed: string): string {
  return trimmed
    .normalize('NFKC')
    .replace(/[*_`]/g, '')
    .replace(/^[^\p{L}]+/u, '')
    .toLowerCase();
}

const TARGET_CLAIM = /^targets?\b/;
const SOURCE_CLAIM = /^sources?\b/;

/**
 * A canonical id followed by a state word, wherever it is on the line: `<id> removed`. Round 2 found
 * that a misspelled keyword (`traget: athlete <id> removed`) beside a lost heading still read as
 * prose, so a target line is also recognised by what it holds, not only by how its first word is
 * spelled. A mention (`Requesting household: <id>`) holds no state word after its id.
 */
const STATE_WORDS: ReadonlySet<string> = new Set(LEDGER_STATES);

/**
 * Whether a canonical id on the line is followed, past punctuation, by a state word. Reads the whole
 * line (NFKC, lower case), not `claimKey`'s, which drops everything before the first letter and so
 * the digits an id may start with.
 */
function holdsIdThenState(trimmed: string): boolean {
  const words = trimmed
    .normalize('NFKC')
    .toLowerCase()
    .split(/[^0-9a-z-]+/)
    .filter(Boolean);
  return words.some(
    (word, i) => isUuidShaped(word) && isCanonicalId(word) && STATE_WORDS.has(words[i + 1] ?? ''),
  );
}

function claimsTarget(key: string, trimmed: string): boolean {
  if (holdsIdThenState(trimmed)) return true;
  return TARGET_CLAIM.test(key) && !LEDGER_PROSE_FIELDS.some((field) => key.startsWith(field));
}

/** The entry heading's own level (`### `): any other heading at that level refuses. */
const HEADING_LEVEL = /^#+ /.exec(LEDGER_ENTRY_HEADING)![0];

/**
 * A line that names a ledger entry, read through `claimKey` (so at any heading level, or with none,
 * in any case): it must be `LEDGER_ENTRY_HEADING` exactly.
 */
const HEADING_CLAIM = /^ledger\s*entry\b/;

/**
 * The only lines allowed above the first entry: a `#` or `##` heading (runbooks.md: "nothing but `#`
 * or `##` headings sits above the first one"). Anything else there is an entry written before the
 * format, with no heading: its ids would belong to no entry and be dropped, so it refuses.
 */
const PREAMBLE_HEADING = /^#{1,2} /;

function mentionsOn(text: string, line: number): { id: string; line: number }[] {
  return (text.match(TOKEN) ?? [])
    .filter((token) => isUuidShaped(token) && isCanonicalId(token))
    .map((id) => ({ id, line }));
}

/**
 * Split the ledger's text into entries and parse each. Refuses, by line or entry number: a line
 * holding an invisible or control character, or a code fence; a UUID-shaped token anywhere that is
 * not a canonical UUID; a `target`/`source` line outside an entry; a line that claims to be one and
 * does not parse exactly; an entry heading holding an id; a `reversing` or `reversed` line at a grain
 * other than `household`; above
 * the first entry, any line but a blank one or a `#`/`##` heading holding no id; a heading at the
 * entry's level, or naming an entry, that is not the entry heading; an entry with no target line or
 * with two; an empty ledger.
 */
export function parseLedger(text: string): Ledger {
  const lines = text.replace(/^\uFEFF/, '').split(LINE_BREAK);
  const entries: (Omit<LedgerEntry, 'target'> & { targets: LedgerTarget[] })[] = [];

  lines.forEach((raw, index) => {
    const line = index + 1;
    if (HIDDEN.test(raw)) {
      throw new LedgerRefusal(`line ${line} holds an invisible or control character`);
    }
    const trimmed = raw.trim();
    if (FENCE.test(trimmed)) {
      throw new LedgerRefusal(`line ${line} opens or closes a code block; the ledger holds none`);
    }
    if (opensComment(trimmed)) {
      throw new LedgerRefusal(`line ${line} opens a comment it does not close`);
    }

    for (const token of trimmed.match(TOKEN) ?? []) {
      if (isUuidShaped(token) && !isCanonicalId(token)) {
        throw new LedgerRefusal(
          `line ${line} holds an id that is not a canonical UUID (lower case, dashed, a valid version)`,
        );
      }
    }

    if (raw.trimEnd() === LEDGER_ENTRY_HEADING || raw.startsWith(`${LEDGER_ENTRY_HEADING} `)) {
      // The suffix is the request date (runbooks.md). An id there would be read as no line at all, so
      // a target written onto the heading (`### Ledger entry target: athlete <id> removed`) refuses.
      if (mentionsOn(trimmed.slice(LEDGER_ENTRY_HEADING.length), line).length > 0) {
        throw new LedgerRefusal(
          `line ${line} is an entry heading holding an id; ids go on their own lines`,
        );
      }
      entries.push({
        number: entries.length + 1,
        line,
        targets: [],
        sources: [],
        mentions: [],
      });
      return;
    }
    const key = claimKey(trimmed);
    if (trimmed.startsWith(HEADING_LEVEL) || HEADING_CLAIM.test(key)) {
      throw new LedgerRefusal(`line ${line} is written like the entry heading but is not it`);
    }

    // A claimed line is parsed from column 0, so an indented copy (a code block) refuses.
    const unindented = raw.trimEnd();
    const current = entries.at(-1);
    if (claimsTarget(key, trimmed)) {
      const m = TARGET_LINE.exec(unindented);
      if (!m || !isCanonicalId(m[2]!))
        throw new LedgerRefusal(`line ${line} starts like a target line but does not parse`);
      if (!current) throw new LedgerRefusal(`line ${line} is a target line before the first entry`);
      if (m[1] !== 'household' && HOUSEHOLD_ONLY.has(m[3] as LedgerState)) {
        throw new LedgerRefusal(
          `line ${line} is in state ${m[3]}; reversing and reversed are written only on the household's own line`,
        );
      }
      current.targets.push({
        grain: m[1] as LedgerTargetGrain,
        id: m[2]!,
        state: m[3] as LedgerState,
        line,
      });
      return;
    }
    if (SOURCE_CLAIM.test(key)) {
      const m = SOURCE_LINE.exec(unindented);
      if (!m || !isEndpointLabel(m[1]!)) {
        throw new LedgerRefusal(`line ${line} starts like a source line but does not parse`);
      }
      if (!current) throw new LedgerRefusal(`line ${line} is a source line before the first entry`);
      current.sources.push(m[1]!);
      return;
    }
    if (current) {
      current.mentions.push(...mentionsOn(trimmed, line));
      return;
    }
    if (trimmed === '') return;
    // Matched on the line as written: an indented heading is Markdown code, not a heading.
    if (!PREAMBLE_HEADING.test(raw) || mentionsOn(trimmed, line).length > 0) {
      throw new LedgerRefusal(
        `line ${line} is above the first entry; only a heading with no id may be`,
      );
    }
  });

  if (entries.length === 0) throw new LedgerRefusal('it holds no entry');
  return {
    entries: entries.map(({ targets, ...entry }) => {
      if (targets.length !== 1) {
        throw new LedgerRefusal(
          `entry ${entry.number} (line ${entry.line}) has ${targets.length} target lines, not 1`,
        );
      }
      return { ...entry, target: targets[0]! };
    }),
  };
}

/** A public id parsed by `uuidSchema`: canonical, whatever case it was given in. Refuses anything else. */
function canonicalId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new LedgerRefusal('an id given to the check is not a UUID');
  return parsed.data;
}

/**
 * Every public id the extract would bring back, **by grain**: all five are required, so a caller that
 * forgets programs or workouts fails to compile rather than clearing a restore that a `removed`
 * program line forbids. `household` must be exactly the household being restored.
 */
export type RestoreExtractIds = { readonly [G in LedgerGrain]: Iterable<string> };

/** 🔴 Holds the household's public ids and a label: never print it. */
export type RestoreRequest = {
  /** The household's public id, as the operator gave it. */
  household: string;
  extract: RestoreExtractIds;
  /** The endpoint label of the branch the restore reads, derived from the URL it connects with. */
  source: string;
};

/** Only this module holds it, so only `clearRestore` can construct a `LedgerClearance`. */
const ISSUE = Symbol('ledger clearance');

/**
 * The brand check, module-private: set once from the class's static block. Round 2 found that a
 * public static could be overwritten by any importer, turning `assertCleared` off for the process.
 */
let isCleared: (value: unknown) => value is LedgerClearance;

const INSPECT = Symbol.for('nodejs.util.inspect.custom');

/**
 * 🔴 **The ledger's consent to one restore; holds public ids and a label: never print it.**
 *
 * A frozen instance of a class with an ES private brand: a spread or a `JSON.parse` result is not
 * one (the brand makes the type nominal, and `assertCleared` checks it at run time), and its
 * constructor refuses any caller without this module's private symbol. It records **what was
 * checked** — the household, the source and every extract id by grain — so the copy core can refuse
 * an extract that differs from the one cleared (Tech-Debt (Beta 1), "The restore's copy runs with no
 * ledger evidence…", item 1: the copy core takes it once this PR and `OPS-3` PR 3 are both on `main`).
 */
export class LedgerClearance {
  readonly #brand = true;
  readonly household: string;
  readonly source: string;
  /** The household's `reversing` entry. */
  readonly entry: number;
  /** The extract ids the check ran against, canonical, by grain. */
  readonly extract: Readonly<Record<LedgerGrain, readonly string[]>>;
  /** Mentions of an extract id outside any target line: entry and line, for the dry run's report. */
  readonly mentions: readonly { readonly entry: number; readonly line: number }[];

  constructor(
    issue: symbol,
    fields: Pick<LedgerClearance, 'household' | 'source' | 'entry' | 'extract' | 'mentions'>,
  ) {
    if (issue !== ISSUE) throw new LedgerRefusal('a clearance was not issued by the ledger check');
    this.household = fields.household;
    this.source = fields.source;
    this.entry = fields.entry;
    this.extract = fields.extract;
    this.mentions = fields.mentions;
    Object.freeze(this);
  }

  static {
    isCleared = (value: unknown): value is LedgerClearance =>
      typeof value === 'object' && value !== null && #brand in value;
  }

  /**
   * What `JSON.stringify` and `console.log` show: the entry and a count per grain, never an id or the
   * label (round 2: the fields hold the household's whole id set).
   */
  toJSON(): { entry: number; ids: Record<LedgerGrain, number>; mentions: number } {
    return {
      entry: this.entry,
      ids: Object.fromEntries(
        LEDGER_GRAINS.map((grain) => [grain, this.extract[grain].length]),
      ) as Record<LedgerGrain, number>,
      mentions: this.mentions.length,
    };
  }

  [INSPECT](): string {
    return `LedgerClearance ${JSON.stringify(this.toJSON())}`;
  }
}

/** For the copy core: refuses anything `clearRestore` did not return. */
export function assertCleared(value: unknown): asserts value is LedgerClearance {
  if (!isCleared(value)) {
    throw new LedgerRefusal('no clearance from the ledger check was given');
  }
}

function article(word: string): 'a' | 'an' {
  return /^[aeiou]/.test(word) ? 'an' : 'a';
}

function hex(id: string): string {
  return id.replaceAll('-', '');
}

/**
 * Whether the ledger allows restoring this household from this source (plan § 4). Parses the text
 * itself, so a hand-built `Ledger` cannot stand in for the file. In order, it refuses:
 *
 * 0. the extract's household ids are not exactly the household;
 * 1. the household has no target line; a target line names it at another grain; a line of its own
 *    in a state other than `reversing` or `reversed`; none `reversing`, or more than one; a
 *    `reversed` line after the `reversing` one (an earlier deletion and restore, both settled, come
 *    first);
 * 2. any other target line naming an extract id, in any state. At athlete, program, workout or item
 *    grain the parse allows only `removed`, `renamed` and `pending`, and none has an override: the
 *    request is finished or withdrawn by its own procedure first, or the household is not restored
 *    (runbooks.md). A household line naming an extract id that is not the household's has the wrong
 *    grain (the extract holds one household id), so it refuses whatever its state: its `reversed`
 *    was once an override, which only such a wrong-grain line could reach (#995's round 1). A
 *    `member` line that names a membership is never in the extract, so it blocks nothing; one naming
 *    an extract id has the wrong grain too, and refuses rather than hide that deletion;
 * 3. the source is not an endpoint label, or is not on the household's `reversing` entry.
 */
export function clearRestore(ledgerText: string, request: RestoreRequest): LedgerClearance {
  const ledger = parseLedger(ledgerText);
  const household = canonicalId(request.household);
  // Read once: a getter could otherwise answer one value to the checks and another to the record.
  const source = request.source;

  const extract = Object.fromEntries(
    LEDGER_GRAINS.map((grain) => [
      grain,
      Object.freeze(Array.from(request.extract[grain], canonicalId)),
    ]),
  ) as Record<LedgerGrain, readonly string[]>;
  if (extract.household.length !== 1 || extract.household[0] !== household) {
    throw new LedgerRefusal("the extract's household ids are not exactly the household");
  }
  const inExtract = new Set(LEDGER_GRAINS.flatMap((grain) => extract[grain].map(hex)));

  const own = ledger.entries.filter((e) => hex(e.target.id) === hex(household));
  if (own.length === 0) throw new LedgerRefusal('the household has no target line');
  const wrongGrain = own.find((e) => e.target.grain !== 'household');
  if (wrongGrain) {
    throw new LedgerRefusal(
      `entry ${wrongGrain.number} names the household at ${wrongGrain.target.grain} grain`,
    );
  }
  const unsettled = own.find(
    (e) => e.target.state !== 'reversing' && e.target.state !== 'reversed',
  );
  if (unsettled) {
    throw new LedgerRefusal(
      `entry ${unsettled.number}: the household's line is ${unsettled.target.state}, not reversing`,
    );
  }
  const reversing = own.filter((e) => e.target.state === 'reversing');
  if (reversing.length === 0) {
    throw new LedgerRefusal(
      "the household's line is reversed already: there is nothing to restore",
    );
  }
  if (reversing.length > 1) {
    throw new LedgerRefusal(`the household has ${reversing.length} reversing lines, not 1`);
  }
  const entry = reversing[0]!;
  if (own.at(-1) !== entry) {
    throw new LedgerRefusal(
      `entry ${own.at(-1)!.number}: the household's reversed line comes after its reversing one`,
    );
  }

  for (const other of ledger.entries) {
    if (hex(other.target.id) === hex(household)) continue;
    if (!inExtract.has(hex(other.target.id))) continue;
    throw new LedgerRefusal(
      other.target.grain === 'household'
        ? `entry ${other.number}: a household line names an id in the extract that is not the household's`
        : other.target.grain === 'member'
          ? `entry ${other.number}: a member line names an id in the extract, which holds no membership`
          : `entry ${other.number}: ${article(other.target.grain)} ${other.target.grain} line in the extract is ${other.target.state}`,
    );
  }

  if (!isEndpointLabel(source)) {
    throw new LedgerRefusal('the source is not an endpoint label');
  }
  if (!entry.sources.includes(source)) {
    throw new LedgerRefusal(`the source is not on the household's entry (entry ${entry.number})`);
  }

  const mentions = ledger.entries.flatMap((e) =>
    e.mentions
      .filter((m) => inExtract.has(hex(m.id)))
      .map((m) => Object.freeze({ entry: e.number, line: m.line })),
  );
  return new LedgerClearance(ISSUE, {
    household: entry.target.id,
    source,
    entry: entry.number,
    extract: Object.freeze(extract),
    mentions: Object.freeze(mentions),
  });
}
