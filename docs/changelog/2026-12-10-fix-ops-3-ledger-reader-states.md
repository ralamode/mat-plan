# The restore tool refuses more deletion-ledger mistakes

Operator tooling only: nothing changes in the app. No restore has run: the runner is not built yet.

- **2026-12-10** — **OPS-3: the ledger reader follows the ledger's written format.** The reader's
  constants already matched the runbook's "How an entry is written" (written in the previous
  change); the reader now refuses, where before it would have cleared a restore:
  - a `reversing` or `reversed` line on an athlete, program, workout or item. Only a household's
    own line may hold those states; `target: athlete <id> reversed` would have let a restore bring
    that athlete back;
  - a household line naming an id the restore would bring back other than the household's own, in
    any state. A `reversed` one would have cleared it;
  - an id written on an entry heading, where a target line written onto the heading was read as a
    mere mention;
  - above the first `### Ledger entry`, any line that is not blank or an unindented `#`/`##`
    heading with no id in it. An entry written before the format there had its ids dropped.

  Also: refusal messages name the state, not the grain, of a line from another family's entry, and say
  "an athlete" rather than "a athlete". The reader's docblock names the runbook section as the
  format's home.
