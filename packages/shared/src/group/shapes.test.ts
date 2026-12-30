import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { EXAMPLE } from '../test-support/contract-schemas';
import { valueKeys } from '../test-support/deep-keys';
import * as fixtures from './fixtures';
import * as shapes from './shapes';
import * as words from './words';

const parses = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const { groupPeopleOwner: owner, groupPeopleMember: member } = fixtures;
const { groupPeopleForOwnerSchema: ownerForm, groupPeopleForMemberSchema: memberForm } = shapes;
const { clientId } = EXAMPLE;
const membershipPublicId = owner.yourMembershipPublicId;

const BY_FIXTURE: Array<[string, z.ZodType, unknown]> = [
  ['groupPeopleOwner', ownerForm, owner],
  ['groupPeopleMember', memberForm, member],
  ...(
    [
      ['CHANGE_ROLE_RESULTS', shapes.changeRoleResultSchema],
      ['REMOVE_MEMBER_RESULTS', shapes.removeMemberResultSchema],
      ['LEAVE_HOUSEHOLD_RESULTS', shapes.leaveHouseholdResultSchema],
      ['ASK_FOR_EXPORT_RESULTS', shapes.askForExportResultSchema],
    ] as const
  ).flatMap(([group, schema]) =>
    Object.entries(fixtures[group]).map(([name, value]): [string, z.ZodType, unknown] => [
      `${group}.${name}`,
      schema,
      value,
    ]),
  ),
];

describe('the fixtures', () => {
  it.each(BY_FIXTURE)('%s parses to itself, and is frozen', (_name, schema, value) => {
    expect(schema.parse(value)).toEqual(value);
    expect(Object.isFrozen(value)).toBe(true);
  });

  it('has every export in the table above', () => {
    const named = new Set(BY_FIXTURE.map(([name]) => name.split('.')[0]));
    expect([...named].sort()).toEqual(Object.keys(fixtures).sort());
  });
});

describe('groupPeople', () => {
  it('🔴 drops an address, an invite and another adult’s id sent to a Member', () => {
    const sent = {
      ...member,
      invites: owner.invites,
      adults: member.adults.map((one) => ({ ...one, membershipPublicId })),
    };
    expect(memberForm.parse(sent)).toEqual(member);
    // The premise: the Admin's form has them.
    const has = valueKeys(owner);
    for (const key of ['invites', 'invitedAddress', 'membershipPublicId']) {
      expect(has.has(key), key).toBe(true);
      expect(valueKeys(memberForm.parse(sent)).has(key), key).toBe(false);
    }
  });

  it('🔴 is one form for each role', () => {
    const { adults, ...rest } = owner;
    const asMember = adults.map((one) => (one.you ? { ...one, role: 'member' } : one));
    expect(parses(ownerForm, { ...rest, adults: asMember })).toBe(false);
    const promoted = member.adults.map((one) => (one.you ? { ...one, role: 'owner' } : one));
    expect(parses(memberForm, { ...member, adults: promoted })).toBe(false);
    expect(parses(memberForm, { ...member, canRemoveMembers: true })).toBe(false);
  });

  it('marks the reader once, and on their own row', () => {
    const everyone = owner.adults.map((one) => ({ ...one, you: true }));
    const nobody = owner.adults.map(({ you: _, ...one }) => one);
    for (const adults of [everyone, nobody])
      expect(parses(ownerForm, { ...owner, adults })).toBe(false);
    const other = owner.adults[1]!.membershipPublicId;
    expect(parses(ownerForm, { ...owner, yourMembershipPublicId: other })).toBe(false);
  });

  it('has an Admin, the longest here first, and the newest change first', () => {
    const noAdmin = member.adults.map((one) => ({ ...one, role: 'member' }));
    expect(parses(memberForm, { ...member, adults: noAdmin })).toBe(false);
    expect(parses(memberForm, { ...member, adults: [...member.adults].reverse() })).toBe(false);
    expect(parses(memberForm, { ...member, changes: [...member.changes].reverse() })).toBe(false);
  });
});

describe('the writes', () => {
  it('name a membership by its public id, and take no other key', () => {
    const input = { clientId, membershipPublicId };
    for (const schema of [shapes.removeMemberSchema, shapes.leaveHouseholdSchema]) {
      expect(parses(schema, input)).toBe(true);
      expect(parses(schema, { ...input, address: 'sam@example.com' })).toBe(false);
      expect(parses(schema, { clientId })).toBe(false);
    }
    expect(parses(shapes.changeRoleSchema, { ...input, role: 'member' })).toBe(true);
    expect(parses(shapes.changeRoleSchema, { ...input, role: 'admin' })).toBe(false);
  });

  it('answer `last_owner` for a role, a removal and leaving, and `not_owner` never to leaving', () => {
    const says = (reason: string) =>
      [
        shapes.changeRoleResultSchema,
        shapes.removeMemberResultSchema,
        shapes.leaveHouseholdResultSchema,
        shapes.askForExportResultSchema,
      ].map((schema) => parses(schema, { ok: false, reason }));
    expect(says('last_owner')).toEqual([true, true, true, false]);
    expect(says('not_owner')).toEqual([true, true, false, true]);
    expect(says('confirm_again')).toEqual([true, true, true, true]);
  });
});

describe('the audit', () => {
  it('🔴 has these columns and no other', () => {
    expect(words.AUDIT_COLUMNS).toEqual({
      id: 'bigint',
      event: 'AUDIT_EVENTS',
      event_version: 'smallint',
      operation_id: 'uuid',
      phase: 'AUDIT_PHASES',
      outcome: 'AUDIT_OUTCOMES',
      actor_kind: 'AUDIT_ACTORS',
      actor_user_id: 'text',
      household_id: 'bigint',
      profile_id: 'bigint',
      target_kind: 'AUDIT_TARGETS',
      target_public_id: 'uuid',
      created_at: 'timestamptz',
    });
  });

  it('is a list of names, and no schema', () => {
    expect(
      Object.values(words).every((value) => !(value instanceof Object && 'parse' in value)),
    ).toBe(true);
    expect(new Set(words.AUDIT_EVENTS).size).toBe(words.AUDIT_EVENTS.length);
    // What the group is told is read from these rows, by the same names.
    expect(words.AUDIT_EVENTS).toEqual(expect.arrayContaining([...words.GROUP_CHANGES]));
  });

  it('keeps each clock as the spec has it', () => {
    expect([words.GROUP_CHANGE_DAYS, words.AUDIT_KEPT_DAYS]).toEqual([14, 90]);
    expect([
      words.EXPORT_REQUEST_MINUTES,
      words.EXPORT_REQUESTS_OPEN_MAX,
      words.EXPORT_REQUEST_KEPT_HOURS,
    ]).toEqual([10, 5, 48]);
  });
});
