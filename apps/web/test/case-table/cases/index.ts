import type { Case } from '../case';
import { noHouseholdTick } from './no-household-tick';
import { tickReadUntick } from './tick-read-untick';
import { untickRefusedInput } from './untick-refused-input';

/** Every case, once. `fake-runner.test.ts` checks this list against the directory. */
export const CASES: readonly Case[] = [tickReadUntick, untickRefusedInput, noHouseholdTick];
