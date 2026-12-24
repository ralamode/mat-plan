import type { KeptProgramWeight } from './program-shapes';
import type { RestoreAthlete } from './writes';

/**
 * **`keptWeights` in a form: one field, written and read here** (chunk 9 plan R20). The list
 * travels as JSON text. **The form's encoding, not the contract's** (ADR 0010:
 * another client sends the list itself, `restoreAthleteSchema`).
 *
 * Its own subpath, `@mat-plan/shared/program/kept-weights-form`: the forms are client components, and
 * Settings loads no zod today, so nothing here may import it at run time. Not in `/values`, whose
 * modules `quantityText` reaches: `quantity-text.test.ts` counts the type imports above. Here and not in
 * `apps/web`, so the name and the text are tested against the schema they must match.
 *
 * ⚠️ Only the field is zod-free. `keptProgramWeight`, which makes an entry from the answer, is in
 * `./actions`, which loads zod.
 */

/** The field's name: the key Restore's schema gives the list. */
export const KEPT_WEIGHTS_FIELD = 'keptWeights' satisfies keyof RestoreAthlete;

/**
 * The field's text for the weights kept so far. A first Restore sends the empty list, which means
 * "check, nothing is kept yet". **A form that must not be checked, as Undo's, leaves the field out.**
 */
export const keptWeightsToForm = (kept: readonly KeptProgramWeight[]): string =>
  JSON.stringify(kept);

/**
 * What the field held, for the schema to check. An absent field, which `FormData.get` gives as
 * `null`, is no list; anything unreadable is `null`, which the schema refuses. It never throws.
 */
export function keptWeightsFromForm(field: unknown): unknown {
  if (field === null || field === undefined) return undefined;
  if (typeof field !== 'string') return null;
  try {
    return JSON.parse(field);
  } catch {
    return null;
  }
}
