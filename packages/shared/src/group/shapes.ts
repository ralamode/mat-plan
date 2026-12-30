import { z } from 'zod';

import { ADMISSION_EMAIL_MAX_LENGTH, hasAdmissionEmailShape } from '../admission-email';
import { CONFIRM_AGAIN, NOT_OWNER } from '../caller-words';
import { isoDaySchema } from '../date';
import { HOUSEHOLD_ROLE, householdRoleSchema } from '../enums';
import { TRANSPORT_REFUSALS } from '../program/actions';
import { lowerCaseUuidSchema } from '../program/pieces';
import { resultOf } from '../result-of';
import { GROUP_CHANGES, GROUP_REFUSAL } from './words';

/**
 * **A group's people, and asking for an export** (Beta 1 gate 2, F0 group 4; spec § Roles and
 * membership, § The export). `@mat-plan/shared/group/shapes`, never the root barrel. Shapes only: no
 * writer yet.
 *
 * A membership is named by its public id, never a login. No adult has a name: a role and the day they
 * joined is all a list says. The address of an adult who has joined is in no shape here (GR13).
 */

/* ── reads ── */

const adult = {
  role: householdRoleSchema,
  joinedOn: isoDaySchema,
  /** The person reading. */
  you: z.literal(true).optional(),
};
type Adult = { role: string; joinedOn: string; you?: true };

const everyAdultGets = {
  /** The reader's own, for leaving. Beside the list and on no row, so a Member's rows have no id. */
  yourMembershipPublicId: lowerCaseUuidSchema,
  /** The last `GROUP_CHANGE_DAYS` days, newest first. Kind and day only. */
  changes: z.array(z.object({ change: z.enum(GROUP_CHANGES), day: isoDaySchema })),
};

const youAre = (adults: readonly Adult[], role: string) => {
  const you = adults.filter((one) => one.you);
  return you.length === 1 && you[0]?.role === role;
};
const inOrder = (adults: readonly Adult[]) =>
  adults.every((one, i) => i === 0 || adults[i - 1]!.joinedOn <= one.joinedOn);
const hasAnAdmin = (adults: readonly Adult[]) =>
  adults.some((one) => one.role === HOUSEHOLD_ROLE.owner);
const eachOnce = (ids: readonly string[]) => new Set(ids).size === ids.length;
const newestFirst = (changes: ReadonlyArray<{ day: string }>) =>
  changes.every((one, i) => i === 0 || changes[i - 1]!.day >= one.day);

const LIST = 'the longest here is first, and a group has an Admin';
const NEWEST = 'the newest change is first';

/**
 * `groupPeople()` for a Member. **A schema of its own, not the Admin's with keys left out:** it has no
 * key for another adult's membership or for an invite, so parsing drops one sent by mistake.
 */
export const groupPeopleForMemberSchema = z
  .object({
    ...everyAdultGets,
    adults: z.array(z.object(adult)),
    canChangeRoles: z.literal(false),
    canRemoveMembers: z.literal(false),
  })
  .refine(({ adults }) => youAre(adults, HOUSEHOLD_ROLE.member), 'the reader is one Member')
  .refine(({ adults }) => inOrder(adults) && hasAnAdmin(adults), LIST)
  .refine(({ changes }) => newestFirst(changes), NEWEST);
export type GroupPeopleForMember = z.infer<typeof groupPeopleForMemberSchema>;

/** `groupPeople()` for an Admin: each adult's membership id, and the invites still listed. */
export const groupPeopleForOwnerSchema = z
  .object({
    ...everyAdultGets,
    adults: z.array(z.object({ membershipPublicId: lowerCaseUuidSchema, ...adult })),
    invites: z.array(
      z.object({
        invitePublicId: lowerCaseUuidSchema,
        /** 🔴 The one place an address is sent: someone invited who has not joined. */
        invitedAddress: z
          .string()
          .max(ADMISSION_EMAIL_MAX_LENGTH)
          .refine(hasAdmissionEmailShape, 'an address'),
        worksUntil: isoDaySchema,
        /** Its time is over. */
        ended: z.boolean(),
      }),
    ),
    canChangeRoles: z.literal(true),
    canRemoveMembers: z.literal(true),
  })
  .refine(({ adults }) => youAre(adults, HOUSEHOLD_ROLE.owner), 'the reader is one Admin')
  .refine(
    ({ adults, yourMembershipPublicId }) =>
      adults.every((one) => (one.membershipPublicId === yourMembershipPublicId) === !!one.you),
    'the reader’s own id is on their own row and no other',
  )
  .refine(
    ({ adults }) => eachOnce(adults.map((one) => one.membershipPublicId)),
    'a membership is listed once',
  )
  .refine(({ adults }) => inOrder(adults) && hasAnAdmin(adults), LIST)
  .refine(({ changes }) => newestFirst(changes), NEWEST);
export type GroupPeopleForOwner = z.infer<typeof groupPeopleForOwnerSchema>;

/* ── writes ── */

/*
 * What a late repeat answers, the same `clientId` arriving again after something else changed what it
 * wrote. A repeat never answers `confirm_again` or `last_owner`. An id that another group's write used,
 * or that this group used on another membership, athlete or action, answers `not_found` (ADR 0006).
 *
 * - `changeRole` (its id is its audit row's): nothing is written. The first answer again, or, when the role
 *   has been changed since, the role now with `applied: false`; removed since, `not_found`. After the audit
 *   row is purged the id is free, and it is a new change. A new id asking for the role already held is `ok`
 *   with `applied: false`, no audit row and no line for the group.
 * - `removeMember` (the same, and by state): already removed answers the same success.
 * - `leaveHousehold` (by state, on the membership's id): already left answers the same success, so leaving
 *   one group never answers for another.
 * - `askForExport` (its id is on the request, matched with the login and the session): the first answer
 *   again, even once it was used or ran out. From another login or session, or once the request's row is
 *   purged (the audit row still holds the id), `not_found`. "Ask again" sends a new `clientId`.
 *
 * The caller's role is read first, so someone who has been removed is refused, a repeat or not. The two
 * exceptions are a repeat of leaving, and of making yourself a Member: known first, answered `ok`.
 *
 * No word here says that the adult has asked for a deletion that is still open. The slice that builds these
 * writes adds it if it refuses that (spec § Delta 1, item 25).
 */

const APPLIED = { applied: z.literal(false).optional() };
const COMMON = [GROUP_REFUSAL.invalid, GROUP_REFUSAL.not_found, GROUP_REFUSAL.retry] as const;
TRANSPORT_REFUSALS satisfies Record<string, (typeof COMMON)[number]>;
const OWNERS = [...COMMON, NOT_OWNER, CONFIRM_AGAIN] as const;

const membershipWrite = {
  clientId: lowerCaseUuidSchema,
  membershipPublicId: lowerCaseUuidSchema,
};

/** Make an adult an Admin or a Member, the caller included. */
export const changeRoleSchema = z.strictObject({ ...membershipWrite, role: householdRoleSchema });
export type ChangeRole = z.infer<typeof changeRoleSchema>;
export const changeRoleResultSchema = resultOf(
  { role: householdRoleSchema, ...APPLIED },
  [...OWNERS, GROUP_REFUSAL.last_owner],
  {},
);
export type ChangeRoleResult = z.infer<typeof changeRoleResultSchema>;

/**
 * End an adult's membership. No athlete's history changes. Every invite of the group nobody has accepted
 * ends with it, whoever sent it (spec § Delta 4, item 3); a role change or leaving ends only that adult's own.
 */
export const removeMemberSchema = z.strictObject(membershipWrite);
export type RemoveMember = z.infer<typeof removeMemberSchema>;
export const removeMemberResultSchema = resultOf({}, [...OWNERS, GROUP_REFUSAL.last_owner], {});
export type RemoveMemberResult = z.infer<typeof removeMemberResultSchema>;

/** Leave, as any adult may. It names the caller's own membership; another's answers `not_found`. */
export const leaveHouseholdSchema = z.strictObject(membershipWrite);
export type LeaveHousehold = z.infer<typeof leaveHouseholdSchema>;
export const leaveHouseholdResultSchema = resultOf(
  {},
  [...COMMON, CONFIRM_AGAIN, GROUP_REFUSAL.last_owner],
  {},
);
export type LeaveHouseholdResult = z.infer<typeof leaveHouseholdResultSchema>;

/** Ask for one athlete's export. The answer is good for one download, by this login in this session. */
export const askForExportSchema = z.strictObject({
  clientId: lowerCaseUuidSchema,
  profilePublicId: lowerCaseUuidSchema,
});
export type AskForExport = z.infer<typeof askForExportSchema>;
export const askForExportResultSchema = resultOf(
  {
    /** The download's address carries it; the page's never does. */
    exportRequestPublicId: lowerCaseUuidSchema,
    /** `EXPORT_REQUEST_MINUTES` after the ask. */
    endsAt: z.iso.datetime(),
  },
  OWNERS,
  {},
);
export type AskForExportResult = z.infer<typeof askForExportResultSchema>;
