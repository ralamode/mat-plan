import { keyBySelf } from './key-by-self';

/**
 * The profile kinds, their keyed lookup and their display labels, together. Zod-free, so a client
 * component can import them through `@mat-plan/shared/values` without loading zod; the zod enum
 * (`profileKindSchema`) stays in `./enums`, which re-exports everything here.
 */

/** Profile kind — a child or an adult. */
export const PROFILE_KINDS = ['kid', 'adult'] as const;
export type ProfileKind = (typeof PROFILE_KINDS)[number];
export const PROFILE_KIND = keyBySelf(PROFILE_KINDS);

/**
 * How a `kind` is SHOWN to a person — the picker tile, the athlete form, household settings
 * (PROF-1, acceptance criterion 9). The stored values stay `kid` / `adult`.
 *
 * 🔴 **One display map, beside the list it labels.** Before this, the tile rendered
 * `className="capitalize"` over the raw column value, so the UI read "Kid" — the schema's word, not
 * a parent's. Three surfaces need the label and the second one is the trigger to name it
 * (AGENTS.md → "Constants, enums & shared values"); `satisfies Record<ProfileKind, string>` is what
 * makes a new member of `PROFILE_KINDS` a compile error here rather than a surface that renders a
 * raw enum value.
 *
 * ⚠️ **Display only.** Nothing branches on these strings — `PROGRAM_READ_KIND` (`./programming`)
 * owns the one behavioural question the kind answers. A label is not a predicate.
 */
export const PROFILE_KIND_LABELS = {
  kid: '13–17',
  adult: '18 or older',
} as const satisfies Record<ProfileKind, string>;

/**
 * The same labels where one stands ALONE, with no question or legend above it to say what "13–17"
 * counts: the picker tile, the edit page, the settings list and the nav rail (maintainer,
 * 2026-12-17). A bare "13–17" under a name reads as a range of anything. The add-athlete
 * radio keeps `PROFILE_KIND_LABELS` because its "Athlete's age" legend already says it, and so do the
 * duplicate warnings, whose sentence ("saved as age 13–17", "Ada (13–17)") carries it.
 * Built from `PROFILE_KIND_LABELS`, so the two maps cannot drift apart.
 */
export const PROFILE_KIND_STANDALONE_LABELS = {
  kid: `Age ${PROFILE_KIND_LABELS.kid}`,
  adult: `Age ${PROFILE_KIND_LABELS.adult}`,
} as const satisfies Record<ProfileKind, string>;
