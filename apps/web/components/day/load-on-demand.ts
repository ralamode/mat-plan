import { isNowhere } from '@/lib/a11y/focus-handoff';

/**
 * Code the day page fetches only once it can be used, so it stays out of the page's own bundle
 * (PERF-1's per-route budget): Program order, Add an extra and Move day.
 */

/** How long a tap waits for a sheet before it says it could not open. */
export const SHEET_WAIT_MS = 10_000;

/** Where `requestIdleCallback` is missing (Safari), idle work waits this long after mount. */
const IDLE_FALLBACK_MS = 1000;

/**
 * One load per document, shared by the prefetch and every tap. A failure clears it, so the next call
 * loads again. A load that only stalls is kept, and the next call waits on it: clearing it would not
 * help, because the bundler's runtime shares one request per file.
 */
export function loadOnce<T>(load: () => Promise<T>) {
  let loading: Promise<T> | null = null;
  let loaded: T | null = null;
  const get = (): Promise<T> => {
    loading ??= load().then(
      (value) => (loaded = value),
      (error: unknown) => {
        loading = null;
        throw error;
      },
    );
    return loading;
  };
  return {
    get,
    /** What has landed, read synchronously, so a tap after a prefetch opens in the same frame. */
    now: () => loaded,
    /** A prefetch that fails says nothing: the tap that needs it tries again and reports. */
    prefetch: () => {
      get().catch(() => {
        /* Silent on purpose: the tap that needs it loads again, and says so if that fails. */
      });
    },
  };
}

/** Runs `run` once the browser is idle; returns what cancels it. */
export function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, IDLE_FALLBACK_MS);
  return () => window.clearTimeout(id);
}

/** `promise`, or a rejection once `ms` have passed. The load itself goes on, for the next tap. */
export async function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('load: no answer in time')), ms);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Watches for the person moving on from `opener`: a tap anywhere else, or focus going anywhere
 * else. Both, because iOS Safari does not focus a tapped button. Returns the answer, and stops.
 *
 * `tap: 'click'` counts only a completed tap; `pointerdown` also counts a thumb that starts to
 * scroll. `onMoveOn` runs once, as it happens.
 */
export function watchForMoveOn(
  opener: HTMLElement | null,
  { tap = 'pointerdown', onMoveOn }: { tap?: 'pointerdown' | 'click'; onMoveOn?: () => void } = {},
): () => boolean {
  let moved = false;
  const move = () => {
    if (moved) return;
    moved = true;
    onMoveOn?.();
  };
  const onTap = (event: Event) => {
    if (!(event.target instanceof Node && opener?.contains(event.target))) move();
  };
  const onFocus = (event: Event) => {
    if (!isNowhere(event.target instanceof Element ? event.target : null, opener)) move();
  };
  document.addEventListener(tap, onTap, true);
  document.addEventListener('focusin', onFocus, true);
  return () => {
    document.removeEventListener(tap, onTap, true);
    document.removeEventListener('focusin', onFocus, true);
    return moved;
  };
}
