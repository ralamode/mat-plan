import type { Weekday } from '@mat-plan/shared';

/**
 * **What was picked in Put on, kept while someone changes a weight** (chunk 9 plan P9). The weight
 * check says a weight is changed in its workout, which is another page: without this, making the
 * careful choice cost every pick, and starting anyway cost one tap (UX P1, 2026-12-24).
 *
 * Kept from the first check until a Start succeeds (one that lands after the sheet was closed takes
 * out only who it sent, `dropSent`), for one program and one day (`today`: "tomorrow"
 * means another day after midnight). **Module state, one per document**, as `lib/arrival.ts`: a
 * client navigation keeps it, a reload starts empty. Never in a URL: it names athletes. Read and
 * written only in event handlers, never while rendering, since the server's copy is shared.
 *
 * Untrusted when read back: the dialog keeps only athletes the page still offers.
 */
export type PutOnPicks = {
  programPublicId: string;
  today: string;
  picked: ReadonlySet<string>;
  when: 'today' | 'tomorrow';
  days: ReadonlySet<Weekday>;
};

/** `landed`: who a late Start put on since the sheet last opened, whom it may still show ticked. */
let kept: (PutOnPicks & { landed: ReadonlySet<string> }) | null = null;

const without = (ids: ReadonlySet<string>, gone: ReadonlySet<string>) =>
  new Set([...ids].filter((id) => !gone.has(id)));

export function keepPicks(picks: PutOnPicks): void {
  const landed = kept?.programPublicId === picks.programPublicId ? kept.landed : new Set<string>();
  kept = { ...picks, picked: without(picks.picked, landed), landed };
}

/** The picks for a sheet that is opening: it starts from these, so nobody in it has just landed. */
export function reopenPicks(programPublicId: string, today: string): PutOnPicks | null {
  if (kept?.programPublicId === programPublicId) kept = { ...kept, landed: new Set() };
  return keptPicks(programPublicId, today);
}

export function keptPicks(programPublicId: string, today: string): PutOnPicks | null {
  return kept?.programPublicId === programPublicId && kept.today === today ? kept : null;
}

/**
 * A Start landed after the sheet was closed: who it sent is done with, whoever was picked since is
 * not. The open sheet can still show them ticked, so closing it leaves them out too (`landed`).
 * **It never drops the picks**, even with nobody left: the sheet may be open again with someone
 * new ticked, and closing it must still remember them. The next opening drops an empty one.
 */
export function dropSent(programPublicId: string, sent: readonly string[]): void {
  if (kept?.programPublicId !== programPublicId) return;
  const landed = new Set([...kept.landed, ...sent]);
  kept = { ...kept, picked: without(kept.picked, landed), landed };
}

/** Drops the picks kept for this program; another program's stay. */
export function dropPicks(programPublicId: string): void {
  if (kept?.programPublicId === programPublicId) kept = null;
}
