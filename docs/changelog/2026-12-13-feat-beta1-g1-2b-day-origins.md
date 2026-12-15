# After a reload, an un-ticked set keeps its numbers, and each logged number says where it came from

- **Who it affects:** athletes and parents logging on the day page.
  - Before, un-ticking a set kept its numbers only until the page reloaded; after a reload the
    set opened as if it had never been logged. Now the day's read hands back what an un-ticked set
    held, today and yesterday, so a ✓ after a reload stores the same set it had. A set cleared by
    "Clear day" still opens empty.
  - Each logged number's origin (typed, or filled from the prescription) now comes back with the
    day, ready for the screen that shows it. Nothing on the screen changes from the origins yet.
  - The read picks the same hidden entry a ✓ would bring back, through one shared rule, so the
    two never disagree. A render reads one more statement and takes no extra round trip.
- **For maintainers:** `db:verify` proves the read (six vectors, mutations 710, 712 and 713) and
  compares it with the pending `unticked-set`, `unticked-yesterday` and
  `origins-and-marked-weight` fixtures; the case table's RG08, RG11 and the L5 reload case run on
  both runners, and the register's `stored-value-origins` and `unticked-read` are implemented.
