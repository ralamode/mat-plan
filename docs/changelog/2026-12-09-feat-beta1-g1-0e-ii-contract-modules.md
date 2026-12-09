# Beta 1 gate 1, chunk 0 — the fixes the freeze's dry run found, before the freeze

[Plan → PR 13 (0e-iii)](../plans/beta1-g1-chunk-0-pr-13-freeze-fixes.md) (P73–P82). Code moves,
tests, test fakes and the preview route only; nothing a person sees on a live page changes.

- **2026-12-09** — **BETA1-G1 chunk 0 PR 13: lanes stop importing each other, setup and the starter
  join the preview, and the day fake reaches the last three named states.** Shared route paths,
  day words and form parts move from the program builder to contract-owned modules, and a test
  fails any lane that imports another's files. The setup and starter screens are stubs on the
  preview route until onboarding builds them. The day fake answers value origins through the
  shared rule 2w's writer will call, keeps un-ticked sets, and answers a replay after an amend as
  not applied.
- **Bundle baseline** moved with this PR (CI run 48374999846): the day page `/p/[profileId]` loads
  13.1 KiB less, since the day's copy no longer reaches the program builder's modules; the dev-only
  preview `/design/program` loads 11.4 KiB more (the two onboarding stubs, their seeds and the
  starter fake); every other route moves by at most 219 B.
