# The README describes the app as it is today

- The README said the logger sat behind an access gate, that sign-in was still planned, that the export
  fed a CSV workflow, and that no CI check was required. All four had changed: Google sign-in has been
  live since 2026-11-01, the CSV contract was retired by ADR 0009, and `quality` and `gitleaks` have
  been required to merge since 2026-12-01. Each line now says what is true.
- A new "How a write travels" section follows one tap from the Server Action through the household
  scope, the data access layer and the writer to the proofs and mutation patches that test it, with a
  link at each step, so a first-time reader reaches the code in one click.
- The status section lists what is built now, and says the progression engine package is an empty
  placeholder until it is built.
- Nothing in the app changes.
