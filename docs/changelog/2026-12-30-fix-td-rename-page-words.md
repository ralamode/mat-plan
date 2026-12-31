- **2026-12-30** — **The rename page names both names when an Undo fails, and keeps saying "we can't
  tell" while it can't.** After a rename the line reads "Changed “X” to “Y”.", which stays true after a
  later rename of the same exercise loses its connection. When Undo cannot change a name back, its line
  now says which name it tried to change back to what, so the old name is on the screen to retype. A
  second try that is refused with "try again" after a first try got no answer, for a Save or an Undo, no
  longer replaces "We can't tell…" with a plain failure: the first try may have landed. Roadmap: none
  moved.
