# When creating a group fails to save, the message is now on screen for someone who had moved on

- **Who it affects:** an adult setting up a group who types, changes the tick or moves elsewhere on
  the page while the group is saving, and the save fails.
  - Before, the page left them alone, and "Couldn't save" could appear below the bottom of the screen
    or behind a phone's keyboard. Only a screen reader said it.
  - Now, if they are not typing and the Create button is on screen, the page scrolls just far enough
    to show the message. If they had scrolled away from the button, the page stays where it is.
  - If they are typing in the group's name, nothing scrolls. A line under the field says "Couldn't
    create the group. Try again.", and it stays until the group is created or something else is wrong.
- **Unchanged:** focus and the cursor never move while someone is typing, the message is spoken once,
  and what is sent, and when, is the same.
- **Known gap:** at very large text, if what has focus was already scrolled out of view, the page can
  scroll back towards it and leave the message off screen. Filed as tech debt.
- **Not checked:** a real phone's keyboard, Safari, or a screen reader.
- **Also:** a comment said the privacy notice on this screen is three lines; it says "a few" now.
