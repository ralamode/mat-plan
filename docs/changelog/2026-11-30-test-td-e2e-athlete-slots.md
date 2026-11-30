# The e2e household has room for retries: a test-only athlete cap

The Playwright suite's one household was capped at 25 athletes, the production cap, and a fresh run
spent about 22 of them, so a few retries reached the cap. A spec then failed with "household full",
looking like the feature under test had broken.

While the test session bypass is armed (`e2e:local`, CI's smoke and `screenshot:ephemeral`, all
against a local throwaway database), the cap is now `E2E_HOUSEHOLD_ATHLETES` (100). Production's cap
is unchanged. Plan: [td-e2e-athlete-slots.md](../plans/td-e2e-athlete-slots.md), the maintainer's
option B.

- **The writer.** `createProfile` takes the cap as an option, defaulting to `MAX_HOUSEHOLD_ATHLETES`.
  It throws on anything that is not a whole number of at least 1, so `NaN`, `0` or `Infinity`
  cannot silently remove the quota (patch `433` proves the check). Both of its comparisons, `full` and the duplicate warning's `atCap`, read it.
- **The choice.** `householdAthleteCap()` in `lib/dal/session.ts`, the bypass predicate's one
  reader, chooses the cap, and `createAthlete` passes it.
- **The pins.** `bypass-is-contained.test.ts` pins three things:
  - who chooses and who passes the cap;
  - that the call never passes a literal;
  - the three files that may name the e2e value.
- **The proofs:**
  - `db:verify` proves a raised cap accepts the 26th athlete and refuses the next, reports
    `atCap: false` at 25, and that bad caps throw. Mutation patches `431` and `432` break each
    comparison in turn.
  - A sentinel DAL test proves `createAthlete` passes the session module's cap.
- **The capture.** `screenshot:ephemeral`'s at-cap capture fills to the live cap and waits for the
  at-cap sentence. Its seeder gained its own locality check.
