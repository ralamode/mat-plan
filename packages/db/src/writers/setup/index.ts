/**
 * The setup writers (Beta 1 G1, chunk 2w plan 2w1; joining and declining, `JOIN-1`): what
 * `packages/db/src/index.ts` publishes to the app. **Named exports only**: `setupScope` and
 * `joinScope` (`./scope`) stay inside `writers/setup/`.
 */
export {
  declineInvite,
  joinAnswerWithoutClerk,
  joinHousehold,
  type JoinHouseholdOutcome,
} from './join-household';
export {
  setupAnswerWithoutClerk,
  setupHousehold,
  type SetupHouseholdOutcome,
} from './setup-household';
