import type { Case } from '../case';
import { changeStale } from './change-stale';
import { noHouseholdTick } from './no-household-tick';
import { renameGroup } from './rename-group';
import { renameGroupStale } from './rename-group-stale';
import { rg02 } from './rg02';
import { rg03 } from './rg03';
import { rg07 } from './rg07';
import { rg08 } from './rg08';
import { rg10 } from './rg10';
import { rg11 } from './rg11';
import { rg20 } from './rg20';
import { rg23 } from './rg23';
import { rg26 } from './rg26';
import { rg37 } from './rg37';
import { rg38 } from './rg38';
import { rg40 } from './rg40';
import { rg43 } from './rg43';
import { rg44 } from './rg44';
import { rg45 } from './rg45';
import { rg47 } from './rg47';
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
  rg02,
  rg03,
  rg07,
  rg08,
  rg10,
  rg11,
  rg20,
  rg23,
  rg26,
  rg37,
  rg38,
  rg40,
  rg43,
  rg44,
  rg45,
  rg47,
  rg48,
  renameGroup,
  renameGroupStale,
  changeStale,
];
