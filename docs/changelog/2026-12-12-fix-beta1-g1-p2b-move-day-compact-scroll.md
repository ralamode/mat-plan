# Move a day shows a lost choice's line next to the list, on a phone held sideways

- **Who it affects:** a parent using Move a day on a phone in landscape (or any short screen). Not
  live yet: Move a day is wired on the design preview only until the move writer ships.
- **Why:** on a short screen the sheet's footer scrolls with the list instead of staying pinned. When
  a refresh took away the picked day or workout, or a refusal marked a day, the line saying so was
  in that footer, often below the visible part, while focus was moved up to the list.
- **What changed:**
  - The line is shown again under the heading of the list it is about ("Move to" or "Which day"),
    where focus lands, for as long as it is the sheet's message. Screen readers still hear it once.
  - When the parent's focus stayed on another control (Cancel), the footer's line is scrolled into
    view, then that control, so the control stays visible. Nothing scrolls while the reason menu has
    focus, since its picker may be open.
