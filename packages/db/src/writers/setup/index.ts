/**
 * The setup writer (Beta 1 G1, chunk 2w plan 2w1): what `packages/db/src/index.ts` publishes to the
 * app. **Named exports only**: `setupScope` (`./scope`) stays inside `writers/setup/`.
 */
export {
  setupAnswerWithoutClerk,
  setupHousehold,
  type SetupHouseholdOutcome,
} from './setup-household';
