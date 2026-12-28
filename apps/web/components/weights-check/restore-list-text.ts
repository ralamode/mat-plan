/** The words of Restore's lists (chunk 9 plan P10), loaded with them when Restore is tapped. */
export const RESTORE_LIST_COPY = {
  /** `program`: the one program these weights are in, or `null` for several. */
  toChangeBefore: (program: string | null) =>
    `To change a weight, open ${program ?? 'its program'} in `,
  toChangeAfter: ' first. Everyone on the program gets the new number.',
  tickFirst: 'To restore, tick the box above.',
  keepArchived: 'Keep archived',
  keepArchivedFor: (name: string) => `Keep archived: ${name}`,
  restoreWith: 'Restore with these weights',
  restoreWithFor: (name: string) => `Restore with these weights: ${name}`,
  pending: 'Restoring…',
  pendingFor: (name: string) => `Restoring… ${name}`,
  tooMany: (name: string) =>
    `Too many weights to check at once. Remove workouts ${name} no longer needs from their programs, then restore them.`,
} as const;
