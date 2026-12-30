# Keyboard focus stays on the exercise when a button on its card goes away

- If another phone changed a set while someone's keyboard was on Undo, Cancel, Try again or Reload for
  it, the button went and their focus fell to the top of the page. It now goes to the exercise's name,
  without scrolling, and a screen reader hears what is stored, or that a typed number is still not saved.
- The same for the check mark and "+ Add set" when the day can no longer be changed. Nothing is said then.
- Undo and Cancel now stay the same button when a message beside them appears or goes, so focus stays on them.
- For the same reason, a tap on Cancel or Undo now counts if that message comes or goes before the finger
  lifts, as long as the button stays under the finger. In Safari's order of events a tap on Cancel could be
  lost and the cancelled number saved over someone else's. On a narrow phone the button often moves as the
  message goes, and the tap is still lost there.
- Nothing else about what is logged, sent or shown changes.
