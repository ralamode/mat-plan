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
 *   household, a kept copy) is not a target and never refuses;
 * - the household being restored has its own target line, in state `reversing` (authorised, not yet
 *   done); the operator marks it `reversed` only after the restore's commit is read back;
 * - any other target line naming an id the restore would bring back refuses, unless it is `reversed`;
 * - the source the restore reads names an endpoint label written on the household's own entry.
 *
 * **Fail closed on the text.** A line that looks like a `target:` or `source:` line but does not
 * parse exactly refuses, so a typo never turns a deletion into a non-target. An entry with no target
 * line, or with two, refuses: entries are found by their heading, not by their prose, so an entry
 * whose target line was lost is still seen. A UUID-shaped token that is not canonical (upper case,
 * no dashes, dashes misplaced) refuses wherever it is.
 *
 * 🔴 **No value leaves through a refusal.** `LedgerRefusal` is a `CorrectionRefusal`, so its message
 * passes `redactedFailure` unchanged and is printed as it is. Every message names line numbers,
 * entry numbers, grains and states only: never an id, a label or a line's text. The ledger is
 * personal data (runbooks.md → "The deletion ledger"), and the runner's output is pasted into PRs.
 *
 * ⚠️ **The entry heading is erasure's to fix** (`OPS-3` PR 2, which writes the ledger's format into
 * runbooks.md). `LEDGER_ENTRY_HEADING` holds this module's working form until PR 2 lands; this PR
 * does not merge before it, and takes PR 2's exact heading, grains and source-label shape when it
 * does.
 */
import { uuidSchema } from '@mat-plan/shared';

import { CorrectionRefusal } from '../corrections/redact';

/** The line that opens one ledger entry. Working form until `OPS-3` PR 2 defines it (module docblock). */
export const LEDGER_ENTRY_HEADING = '### Ledger entry';

/** The grains a target line may name: the household, athlete and item sections' targets. */
export const LEDGER_GRAINS = ['household', 'athlete', 'program', 'workout', 'item'] as const;
export type LedgerGrain = (typeof LEDGER_GRAINS)[number];

/**
 * A target's state (plan § 4). `reversing`: a restore is authorised and not yet read back.
 * `reversed`: the restore committed and a dry run since refused "already present".
 */
export const LEDGER_STATES = ['removed', 'renamed', 'pending', 'reversing', 'reversed'] as const;
export type LedgerState = (typeof LEDGER_STATES)[number];

/** A refusal raised on the ledger. Its message names positions, grains and states only (module docblock). */
export class LedgerRefusal extends CorrectionRefusal {
  constructor(message: string) {
    super(`ledger: ${message}`);
    this.name = 'LedgerRefusal';
  }
}

export type LedgerTarget = {
  grain: LedgerGrain;
  /** The target's public id, canonical (lower case, dashed). */
  id: string;
  state: LedgerState;
  /** 1-based line number in the ledger text. */
  line: number;
};

export type LedgerEntry = {
  /** 1-based, in file order. */
  number: number;
  /** The heading's 1-based line number. */
  line: number;
  target: LedgerTarget;
  /** Endpoint labels from this entry's `source:` lines, in order. */
  sources: string[];
  /** Every other canonical UUID the entry mentions, with its line: reported, never refused. */
  mentions: { id: string; line: number }[];
};

export type Ledger = { entries: LedgerEntry[] };

/**
 * Canonical: the repo's one uuid validator (`@mat-plan/shared`'s `uuidSchema`, which folds case)
 * accepts it and hands back the same text, so it is lower case and dashed.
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

const GRAIN_ALT = LEDGER_GRAINS.join('|');
const STATE_ALT = LEDGER_STATES.join('|');
/** The id field is any one word here, and must then be a canonical id (`isCanonicalId`). */
const TARGET_LINE = new RegExp(`^target: (${GRAIN_ALT}) (\\S+) (${STATE_ALT})$`);

/**
 * A Neon endpoint label as the console shows it (`ep-<words>-<digits>`), lower case. ⚠️ Working form
 * until `OPS-3` PR 2 writes the `source:` line's shape; the runner's own source URL is checked against
 * the same shape.
 */
const ENDPOINT_LABEL = /^ep-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SOURCE_LINE = /^source: (\S+)$/;

/**
 * The line's text with markdown furniture removed (emphasis and backticks anywhere, leading list
 * bullets and quote marks), lower-cased. Used only to decide whether a line claims to be a `target:` or `source:`
 * line; the parse itself is exact, so `- target: …` or `**target**: …` claims and refuses.
 */
function claimKey(trimmed: string): string {
  return trimmed
    .replace(/[*_`]/g, '')
    .replace(/^[\s\-+>]+/, '')
    .toLowerCase();
}

/**
 * Which lines claim to be a target or source line, and so must parse exactly or refuse.
 *
 * ⚠️ **Narrower than the plan's wording** ("starts with `target`"): the runbook's ledger already has
 * a "Target host" field, which that wording would refuse in every entry. A line claims to be a target
 * line when `target` (or `targets`) is followed by a colon, or by a grain: `Target :`, `target:x`,
 * `- target: …` and `target household …` all claim and refuse; `Target host: …` does not claim.
 */
const TARGET_CLAIM = new RegExp(`^targets?\\s*(?::|(?:${LEDGER_GRAINS.join('|')})\\b)`);
const SOURCE_CLAIM = /^sources?\s*(?::|ep-)/;

/** A heading that names a ledger entry, at any level or case: it must be `LEDGER_ENTRY_HEADING` exactly. */
const HEADING_CLAIM = /^#+\s*ledger\s+entry\b/i;

/**
 * Split the ledger's text into entries and parse each. Refuses, by line or entry number:
 * a non-canonical UUID-shaped token anywhere; a `target`/`source` line outside an entry; a line that
 * claims to be one and does not parse exactly; an entry heading in the wrong case; an entry with no
 * target line or with two; an empty ledger.
 */
export function parseLedger(text: string): Ledger {
  const lines = text.split(/\r?\n/);
  const entries: (Omit<LedgerEntry, 'target'> & { targets: LedgerTarget[] })[] = [];

  lines.forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();

    for (const token of trimmed.match(TOKEN) ?? []) {
      if (isUuidShaped(token) && !isCanonicalId(token)) {
        throw new LedgerRefusal(
          `line ${line} holds an id that is not canonical (lower case, dashed)`,
        );
      }
    }

    if (trimmed === LEDGER_ENTRY_HEADING || trimmed.startsWith(`${LEDGER_ENTRY_HEADING} `)) {
      entries.push({ number: entries.length + 1, line, targets: [], sources: [], mentions: [] });
      return;
    }
    if (HEADING_CLAIM.test(trimmed)) {
      throw new LedgerRefusal(`line ${line} is an entry heading not written exactly`);
    }

    const key = claimKey(trimmed);
    const current = entries.at(-1);
    if (TARGET_CLAIM.test(key)) {
      const m = TARGET_LINE.exec(trimmed);
      if (!m || !isCanonicalId(m[2]!))
        throw new LedgerRefusal(`line ${line} starts like a target line but does not parse`);
      if (!current) throw new LedgerRefusal(`line ${line} is a target line before the first entry`);
      current.targets.push({
        grain: m[1] as LedgerGrain,
        id: m[2]!,
        state: m[3] as LedgerState,
        line,
      });
      return;
    }
    if (SOURCE_CLAIM.test(key)) {
      const m = SOURCE_LINE.exec(trimmed);
      if (!m || !ENDPOINT_LABEL.test(m[1]!)) {
        throw new LedgerRefusal(`line ${line} starts like a source line but does not parse`);
      }
      if (!current) throw new LedgerRefusal(`line ${line} is a source line before the first entry`);
      current.sources.push(m[1]!);
      return;
    }
    if (!current) return;
    for (const token of trimmed.match(TOKEN) ?? []) {
      if (isUuidShaped(token) && isCanonicalId(token)) current.mentions.push({ id: token, line });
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

/**
 * Lower-case hex with no dashes: how ids are compared (plan § 4, "matching is by hex"). The id is
 * parsed by `uuidSchema` first, so any case is the same id and anything else refuses.
 */
export function idHex(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new LedgerRefusal('an id given to the check is not a UUID');
  return parsed.data.replaceAll('-', '');
}

declare const CLEARED: unique symbol;

/**
 * The ledger's consent to one restore. **Only `clearRestore` constructs one**: the brand is a type-only
 * symbol, so outside a deliberate cast a function that takes it cannot be called on a household the
 * ledger has not cleared: the copy core takes it once this PR and `OPS-3` PR 3 are both on `main`
 * (Tech-Debt (Beta 1), "The restore's copy runs with no ledger evidence…", item 1).
 */
export type LedgerClearance = {
  readonly [CLEARED]: true;
  /** The household's canonical public id. */
  readonly household: string;
  /** The endpoint label the restore reads, as written on the household's entry. */
  readonly source: string;
  /** The household's `reversing` entry. */
  readonly entry: number;
  /** Mentions of an extract id outside any target line: entry and line, for the dry run's report. */
  readonly mentions: readonly { entry: number; line: number }[];
};

export type RestoreRequest = {
  /** The household's public id, as the operator gave it. */
  household: string;
  /** Every public id the extract would bring back, the household's own included. */
  extractIds: Iterable<string>;
  /** The endpoint label of the branch the restore reads. */
  source: string;
};

/**
 * Whether the ledger allows restoring this household from this source (plan § 4). In order, it
 * refuses:
 *
 * 1. the household has no target line; a target line names it at another grain; none of its lines
 *    is `reversing`, or more than one is; a line of its own in any other state than `reversed`
 *    (an earlier deletion and restore, both settled, leave a `reversed` line and are allowed);
 * 2. any other target line naming an extract id, unless `reversed`. A `reversing` one is another,
 *    unfinished reversal, and this restore is not its read-back. `pending` and `renamed` have no
 *    override here: the runbook sends those to the maintainer;
 * 3. the source is not an endpoint label, or is not on the household's `reversing` entry.
 */
export function clearRestore(ledger: Ledger, request: RestoreRequest): LedgerClearance {
  const household = idHex(request.household);
  const extract = new Set<string>([household]);
  for (const id of request.extractIds) extract.add(idHex(id));

  const own = ledger.entries.filter((e) => idHex(e.target.id) === household);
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

  for (const other of ledger.entries) {
    if (idHex(other.target.id) === household) continue;
    if (!extract.has(idHex(other.target.id)) || other.target.state === 'reversed') continue;
    throw new LedgerRefusal(
      other.target.state === 'reversing'
        ? `entry ${other.number}: a ${other.target.grain} line in the extract is reversing; only the household's may be`
        : `entry ${other.number}: a ${other.target.grain} line in the extract is ${other.target.state}`,
    );
  }

  if (!ENDPOINT_LABEL.test(request.source)) {
    throw new LedgerRefusal('the source is not an endpoint label');
  }
  if (!entry.sources.includes(request.source)) {
    throw new LedgerRefusal(`the source is not on the household's entry (entry ${entry.number})`);
  }

  const mentions = ledger.entries.flatMap((e) =>
    e.mentions
      .filter((m) => extract.has(idHex(m.id)))
      .map((m) => ({ entry: e.number, line: m.line })),
  );
  return {
    household: entry.target.id,
    source: request.source,
    entry: entry.number,
    mentions,
  } as unknown as LedgerClearance;
}
