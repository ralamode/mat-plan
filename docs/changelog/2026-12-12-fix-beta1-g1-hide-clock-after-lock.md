# Hidden entries are stamped in the order they were hidden, even when two phones race

- **Who it affects:** athletes and parents un-ticking a set or clearing a day; nothing on screen
  changes.
  - A hidden entry's time is now read when the hide runs, after its row lock, instead of when its
    transaction began. A hide that waited for another phone's write is therefore stamped later than
    that write, never earlier.
  - Before, an un-tick that started before a "Clear day" and finished after it could be stamped as
    the older of the two. A ✓ on that set then took the cleared row as the one to bring back, and
    could keep that row's record of how a number was entered. Only that record was affected; no number
    and no refusal changed.
  - The day page's next change shows an un-ticked set's numbers after a reload, so this lands first.
- **Unchanged:** every hide in one request still shares one time, so a cleared day is still one
  event that Restore all brings back whole.
- **Proofs:** `db:verify` checks that a hide 10 ms into its transaction is stamped after the
  transaction's start, that a second hide in that transaction shares the first one's time, and that
  the weigh-in swap's hide does the same. Mutations 715 and 716 put the old clock back, 717 a
  clock per statement and 718 a clock read before the lock, and each one turns `db:verify` red. The
  lock order is read from the writer's source, since one test connection cannot stage the race.
- **Plan:** [beta1-g1-chunk-2-thin-slice.md](../plans/beta1-g1-chunk-2-thin-slice.md) § 2b, the
  2026-12-12 note.
