import { describe, expect, it } from 'vitest';

import { newId } from './id';
import { movementRenameResultSchema, movementRenameSchema } from './movement-rename';
import { MOVEMENT_RENAME_REFUSAL, MOVEMENT_SEEN_NAME_MAX } from './movement-rename-words';
import { MOVEMENT_NAME_MAX } from './movements';
import { TRANSPORT_REFUSALS } from './program';

const input = (over: Record<string, unknown> = {}) => ({
  movementPublicId: newId(),
  name: 'Box Jump',
  seenName: 'Box Jumpz',
  ...over,
});
const accepts = (over: Record<string, unknown>) =>
  movementRenameSchema.safeParse(input(over)).success;

describe('movementRenameSchema', () => {
  it('holds the new name to the rule a new item’s name is held to', () => {
    expect(movementRenameSchema.parse(input({ name: '  Box Jump ' })).name).toBe('Box Jump');
    expect(accepts({ name: '30" Box Jump' })).toBe(true);
    for (const name of [
      '',
      '   ',
      'x'.repeat(MOVEMENT_NAME_MAX + 1),
      'Box, Jump',
      'Box\nJump',
      'Box\rJump',
      'Box\u0000Jump',
      '🏋️',
      's', // no key: nothing could be matched to it
    ]) {
      expect(accepts({ name }), JSON.stringify(name)).toBe(false);
    }
  });

  it('takes a seen name today’s rule refuses, up to its own cap', () => {
    expect(MOVEMENT_SEEN_NAME_MAX).toBe(1000);
    expect(accepts({ seenName: 'Old, name' })).toBe(true);
    expect(movementRenameSchema.parse(input({ seenName: ' Box ' })).seenName).toBe(' Box ');
    expect(accepts({ seenName: 'x'.repeat(MOVEMENT_SEEN_NAME_MAX) })).toBe(true);
    expect(accepts({ seenName: 'x'.repeat(MOVEMENT_SEEN_NAME_MAX + 1) })).toBe(false);
  });

  it('refuses a missing or malformed id, and folds its case', () => {
    expect(accepts({ movementPublicId: undefined })).toBe(false);
    expect(accepts({ movementPublicId: '12' })).toBe(false);
    const id = newId();
    const parsed = movementRenameSchema.parse(input({ movementPublicId: id.toUpperCase() }));
    expect(parsed.movementPublicId).toBe(id);
  });
});

describe('movementRenameResultSchema', () => {
  const accepted = (value: unknown) => movementRenameResultSchema.safeParse(value).success;

  it('carries the other item’s name with a name conflict, and only then', () => {
    for (const reason of [
      MOVEMENT_RENAME_REFUSAL.name_taken,
      MOVEMENT_RENAME_REFUSAL.catalog_name,
    ]) {
      expect(accepted({ ok: false, reason, conflictName: 'Box Jump' })).toBe(true);
      expect(accepted({ ok: false, reason }), `${reason} without the name`).toBe(false);
    }
    expect(accepted({ ok: false, reason: MOVEMENT_RENAME_REFUSAL.stale })).toBe(true);
    expect(accepted({ ok: false, reason: 'forbidden' })).toBe(false);
  });

  it('accepts what a transport answers before the write starts', () => {
    for (const reason of Object.values(TRANSPORT_REFUSALS)) {
      expect(accepted({ ok: false, reason })).toBe(true);
    }
  });
});
