# A plan: a CI check that no Server Action escapes the shared boundary tests

- Plan only: [dx-21-action-checker.md](../plans/dx-21-action-checker.md). Every Server Action is a
  public endpoint, and the shared test matrix proves four refusals for each one it knows about. The
  planned check fails a pull request that writes an action where the matrix would not reach it.
- It searches raw text and parses nothing, which replaces the hand-written tokenizer of the earlier,
  parked plan. The build waits for the matrix's new rows to merge.
