import type { BodyweightUnit } from '@mat-plan/shared';
import { LB_PER_KG } from '@mat-plan/shared/csv';

import { CollapsibleSection } from '@/components/day/collapsible-section';
import { BODYWEIGHT_COPY } from '@/lib/constants';
import type { LastBodyweightDTO } from '@/lib/dal/entries';
import type { LoggedBodyweight } from '@/lib/entries/activity-totals';
import { formatValueUnit } from '@/lib/entries/format-value-unit';
import { lastTimeWhen, noteWhen } from '@/lib/entries/last-time';

import type { WeighInReference } from './bodyweight-far-note';

import { BodyweightAmend } from './bodyweight-amend';
import { weighInChange } from './bodyweight-change';
import { BodyweightForm } from './bodyweight-form';
import { BodyweightReceipt, formatLoggedWeights } from './bodyweight-receipt';
import { SingleValueLive } from './single-value-live';

/**
 * L13's reference (BETA1-G1 3a, L2-2), built on the server: the last weigh-in, its day as the note
 * names it, and its value in both units, so `LB_PER_KG` (`@mat-plan/shared/csv`, kept out of the
 * client bundle) never reaches the browser. Never rounded: only the note's figures are.
 */
export function weighInReference(last: LastBodyweightDTO, day: string): WeighInReference {
  const toUnit = (u: BodyweightUnit) =>
    u === last.unit ? last.value : u === 'kg' ? last.value / LB_PER_KG : last.value * LB_PER_KG;
  return {
    value: last.value,
    unit: last.unit,
    when: noteWhen(day, last.day),
    day: last.day,
    inUnit: { lb: toUnit('lb'), kg: toUnit('kg') },
  };
}

/** The change line's id: one weigh-in section per page, so a fixed id (as `log-bw-heading`). */
const CHANGE_LINE_ID = 'log-bw-change';

/**
 * The weigh-in before a day that has one logged (BETA1-G1 3a, R4; spec L12): what its change since
 * last time is measured from. `weighIn` is `null` only when there truly is none before, so "First
 * weigh-in" never stands in for "not read": the page passes this prop only when it read it.
 */
export type PriorWeighIn = { weighIn: LastBodyweightDTO | null };

/**
 * The weigh-in section of the day page (V1-24 PR 1a; the prototype's row since 3b-bw): the ✓ row on a
 * writable day with nothing logged, the logged row otherwise. Extracted from `page.tsx` so the state
 * switch, and the day keys that make it safe across a day change, are unit-testable
 * (`bodyweight-section.test.tsx`).
 *
 * ⚠️ **The logged row renders OUTSIDE the `writable` gate, deliberately.** A read-only day can still
 * be READ, and the day's truth must show on every day.
 *
 * ⚠️ **And when a weight IS logged the form is not rendered at all.** An empty input over an existing
 * record is what invited the duplicate row. Since PR 1d the database forbids a second live weigh-in
 * per (profile, day, slot) too; a two-phone race gets the typed "already logged" envelope. The row
 * still lists every row: a pre-1d day and V1-32's slots both render as more than one.
 *
 * **One weight, logged when the person arrives, folds to one line** ("Bodyweight, 84.5 lb"; FAM-1
 * 12c-iii, D38), on a day that can be logged. Two or more stay open: the receipt asks a parent.
 */
export function BodyweightSection({
  profileId,
  day,
  writable,
  amendable,
  logged,
  last,
  prior,
}: {
  profileId: string;
  day: string;
  writable: boolean;
  /**
   * Whether a logged weight offers Change: today and yesterday (V1-24 3b-page). Its own flag
   * because `writable` also folds in archive, and an archived athlete's logged weight stays
   * correctable on those two days (but not clearable, `canClear` below).
   */
  amendable: boolean;
  logged: readonly LoggedBodyweight[];
  /** The "Last time" weigh-in. The page reads it only when the ✓ row renders. */
  last: LastBodyweightDTO | null;
  /**
   * The weigh-in before a logged one, for its change line (L12): passed only when a weight is logged
   * on the day, on any day (R4). Absent, no line: "not read" never reads as "First weigh-in".
   */
  prior?: PriorWeighIn;
}) {
  const lastTime = last
    ? BODYWEIGHT_COPY.lastTime(formatValueUnit(last.value, last.unit), lastTimeWhen(day, last.day))
    : null;
  const foldable = writable && logged.length === 1;
  /**
   * L12's change since the weigh-in before (L2-1): on ONE logged weight, read-only days included.
   * Two or more are a problem to resolve, not a weight to measure (`BodyweightReceipt`), so none.
   * Visible under the row (the section open) and Change's description.
   */
  const change =
    prior && logged.length === 1
      ? { id: CHANGE_LINE_ID, text: weighInChange(logged[0]!, prior.weighIn, day) }
      : null;

  return (
    // Keyed inside on athlete and day: a new day or athlete is a new visit (12c-iii §1).
    <CollapsibleSection
      profileId={profileId}
      day={day}
      headingId="log-bw-heading"
      heading={BODYWEIGHT_COPY.heading}
      // The change line is not the folded line's detail yet, board
      // `lane/day-page-2/folded-detail-held`: at 320px with 200% text the folded line leaves its text
      // ~35px, and the detail made it ~1186px tall. It returns with L1-6's narrow layout of
      // `collapsed-line.tsx`.
      line={foldable ? { detail: null, count: formatLoggedWeights(logged)[0]! } : null}
      finished={foldable}
    >
      {/* The live region and the focus hand-off, mounted in BOTH states, so it outlives the form or
          row that reports to it. Keyed on the day: a message or a focus claim never crosses to
          another day, and paging to a day that already has a weight announces nothing.
          ⚠️ The keys below are PREFIXED: siblings sharing a bare `key={day}` keep a stale node. */}
      <SingleValueLive key={`live-${day}`}>
        {logged.length === 0 && writable ? (
          // ⚠️ The day key is load-bearing. Day navigation is a client-side RSC transition, so
          // without it this form survives a day change with its `useState(newId)` client id, and a
          // key already sent for one day is replayed for another: an `ON CONFLICT DO NOTHING` no-op
          // that reports success and saves nothing. It also unmounts while a value shows, so
          // re-entering after a clear mounts a fresh key.
          <BodyweightForm
            key={`form-${day}`}
            profileId={profileId}
            day={day}
            lastTime={lastTime}
            initialUnit={last?.unit}
            reference={last ? weighInReference(last, day) : null}
          />
        ) : (
          <BodyweightReceipt
            logged={logged}
            change={change}
            // Only on a day that can still be changed (`amendable`), and only for ONE row: duplicates
            // render as a single line, and an amend addresses ONE entryId, so a lone Change there
            // would edit an unstated one of them.
            control={
              amendable && logged.length === 1 ? (
                // ⚠️ Keyed on the ENTRY: an unkeyed island would survive a day change with day A's
                // typed value while its hidden entryId/seenValue re-rendered to day B's.
                <BodyweightAmend
                  key={`amend-${logged[0]!.entryId}`}
                  profileId={profileId}
                  logged={logged[0]!}
                  canClear={writable}
                  describedBy={change?.id}
                  // L13 on Change (L2-3): the weigh-in before the day, so the edited row is skipped.
                  reference={prior?.weighIn ? weighInReference(prior.weighIn, day) : null}
                />
              ) : undefined
            }
          />
        )}
      </SingleValueLive>
    </CollapsibleSection>
  );
}
