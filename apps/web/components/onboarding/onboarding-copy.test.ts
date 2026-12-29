import { describe, expect, it } from 'vitest';

import { BODYWEIGHT_COPY, SETTINGS_COPY, SIGN_OUT_COPY } from '@/lib/constants';

import { NO_HOUSEHOLD_COPY, ONBOARDING_COPY, signOutConsequence } from './onboarding-copy';

/** The onboarding screens' words (BETA1-G1 chunk 0 PR 9; spec O1, O2; plan P35, P36). */
const strings = (copy: Record<string, unknown>) =>
  Object.values(copy).filter((v): v is string => typeof v === 'string');

describe('O2: the starter says how it was made', () => {
  it('pins its two lines, as the spec quotes them', () => {
    expect(ONBOARDING_COPY.aiLine).toBe('Drafted with AI help; every rep checked by a person.');
    expect(ONBOARDING_COPY.noFailure).toBe('No set ever goes to failure.');
  });

  it('never says "not by AI" (the prototype’s struck keys, P35)', () => {
    for (const line of [...strings(ONBOARDING_COPY), ...strings(NO_HOUSEHOLD_COPY)]) {
      expect(line).not.toMatch(/not\s+by\s+AI/i);
    }
  });
});

describe('O1: the no-household screen promises nothing (F6, W26; contract-refresh-3)', () => {
  it('never says "yet": the wrong account never resolves by waiting', () => {
    for (const line of strings(NO_HOUSEHOLD_COPY)) expect(line).not.toMatch(/\byet\b/i);
    expect(NO_HOUSEHOLD_COPY.subhead).toBe('Nothing is linked to this account.');
  });

  it('sends the reader to the privacy notice, not to a reply to the invitation', () => {
    const next =
      NO_HOUSEHOLD_COPY.nextBefore + NO_HOUSEHOLD_COPY.nextLink + NO_HOUSEHOLD_COPY.nextAfter;
    expect(next).toMatch(/privacy notice/);
    expect(next).not.toMatch(/repl/i);
    expect(NO_HOUSEHOLD_COPY.wrongAccount).not.toMatch(/\bfix\b/i);
  });
});

describe('the line under Sign out names no group on the no-group screen (Tech-Debt rank 173)', () => {
  it('the helper gives the no-group state its own line, and the picker’s other states the shared one', () => {
    expect(signOutConsequence(true)).toBe(NO_HOUSEHOLD_COPY.signOutConsequence);
    expect(signOutConsequence(false)).toBe(SIGN_OUT_COPY.consequence);
  });

  it('names no group, and promises no other account (open question B3)', () => {
    expect(SIGN_OUT_COPY.consequence).toMatch(/\bgroup\b/);
    expect(NO_HOUSEHOLD_COPY.signOutConsequence).not.toMatch(/\bgroup\b/i);
    expect(NO_HOUSEHOLD_COPY.signOutConsequence).not.toMatch(/different|another|other account/i);
    // The first sentence is the shared line's, true in every state: a rewording moves both.
    expect(
      NO_HOUSEHOLD_COPY.signOutConsequence.startsWith(SIGN_OUT_COPY.consequence.split('. ')[0]!),
    ).toBe(true);
  });
});

describe('O5: settings’ Help line points at the notice, never copies its address', () => {
  it('carries no email address and names the notice’s section', () => {
    for (const line of strings(ONBOARDING_COPY.help)) expect(line).not.toMatch(/@/);
    expect(ONBOARDING_COPY.help.feedbackAfter).toMatch(/Asking for anything/);
  });
});

describe('the duplicate weigh-in hint routes to Help by the headings a reader passes on the way', () => {
  // `BODYWEIGHT_COPY.duplicates` writes "Help" as a literal: `lib/constants` cannot import this
  // module (it imports `lib/constants`). This pins that literal to the Help section's heading. It
  // lives here, in lane O's file, because the day page's tests may not import onboarding copy.
  it('every case names (Group settings → Help) from the two headings', () => {
    const route = `(${SETTINGS_COPY.heading} → ${ONBOARDING_COPY.help.heading})`;
    for (const values of [
      ['1 lb', '1 lb'],
      ['1 lb', '1 lb', '1 lb'],
      ['1 lb', '2 lb'],
    ])
      expect(BODYWEIGHT_COPY.duplicates(values)).toContain(route);
  });
});
