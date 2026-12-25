# Keyboard focus stays on the exercise when a button on its card goes away

- If another phone changed a set while someone's keyboard was on Undo, Cancel, Try again or Reload for
  it, the button went and their focus fell to the top of the page. It now goes to the exercise's name,
  without scrolling, and a screen reader hears what is stored, or that a typed number is still not saved.
- The same for the check mark and "+ Add set" when the day can no longer be changed. Nothing is said then.
- Undo and Cancel now stay the same button when a message beside them appears or goes, so focus stays on them.
- For the same reason a press on Cancel or Undo now counts even if that message goes before the finger
  lifts. In Safari's order of events, a press on Cancel could be lost and the number sent anyway.
- Nothing else about what is logged, sent or shown changes.
