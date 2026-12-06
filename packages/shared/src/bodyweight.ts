import { z } from 'zod';

import { uuidSchema } from './id';
import { freeTextNoteSchema, isBlankEntry } from './text';
import { PLAIN_DECIMAL, type Unit } from './units';

/** Bodyweight is logged in lb or kg — a drift-checked subset of Unit. */
export const BODYWEIGHT_UNITS = ['lb', 'kg'] as const satisfies readonly Unit[];
export type BodyweightUnit = (typeof BODYWEIGHT_UNITS)[number];

export const DEFAULT_BODYWEIGHT_UNIT: BodyweightUnit = 'lb';

/** Narrow a stored unit (`entries.unit` is any `Unit`) to the two a weigh-in uses. */
export function isBodyweightUnit(unit: string): unit is BodyweightUnit {
  return (BODYWEIGHT_UNITS as readonly string[]).includes(unit);
}

/**
 * The time-of-day SLOT a weigh-in belongs to, stored in `entries.context` (V1-24 PR 1d, slot-ready for
 * V1-32's several-a-day). One slot today; every legacy row is a morning weigh-in.
 *
 * ⚠️ `uq_entries_profile_day_bodyweight` keys on `coalesce(context, 'morning')` with the value as a SQL
 * LITERAL (drizzle-kit renders an interpolated const as `$1` in DDL). `DEFAULT_BODYWEIGHT_CONTEXT` must
 * stay `'morning'` — `bodyweight.test.ts` pins it — or NULL and the default slot stop meaning the same
 * thing and the index stops catching a writer that leaves `context` NULL.
 */
export const BODYWEIGHT_CONTEXTS = ['morning'] as const;
export type BodyweightContext = (typeof BODYWEIGHT_CONTEXTS)[number];
export const DEFAULT_BODYWEIGHT_CONTEXT: BodyweightContext = 'morning';

/**
 * The plausible range for a bodyweight, per unit, inclusive at both ends (V1-24 PR 1a).
 *
 * Not a medical range: a **typo guard**. The failure it exists for is a slipped decimal point —
 * `845` or `8.45` for `84.5` — which the previous `> 0 … 2000` bound accepted and which, while the
 * weigh-in has no amend (1a ships the receipt before 1b's Change), is permanent through the UI. The
 * plan accepted a no-amend 1a *because* this bound exists. Wide enough for a small kid and a heavy
 * adult (a household app, not a kids-only one); 230 kg ≈ 507 lb and 10 kg ≈ 22 lb, so the two units
 * describe roughly the same people.
 */
export const BODYWEIGHT_BOUNDS = {
  lb: { min: 20, max: 500 },
  kg: { min: 10, max: 230 },
} as const satisfies Record<BodyweightUnit, { min: number; max: number }>;

/**
 * **The weigh-in's soft note** (Beta 1 spec K8, L13): a weigh-in that differs from its reference by
 * MORE than this fraction (8%; strictly greater, not equal) stores nothing on its first ✓ and shows
 * the note; a ✓ within `SURE_GRACE_MS` (`./soft-notes`) is ignored, and a later ✓ stores it. The
 * reference is the last weigh-in in the same slot. A placeholder, as the prototype has it. Not a
 * bound: `BODYWEIGHT_BOUNDS` refuses, this only asks. Pinned by literal in `bodyweight.test.ts`.
 */
export const BODYWEIGHT_SOFT_CHANGE = 0.08;

/**
 * The one message for an out-of-range weight — it names the likely cause, not the rule. The curly
 * apostrophe matches the page's `&rsquo;` typography (the app's copy constants use it too).
 */
export const IMPLAUSIBLE_BODYWEIGHT_MESSAGE =
  'That doesn’t look like a bodyweight — check the decimal point.';

/**
 * The value fields both write paths share — **deliberately an unrefined `ZodObject`**.
 *
 * ⚠️ **A refined schema cannot be `.pick()`ed or `.omit()`ed.** zod 4.6.5 throws
 * *"`.pick()` cannot be used on object schemas containing refinements"* — at **module load**, which
 * `tsc` does not catch and which takes the whole app down at first import. V1-24 PR 1b's draft plan
 * specified exactly that and was caught by a probe, not by review. `strength.ts` carries the same
 * warning for `numericSetSchema`.
 *
 * So: keep the base plain, extend it per path, and apply the bound **last** via the one shared
 * refiner below. Both paths then enforce an identical rule from a single definition.
 */

/**
 * A typed weight, as the field submits it: text (V1-24 3b-bw, plan W3). `null` when it is not one.
 *
 * The fields are `type="text" inputMode="decimal"`, so the browser no longer validates a number and
 * this does. One `,` becomes `.` (a phone set to a comma-decimal region types `84,5`), then the shared
 * `PLAIN_DECIMAL`, which caps the places at `QUANTITY_DECIMALS`: `numeric(8,3)` would round
 * `84.5555`, and the stored value would then fail the amend's replay compare. Anything else is refused
 * with the bound's own copy, never zod's `Invalid input`, which would otherwise reach the screen.
 *
 * ⚠️ The day page's FAM-1 rows read `84,5` as not-a-number; bodyweight takes the comma because the
 * plan decided it (W3). The two should agree; that is the contract's question, not this file's.
 */
export function parseTypedWeight(text: string): number | null {
  const decimal = text.trim().replace(',', '.');
  return PLAIN_DECIMAL.test(decimal) ? Number(decimal) : null;
}

const weightText = z.string({ error: IMPLAUSIBLE_BODYWEIGHT_MESSAGE }).transform((s, ctx) => {
  const weight = parseTypedWeight(s);
  if (weight !== null) return weight;
  // One issue, and `z.NEVER` so nothing downstream (the bound) runs on a value that is not a number.
  ctx.issues.push({ code: 'custom', message: IMPLAUSIBLE_BODYWEIGHT_MESSAGE, input: s });
  return z.NEVER;
});

const bodyweightValueShape = z.object({
  // The profile to log against — the tile-supplied public id (UUIDv7). Re-validated server-side by
  // the DAL (V1-3 ownership seam); never trusted from the form alone.
  profileId: uuidSchema,
  value: weightText,
  unit: z.enum(BODYWEIGHT_UNITS),
});

/**
 * The plausibility bound, as one refiner both schemas run.
 *
 * The bound depends on the UNIT, so it is an object-level check — but its issue is filed on `value`,
 * so `flatten().fieldErrors.value` carries it and the form shows it under the input.
 *
 * ⚠️ **The amend must run this too.** It is the one path that writes a *corrected* weight, so a
 * version of it that skipped the bound would be a brand-new way to write the `845` this exists to
 * stop — and the plan accepted a no-amend 1a precisely because the bound was there.
 */
function checkBodyweightBound(
  d: { value: number | null; unit: BodyweightUnit },
  ctx: z.RefinementCtx,
): void {
  // `null` is the amend's CLEAR (below): there is no weight to bound.
  if (d.value === null) return;
  const { min, max } = BODYWEIGHT_BOUNDS[d.unit];
  if (d.value < min || d.value > max) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['value'],
      message: IMPLAUSIBLE_BODYWEIGHT_MESSAGE,
    });
  }
}

/**
 * Input contract for logging a bodyweight — the single source shared by the form, the Server Action
 * (validates here), and tests. `value` is coerced from the form string; `clientId` is a
 * client-stamped UUIDv7 for idempotency.
 */
export const logBodyweightSchema = bodyweightValueShape
  .extend({
    clientId: uuidSchema,
    notes: freeTextNoteSchema, // blank → NULL, same shape as session feel (single source)
  })
  .superRefine(checkBodyweightBound);

export type LogBodyweightInput = z.infer<typeof logBodyweightSchema>;

/**
 * Input contract for **amending** an already-logged bodyweight (V1-24 PR 1b).
 *
 * ## `unit` is a GUARD here, never an edit
 *
 * The amend cannot change the unit — Decision 13. A two-option picker beside the number input is one
 * thumb-drag from turning `84.5 lb` into `84.5 kg`, which is **186 lb on a child**, and the
 * plausibility bound is *per unit* so that value is perfectly legal. The amend's job is a typo in the
 * digits.
 *
 * But the bound needs to know which unit applies, so the unit is still submitted — and the writer
 * **pins it in the WHERE**. That closes the hole carrying it would otherwise open: a crafted POST
 * claiming `kg` to slip `200` past the lb bound matches **zero rows**, because the stored row is
 * `lb`. Submitted for the check, verified against reality, never written.
 *
 * ## `seenValue` is optimistic concurrency, not LWW
 *
 * The value the form was rendered with. The writer applies the amend only if the row **still** holds
 * it, so a second phone's correction cannot be silently reverted by a stale render.
 *
 * ⚠️ Deliberately the VALUE and not an `updated_at` token: Postgres stores microseconds, a JS `Date`
 * is milliseconds, and a form field renders to seconds — so a timestamp token matches zero rows
 * essentially always, while PGlite's millisecond `now()` would let the proof pass green anyway
 * (probed; plan Decision 11). `numeric(8,3)` compares exactly and needs no new DTO field.
 */
export const editBodyweightSchema = bodyweightValueShape
  .extend({
    /**
     * ## A blank is a CLEAR (V1-24 3b-bw, plan W7)
     *
     * Saving an empty field hides the weigh-in, so `value` is `null` exactly when `isBlankEntry`
     * holds. ⚠️ **Only a STRING that is empty after trim.** An ABSENT field, `null` or a `File` is
     * refused: a crafted POST that drops `value` must not clear a weigh-in by omission, and the first
     * draft's `.nullable()` would have done exactly that. The create schema keeps refusing a blank.
     */
    value: z.union(
      [
        z
          .string()
          .refine(isBlankEntry)
          .transform(() => null),
        weightText,
      ],
      { error: IMPLAUSIBLE_BODYWEIGHT_MESSAGE },
    ),
    /** `entries.public_id` of the row being amended — never an internal id. */
    entryId: uuidSchema,
    seenValue: z.coerce.number(),
  })
  .superRefine(checkBodyweightBound);

export type EditBodyweightInput = z.infer<typeof editBodyweightSchema>;

/**
 * **L17: the words a weigh-in line on a child's profile may not carry** (Beta 1 spec § Delta 2; chunk
 * 0 plan, PR 9, P37). A child's weigh-in line stays a plain difference: no cut wording, no goal, no
 * rate of descent. The spec's eleven, their inflections through {@link excludedWordsIn}'s endings,
 * the everyday words a descent is talked about in, and the words a rate or a target is said with. In
 * `packages/shared` so a second client is held to the same words; from the barrel only (no client
 * component reads it).
 *
 * ⚠️ **A deny-list, never a complete one.** A rate or an amount left can be phrased in more ways
 * than any list holds ("until", "to hit", "before Saturday"), and a figure the fixture allows passes
 * the figure clause. So a new weigh-in line is read against L17 by its PR's review; the list and
 * its red cases catch the known phrasings, not every phrasing. The spec calls these words
 * placeholders the copy deck settles.
 *
 * Its readers: `apps/web/components/day/weigh-in-copy.test.ts` renders every weigh-in line for a
 * `kid` fixture with a loss and fails on any match. Chunk 3a's L17 test extends it, and G1b's lines
 * join it. ⚠️ Every G1a weigh-in line is one wording for every profile (contract-refresh-3:
 * `isChildProfile` waits for the first line that differs by kind), so the list holds them all.
 */
export const CHILD_WEIGH_IN_EXCLUDED_WORDS = [
  'cut',
  'lose',
  'loss',
  'lost',
  'drop',
  'shed',
  'down',
  'goal',
  'target',
  'pace',
  'left',
  'to go',
  'per day',
  'per week',
  'a day',
  'a week',
  'make weight',
  'weight class',
  'daily',
  'weekly',
  'each day',
  'every day',
  'each week',
  'every week',
  'per wk',
  'a wk',
  'monthly',
  'a month',
  'per month',
  'each month',
  'every month',
  'a practice',
  'per practice',
  'each practice',
  'a session',
  'per session',
  'each session',
  'between practices',
  'between sessions',
  'to reach',
  'downward',
  'cutback',
  'making weight',
  'made weight',
] as const;

/** A rate written as a unit per period: `/d`, `/day(s)`, `/wk(s)`, `/week(s)`, `/mo`, `/month(s)`. */
const PER_PERIOD = /\/\s*(d|days?|wks?|weeks?|mo|months?)\b/i;

/**
 * One word's pattern, from a word boundary, case ignored. A phrase matches whole, a space or a hyphen
 * between its words ("make-weight"). A single word matches with its own endings only, so "cuts",
 * "cutting", "losing", "dropped", "targets" and "pacing" match and "cute", "close", "download",
 * "dropdown" and "package" do not.
 */
const excludedPattern = (word: string) => {
  if (word.includes(' ')) return new RegExp(`\\b${word.split(' ').join('[\\s-]+')}\\b`, 'i');
  const endings = word.endsWith('e')
    ? `${word.slice(0, -1)}(?:e|es|ed|er|ers|ing)`
    : `${word}(?:s|es|ed|er|ers|ing|${word.at(-1)}ing|${word.at(-1)}ed|${word.at(-1)}er)?`;
  return new RegExp(`\\b${endings}\\b`, 'i');
};

/** Built on the first call, so a module that only reads the weigh-in shapes builds no RegExp. */
let excludedPatterns: { word: string; pattern: RegExp }[] | undefined;

/**
 * The excluded words a line carries, in the list's order, plus `/day`-style rates as the word they
 * match (`/day`, `/wk`, `/month`, …). Empty when the line is plain.
 */
export function excludedWordsIn(line: string): string[] {
  excludedPatterns ??= CHILD_WEIGH_IN_EXCLUDED_WORDS.map((word) => ({
    word,
    pattern: excludedPattern(word),
  }));
  const found = excludedPatterns.filter(({ pattern }) => pattern.test(line)).map((x) => x.word);
  const rate = PER_PERIOD.exec(line);
  return rate ? [...found, `/${rate[1]!.toLowerCase()}`] : found;
}
