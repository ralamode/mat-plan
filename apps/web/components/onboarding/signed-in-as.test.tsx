// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NO_HOUSEHOLD_COPY } from './onboarding-copy';
import { SignedInAs } from './signed-in-as';
import { SIGNED_IN_AS_ID } from './signed-in-as-line';

type FakeUser = {
  primaryEmailAddress: { emailAddress: string } | null;
  emailAddresses: { emailAddress: string }[];
};
const clerk = vi.hoisted(() => ({ user: undefined as unknown }));
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: clerk.user }) }));

const SECONDARY = { emailAddress: 'second@example.com' };
const PRIMARY = { emailAddress: 'parent.one@example.com' };

function line(user: FakeUser | null | undefined) {
  clerk.user = user;
  const { container } = render(<SignedInAs />);
  return container.querySelector(`p#${SIGNED_IN_AS_ID}`);
}

afterEach(cleanup);

describe('SignedInAs (the no-group screen)', () => {
  it('names the primary address, not another one on the account', () => {
    const p = line({ primaryEmailAddress: PRIMARY, emailAddresses: [SECONDARY, PRIMARY] });
    expect(p?.textContent).toBe(`${NO_HOUSEHOLD_COPY.signedInAs} ${PRIMARY.emailAddress}`);
  });

  it.each([
    ['clerk-js is still loading', undefined],
    ['there is no user', null],
    ['the user has no primary address', { primaryEmailAddress: null, emailAddresses: [SECONDARY] }],
  ])('keeps an empty line in place when %s', (_when, user) => {
    const p = line(user);
    expect(p).not.toBeNull();
    expect(p?.textContent).toBe('');
  });
});
