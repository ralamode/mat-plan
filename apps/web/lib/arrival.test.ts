import { describe, expect, it } from 'vitest';

import { ARRIVAL_MS, noteArrival, takeArrival, takeArrivalAthlete } from './arrival';

const PROGRAM = '019826b4-0000-7000-8000-0000000000a1';
const OTHER = '019826b4-0000-7000-8000-0000000000a2';
const ATHLETE = '019826b4-0000-7000-8000-0000000000b1';

describe('the editor’s message to the program page after a Save', () => {
  it('is taken once, by the program it names', () => {
    noteArrival(PROGRAM, 'Heavy A saved.', { now: 1_000 });
    expect(takeArrival(OTHER, 1_100)).toBeNull();
    expect(takeArrival(PROGRAM, 1_100)).toBe('Heavy A saved.');
    expect(takeArrival(PROGRAM, 1_200)).toBeNull();
  });

  it('🔴 a message older than ARRIVAL_MS is dropped: a page opened later moves nothing', () => {
    noteArrival(PROGRAM, 'Heavy A saved.', { now: 1_000 });
    expect(takeArrival(PROGRAM, 1_000 + ARRIVAL_MS + 1)).toBeNull();
    // Dropped, not kept for a later page.
    expect(takeArrival(PROGRAM, 1_000)).toBeNull();
    noteArrival(PROGRAM, 'Heavy A saved.', { now: 1_000 });
    expect(takeArrival(PROGRAM, 1_000 + ARRIVAL_MS)).toBe('Heavy A saved.');
  });
});

describe('the starter’s athlete, beside the message', () => {
  it('is taken once, by the program it names, and leaves the message to its own take', () => {
    noteArrival(PROGRAM, 'Copied.', { athletePublicId: ATHLETE, now: 1_000 });
    expect(takeArrivalAthlete(OTHER, 1_100)).toBeNull();
    expect(takeArrivalAthlete(PROGRAM, 1_100)).toBe(ATHLETE);
    expect(takeArrivalAthlete(PROGRAM, 1_100)).toBeNull();
    expect(takeArrival(PROGRAM, 1_100)).toBe('Copied.');
    expect(takeArrival(PROGRAM, 1_100)).toBeNull();
  });

  it('🔴 either take may run first: the message first leaves the athlete', () => {
    noteArrival(PROGRAM, 'Copied.', { athletePublicId: ATHLETE, now: 1_000 });
    expect(takeArrival(PROGRAM, 1_100)).toBe('Copied.');
    expect(takeArrivalAthlete(PROGRAM, 1_100)).toBe(ATHLETE);
    expect(takeArrivalAthlete(PROGRAM, 1_100)).toBeNull();
  });

  it('is none when the note names no athlete, and the message is still there', () => {
    noteArrival(PROGRAM, 'Heavy A saved.', { now: 1_000 });
    expect(takeArrivalAthlete(PROGRAM, 1_100)).toBeNull();
    expect(takeArrival(PROGRAM, 1_100)).toBe('Heavy A saved.');
  });

  it('🔴 a new note replaces both halves: a later Save leaves no athlete from an earlier copy', () => {
    noteArrival(PROGRAM, 'Copied.', { athletePublicId: ATHLETE, now: 1_000 });
    noteArrival(PROGRAM, 'Heavy A saved.', { now: 1_500 });
    expect(takeArrivalAthlete(PROGRAM, 1_600)).toBeNull();
    expect(takeArrival(PROGRAM, 1_600)).toBe('Heavy A saved.');
  });

  it('🔴 an athlete older than ARRIVAL_MS is dropped, as the message is', () => {
    noteArrival(PROGRAM, 'Copied.', { athletePublicId: ATHLETE, now: 1_000 });
    expect(takeArrivalAthlete(PROGRAM, 1_000 + ARRIVAL_MS + 1)).toBeNull();
    expect(takeArrival(PROGRAM, 1_000 + ARRIVAL_MS + 1)).toBeNull();
    // Both halves taken (stale): the note is gone, not kept for a later page.
    expect(takeArrivalAthlete(PROGRAM, 1_000)).toBeNull();
    noteArrival(PROGRAM, 'Copied.', { athletePublicId: ATHLETE, now: 1_000 });
    expect(takeArrivalAthlete(PROGRAM, 1_000 + ARRIVAL_MS)).toBe(ATHLETE);
  });
});
