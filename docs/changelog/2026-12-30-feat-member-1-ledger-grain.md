- **2026-12-30** — **MEMBER-1 PR 1: the deletion ledger can record that an adult was removed from a
  group** ([plan](../plans/member-1-remove-an-adult.md)). Restoring the whole database from a backup would
  give a removed adult access again, so each removal will leave a short record to replay. The ledger's
  reader now accepts that record, and putting one deleted group back is not stopped by it. The privacy notice
  says what the record holds and how long it and the emails about a removal are kept. Nothing
  writes one yet: the correction that removes an adult is PR 2. Roadmap: none moved.
