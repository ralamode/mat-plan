import { z } from 'zod';

import { uuidSchema } from './id';
import {
  MOVEMENT_RENAME_CONFLICTS,
  MOVEMENT_RENAME_REFUSALS,
  MOVEMENT_SEEN_NAME_MAX,
} from './movement-rename-words';
import { TRANSPORT_REFUSALS } from './program/actions';
import { newItemSchema } from './program/program-shapes';

/**
 * **Renaming an item a group made** (`MOV-1`; Beta 1 G1b chunk 8, PR 8.5): the input and the answer.
 * The writer is `renameHouseholdMovement` (`packages/db/src/writers/program/movement-rename.ts`), which
 * says what each answer means in order. The screen and its action are PR 8.6.
 *
 * Checked against ADR 0010: a planning write (§1, online only); every refusal is a domain word or one
 * of the transport's two (`TRANSPORT_REFUSALS`); a replay is recognised by state (§5) and answers the
 * first success again, so the input needs no `clientId`.
 */

export const movementRenameSchema = z.object({
  movementPublicId: uuidSchema,
  /** The rule a new item's name is held to (`newItemSchema`), so a rename can store nothing an add cannot. */
  name: newItemSchema.shape.name,
  /** The name the person saw when they opened the form, sent back untouched. */
  seenName: z.string().max(MOVEMENT_SEEN_NAME_MAX),
});
export type MovementRename = z.infer<typeof movementRenameSchema>;

/**
 * What a rename answers. `previousName` is the name the caller saw, which an Undo sends back as `name`.
 * ⚠️ Two limits on that Undo: a `previousName` that today's name rule refuses ("Old, name") answers
 * `invalid`; and when the item already had the new name (a replay, or two people choosing it), nothing
 * was replaced by this call.
 */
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

// The transport's refusals must be reasons this result can carry, or `enterMutation`'s answer would
// not type as one. Checked at compile time.
TRANSPORT_REFUSALS satisfies Record<string, (typeof MOVEMENT_RENAME_REFUSALS)[number]>;
