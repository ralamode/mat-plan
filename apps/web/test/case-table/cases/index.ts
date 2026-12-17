import type { Case } from '../case';
import { noHouseholdTick } from './no-household-tick';
import { rg08 } from './rg08';
import { rg10 } from './rg10';
import { rg11 } from './rg11';
import { rg48 } from './rg48';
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
  rg10,
  rg11,
  rg48,
];
