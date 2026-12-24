import { z } from 'zod';

import { keyBySelf } from './enums';
import { uuidSchema } from './id';
import { newItemSchema } from './program/program-shapes';

/**
 * **Renaming an item a group made** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5): the input and the answer.
 * The writer is `renameHouseholdMovement` (`packages/db/src/writers/movement-rename.ts`), which
 * says what each answer means in order. The screen and its action are PR 8.6.
 *
 * Checked against ADR 0010: a planning write (§1, online only); every refusal is a domain word or one
 * of the transport's two (`TRANSPORT_REFUSALS`); a replay is recognised by state (§5) and answers the
 * first success again, so the input needs no `clientId`.
 */

/**
 * The cap on `seenName`. **Not the name rule:** an older row may hold a name today's rule refuses,
 * and renaming it is how it gets fixed. This only bounds the payload.
 */
export const MOVEMENT_SEEN_NAME_MAX = 1000;

export const movementRenameSchema = z.object({
  movementPublicId: uuidSchema,
  /** The rule a new item's name is held to (`newItemSchema`), so a rename can store nothing an add cannot. */
  name: newItemSchema.shape.name,
  /** The name the person saw when they opened the form, sent back untouched. */
  seenName: z.string().max(MOVEMENT_SEEN_NAME_MAX),
});
export type MovementRename = z.infer<typeof movementRenameSchema>;

/**
 * Why a rename did not happen, with nothing more to say. `not_found` is one answer for an unknown
 * item, another group's and a library movement (ADR 0006); `stale` says the name changed since the
 * form showed it; `invalid` and `retry` are as for every other write.
 */
export const MOVEMENT_RENAME_REFUSALS = ['not_found', 'invalid', 'stale', 'retry'] as const;
/**
 * The new name already names another item: one of the group's own (`name_taken`), or a library
 * movement (`catalog_name`). Each comes with that item's name.
 */
export const MOVEMENT_RENAME_CONFLICTS = ['name_taken', 'catalog_name'] as const;
export const MOVEMENT_RENAME_REFUSAL = keyBySelf([
  ...MOVEMENT_RENAME_REFUSALS,
  ...MOVEMENT_RENAME_CONFLICTS,
] as const);

/** What a rename answers. `previousName` is the name it replaced, which an Undo sends back as `name`. */
export const movementRenameResultSchema = z.union([
  z.object({
    ok: z.literal(true),
    publicId: uuidSchema,
    name: z.string(),
    previousName: z.string(),
  }),
  z.object({ ok: z.literal(false), reason: z.enum(MOVEMENT_RENAME_REFUSALS) }),
  z.object({
    ok: z.literal(false),
    reason: z.enum(MOVEMENT_RENAME_CONFLICTS),
    conflictName: z.string(),
  }),
]);
export type MovementRenameResult = z.infer<typeof movementRenameResultSchema>;
