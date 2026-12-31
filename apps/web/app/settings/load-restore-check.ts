/** The lists, box and buttons of Restore's weight check, with what the page asks of them. */
export type RestoreCheckUi = typeof import('./restore-check');

/** After this long, the wait ends as a failed load. A script has no time limit of its own. */
export const LOAD_LIMIT_MS = 10_000;

let loaded: RestoreCheckUi | null = null;

/**
 * **Loads the weight check when Restore is tapped** (chunk 9 plan P10): most visits to Group settings
 * never need it. Rejects when it can't load or takes longer than `LOAD_LIMIT_MS`; the caller then
 * sends nothing. Called again, it fetches a failed file anew, and joins one that is still on its way.
 */
export async function loadRestoreCheck(): Promise<RestoreCheckUi> {
  if (loaded) return loaded;
  let limit: ReturnType<typeof setTimeout> | undefined;
  try {
    loaded = await Promise.race([
      import('./restore-check'),
      new Promise<never>((_, reject) => {
        limit = setTimeout(
          () => reject(new Error('The weight check took too long')),
          LOAD_LIMIT_MS,
        );
      }),
    ]);
    return loaded;
  } finally {
    clearTimeout(limit);
  }
}
