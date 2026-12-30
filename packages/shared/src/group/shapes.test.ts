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
  const FORMS = [
    [ownerForm, owner],
    [memberForm, member],
  ] as const;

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
    for (const can of ['canChangeRoles', 'canRemoveMembers']) {
      expect(parses(memberForm, { ...member, [can]: true }), can).toBe(false);
      expect(parses(ownerForm, { ...owner, [can]: false }), can).toBe(false);
    }
  });

  it('marks the reader once, and on their own row', () => {
    for (const [schema, form] of FORMS) {
      const everyone = form.adults.map((one) => ({ ...one, you: true }));
      const nobody = form.adults.map(({ you: _, ...one }) => one);
      for (const adults of [everyone, nobody])
        expect(parses(schema, { ...form, adults })).toBe(false);
    }
    // Two of the reader's own role, so only the count can refuse it.
    const twice = [...member.adults, member.adults.at(-1)!];
    expect(parses(memberForm, { ...member, adults: twice })).toBe(false);
    const other = owner.adults[1]!.membershipPublicId;
    expect(parses(ownerForm, { ...owner, yourMembershipPublicId: other })).toBe(false);
  });

  it('lists a membership once', () => {
    const [first, second, third] = owner.adults;
    const twice = [first, second, { ...third, membershipPublicId: second!.membershipPublicId }];
    expect(parses(ownerForm, { ...owner, adults: twice })).toBe(false);
  });

  it('takes an invited address only in the shape an invite is sent to', () => {
    const invites = [{ ...owner.invites[0], invitedAddress: 'not an address' }];
    expect(parses(ownerForm, { ...owner, invites })).toBe(false);
  });

  it('has an Admin, the longest here first, and the newest change first', () => {
    const noAdmin = member.adults.map((one) => ({ ...one, role: 'member' }));
    expect(parses(memberForm, { ...member, adults: noAdmin })).toBe(false);
    for (const [schema, form] of FORMS) {
      expect(parses(schema, { ...form, adults: [...form.adults].reverse() })).toBe(false);
      expect(parses(schema, { ...form, changes: [...form.changes].reverse() })).toBe(false);
    }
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
    expect(parses(shapes.changeRoleSchema, { ...input, role: 'member', by: 'x' })).toBe(false);
    const ask = { clientId, profilePublicId: membershipPublicId };
    expect(parses(shapes.askForExportSchema, ask)).toBe(true);
    expect(parses(shapes.askForExportSchema, { ...ask, by: 'x' })).toBe(false);
  });

  it.each([
    ['changeRole', shapes.changeRoleResultSchema, ['last_owner', 'not_owner']],
    ['removeMember', shapes.removeMemberResultSchema, ['last_owner', 'not_owner']],
    ['leaveHousehold', shapes.leaveHouseholdResultSchema, ['last_owner']],
    ['askForExport', shapes.askForExportResultSchema, ['not_owner']],
  ] as const)('%s refuses with its own words and no other', (_name, schema, its) => {
    const every = [...words.GROUP_REFUSALS, 'not_owner', 'confirm_again', 'stale', 'settled'];
    const said = every.filter((reason) => parses(schema, { ok: false, reason }));
    expect(said.sort()).toEqual(['confirm_again', 'invalid', 'not_found', 'retry', ...its].sort());
  });
});

describe('the audit', () => {
  it('🔴 has these columns and no other', () => {
    expect(words.AUDIT_COLUMNS).toEqual({
      id: 'bigint',
      event: words.AUDIT_EVENTS,
      event_version: 'smallint',
      operation_id: 'uuid',
      phase: words.AUDIT_PHASES,
      outcome: words.AUDIT_OUTCOMES,
      actor_kind: words.AUDIT_ACTORS,
      actor_user_id: 'text',
      household_id: 'bigint',
      profile_id: 'bigint',
      target_kind: words.AUDIT_TARGETS,
      target_public_id: 'uuid',
      created_at: 'timestamp with time zone',
    });
  });

  it('is a list of names, and no schema', () => {
    expect(
      Object.values(words).every((value) => !(value instanceof Object && 'parse' in value)),
    ).toBe(true);
    expect(new Set(words.AUDIT_EVENTS).size).toBe(words.AUDIT_EVENTS.length);
    // What the group is told is read from these rows, by the same names.
    expect(words.GROUP_CHANGES).toEqual(['made_owner', 'made_member', 'removed']);
  });

  it('🔴 has these events and no other', () => {
    expect([...words.AUDIT_EVENTS].sort()).toEqual([
      'athlete_archived',
      'athlete_restored',
      'days_excused',
      'excusal_changed',
      'excusal_revoked',
      'export_asked',
      'export_released',
      'invite_cancelled',
      'invite_sent',
      'joined',
      'left',
      'made_member',
      'made_owner',
      'removed',
      'streak_policy_set',
      'training_zone_set',
      'verdict_repaired',
    ]);
  });

  it('keeps each clock as the spec has it', () => {
    expect([words.GROUP_CHANGE_DAYS, words.AUDIT_KEPT_DAYS]).toEqual([14, 90]);
    expect([
      words.EXPORT_REQUEST_MINUTES,
      words.EXPORT_REQUESTS_OPEN_MAX,
      words.EXPORT_REQUEST_PURGED_AFTER_HOURS,
      words.EXPORT_REQUEST_KEPT_HOURS,
    ]).toEqual([10, 5, 1, 25]);
  });
});
