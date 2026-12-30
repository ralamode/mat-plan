import { deepFreeze } from '../program/fixtures/build';
import { fixtureIds } from '../program/fixtures/ids';
import type {
  AskForExportResult,
  ChangeRoleResult,
  GroupPeopleForMember,
  GroupPeopleForOwner,
  LeaveHouseholdResult,
  RemoveMemberResult,
} from './shapes';

/**
 * **A group's named fixtures** (`@mat-plan/shared/group/fixtures`). **All invented**, on the fixture
 * world's Saturday, 2026-11-14. Deep-frozen. The two forms are one group, read by two of its adults.
 */

const FIRST = fixtureIds.membership(1);
const SECOND = fixtureIds.membership(2);
const THIRD = fixtureIds.membership(3);

const changes: GroupPeopleForOwner['changes'] = [
  { change: 'made_owner', day: '2026-11-12' },
  { change: 'made_member', day: '2026-11-12' },
  { change: 'removed', day: '2026-11-03' },
];

/** Two adults joined on one day, so they look alike. One invite works and one has ended. */
export const groupPeopleOwner: GroupPeopleForOwner = deepFreeze({
  yourMembershipPublicId: FIRST,
  adults: [
    { membershipPublicId: FIRST, role: 'owner', joinedOn: '2026-09-01', you: true },
    { membershipPublicId: SECOND, role: 'owner', joinedOn: '2026-10-20' },
    { membershipPublicId: THIRD, role: 'member', joinedOn: '2026-10-20' },
  ],
  invites: [
    {
      invitePublicId: fixtureIds.invite(1),
      invitedAddress: 'sam@example.com',
      worksUntil: '2026-11-18',
      ended: false,
    },
    {
      invitePublicId: fixtureIds.invite(2),
      invitedAddress: 'parent@example.com',
      worksUntil: '2026-11-10',
      ended: true,
    },
  ],
  changes,
  canChangeRoles: true,
  canRemoveMembers: true,
});

export const groupPeopleMember: GroupPeopleForMember = deepFreeze({
  yourMembershipPublicId: THIRD,
  adults: [
    { role: 'owner', joinedOn: '2026-09-01' },
    { role: 'owner', joinedOn: '2026-10-20' },
    { role: 'member', joinedOn: '2026-10-20', you: true },
  ],
  changes,
  canChangeRoles: false,
  canRemoveMembers: false,
});

const refused = <const R extends string>(reason: R) => ({ ok: false, reason }) as const;

export const CHANGE_ROLE_RESULTS = deepFreeze({
  madeAdmin: { ok: true, role: 'owner' },
  changedSince: { ok: true, role: 'member', applied: false },
  lastOwner: refused('last_owner'),
  notOwner: refused('not_owner'),
} satisfies Record<string, ChangeRoleResult>);

export const REMOVE_MEMBER_RESULTS = deepFreeze({
  removed: { ok: true },
  lastOwner: refused('last_owner'),
  confirmAgain: refused('confirm_again'),
} satisfies Record<string, RemoveMemberResult>);

export const LEAVE_HOUSEHOLD_RESULTS = deepFreeze({
  left: { ok: true },
  lastOwner: refused('last_owner'),
} satisfies Record<string, LeaveHouseholdResult>);

export const ASK_FOR_EXPORT_RESULTS = deepFreeze({
  asked: {
    ok: true,
    exportRequestPublicId: fixtureIds.exportRequest(1),
    endsAt: '2026-11-14T22:25:00Z',
  },
  tooMany: refused('retry'),
} satisfies Record<string, AskForExportResult>);
