import { act } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * Frames by hand: `requestAnimationFrame` queues, and the returned `flush` runs one frame (what
 * the frame queues runs at the next `flush`). A test can then tell "a frame later" from "a task
 * later", and no timer races the assertions. The caller restores the spy (`vi.restoreAllMocks`).
 */
export function manualFrames() {
  const queue: FrameRequestCallback[] = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => queue.push(cb));
  return () =>
    act(() => {
      for (const frame of queue.splice(0)) frame(0);
    });
}
