# The restore tool refuses two more deletion-ledger mistakes

Operator tooling only: nothing changes in the app.

- **2026-12-10** — **OPS-3: the ledger reader follows the ledger's written format** (#985). The
  reader's constants already matched the runbook's "How an entry is written"; two of its rules
  the reader did not yet enforce now refuse the file:
  - a `reversing` or `reversed` line on an athlete, program, workout or item. Only a household's
    own line may hold those states. Before, a wrong but valid word (`target: athlete <id> reversed`)
    let a restore bring that athlete back;
  - above the first `### Ledger entry`, any line that is not blank or a `#`/`##` heading with no id
    in it. Before, an entry written before the format (no heading) above the first one had its ids
    dropped, so a missed backfill there let a restore through.
  - The reader's docblock names the runbook section as the format's home, in place of "working
    form until PR 2".
