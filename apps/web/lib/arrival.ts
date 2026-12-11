/**
 * What the workout editor hands the program page it returns to after a Save (FAM-1 7b-ii's owed
 * follow-up): the page's message, once. Save leaves the editor (`router.replace`), its button
 * unmounts with the page, and Next's router leaves focus where it was, so without this focus drops
 * to `<body>` and nothing says the workout was saved.
 *
 * **Module state, one per document.** A client navigation keeps it, so the program page that mounts
 * next takes it; a reload starts empty, so a page opened fresh never moves focus. It is taken once,
 * and only by the program it names, and only within `ARRIVAL_MS` of the Save: a navigation that
 * failed must not leave a message for a program page opened minutes later.
 *
 * **The starter's athlete** (Beta 1 crossing 2, the fixture step; spec § Delta 7, decision 11). The
 * starter's copy may name the athlete whose not-on-a-program page opened it, so the copy's program
 * page can offer to put them on it. The note carries it beside the message, and each half is taken
 * on its own: `takeArrival` takes the message (its string return is unchanged) and
 * `takeArrivalAthlete` takes the athlete. Neither take clears the other half, so the two readers
 * may run in either order, as a child's effect runs before its parent's. A new note replaces both
 * halves: a Save that names no athlete leaves none from an earlier copy. A half nobody takes stays
 * until `ARRIVAL_MS` passes, so a second visit to the same program inside it is offered it.
 *
 * ⚠️ The athlete is **untrusted**: another flow's code wrote it, and a fresh note may not be this
 * one's. Its reader matches it against the page's own candidates and falls back to today's sheet
 * when it is absent, stale or matches none. Never put it in a URL (a query string keeps a child's id in history
 * and in copied links). Take it in an effect, never during render: the server's copy of this module
 * is empty and shared across requests. Never overwrite state on a `null` take: StrictMode runs an
 * effect twice in development, and the second take is `null`.
 *
 * Contract-owned since chunk 0 PR 13 (BETA1-G1): the editor writes it, the program page takes it,
 * and the starter's copy writes it too. Per-document client state: never imported by a Server
 * Component, whose module would be shared across requests.
 */
export const ARRIVAL_MS = 5_000;

type Note = {
  programPublicId: string;
  at: number;
  message: string | null;
  athletePublicId: string | null;
};

let pending: Note | null = null;

export type ArrivalOptions = {
  /** The athlete the program page may offer to put on it (the starter's copy only). */
  athletePublicId?: string;
  now?: number;
};

export function noteArrival(
  programPublicId: string,
  message: string,
  { athletePublicId, now = Date.now() }: ArrivalOptions = {},
): void {
  pending = { programPublicId, at: now, message, athletePublicId: athletePublicId ?? null };
}

/** Takes one half of the note for this program; drops the note once both halves are gone. */
function take(
  half: 'message' | 'athletePublicId',
  programPublicId: string,
  now: number,
): string | null {
  if (pending?.programPublicId !== programPublicId) return null;
  const note = pending;
  const value = note[half];
  note[half] = null;
  if (note.message === null && note.athletePublicId === null) pending = null;
  return now - note.at <= ARRIVAL_MS ? value : null;
}

/** The message left for this program, once and while fresh; `null` when there is none. */
export function takeArrival(programPublicId: string, now = Date.now()): string | null {
  return take('message', programPublicId, now);
}

/**
 * The athlete the note names for this program, once and while fresh; `null` when there is none.
 * Untrusted (see the header): a hint to match against the page's own candidates, never an id to
 * act on.
 */
export function takeArrivalAthlete(programPublicId: string, now = Date.now()): string | null {
  return take('athletePublicId', programPublicId, now);
}
