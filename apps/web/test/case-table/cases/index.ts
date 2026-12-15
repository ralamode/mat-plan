import type { Case } from '../case';
import { noHouseholdTick } from './no-household-tick';
import { rg08 } from './rg08';
import { rg11 } from './rg11';
import { tickReadUntick } from './tick-read-untick';
import { untickRefusedInput } from './untick-refused-input';
import { untickReloadRetick } from './untick-reload-retick';

/** Every case, once. `fake-runner.test.ts` checks this list against the directory. */
export const CASES: readonly Case[] = [
  tickReadUntick,
  untickRefusedInput,
  noHouseholdTick,
  untickReloadRetick,
  rg08,
  rg11,
];
