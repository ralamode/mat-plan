/**
 * **The program page's words for moving a workout and changing an athlete's days** (BETA1-G1 chunk 0
 * PR 9, P36; spec P2). Lane P's module: chunk 4a fills it, including the move's and Change days'
 * refusal lines, each a function of its context (`Record<MoveWorkoutRefusal, (ctx) => { message,
 * reload }>`, plan P40), once PR 8 narrows the refusal subsets.
 */
export const MOVE_COPY = {
  moveDay: 'Move day',
  changeDays: 'Change days',
} as const;
