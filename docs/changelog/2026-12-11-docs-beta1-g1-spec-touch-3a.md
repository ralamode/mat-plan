# The first invited family's spec records two contract steps that have shipped

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** two of the spec's recorded decisions still described work as owed after it had merged,
  and the contract guide still said to read a PR's bundle delta against a baseline file that no
  longer exists.
- **What changed:**
  - Spec § Delta 7, decision 3: the shared rule for copying reps from the set before joined the
    origin helper in #1009; only the live writer's half is still chunk 2w's (owed line P80).
  - Spec § Delta 7, decision 11: the arrival note's optional athlete shipped in #1027, and the
    decision names how the programs lane reads it (`takeArrivalAthlete`, its own take, in either
    order).
  - `docs/features/program-contract.md`: the bundle check compares a PR with its base (`main` for a PR into `main`) built in the
    same CI run (#1013); the line no longer points at the removed baseline file.
