# The program page waits until a dialog closes to say a move's line

- **Who it affects:** a parent who moves a workout on a program page and opens another dialog (Put
  someone on, Copy a workout, Move a day) before the page has confirmed the move. Not live yet: Move
  a day is wired on the design preview only until the move writer ships.
- **Why:** a first move's confirmation waits a few seconds for the page to check whether Move back
  can be offered, and Move back's own answer can take a second on a gym connection. If a dialog
  opened meanwhile, the line was said behind it, where the page is hidden from a screen reader and
  covered on screen, so it was neither heard nor seen.
- **What changed:**
  - A line that lands while a dialog is open is held until the dialog has closed and focus is back
    on the button that opened it, then said.
  - A held move line, or a Move back that worked, is dropped if the dialog said something of its
    own (the athlete's row still shows where the workout is). A Move back that was refused, or
    could not reach the server, is always said, and the "try again" line then says where the Move
    back button is, since focus is no longer on it.
  - The page reloads its data as soon as Move back answers, even behind a dialog, so an open Move a
    day sheet lists the days as they are now.
