/**
 * The day page's writers (FAM-1 lane E, [guide](../../../../../docs/features/day-writers.md)): the
 * one row writer for every tracking type, with its un-tick and re-tick (11b), and Change
 * (`amendRow`, 11c-i), and the extras' three writes (Beta 1 G1 chunk 2w, 2w8).
 */
export { amendRow } from './amend-row';
export { addExtra, removeExtra, restoreExtra } from './extras';
export { logRow, retickRow, untickRow } from './log-row';
