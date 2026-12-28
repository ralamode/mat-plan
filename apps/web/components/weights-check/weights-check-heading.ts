/**
 * A weight check's heading, apart from `weights-check-text.ts`'s other words: Group settings and "Add
 * an athlete" load it with the page, and the rest only with the lists.
 */
export const WEIGHTS_CHECK_HEADING = {
  title: 'Check these weights',
  /** Said, and shown first, when a second answer differs from what was kept. */
  changedSince: 'The weights changed. Check them again.',
} as const;
