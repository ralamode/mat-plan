import { fixtureIds } from '@mat-plan/shared/program/fixtures';
import { afterEach, describe, expect, it } from 'vitest';

import {
  dropPicks,
  dropSent,
  keepPicks,
  keptPicks,
  type PutOnPicks,
  reopenPicks,
} from './put-on-picks';

/** The picks are kept for one program: a second program's page neither shows nor changes them. */
const FAMILY = fixtureIds.program('p1');
const OTHER = fixtureIds.program('p2');
const TODAY = '2026-11-14';
const [one, two] = [fixtureIds.athlete('a1'), fixtureIds.athlete('a2')];
const picksFor = (programPublicId: string, ...who: string[]): PutOnPicks => ({
  programPublicId,
  today: TODAY,
  picked: new Set(who),
  when: 'today',
  days: new Set(),
});
const picked = (programPublicId: string) => [...(keptPicks(programPublicId, TODAY)?.picked ?? [])];

// Module state: whichever program holds it, the next test starts with none.
afterEach(() => {
  dropPicks(FAMILY);
  dropPicks(OTHER);
});

describe('the picks belong to one program', () => {
  it('another program’s sheet does not open with them', () => {
    keepPicks(picksFor(FAMILY, one));
    expect(keptPicks(OTHER, TODAY)).toBeNull();
    expect(reopenPicks(OTHER, TODAY)).toBeNull();
    expect(picked(FAMILY)).toEqual([one]);
  });

  it('a Start on another program drops none of them', () => {
    keepPicks(picksFor(FAMILY, one, two));
    dropPicks(OTHER);
    dropSent(OTHER, [one]);
    expect(picked(FAMILY)).toEqual([one, two]);
  });

  it('who a late Start put on one program can still be picked for another', () => {
    keepPicks(picksFor(FAMILY, one));
    dropSent(FAMILY, [one]);
    // On the program they were sent to, they stay out until the sheet opens again.
    keepPicks(picksFor(FAMILY, one, two));
    expect(picked(FAMILY)).toEqual([two]);
    keepPicks(picksFor(OTHER, one, two));
    expect(picked(OTHER)).toEqual([one, two]);
  });

  it('two late Starts, one after the other: neither’s people come back', () => {
    keepPicks(picksFor(FAMILY, one, two));
    dropSent(FAMILY, [one]);
    dropSent(FAMILY, [two]);
    keepPicks(picksFor(FAMILY, one, two));
    expect(picked(FAMILY)).toEqual([]);
  });

  it('opening another program’s sheet does not bring back who just landed on this one', () => {
    keepPicks(picksFor(FAMILY, one));
    dropSent(FAMILY, [one]);
    reopenPicks(OTHER, TODAY);
    keepPicks(picksFor(FAMILY, one, two));
    expect(picked(FAMILY)).toEqual([two]);
    // This program's own opening does: whoever is in it from then on was picked again.
    reopenPicks(FAMILY, TODAY);
    keepPicks(picksFor(FAMILY, one, two));
    expect(picked(FAMILY)).toEqual([one, two]);
  });
});
