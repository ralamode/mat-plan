import { describe, expect, it } from 'vitest';
import {
  AGE_STATEMENT_VERSIONS,
  AGE_STATEMENT_WORDING,
  CURRENT_AGE_STATEMENT_VERSION,
} from './age-statement';

describe('the 13+ statement versions', () => {
  // A contract test: the literals belong on this side. A shipped wording is never edited; a new
  // wording is a new version (plan D2), so a change to this text must fail here.
  it("pins 'v1''s wording and approval date", () => {
    expect(AGE_STATEMENT_WORDING.v1).toEqual({
      text: "I'm 18 or older, and everyone I add will be 13 or older.",
      approved: '2026-12-16',
    });
  });

  it('lists only the versions the database CHECK accepts', () => {
    // household_members_age_statement_version_check; db:verify pins the CHECK to the list.
    expect(AGE_STATEMENT_VERSIONS).toEqual(['v1']);
  });

  it('has a wording for every version, and the current version is one of them', () => {
    expect(Object.keys(AGE_STATEMENT_WORDING).sort()).toEqual([...AGE_STATEMENT_VERSIONS].sort());
    expect(AGE_STATEMENT_VERSIONS).toContain(CURRENT_AGE_STATEMENT_VERSION);
  });
});
