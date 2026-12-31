import { keyBySelf } from './key-by-self';

/**
 * **Household setup's words** (Beta 1 spec K12, K13; chunk 0 plan, PR 3). Zod-free, in the root
 * barrel, and re-exported by `@mat-plan/shared/values` (the name's limit and the public words) for
 * the setup screen, a client component. Setup's input and result schemas, and `householdNameSchema`, are the
 * `@mat-plan/shared/program/writes` subpath, as every Beta 1 write's are (chunk 0 plan § Amendment,
 * 2026-12-01); their types are in the barrel through `./program`.
 */

/**
 * **The longest household name setup takes** (Beta 1 spec K13: required, at most 60 characters, no
 * control characters, never in a header or a filename). The setup screen's field reads it as its
 * `maxLength` through `@mat-plan/shared/values` (lane O's plan, `beta1-g1-5a-onboarding-and-ops.md`),
 * because a client that parsed with `householdNameSchema` would load zod; that schema
 * (`@mat-plan/shared/program/writes`) is built on it. **It counts code points** (zod's `max`, as
 * Postgres's `char_length` does), so 60 emoji fit; an HTML `maxLength` counts UTF-16 units, which makes
 * the field stricter than the schema, never looser. A fake counts as the schema does, never by
 * `.length`. Pinned by literal in `setup-shapes.test.ts`.
 */
export const HOUSEHOLD_NAME_MAX = 60;

/**
 * The name a household gets unless the adult types another (`PRIV-3` RC, D8): the value the
 * setup screen prefills (Beta 1 spec O1, K13): a fixed, neutral name, so an adult who does not care
 * submits it with one tap and nobody is invited to type a surname. Here, zod-free, because that
 * screen is a client component; `./enums` and `./values` re-export it. It names REAL households, not seed rows
 * (`seed-ids.ts`); the seed's fixture household (`seedFixtures`) writes it too, since `OPS-2` PR 1.
 */
export const HOUSEHOLD_DEFAULT_NAME = 'Home';

/**
 * **Why the setup writer made nothing: its own answer, never sent to a client** (K12, O1). The word
 * is also the Sentry tag, which carries no email and no id. An adult who holds only a JOIN admission
 * (one issued with a household already set, § Delta 4) is `no_admission` too: no new word.
 *
 * `already_member` is not one (§ Delta 2): a member calling setup again gets a success (K13's table).
 */
export const SETUP_REFUSALS = ['no_admission', 'admission_used', 'admission_expired'] as const;
export type SetupRefusal = (typeof SETUP_REFUSALS)[number];
export const SETUP_REFUSAL = keyBySelf(SETUP_REFUSALS);

/** Whether a setup answer's word is the writer's own, which must be mapped before a client sees it. */
export function isSetupRefusal(reason: string): reason is SetupRefusal {
  return (SETUP_REFUSALS as readonly string[]).includes(reason);
}

/**
 * **What a client is answered.** The three admission words are one outcome to a person, "not
 * linked yet" (`not_linked`), so a caller cannot learn which state an admission is in. `invalid`
 * is the input refused (in practice the household name). `not_found` and `retry` are the transport's
 * (`TRANSPORT_REFUSALS`, `./program/actions`, whose `satisfies` holds them to this list).
 * **`not_found` also answers a `clientId` another household's setup recorded,** sent by an adult
 * who holds a valid create admission: the answer for an id from another household (ADR 0010 §6),
 * as a row writer answers a reused `client_id` (`log-row.ts`). Nothing is written and the admission
 * stays unused. Not `invalid`, which marks the name field. **The setup screen owes the other half:
 * after `not_found` it never sends that `clientId` again** (the composing page keys the screen by
 * its `clientId`, or the screen does a full load), or a resubmit would loop. The setup writer's owed
 * list holds the answer; the screen's half is the onboarding lane's.
 * **`statement_outdated`: the 13+ statement sent is listed but no longer the current one**
 * (`isCurrentAudienceStatement`), so the page is older than the wording and only a full load shows
 * the new one. The writer answers it directly, before it reads any admission, so it is a word about
 * the page and says nothing about the caller. It is therefore public and never a `SETUP_REFUSALS`
 * word. A missing or unlisted version never gets this far: the schema refuses it (`invalid`).
 * **`in_another_group`: only a join answers it** (`joinHouseholdSchema`; `docs/plans/beta1-join.md` J2),
 * to an adult whose login still belongs to a group other than the invite's, a deleted one included. It
 * is about the caller's own login and says nothing about the invite. Setup never sends it.
 */
export const SETUP_PUBLIC_REFUSALS = [
  'not_linked',
  'invalid',
  'not_found',
  'statement_outdated',
  'in_another_group',
  'retry',
] as const;
export type SetupPublicRefusal = (typeof SETUP_PUBLIC_REFUSALS)[number];
export const SETUP_PUBLIC_REFUSAL = keyBySelf(SETUP_PUBLIC_REFUSALS);

/** Each writer word's public word. A `Record`, so a word added to `SETUP_REFUSALS` must be mapped. */
const PUBLIC_SETUP_REFUSAL_OF = {
  no_admission: SETUP_PUBLIC_REFUSAL.not_linked,
  admission_used: SETUP_PUBLIC_REFUSAL.not_linked,
  admission_expired: SETUP_PUBLIC_REFUSAL.not_linked,
} as const satisfies Record<SetupRefusal, SetupPublicRefusal>;

/** The word a client sees for the writer's own. Every admission word is `not_linked`. */
export function publicSetupRefusal(reason: SetupRefusal): SetupPublicRefusal {
  return PUBLIC_SETUP_REFUSAL_OF[reason];
}

/**
 * **Why a group's rename did not happen** (`GROUP-1` PR 1; plan `docs/plans/beta1-group-rename.md`
 * § Contract). Zod-free, re-exported by `@mat-plan/shared/values` for Group settings' form, a client
 * component; the schemas built on it are `renameHouseholdSchema` and `renameHouseholdResultSchema`
 * (`./program/writes`). **Every one means nothing was written.**
 *
 * - `invalid`: the input refused (the name, or the seen name).
 * - `not_found`: no session, no group, or a group erased meanwhile: one answer, which names no group.
 * - `not_owner`: the caller's own group, but not its admin. Only an admin renames it (plan decision 1).
 * - `stale`: the name changed since the form showed it; the answer carries the current one.
 * - `retry`: over the rate limit, or a name that changed away and back around the write.
 *
 * `not_found` and `retry` are also the transport's (`TRANSPORT_REFUSALS`, `./program/actions`), held to
 * this list by a `satisfies` beside the result schema.
 */
export const RENAME_HOUSEHOLD_REFUSALS = [
  'invalid',
  'not_found',
  // `NOT_OWNER`, spelled out: the zod-free guard traces a list to one file. `streak/shapes.test.ts` ties them.
  'not_owner',
  'stale',
  'retry',
] as const;
export type RenameHouseholdRefusal = (typeof RENAME_HOUSEHOLD_REFUSALS)[number];
export const RENAME_HOUSEHOLD_REFUSAL = keyBySelf(RENAME_HOUSEHOLD_REFUSALS);
