- **2026-12-25** — **MOV-1: the screen where a group renames its own exercises recovers in three cases it did not**
  ([plan](../plans/beta1-g1b-chunk-8-catalog.md), "8.6's screen"). If an exercise leaves the list while its form is
  open, the form closes and says so, and the other buttons keep working. A refused name saved again is read out again
  by a screen reader. After an Undo with no answer, Undo can be tried again with that exercise's form open. The screen
  also no longer says "Nothing was saved" when an earlier answer was lost. The page's lock, lost-answer and Undo rules
  each have a test.
