import type { NameMatch } from '@mat-plan/db';
import type { CheckProgramWeight, ProfileKind } from '@mat-plan/shared';

/**
 * The typed result envelope every Server Action in this route returns, plus its initial value for
 * `useActionState`. Extracted so the shape AND the `{ ok:false, error:null }` seed live in ONE place —
 * the five form components all start from the same state instead of each re-declaring it. This lives
 * outside `actions.ts` on purpose: a `'use server'` module may only export async functions, so a plain
 * type + const belong in a sibling module (which `actions.ts` re-exports the type from).
 */
export type ActionState = {
  ok: boolean;
  error: string | null;
  fieldErrors?: Record<string, string[] | undefined>;
  /**
   * V1-24 3a-ii — the PUBLIC id of the record a successful action wrote (since FAM-1 12f PR 3, an
   * athlete's, from `profile-actions.ts`), so the island can announce THIS save and focus its result.
   * Set only on success; never an internal id.
   */
  savedId?: string;
  /**
   * V1-24 3b-life-b — set only by `logLifeActivitiesAction` when another practice already holds the day.
   * The form keeps that refusal on screen while the row's Change is open _(maintainer, 2026-11-16)_:
   * it names the minutes that were not saved, and the editor opens on the OTHER number.
   */
  dayTaken?: true;
  /**
   * The stale-rename fix: the rename form showed an out-of-date name, so nothing was saved. `current`
   * is the stored name (in-household; the writer's scoped read). Set only by `renameAthleteAction`,
   * with `error: null`, and never with `duplicate` or `fieldErrors`: the form composes the copy
   * (`ATHLETE_FORM_COPY.renameStale`) and advances the name it compares against.
   */
  stale?: { current: string };
  /**
   * PROF-1 a-1d — the add form's duplicate WARNING. Set only by `addAthleteAction`, and only on the
   * `{ ok: false, error: null }` branch: a name that already exists is not an error the parent made,
   * so it carries no `error` string and no `fieldErrors`.
   *
   * ⚠️ **A deliberate extension of the shared envelope, not an accident.** It sits here rather than
   * in a fork because `useActionState` needs one state type per form, and the add form produces both
   * ordinary refusals and this. `folded` is what the client compares `foldName(name)` against, so the
   * callout disappears the moment the typed name moves on instead of hanging over a field that has
   * changed underneath it.
   */
  duplicate?: {
    // The writer's own type, imported — not a fourth hand-typed copy. A type-only import is erased,
    // so nothing from `@mat-plan/db` reaches the client bundle this module is part of.
    match: NameMatch;
    /**
     * The household is at `MAX_HOUSEHOLD_ATHLETES`, so "Add another" would be refused — hide it.
     *
     * ⚠️ **OPTIONAL because it is ADD-only** (PROF-1 a-1d-ren). A rename creates nothing, so the
     * quota is never consulted on that path and a required field would force the rename action to
     * send a value that is always `false` — a number that looks like an answer to a question nobody
     * asked. Absent means "the cap does not apply here", which is different from `false`.
     */
    atCap?: boolean;
    /** The folded name this warning was issued for. */
    folded: string;
  };
  /**
   * What the parent typed, echoed on a refusal so a form that mounts FROM this answer starts from it
   * (`td-unhydrated-refusal.md`, D1). Without JavaScript, a refusal is the page re-rendered with this
   * envelope as `useActionState`'s FIRST state, and the island mounts fresh: without the echo the
   * add form starts blank and its duplicate callout can never match, and the rename form re-seeds
   * from the stored name.
   *
   * 🔴 **Set on named branches only**: the add form's field error, duplicate and `full`; the rename
   * form's field error, `stale` and duplicate (`profile-actions.ts`, `typedFrom`). Never on a
   * page-level refusal that must stay byte-identical to the no-session answer (`enterMutation`'s,
   * `NO_ATHLETE_ADD`, `NO_ATHLETE_SAVE`; `test/action-matrix.ts`), or the echo would tell them apart.
   *
   * - `name`: the raw submitted text, never trimmed or folded, sliced to `PROFILE_NAME_MAX` (it
   *   refills a field with that `maxLength`).
   * - `kind`: add only, and only when it parses.
   * - `seenName`: rename only, as submitted; the form compares against it next time (D3), so a
   *   newer stored name is still refused as `stale` rather than overwritten.
   *
   * No zod schema, by the precedent `stale` set: additive, and its one client is the co-deployed form.
   * The name goes back to the session that sent it, in the same response; it is not stored or logged.
   */
  typed?: { name: string; kind?: ProfileKind; seenName?: string };
  /**
   * The weights to check before an athlete is restored (chunk 9 plan R20): **they are still
   * archived**. Set only by `restoreAthleteAction`, never empty, with `error: null`, and only for a
   * body that sent `keptWeights` (`restoreAthleteSchema`). Each entry names the athlete, so a form
   * that mounts from this answer has the name. ⚠️ Not answered yet: R20's second PR sets it.
   */
  checkWeights?: CheckProgramWeight[];
  /**
   * The sign-in is over 10 minutes old, so nothing was archived or restored (gate 2 spec, D21): the
   * page asks the person to sign in again. This envelope's form of `confirm_again`
   * (`@mat-plan/shared/caller-words`), with `error: null`, and never with `checkWeights`: the sign-in is
   * judged first. ⚠️ Not answered yet: S7 sets it, in `archiveAthleteAction` and `restoreAthleteAction` only.
   */
  confirmAgain?: true;
};

export const INITIAL_ACTION_STATE: ActionState = { ok: false, error: null };
