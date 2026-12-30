// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { NOTICE_CONTACT_ID } from '@/app/privacy/notice-article';
import { APP_HOME_PATH, PRIVACY_PATH } from '@/lib/constants';

import { NO_HOUSEHOLD_COPY } from './onboarding-copy';
import { code, WEB_DIR } from '@/test/source-scan';

import { NoHouseholdState } from './no-household-state';

/**
 * COMPONENT TIER (RTL/jsdom, the `picker-empty-state.test.tsx` pattern). `NoHouseholdState` is a pure
 * sync Server Component, so RTL renders it directly.
 *
 * What this tier CAN'T see — stated so it isn't mistaken for full coverage: jsdom has no layout and no
 * cascade, so contrast and the 360px width math are not measured here. Those come from
 * `/design/tokens`, where the block renders as a `SurfacesCell` cell and `e2e/a11y.spec.ts` runs axe in
 * BOTH themes plus a per-cell overflow check at 360px. The screen itself is **further out of
 * Playwright's reach than the empty picker**: it needs zero live households, which breaks
 * `selectProfile` in every other spec against the one shared seeded DB. `screenshot:ephemeral --state
 * no-household` is the only way to see it rendered in the real app.
 */
afterEach(cleanup);

/** The last paragraph, as it read before the notice link went in. */
const NEXT_LINE =
  'Otherwise, ask for help at the address in the privacy notice. Adding an account is done by hand, and nothing on this screen can do it.';

describe('NoHouseholdState', () => {
  it('renders NO heading — the page’s own h1 already branches to this state’s heading', () => {
    // The distinction from `PickerEmptyState`, which DOES carry an `<h2>`: there the page keeps
    // "Who's logging today?" as the `<h1>` and the block needs its own label. Here `p/page.tsx`
    // swaps the `<h1>` to `NO_HOUSEHOLD_COPY.heading`, so a heading in here would either duplicate it
    // or add a second, competing one.
    render(<NoHouseholdState />);
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
  });

  it('states what a household is, the wrong-account fix, and that the screen is a dead end', () => {
    const { container } = render(<NoHouseholdState />);
    expect(container.querySelectorAll('p')).toHaveLength(5);
    // In this order: "Otherwise" in `next` answers `wrongAccount`, so nothing goes between those two.
    expect([...container.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      NO_HOUSEHOLD_COPY.what,
      NO_HOUSEHOLD_COPY.checkAgainHint,
      NO_HOUSEHOLD_COPY.checkAgain,
      NO_HOUSEHOLD_COPY.wrongAccount,
      NEXT_LINE,
    ]);
  });

  it('links "privacy notice" to the notice’s contact section, in the same sentence as before', () => {
    // The sentence is pinned whole (a contract test): splitting it round the link changed no word.
    expect(
      NO_HOUSEHOLD_COPY.nextBefore + NO_HOUSEHOLD_COPY.nextLink + NO_HOUSEHOLD_COPY.nextAfter,
    ).toBe(NEXT_LINE);
    const { container } = render(<NoHouseholdState />);
    const link = screen.getByRole('link', { name: NO_HOUSEHOLD_COPY.nextLink });
    expect(link.getAttribute('href')).toBe(`${PRIVACY_PATH}#${NOTICE_CONTACT_ID}`);
    // Same tab: nothing on this screen is lost by leaving it.
    expect(link.getAttribute('target')).toBeNull();
    // The full stop sits with the link, so no line can start with it.
    const kept = link.parentElement;
    expect(kept?.className).toContain('whitespace-nowrap');
    expect(kept?.textContent).toBe(`${NO_HOUSEHOLD_COPY.nextLink}.`);
    expect(container.querySelectorAll('a')).toHaveLength(2);
  });

  it('offers Check again as a native link home, so it is a full load even from /p itself', () => {
    render(<NoHouseholdState />);
    const link = screen.getByRole('link', { name: NO_HOUSEHOLD_COPY.checkAgain });
    expect(link.getAttribute('href')).toBe(APP_HOME_PATH);
    // A `<Link>` renders the same `<a>`, so what tells them apart is the source.
    const src = code(join(WEB_DIR, 'components/onboarding/no-household-state.tsx'));
    expect(src).not.toMatch(/next\/link/);
  });

  it('🔴 stays PROVIDER-FREE — it renders where there is no ClerkProvider', () => {
    // ⚠️ The surviving half of a guard 1c-3b deleted. That test ("offers NO control at all") had two
    // reasons: one expired when sign-out shipped, and one did NOT — `design/tokens/inventory.tsx`
    // renders this component directly, and both harnesses blank the Clerk keys on purpose, so a
    // `useClerk()` component reachable from `/design/tokens` would THROW there. The obvious next
    // edit is to move the sign-out button INTO this component, which `NO_HOUSEHOLD_COPY.wrongAccount`
    // all but prescribes. This is what makes that edit fail here instead of on the tokens page.
    //
    // A SOURCE scan, because the failure is a throw at render time under a condition this suite does
    // not reproduce — rendering it successfully here proves nothing about the keyless harness.
    const src = code(join(WEB_DIR, 'components/onboarding/no-household-state.tsx'));
    expect(src).not.toMatch(/useClerk|@clerk/);
  });

  it('says nothing only an OPERATOR could act on — the copy is cause-free', () => {
    // `householdState()` answers `'none'` for five situations (unseeded deploy · table missing ·
    // parent with no membership · the maintainer pre-correction · the wrong Google account). A line
    // naming one of them is false for the other four, and the maintainer's three are served by
    // `scope_outcome` in Sentry and the runbook, not by a line on a family's screen. This fails the
    // moment someone "helpfully" adds "the database may not be seeded yet".
    const { container } = render(<NoHouseholdState />);
    expect(container.textContent?.toLowerCase()).not.toMatch(
      // `\benv\b` because a bare `env` fires on "seven"/"eleven". `admin` is PREFIX-bounded only:
      // "ask your administrator" is the plausible future edit to family-facing copy, and `\badmin\b`
      // would stop matching it. "administer" is a false positive worth paying for.
      /seed|database|deploy|migration|localhost|\badmin|\benv\b|environment/,
    );
  });

  it('never says nobody invited the reader (RG48: a join-only admission sees this screen too)', () => {
    // Beta 1 spec O1 / RG48: an adult whose only admission is a JOIN one lands here, and was invited.
    // So the copy may not claim they were not, nor say anything about the household that admission
    // names. ⚠️ A regex only catches the phrasings someone thought of: the real control is a human
    // reading the copy against the causes list in `NO_HOUSEHOLD_COPY`'s docblock (lane O's plan § O-6).
    const { container } = render(<NoHouseholdState />);
    expect(container.textContent?.toLowerCase().replace(/’/g, "'")).not.toMatch(
      /not invited|wasn't invited|not been invited|haven't been invited|uninvited|no invitation|no invite|nobody/,
    );
  });
});
