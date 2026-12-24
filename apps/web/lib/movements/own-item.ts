/**
 * One exercise the group added, as the rename screen lists it (`MOV-1`). Here and not in the DAL
 * module that builds it (`lib/dal/program/own-items.ts`), because the screen's island imports it.
 */
export type OwnItemDTO = {
  publicId: string;
  name: string;
  /** Whether a live log of the group's own athletes names it. Never how many: a row is one set. */
  inLogs: boolean;
  /** The library movement this name reads as, or `null`: the picker's own rule, nothing fuzzier. */
  libraryName: string | null;
};
