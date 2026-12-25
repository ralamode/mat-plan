import type { Weekday } from '@mat-plan/shared';

/**
 * **What was picked in Put on, kept while someone changes a weight** (chunk 9 plan P9). The weight
 * check says a weight is changed in its workout, which is another page: without this, making the
 * careful choice cost every pick, and starting anyway cost one tap (UX P1, 2026-12-24).
 *
 * Kept from the first check until a Start succeeds, for one program and one day (`today`: "tomorrow"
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

let kept: PutOnPicks | null = null;

export function keepPicks(picks: PutOnPicks): void {
  kept = picks;
}

export function keptPicks(programPublicId: string, today: string): PutOnPicks | null {
  return kept?.programPublicId === programPublicId && kept.today === today ? kept : null;
}

/** Drops the picks kept for this program; another program's stay. */
export function dropPicks(programPublicId: string): void {
  if (kept?.programPublicId === programPublicId) kept = null;
}
