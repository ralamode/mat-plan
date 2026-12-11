# The day page can add an extra, remove it, and undo the remove

- **2026-12-11** — **BETA1-G1 chunk 3a L1-4: extras (L11)**
  ([plan](../plans/beta1-g1-3a-day-page.md)). Under a day's workouts, an "Extras" section lists the
  items logged that day outside any program, each with what was done ("3 × 15", or "Done" for a
  plain ✓) and a Remove button while the day is open. "+ Add an extra" on today opens the movement
  picker, listed movements only, then asks for sets and an amount, both or neither; a check item
  asks nothing. After a Remove, an Undo line at the end of the list puts it back until the next
  extras change. On yesterday, a coming day or a day off a program, one line says why nothing can be
  added, and on yesterday each Remove is described by it, since a removed extra cannot be added
  back. Focus follows the plan's table: the new or restored extra, Undo after a Remove, the opener
  after Cancel. Nothing shows on the live page yet: each control waits until its write is wired, at
  the extras' integration step; the preview route shows it all now.
