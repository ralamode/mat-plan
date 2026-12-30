import { formatList } from '@/lib/i18n/plural';

/**
 * The words Put on and the move copy share, apart from `builder-text.ts`: the day page loads the Move
 * day sheet, and through it only this, never the whole builder's words (PERF-1).
 */
export const STARTING = 'Starting';
/** Above the footer: who is about to start, by name, so the dialog confirms what it will do. */
export const startingNamesText = (names: readonly string[]) => `${STARTING}: ${formatList(names)}`;
