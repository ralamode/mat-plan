import { describe, expect, it } from 'vitest';
import {
  AUDIENCE_STATEMENT_VERSIONS,
  AUDIENCE_STATEMENT_WORDING,
  CURRENT_AUDIENCE_STATEMENT_VERSION,
  isCurrentAudienceStatement,
  type AudienceStatementVersion,
} from './audience-statement';

describe('the 13+ statement versions', () => {
  // A contract test: the literals belong on this side. A shipped wording is never edited; a new
  // wording is a new version (plan D2), so a change to this text must fail here.
  it("pins 'v1''s wording and approval date", () => {
    expect(AUDIENCE_STATEMENT_WORDING.v1).toEqual({
      text: "I'm 18 or older, and everyone I add will be 13 or older.",
      approved: '2026-12-16',
    });
  });

  it('lists only the versions the database CHECK accepts', () => {
    // household_members_audience_statement_version_check; db:verify pins the CHECK to the list.
    expect(AUDIENCE_STATEMENT_VERSIONS).toEqual(['v1']);
  });

  it('has a wording for every version, and the current version is one of them', () => {
    expect(Object.keys(AUDIENCE_STATEMENT_WORDING).sort()).toEqual(
      [...AUDIENCE_STATEMENT_VERSIONS].sort(),
    );
    expect(AUDIENCE_STATEMENT_VERSIONS).toContain(CURRENT_AUDIENCE_STATEMENT_VERSION);
  });
});

describe('isCurrentAudienceStatement', () => {
  /** Another version, as a cast: an id no wording will ever have, so it stays unlisted. */
  const OTHER = 'v0' as AudienceStatementVersion;

  it('takes the current version', () => {
    expect(isCurrentAudienceStatement(CURRENT_AUDIENCE_STATEMENT_VERSION)).toBe(true);
  });

  it('refuses a listed version once another is current (list membership is not enough)', () => {
    expect(AUDIENCE_STATEMENT_VERSIONS).toContain('v1');
    expect(isCurrentAudienceStatement('v1', OTHER)).toBe(false);
    expect(isCurrentAudienceStatement(OTHER, OTHER)).toBe(true);
  });

  it('refuses an unlisted version and no version', () => {
    expect(isCurrentAudienceStatement(OTHER)).toBe(false);
    expect(isCurrentAudienceStatement(undefined as never)).toBe(false);
  });
});
